from __future__ import annotations

import json
import hashlib
import os
import sqlite3
import uuid
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path
from threading import RLock
from time import perf_counter
from typing import Any, Protocol

import httpx
from jsonschema import Draft202012Validator

from navia_runtime.contracts import utc_now
from navia_runtime.runtime_profile import default_profiles, normalize_profile
from navia_runtime.modules.media_companion.task_store import process_start_token


DEEPSEEK_STRICT_MODELS = {"deepseek-chat", "deepseek-flash", "deepseek-v4-flash", "deepseek-v4-pro"}
DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash"
from .model_registry import DEEPSEEK_CHAT, MINIMAX_CHAT, chat_choices

DEFAULT_DEEPSEEK_MODELS = DEEPSEEK_CHAT
DEFAULT_MINIMAX_BASE_URL = "https://api.minimax.io/v1"
DEFAULT_MINIMAX_MODEL = "MiniMax-M3"
DEFAULT_MINIMAX_MODELS = MINIMAX_CHAT
SUPPORTED_LLM_PROVIDER_TYPES = {"deepseek", "minimax"}
ALLOWED_CORE_PROVIDERS = {"mock", "llm_direct", "piagent", "custom"}
V1_10_PIAGENT_DEFAULT_MARKER = "v1_10_piagent_default_applied"
V1_10_MANUAL_CORE_PROVIDER_MARKER = "v1_10_manual_core_provider_saved"


class ProviderSettingsError(RuntimeError):
    def __init__(self, message: str, *, code: str = "provider_error", recoverable: bool = True) -> None:
        super().__init__(message)
        self.code = code
        self.recoverable = recoverable


class ProviderMissingError(ProviderSettingsError):
    def __init__(self) -> None:
        super().__init__("Provider is not configured. Open Settings to add a model provider.", code="provider_missing")


class ProviderIncompleteError(ProviderSettingsError):
    def __init__(self) -> None:
        super().__init__("Provider configuration is incomplete. Open Settings to update it.", code="provider_incomplete")


class ProviderSecretStore(Protocol):
    storage_kind: str

    def set(self, reference: str, secret: str) -> None: ...
    def get(self, reference: str) -> str | None: ...
    def delete(self, reference: str) -> None: ...


def configured_deepseek_models() -> list[str]:
    configured = os.environ.get("NAVIA_DEEPSEEK_MODELS")
    if configured:
        models = [model.strip() for model in configured.split(",") if model.strip()]
        if models:
            return models
    return list(DEFAULT_DEEPSEEK_MODELS)


def configured_deepseek_default_model(models: list[str]) -> str:
    preferred = os.environ.get("NAVIA_DEEPSEEK_DEFAULT_MODEL") or DEFAULT_DEEPSEEK_MODEL
    return preferred if preferred in models else models[0]


def mask_api_key(api_key: str) -> str:
    if len(api_key) <= 8:
        return "********"
    return f"{api_key[:4]}****{api_key[-4:]}"


def _to_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _from_json(value: str | None, default: Any) -> Any:
    if not value:
        return default
    return json.loads(value)


@dataclass
class DeepSeekProvider:
    provider: dict[str, Any]
    client_factory: Callable[[], httpx.Client] = lambda: httpx.Client(timeout=30.0)

    def test(self, *, strict=False) -> dict[str, Any]:
        start = perf_counter()
        if strict:
            return self._test_deepseek_strict_structure(start)
        try:
            with self.client_factory() as client:
                response = client.post(
                    self._chat_url(),
                    headers=self._headers(),
                    json={
                        "model": self.provider["defaultModel"],
                        "messages": [{"role": "user", "content": "ping"}],
                        "stream": False,
                        ("max_completion_tokens" if self.provider.get("type") == "minimax" else "max_tokens"): 1,
                    },
                )
                response.raise_for_status()
        except Exception as exc:  # httpx wraps transport and status failures separately.
            raise RuntimeError(f"Provider connection test failed: {exc}") from exc
        return {
            "status": "ok",
            "latencyMs": max(1, round((perf_counter() - start) * 1000)),
            "message": "API Key 校验成功，连接正常。",
        }

    def _test_deepseek_strict_structure(self, start: float) -> dict[str, Any]:
        if (self.provider.get("type") != "deepseek" or self.provider.get("baseUrl") != DEFAULT_DEEPSEEK_BASE_URL
                or self.provider.get("defaultModel") not in DEEPSEEK_STRICT_MODELS):
            raise RuntimeError("当前配置不支持 DeepSeek 严格结构测试。")
        schema = {
            "type": "object",
            "additionalProperties": False,
            "required": ["ok", "nonce"],
            "properties": {
                "ok": {"type": "boolean", "enum": [True]},
                "nonce": {"type": "string", "enum": ["navia-structure-check-v1"]},
            },
        }
        try:
            with self.client_factory() as client:
                response = client.post(
                    f"{str(self.provider['baseUrl']).rstrip('/')}/beta/chat/completions",
                    headers=self._headers(),
                    json={
                        "model": self.provider["defaultModel"],
                        "messages": [{"role": "user", "content": "Call the required tool with the fixed values."}],
                        "tools": [{"type": "function", "function": {
                            "name": "confirm_navia_structure_capability",
                            "description": "Confirm strict structured-output capability.",
                            "strict": True,
                            "parameters": schema,
                        }}],
                        "tool_choice": {"type": "function", "function": {"name": "confirm_navia_structure_capability"}},
                        "temperature": 0,
                        "max_tokens": 128,
                        "stream": False,
                    },
                )
                response.raise_for_status()
                body = response.json()
            calls = body["choices"][0]["message"]["tool_calls"]
            if len(calls) != 1 or calls[0]["function"]["name"] != "confirm_navia_structure_capability":
                raise ValueError("strict tool call missing")
            value = json.loads(calls[0]["function"]["arguments"])
            if list(Draft202012Validator(schema).iter_errors(value)):
                raise ValueError("strict tool payload invalid")
        except Exception as exc:
            raise RuntimeError(f"Provider strict structure test failed: {type(exc).__name__}") from exc
        return {
            "status": "ok",
            "latencyMs": max(1, round((perf_counter() - start) * 1000)),
            "message": "API Key 与严格结构能力校验成功。",
            "capabilities": {"structuredOutput": "deepseek_beta_strict_tool_v1"},
        }

    def stream_chat(self, prompt: str, *, page_context: dict[str, Any] | None = None) -> Iterable[str]:
        messages = [
            {
                "role": "system",
                "content": "You are Navia, a concise companion reading assistant. Answer using the submitted page context when available.",
            }
        ]
        if page_context:
            messages.append({"role": "system", "content": f"Page context:\n{json.dumps(page_context, ensure_ascii=False)[:12000]}"})
        messages.append({"role": "user", "content": prompt})
        try:
            with self.client_factory() as client:
                with client.stream(
                    "POST",
                    self._chat_url(),
                    headers=self._headers(),
                    json={"model": self.provider["defaultModel"], "messages": messages, "stream": True},
                ) as response:
                    response.raise_for_status()
                    for line in response.iter_lines():
                        if not line.startswith("data:"):
                            continue
                        payload = line[5:].strip()
                        if not payload or payload == "[DONE]":
                            continue
                        try:
                            data = json.loads(payload)
                        except json.JSONDecodeError:
                            continue
                        delta = data.get("choices", [{}])[0].get("delta", {})
                        text = delta.get("content")
                        if isinstance(text, str) and text:
                            yield text
        except Exception as exc:
            raise RuntimeError(f"Provider chat stream failed: {exc}") from exc

    def _chat_url(self) -> str:
        return f"{str(self.provider['baseUrl']).rstrip('/')}/chat/completions"

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.provider['apiKey']}", "Content-Type": "application/json"}


class ProviderRegistry:
    def __init__(self, store: "SettingsStore", client_factory: Callable[[], httpx.Client] | None = None) -> None:
        self.store = store
        self.client_factory = client_factory or (lambda: httpx.Client(timeout=30.0))

    def get_default_provider(self) -> DeepSeekProvider:
        provider = self.store.get_default_provider(include_secret=True)
        if provider is None:
            raise ProviderMissingError()
        if not provider.get("apiKey") or not provider.get("baseUrl") or not provider.get("defaultModel"):
            raise ProviderIncompleteError()
        if provider.get("type") not in SUPPORTED_LLM_PROVIDER_TYPES:
            raise ProviderSettingsError("The selected model provider is not supported.", code="provider_unsupported")
        return DeepSeekProvider(provider, self.client_factory)


class SettingsStore:
    def __init__(self, db_path: str | Path, secret_store: ProviderSecretStore) -> None:
        self.db_path = Path(db_path)
        self.secret_store = secret_store
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = RLock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS llm_settings (
                    id TEXT PRIMARY KEY,
                    default_provider_id TEXT,
                    default_model TEXT,
                    core_provider TEXT,
                    chat_provider_json TEXT,
                    default_profile TEXT,
                    profiles_json TEXT,
                    settings_migration_json TEXT,
                    updated_at TEXT NOT NULL
                )
                """
            )
            settings_columns = {row["name"] for row in self._conn.execute("PRAGMA table_info(llm_settings)").fetchall()}
            if "core_provider" not in settings_columns:
                self._conn.execute("ALTER TABLE llm_settings ADD COLUMN core_provider TEXT")
            if "chat_provider_json" not in settings_columns:
                self._conn.execute("ALTER TABLE llm_settings ADD COLUMN chat_provider_json TEXT")
            if "default_profile" not in settings_columns:
                self._conn.execute("ALTER TABLE llm_settings ADD COLUMN default_profile TEXT")
            if "profiles_json" not in settings_columns:
                self._conn.execute("ALTER TABLE llm_settings ADD COLUMN profiles_json TEXT")
            if "settings_migration_json" not in settings_columns:
                self._conn.execute("ALTER TABLE llm_settings ADD COLUMN settings_migration_json TEXT")
            self._create_provider_table()
            columns = {row["name"] for row in self._conn.execute("PRAGMA table_info(llm_providers)").fetchall()}
            if columns and "id" not in columns:
                self._conn.execute("DROP TABLE llm_providers")
                self._conn.execute("DELETE FROM llm_settings")
                self._create_provider_table()
                columns = {row["name"] for row in self._conn.execute("PRAGMA table_info(llm_providers)").fetchall()}
            if "api_key_masked" not in columns:
                self._conn.execute("ALTER TABLE llm_providers ADD COLUMN api_key_masked TEXT")
        self._migrate_plaintext_provider_secrets()

    def _create_provider_table(self) -> None:
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS llm_providers (
                id TEXT PRIMARY KEY,
                type TEXT NOT NULL,
                name TEXT NOT NULL,
                base_url TEXT NOT NULL,
                models_json TEXT NOT NULL,
                default_model TEXT NOT NULL,
                api_key TEXT NOT NULL,
                secret_storage TEXT NOT NULL,
                api_key_ref TEXT NOT NULL,
                api_key_masked TEXT,
                test_status_json TEXT,
                enabled INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS llm_credential_generations (
                reference TEXT PRIMARY KEY,
                provider_id TEXT NOT NULL,
                metadata_sha256 TEXT NOT NULL,
                state TEXT NOT NULL,
                trust_state TEXT NOT NULL,
                owner_pid INTEGER,
                owner_start TEXT,
                created_at TEXT NOT NULL,
                retired_at TEXT
            )
            """
        )

    def get_settings(self) -> dict[str, Any]:
        settings = self._settings_row()
        providers = self.list_providers()
        return {
            "defaultProviderId": settings.get("defaultProviderId"),
            "defaultModel": settings.get("defaultModel"),
            "coreProvider": settings.get("coreProvider"),
            "chatProvider": settings.get("chatProvider"),
            "defaultProfile": settings.get("defaultProfile"),
            "profiles": settings.get("profiles"),
            "settingsMigration": settings.get("settingsMigration"),
            "updatedAt": settings["updatedAt"],
            "providers": [dict(p, chatModels=chat_choices(p)) for p in providers],
        }

    def patch_settings(self, body: dict[str, Any]) -> dict[str, Any]:
        current = self._settings_row()
        default_provider_id = body.get("defaultProviderId", current.get("defaultProviderId"))
        default_model = body.get("defaultModel", current.get("defaultModel"))
        if default_provider_id is None:
            default_model = None
        default_profile = normalize_profile(body.get("defaultProfile", current.get("defaultProfile")))
        root_core_provider = self._validate_core_provider(body.get("coreProvider", current.get("coreProvider")))
        chat_provider = self._validate_chat_provider(body.get("chatProvider", current.get("chatProvider")))
        profiles = self._validate_profiles(body.get("profiles", current.get("profiles")), default_provider_id, default_model, root_core_provider)
        if "chatProvider" in body and "profiles" not in body:
            profiles = self._profiles_with_chat_provider(profiles, chat_provider, clear_model=body.get("chatProvider") is None)
        profiles = self._fill_profile_provider_defaults(profiles, default_provider_id, default_model)
        chat_provider = self._chat_provider_from_profiles(profiles)
        core_provider = chat_provider["coreProvider"]
        settings_migration = self._settings_migration_for_save(current, body)
        if default_provider_id is not None and not isinstance(default_provider_id, str):
            raise ProviderSettingsError("defaultProviderId must be a string or null.", code="settings_invalid")
        elif isinstance(default_provider_id, str):
            provider = self.get_provider(default_provider_id, include_secret=False)
            if provider is None:
                raise ProviderSettingsError("Default provider not found.", code="provider_missing")
            if not isinstance(default_model, str) or default_model not in provider["models"]:
                raise ProviderSettingsError("defaultModel must belong to the default provider models.", code="model_invalid")
        if chat_provider is not None:
            llm_provider_id = chat_provider.get("llmProviderId")
            model = chat_provider.get("model")
            if llm_provider_id is not None:
                provider = self.get_provider(str(llm_provider_id), include_secret=False)
                if provider is None:
                    raise ProviderSettingsError("Chat LLM provider not found.", code="llm_provider_missing")
                if not isinstance(model, str) or model not in chat_choices(provider):
                    raise ProviderSettingsError("Chat model must belong to the selected LLM provider models.", code="llm_model_invalid")
        updated_at = utc_now()
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO llm_settings(
                    id, default_provider_id, default_model, core_provider, chat_provider_json,
                    default_profile, profiles_json, settings_migration_json, updated_at
                )
                VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    default_provider_id,
                    default_model,
                    core_provider,
                    _to_json(chat_provider) if chat_provider is not None else None,
                    default_profile,
                    _to_json(profiles),
                    _to_json(settings_migration),
                    updated_at,
                ),
            )
        return self.get_settings()

    def list_providers(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM llm_providers WHERE enabled = 1 ORDER BY rowid").fetchall()
        settings = self._settings_row()
        return [self._present_provider(row, is_default=row["id"] == settings.get("defaultProviderId")) for row in rows]

    def get_provider(self, provider_id: str, *, include_secret: bool, for_test: bool = False) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)).fetchone()
        if not row:
            return None
        settings = self._settings_row()
        provider = self._present_provider(row, is_default=row["id"] == settings.get("defaultProviderId"))
        if include_secret:
            try:
                secret = self.secret_store.get(str(row["api_key_ref"]))
            except Exception as exc:
                raise ProviderSettingsError("系统凭据库不可用。", code="provider_secret_unavailable") from exc
            if not secret:
                raise ProviderSettingsError("Provider 密钥在系统凭据库中不存在。", code="provider_secret_missing")
            provider["apiKey"] = secret
            if for_test:
                provider["_testedGeneration"] = row["api_key_ref"]
        return provider

    def get_default_provider(self, *, include_secret: bool) -> dict[str, Any] | None:
        settings = self._settings_row()
        provider_id = settings.get("defaultProviderId")
        if not provider_id:
            return None
        return self.get_provider(str(provider_id), include_secret=include_secret)

    def get_llm_provider_for_chat(self, provider_id: str | None, model: str | None, *, include_secret: bool) -> dict[str, Any]:
        if not provider_id:
            raise ProviderSettingsError("LLM Provider 未配置，请在 Settings 中选择模型服务。", code="llm_provider_missing")
        provider = self.get_provider(provider_id, include_secret=include_secret)
        if provider is None:
            raise ProviderSettingsError("LLM Provider 不存在或已被删除。", code="llm_provider_missing")
        selected_model = model or provider.get("defaultModel")
        if not isinstance(selected_model, str) or selected_model not in chat_choices(provider):
            raise ProviderSettingsError("当前模型不属于所选 LLM Provider。", code="llm_model_invalid")
        return {**provider, "selectedModel": selected_model}

    def resolve_chat_provider(self, overrides: dict[str, Any] | None = None) -> dict[str, Any]:
        overrides = overrides if isinstance(overrides, dict) else {}
        settings = self._settings_row()
        profiles = settings.get("profiles") if isinstance(settings.get("profiles"), dict) else default_profiles()
        chat_profile = profiles.get("chat") if isinstance(profiles.get("chat"), dict) else {}
        configured_chat = settings.get("chatProvider") if isinstance(settings.get("chatProvider"), dict) else {}
        core_provider = overrides.get("coreProvider") or configured_chat.get("coreProvider") or chat_profile.get("coreProvider") or settings.get("coreProvider")
        llm_provider_id = overrides.get("llmProviderId") or configured_chat.get("llmProviderId") or chat_profile.get("llmProviderId") or settings.get("defaultProviderId")
        model = overrides.get("model") or configured_chat.get("model") or chat_profile.get("model") or settings.get("defaultModel")
        core_provider = self._validate_core_provider(core_provider)
        return {
            "coreProvider": core_provider,
            "llmProviderId": llm_provider_id if isinstance(llm_provider_id, str) else None,
            "model": model if isinstance(model, str) else None,
        }

    def import_provider(self, body: dict[str, Any], provider_id: str) -> dict[str, Any]:
        provider_type = str(body.get("type") or body.get("providerType") or "").strip().lower()
        if provider_type not in SUPPORTED_LLM_PROVIDER_TYPES:
            raise ProviderSettingsError("Provider type is not supported.", code="provider_unsupported")
        api_key = str(body.get("apiKey") or "").strip()
        if not api_key:
            raise ProviderSettingsError("apiKey is required.", code="provider_incomplete")
        models = self._read_models(body.get("models"))
        fallback_model = DEFAULT_MINIMAX_MODEL if provider_type == "minimax" else configured_deepseek_default_model(models)
        default_model = str(body.get("defaultModel") or fallback_model)
        if default_model not in models:
            raise ProviderSettingsError("defaultModel must belong to provider models.", code="model_invalid")
        now = utc_now()
        with self._lock:
            previous = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ?", (provider_id,)
            ).fetchone()
        previous_reference = str(previous["api_key_ref"]) if previous is not None else None
        # The EXPECTED PRIOR STATE of the row: a deliberate reimport of a
        # DELETED provider id is admitted, and an in-flight save that
        # read a LIVE row never resurrects the deletion.
        previous_enabled = int(previous["enabled"]) if previous is not None else None
        # The COMPLETE lifecycle identity of the provider is captured AT
        # THE OWNER before the secret side effects: it is the row itself
        # and the RETAINED history of its generations, and the publication
        # proves it under its own write transaction.
        captured = self._lifecycle_witness(provider_id)
        # The digest of the RECIPIENT DEFINING metadata of the OLD owner:
        # a legacy or a stable reference that never had a generation row
        # of its own receives the SAME durable retired row.
        previous_metadata_sha256 = (
            self._credential_metadata_sha256(
                provider_id,
                provider_type=str(previous["type"]),
                base_url=str(previous["base_url"]),
                default_model=str(previous["default_model"]),
                models=_from_json(previous["models_json"], []),
            )
            if previous is not None
            else ""
        )
        # The reference that the OWNING transaction retired: the key of it
        # is collected AFTER the metadata commit.
        retired_reference: str | None = None
        secret_ref, _metadata_sha256, _created_at = self._allocate_generation(
            provider_id,
            provider_type=provider_type,
            base_url=str(
                body.get("baseUrl")
                or (DEFAULT_MINIMAX_BASE_URL if provider_type == "minimax" else DEFAULT_DEEPSEEK_BASE_URL)
            ),
            models=models,
            default_model=default_model,
        )
        name = str(
            body.get("name") or body.get("displayName")
            or ("MiniMax" if provider_type == "minimax" else "DeepSeek")
        )
        base_url = str(
            body.get("baseUrl")
            or (DEFAULT_MINIMAX_BASE_URL if provider_type == "minimax" else DEFAULT_DEEPSEEK_BASE_URL)
        )
        try:
            self.secret_store.set(secret_ref, api_key)
            # The VERIFIED vault readback: the owner row never points at a
            # key that the credential store does not hold.
            self._verify_vault_readback(secret_ref, api_key)
            with self._lock, self._conn:
                # The RETAINED HISTORY of the generations is proved under
                # the OWNING write transaction: the membership of the
                # captured identities is compared with the current one
                # and ONLY the exact newly allocated generation of THIS
                # writer is excluded.  A foreign allocation and an
                # absent ABA of the same id are refusals and never a
                # republication.
                if self._generation_references(provider_id) != (
                    set(captured["history"]) | {secret_ref}
                ):
                    raise ProviderSettingsError(
                        "The provider credential history changed before the publication.",
                        code="provider_conflict",
                    )
                if previous is None:
                    self._conn.execute(
                        """
                        INSERT INTO llm_providers(
                            id, type, name, base_url, models_json, default_model, api_key,
                            secret_storage, api_key_ref, api_key_masked, test_status_json,
                            enabled, created_at, updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, 1, ?, ?)
                        """,
                        (
                            provider_id,
                            provider_type,
                            name,
                            base_url,
                            _to_json(models),
                            default_model,
                            self.secret_store.storage_kind,
                            secret_ref,
                            mask_api_key(api_key),
                            _to_json({"status": "untested", "message": "Not tested yet."}),
                            now,
                            now,
                        ),
                    )
                else:
                    # The EXPECTED PRIOR compare and swap: the row only moves
                    # onto the new generation when it still carries the
                    # reference that was read before the write.
                    updated = self._conn.execute(
                        """
                        UPDATE llm_providers
                        SET type = ?, name = ?, base_url = ?, models_json = ?,
                            default_model = ?, api_key = '', secret_storage = ?,
                            api_key_ref = ?, api_key_masked = ?, enabled = 1, updated_at = ?,
                            test_status_json = '{"status":"untested"}'
                        WHERE id = ? AND api_key_ref IS ? AND enabled = ?
                        """,
                        (
                            provider_type,
                            name,
                            base_url,
                            _to_json(models),
                            default_model,
                            self.secret_store.storage_kind,
                            secret_ref,
                            mask_api_key(api_key),
                            now,
                            provider_id,
                            previous_reference,
                            previous_enabled,
                        ),
                    )
                    if updated.rowcount != 1:
                        raise ProviderSettingsError(
                            "The provider changed before the credential was published.",
                            code="provider_conflict",
                        )
                # The generation becomes published in the SAME transaction
                # as the row that points at it.
                self._conn.execute(
                    "UPDATE llm_credential_generations SET state='published'"
                    " WHERE reference=? AND state='allocated'",
                    (secret_ref,),
                )
                # The RETIREMENT of the OLD reference joins THIS
                # transaction: the metadata mutation and the durable
                # retirement of the owned, the legacy and the stable
                # generation are ONE committed fact, so an interruption
                # never strands an old key without an owner.
                if previous_reference and previous_reference != secret_ref:
                    still_referenced = self._conn.execute(
                        "SELECT 1 FROM llm_providers WHERE api_key_ref = ?",
                        (previous_reference,),
                    ).fetchone()
                    if still_referenced is None:
                        self._retire_reference_in_transaction(
                            reference=previous_reference,
                            provider_id=provider_id,
                            metadata_sha256=previous_metadata_sha256,
                            now=now,
                        )
                        retired_reference = previous_reference
        except ProviderSettingsError:
            if not self._reconcile_failed_publication(provider_id, secret_ref):
                raise
        except Exception as exc:
            if not self._reconcile_failed_publication(provider_id, secret_ref):
                raise ProviderSettingsError(
                    "无法将 Provider 密钥保存到系统凭据库。", code="provider_secret_unavailable"
                ) from exc
        if retired_reference is not None:
            # The KEY of the retired reference is collected AFTER the
            # metadata commit: the durable retirement is already the
            # committed fact and a failed collection stays an OWNED
            # pending cleanup that the real retry hook collects.  A
            # referenced generation is never deleted.
            self._delete_secret(retired_reference)
            self._record_secret_deletion(retired_reference)
        # Saving credentials never changes the active Chat provider. MiniMax may
        # initialize an otherwise empty default; every non-default provider
        # requires an explicit Settings selection before it is used.
        if provider_type == "minimax" and self.get_default_provider(include_secret=False) is None:
            self.patch_settings({"defaultProviderId": provider_id, "defaultModel": default_model})
        provider = self.get_provider(provider_id, include_secret=False)
        if provider is None:
            raise ProviderSettingsError("Provider import failed.", code="runtime_internal")
        return provider

    def import_deepseek(self, body: dict[str, Any], provider_id: str) -> dict[str, Any]:
        return self.import_provider({**body, "type": "deepseek"}, provider_id)

    def patch_provider(self, provider_id: str, body: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)
            ).fetchone()
        if row is None:
            raise ProviderMissingError()
        models = self._read_models(body.get("models", _from_json(row["models_json"], [])))
        default_model = str(body.get("defaultModel") or row["default_model"])
        if default_model not in models:
            raise ProviderSettingsError("defaultModel must belong to provider models.", code="model_invalid")
        previous_reference = str(row["api_key_ref"])
        supplied = body.get("apiKey")
        name = str(body.get("name") or row["name"])
        base_url = str(body.get("baseUrl") or row["base_url"])
        fresh = supplied is not None and bool(str(supplied).strip())
        generation = self._generation_row(previous_reference)
        verified = (
            generation is not None
            and str(generation["state"]) == "published"
            and str(generation["trust_state"]) == "explicit_save"
            and str(generation["provider_id"]) == provider_id
            and str(generation["metadata_sha256"]) == self._credential_metadata_sha256(
                provider_id,
                provider_type=str(row["type"]),
                base_url=str(row["base_url"]),
                default_model=str(row["default_model"]),
                models=_from_json(row["models_json"], []),
            )
        )
        # The COMMIT time of the metadata: the METADATA ONLY branch
        # writes it as well, so it is known before the first write.
        now = utc_now()
        if fresh:
            # A FRESH key never reads the old reference first: the missing
            # or unreadable old key cannot block the repair.
            api_key = str(supplied).strip()
        elif verified:
            # The VERIFIED snapshot of the SAME identity is copied into the
            # NEW generation: the old reference is never overwritten and
            # the metadata change keeps the provider usable.
            try:
                api_key = self.secret_store.get(previous_reference) or ""
            except Exception as exc:
                raise ProviderSettingsError(
                    "系统凭据库不可用。", code="provider_secret_unavailable"
                ) from exc
            if not api_key:
                raise ProviderSettingsError(
                    "Provider 密钥在系统凭据库中不存在。", code="provider_secret_missing"
                )
        else:
            # A METADATA ONLY patch of an UNVERIFIED row keeps its legacy
            # reference: it never certifies it and it never copies its
            # value into a trusted generation.
            with self._lock, self._conn:
                updated = self._conn.execute(
                    "UPDATE llm_providers"
                    " SET name=?, base_url=?, models_json=?, default_model=?, updated_at=?, test_status_json=NULL"
                    " WHERE id=? AND api_key_ref IS ? AND enabled = 1",
                    (name, base_url, _to_json(models), default_model, now,
                     provider_id, previous_reference),
                )
                if updated.rowcount != 1:
                    raise ProviderSettingsError(
                        "The provider changed before the metadata was saved.",
                        code="provider_conflict",
                    )
            settings = self._settings_row()
            if settings.get("defaultProviderId") == provider_id:
                self.patch_settings(
                    {"defaultProviderId": provider_id, "defaultModel": default_model}
                )
            updated_provider = self.get_provider(provider_id, include_secret=False)
            if updated_provider is None:
                raise ProviderMissingError()
            return updated_provider
        # The DERIVED lifecycle identity of the provider is captured AT
        # THE OWNER before the secret side effects: it is the row itself
        # and the RETAINED history of its generations, and the
        # publication proves it under its own write transaction.
        captured = self._lifecycle_witness(provider_id)
        previous_metadata_sha256 = self._credential_metadata_sha256(
            provider_id,
            provider_type=str(row["type"]),
            base_url=str(row["base_url"]),
            default_model=str(row["default_model"]),
            models=_from_json(row["models_json"], []),
        )
        # The reference that the OWNING transaction retired: the key of it
        # is collected AFTER the metadata commit.
        retired_reference: str | None = None
        secret_ref, _metadata_sha256, _created_at = self._allocate_generation(
            provider_id,
            provider_type=str(row["type"]),
            base_url=str(body.get("baseUrl") or row["base_url"]),
            models=models,
            default_model=default_model,
        )
        try:
            self.secret_store.set(secret_ref, api_key)
            self._verify_vault_readback(secret_ref, api_key)
            with self._lock, self._conn:
                # The RETAINED HISTORY of the generations is proved under
                # the OWNING write transaction: the membership of the
                # captured identities is compared with the current one
                # and ONLY the exact newly allocated generation of THIS
                # writer is excluded.
                if self._generation_references(provider_id) != (
                    set(captured["history"]) | {secret_ref}
                ):
                    raise ProviderSettingsError(
                        "The provider credential history changed before the publication.",
                        code="provider_conflict",
                    )
                # The EXPECTED PRIOR compare and swap: the row only moves
                # onto the new generation when it still carries the
                # reference that was read before the write.
                updated = self._conn.execute(
                    """
                    UPDATE llm_providers
                    SET name = ?, base_url = ?, models_json = ?, default_model = ?, api_key = '',
                        secret_storage = ?, api_key_ref = ?, api_key_masked = ?, updated_at = ?,
                        test_status_json = '{"status":"untested"}'
                    WHERE id = ? AND api_key_ref IS ? AND enabled = 1
                    """,
                    (
                        str(body.get("name") or row["name"]),
                        str(body.get("baseUrl") or row["base_url"]),
                        _to_json(models),
                        default_model,
                        self.secret_store.storage_kind,
                        secret_ref,
                        mask_api_key(api_key),
                        now,
                        provider_id,
                        previous_reference,
                    ),
                )
                if updated.rowcount != 1:
                    raise ProviderSettingsError(
                        "The provider changed before the credential was published.",
                        code="provider_conflict",
                    )
                # The generation becomes published in the SAME transaction
                # as the row that points at it.
                self._conn.execute(
                    "UPDATE llm_credential_generations SET state='published'"
                    " WHERE reference=? AND state='allocated'",
                    (secret_ref,),
                )
                # The RETIREMENT of the OLD reference joins THIS
                # transaction: the metadata mutation and the durable
                # retirement of the owned, the legacy and the stable
                # generation are ONE committed fact, so an interruption
                # never strands an old key without an owner.
                if previous_reference and previous_reference != secret_ref:
                    still_referenced = self._conn.execute(
                        "SELECT 1 FROM llm_providers WHERE api_key_ref = ?",
                        (previous_reference,),
                    ).fetchone()
                    if still_referenced is None:
                        self._retire_reference_in_transaction(
                            reference=previous_reference,
                            provider_id=provider_id,
                            metadata_sha256=previous_metadata_sha256,
                            now=now,
                        )
                        retired_reference = previous_reference
        except ProviderSettingsError:
            if not self._reconcile_failed_publication(provider_id, secret_ref):
                raise
        except Exception as exc:
            if not self._reconcile_failed_publication(provider_id, secret_ref):
                raise ProviderSettingsError(
                    "无法更新系统凭据库中的 Provider 密钥。", code="provider_secret_unavailable"
                ) from exc
        if retired_reference is not None:
            # The KEY of the retired reference is collected AFTER the
            # metadata commit: the durable retirement is already the
            # committed fact and a failed collection stays an OWNED
            # pending cleanup that the real retry hook collects.  A
            # referenced generation is never deleted.
            self._delete_secret(retired_reference)
            self._record_secret_deletion(retired_reference)
        settings = self._settings_row()
        if settings.get("defaultProviderId") == provider_id:
            self.patch_settings({"defaultProviderId": provider_id, "defaultModel": default_model})
        updated = self.get_provider(provider_id, include_secret=False)
        if updated is None:
            raise ProviderMissingError()
        return updated

    def delete_provider(self, provider_id: str) -> dict[str, Any]:
        # The METADATA commit comes FIRST: the retired generation and the
        # disabled provider are the durable facts, and the key is collected
        # only after them.  The CURRENT reference is selected INSIDE that
        # transaction: a stale selection can never strand the key that the
        # row owns.
        with self._lock:
            # The OWNING write transaction is opened BEFORE the reference
            # is selected: the current reference of the row and its
            # retirement are ONE committed fact.
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM llm_providers WHERE id = ?", (provider_id,)
                ).fetchone()
                reference = str(row["api_key_ref"]) if row is not None else None
                metadata_sha256 = (
                    self._credential_metadata_sha256(
                        provider_id,
                        provider_type=str(row["type"]),
                        base_url=str(row["base_url"]),
                        default_model=str(row["default_model"]),
                        models=_from_json(row["models_json"], []),
                    )
                    if row is not None
                    else ""
                )
                self._conn.execute("UPDATE llm_providers SET enabled = 0, updated_at = ? WHERE id = ?", (utc_now(), provider_id))
                if reference:
                    # The deleted provider loses its own reference: its
                    # owned generation is retired with the complete
                    # protocol and a LEGACY or a STABLE reference receives
                    # the SAME durable retired row, so the existing retry
                    # hook owns its collection.
                    self._retire_reference_in_transaction(
                        reference=reference,
                        provider_id=provider_id,
                        metadata_sha256=metadata_sha256,
                        now=utc_now(),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        if reference:
            try:
                self.secret_store.delete(reference)
            except Exception as exc:
                raise ProviderSettingsError("无法删除系统凭据库中的 Provider 密钥。", code="provider_secret_unavailable") from exc
            with self._lock, self._conn:
                # The key is gone: the generation records the exact cleanup.
                self._conn.execute(
                    "UPDATE llm_credential_generations SET state='deleted',retired_at=?"
                    " WHERE reference=? AND state='retired'",
                    (utc_now(), reference),
                )
        settings = self._settings_row()
        settings_patch: dict[str, Any] = {}
        chat_provider = settings.get("chatProvider")
        if isinstance(chat_provider, dict) and chat_provider.get("llmProviderId") == provider_id:
            settings_patch["chatProvider"] = None
        if settings.get("defaultProviderId") == provider_id:
            providers = self.list_providers()
            if providers:
                settings_patch.update({"defaultProviderId": providers[0]["id"], "defaultModel": providers[0]["defaultModel"]})
            else:
                settings_patch.update({"defaultProviderId": None, "defaultModel": None})
        if settings_patch:
            self.patch_settings(settings_patch)
        return self.get_settings()

    def update_test_status(self, provider_id: str, result: dict[str, Any], *, expected=None) -> dict[str, Any]:
        with self._lock, self._conn:
            if expected is not None:
                current = self.get_provider(provider_id, include_secret=False)
                if not current or any(current.get(k) != expected.get(k) for k in
                                      ("type", "baseUrl", "defaultModel", "updatedAt", "models")):
                    raise ProviderSettingsError("测试期间模型已变化，请重新核对。", code="provider_changed")
                updated = self._conn.execute(
                    "UPDATE llm_providers SET test_status_json = ?, updated_at = ? "
                    "WHERE id = ? AND enabled = 1 AND api_key_ref = ?",
                    (_to_json(result), utc_now(), provider_id, expected.get("_testedGeneration")),
                )
                if not updated.rowcount:
                    raise ProviderSettingsError("测试期间凭据已变化，请重新核对。", code="provider_changed")
            else:
                self._conn.execute(
                    "UPDATE llm_providers SET test_status_json = ?, updated_at = ? WHERE id = ?",
                    (_to_json(result), utc_now(), provider_id),
                )
        provider = self.get_provider(provider_id, include_secret=False)
        if provider is None:
            raise ProviderMissingError()
        return provider

    def clear(self) -> None:
        with self._lock:
            # The OWNING write transaction is opened BEFORE the references
            # are read: the current references of the rows and their
            # retirement are ONE committed fact, so a clear never collects
            # the key of a row that it did not actually remove.
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                owners = [
                    (
                        str(row["id"]),
                        str(row["api_key_ref"]),
                        self._credential_metadata_sha256(
                            str(row["id"]),
                            provider_type=str(row["type"]),
                            base_url=str(row["base_url"]),
                            default_model=str(row["default_model"]),
                            models=_from_json(row["models_json"], []),
                        ),
                    )
                    for row in self._conn.execute(
                        "SELECT id,api_key_ref,type,base_url,default_model,models_json"
                        " FROM llm_providers"
                    ).fetchall()
                ]
                self._conn.execute("DELETE FROM llm_settings")
                self._conn.execute("DELETE FROM llm_providers")
                # Every owned generation of the cleared providers is retired:
                # a cleared provider never keeps a usable credential.
                self._conn.execute(
                    "UPDATE llm_credential_generations SET state='retired',retired_at=?"
                    " WHERE state='published'",
                    (utc_now(),),
                )
                # A LEGACY or a STABLE reference has no generation row of
                # its own: it receives the SAME durable retired row, so
                # the existing retry hook owns its collection.
                for owner_id, reference, digest in owners:
                    self._retire_reference_in_transaction(
                        reference=reference,
                        provider_id=owner_id,
                        metadata_sha256=digest,
                        now=utc_now(),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        references = [reference for _owner_id, reference, _digest in owners]
        for reference in references:
            try:
                self.secret_store.delete(reference)
            except Exception as exc:
                raise ProviderSettingsError("无法清理系统凭据库中的 Provider 密钥。", code="provider_secret_unavailable") from exc
            with self._lock, self._conn:
                # The key is gone: the generation records the exact cleanup.
                self._conn.execute(
                    "UPDATE llm_credential_generations SET state='deleted',retired_at=?"
                    " WHERE reference=? AND state='retired'",
                    (utc_now(), reference),
                )

    def _settings_row(self) -> dict[str, Any]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM llm_settings WHERE id = 'default'").fetchone()
        if row:
            profiles = _from_json(row["profiles_json"], None)
            default_profile = normalize_profile(row["default_profile"])
            settings_migration = self._normalize_settings_migration(_from_json(row["settings_migration_json"], {}))
            if not isinstance(profiles, dict):
                profiles = default_profiles(row["core_provider"], row["default_provider_id"], row["default_model"])
            chat_provider = _from_json(row["chat_provider_json"], None)
            settings = {
                "defaultProviderId": row["default_provider_id"],
                "defaultModel": row["default_model"],
                "coreProvider": row["core_provider"],
                "chatProvider": chat_provider,
                "defaultProfile": default_profile,
                "profiles": profiles,
                "settingsMigration": settings_migration,
                "updatedAt": row["updated_at"],
            }
            if self._needs_v1_10_piagent_migration(settings):
                return self._apply_v1_10_piagent_migration(settings)
            normalized_profiles = self._validate_profiles(profiles, row["default_provider_id"], row["default_model"], row["core_provider"])
            normalized_profiles = self._fill_profile_provider_defaults(normalized_profiles, row["default_provider_id"], row["default_model"])
            canonical_chat_provider = self._chat_provider_from_profiles(normalized_profiles)
            return {
                "defaultProviderId": row["default_provider_id"],
                "defaultModel": row["default_model"],
                "coreProvider": canonical_chat_provider["coreProvider"],
                "chatProvider": canonical_chat_provider,
                "defaultProfile": default_profile,
                "profiles": normalized_profiles,
                "settingsMigration": settings_migration,
                "updatedAt": row["updated_at"],
            }
        profiles = default_profiles()
        chat_provider = self._chat_provider_from_profiles(profiles)
        return {
            "defaultProviderId": None,
            "defaultModel": None,
            "coreProvider": chat_provider["coreProvider"],
            "chatProvider": chat_provider,
            "defaultProfile": "chat",
            "profiles": profiles,
            "settingsMigration": {},
            "updatedAt": utc_now(),
        }

    def _present_provider(self, row: sqlite3.Row, *, is_default: bool) -> dict[str, Any]:
        return {
            "id": row["id"],
            "type": row["type"],
            "name": row["name"],
            "baseUrl": row["base_url"],
            "models": _from_json(row["models_json"], []),
            "defaultModel": row["default_model"],
            "isDefault": is_default,
            "apiKeyMasked": row["api_key_masked"] or mask_api_key(row["api_key"]),
            "secretStorage": row["secret_storage"],
            "testStatus": _from_json(row["test_status_json"], None),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    @staticmethod
    def _secret_ref(provider_id: str) -> str:
        return f"llm:{provider_id}:api-key"

    def _generation_ref(self, provider_id: str) -> str:
        """A RANDOM, EXCLUSIVE generation reference of ONE provider."""

        return f"{self._secret_ref(provider_id)}:gen:{uuid.uuid4().hex}"

    def _generation_references(self, provider_id: str) -> set[str]:
        """The RETAINED identities of the generations of ONE provider.

        The MEMBERSHIP of this set is the deterministic part of the
        lifecycle identity: an id that is inserted and deleted again
        leaves a retained identity behind, so an absent ABA of the same
        id is visible to the next writer.
        """

        with self._lock:
            rows = self._conn.execute(
                "SELECT reference FROM llm_credential_generations WHERE provider_id = ?",
                (provider_id,),
            ).fetchall()
        return {str(row["reference"]) for row in rows}

    def _lifecycle_witness(self, provider_id: str) -> dict[str, Any]:
        """The DERIVED lifecycle identity of ONE provider.

        It is the row itself and the RETAINED history of its generation
        identities.  The comparison of that history is a MEMBERSHIP
        comparison: never the latest reference, never a timestamp, never
        a wall clock and never the presence of a row alone.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT api_key_ref,enabled FROM llm_providers WHERE id = ?", (provider_id,)
            ).fetchone()
        return {
            "row": (
                None
                if row is None
                else {"secretRef": str(row["api_key_ref"]), "enabled": int(row["enabled"])}
            ),
            "history": tuple(sorted(self._generation_references(provider_id))),
        }

    def _retire_reference_in_transaction(
        self,
        *,
        reference: str,
        provider_id: str,
        metadata_sha256: str,
        now: str,
    ) -> None:
        """Retire ONE reference inside the OWNING metadata transaction.

        A LEGACY or a STABLE reference has no generation row of its own:
        it receives the SAME durable retired row, so the existing retry
        hook owns its collection and the audit of the retirement
        survives an interruption of the owner.
        """

        existing = self._conn.execute(
            "SELECT reference FROM llm_credential_generations WHERE reference = ?",
            (reference,),
        ).fetchone()
        if existing is None:
            self._conn.execute(
                "INSERT INTO llm_credential_generations"
                "(reference,provider_id,metadata_sha256,state,trust_state,owner_pid,owner_start,"
                "created_at,retired_at) VALUES (?,?,?,'retired','legacy_unverified',?,?,?,?)",
                (
                    reference, provider_id, metadata_sha256, os.getpid(),
                    process_start_token(os.getpid()), now, now,
                ),
            )
            return
        self._conn.execute(
            "UPDATE llm_credential_generations SET state='retired',retired_at=?"
            " WHERE reference=? AND state IN ('published','allocated')",
            (now, reference),
        )

    @staticmethod
    def _credential_metadata_sha256(
        provider_id: str,
        *,
        provider_type: str,
        base_url: str,
        default_model: str,
        models: list[str],
    ) -> str:
        """The digest of the RECIPIENT DEFINING metadata of ONE provider.

        The SAME function computes the digest that the generation stores
        and the digest that the reader recomputes: a snapshot that does
        not reproduce it is NOT a verified credential.
        """

        return hashlib.sha256(
            json.dumps(
                {
                    "domain": "navia-settings-credential/v1",
                    "providerId": provider_id,
                    "type": provider_type,
                    "baseUrl": base_url,
                    "defaultModel": default_model,
                    "models": sorted({str(model) for model in models}),
                },
                ensure_ascii=False, sort_keys=True, separators=(",", ":"),
            ).encode("utf-8")
        ).hexdigest()

    def _allocate_generation(
        self,
        provider_id: str,
        *,
        provider_type: str,
        base_url: str,
        models: list[str],
        default_model: str,
        trust_state: str = "explicit_save",
    ) -> tuple[str, str, str]:
        """Allocate ONE immutable generation of ONE provider.

        The generation row is committed BEFORE the vault set, so an
        interrupted write leaves a discoverable owned row instead of a
        silent overwrite.
        """

        reference = self._generation_ref(provider_id)
        metadata_sha256 = self._credential_metadata_sha256(
            provider_id,
            provider_type=provider_type,
            base_url=base_url,
            default_model=default_model,
            models=models,
        )
        now = utc_now()
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO llm_credential_generations"
                "(reference,provider_id,metadata_sha256,state,trust_state,owner_pid,owner_start,"
                "created_at,retired_at) VALUES (?,?,?,'allocated',?,?,?,?,NULL)",
                (reference, provider_id, metadata_sha256, trust_state, os.getpid(),
                 process_start_token(os.getpid()), now),
            )
        return reference, metadata_sha256, now

    def _publish_generation(self, reference: str) -> None:
        """Publish ONE allocated generation after its vault set."""

        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE llm_credential_generations SET state='published'"
                " WHERE reference=? AND state='allocated'",
                (reference,),
            )

    def _retire_allocated_generation(self, reference: str) -> None:
        """Retire ONE generation that never became the published one.

        The row is RETIRED, never erased: an ambiguous publication stays
        discoverable for the owner of the credential.
        """

        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE llm_credential_generations SET state='retired',retired_at=?"
                " WHERE reference=? AND state='allocated'",
                (utc_now(), reference),
            )

    def _row_carries_reference(self, provider_id: str, reference: str) -> bool:
        """Whether the owner row already carries ONE reference.

        It is the ONLY way to decide an unknown commit: the owner row is
        the authority of the binding, so a lost commit is reconciled by
        reading it and never by guessing.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT api_key_ref FROM llm_providers WHERE id = ?", (provider_id,)
            ).fetchone()
        return row is not None and str(row["api_key_ref"]) == str(reference)

    def _generation_row(self, reference: str | None) -> sqlite3.Row | None:
        """The owned generation row of ONE reference, when it exists."""

        if not reference:
            return None
        with self._lock:
            return self._conn.execute(
                "SELECT * FROM llm_credential_generations WHERE reference = ?",
                (reference,),
            ).fetchone()

    def provider_credential_state(self, provider_id: str) -> str:
        """The CREDENTIAL STATE of ONE provider.

        The three facts are DISTINCT: a 'legacy' row keeps the behaviour
        of its own purpose, a 'drift' is a refusal that never falls back
        and only a 'verified' row may become an outbound grant.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)
            ).fetchone()
            if row is None:
                return "missing"
            locator = str(row["api_key_ref"] or "")
            if ":gen:" not in locator:
                return "legacy"
            generation = self._conn.execute(
                "SELECT * FROM llm_credential_generations WHERE reference = ?",
                (locator,),
            ).fetchone()
        if generation is None:
            return "drift"
        if str(generation["state"]) != "published":
            return "drift"
        if str(generation["trust_state"]) != "explicit_save":
            return "drift"
        if str(generation["provider_id"]) != str(row["id"]):
            return "drift"
        if str(generation["metadata_sha256"]) != self._credential_metadata_sha256(
            str(row["id"]),
            provider_type=str(row["type"]),
            base_url=str(row["base_url"]),
            default_model=str(row["default_model"]),
            models=_from_json(row["models_json"], []),
        ):
            return "drift"
        return "verified"

    def _verify_vault_readback(self, reference: str, secret: str) -> None:
        """Prove that the credential store holds the key that was written.

        The proof happens BEFORE the owner row points at the reference: a
        row that points at a key the store does not hold is a broken
        binding, never a published credential.
        """

        try:
            stored = self.secret_store.get(reference)
        except Exception as exc:  # noqa: BLE001 - one unreadable key is one refusal
            raise ProviderSettingsError(
                "无法校验系统凭据库中的 Provider 密钥。", code="provider_secret_unavailable"
            ) from exc
        if not stored or stored != secret:
            raise ProviderSettingsError(
                "系统凭据库中的 Provider 密钥校验失败。", code="provider_secret_unavailable"
            )

    def _record_secret_deletion(self, reference: str) -> None:
        """Record the ACTUAL deletion of ONE owned secret.

        The generation row keeps the exact cleanup fact: a collected key is
        'deleted' and a pending one stays 'retired' and discoverable.
        """

        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE llm_credential_generations SET state='deleted',retired_at=?"
                " WHERE reference=? AND state='retired'",
                (utc_now(), reference),
            )

    def retry_pending_credential_cleanup(self) -> list[dict[str, Any]]:
        """Retry the OWNED credential cleanups that are still pending.

        A generation that is retired but whose key was not collected yet
        is an owned cleanup: it is retried at the existing startup point
        and it never enumerates the credential store.
        """

        pending: list[dict[str, Any]] = []
        with self._lock:
            rows = self._conn.execute(
                "SELECT reference FROM llm_credential_generations WHERE state='retired'"
            ).fetchall()
        for row in rows:
            reference = str(row["reference"])
            with self._lock:
                referenced = self._conn.execute(
                    "SELECT 1 FROM llm_providers WHERE api_key_ref = ? AND enabled = 1",
                    (reference,),
                ).fetchone()
            if referenced is not None:
                # A LIVE row still owns the reference: the key stays.  A
                # DISABLED row owns it no more: the credential of a
                # deleted provider is collected by this retry.
                continue
            try:
                self.secret_store.delete(reference)
            except Exception:  # noqa: BLE001 - the retired row stays the evidence
                continue
            self._record_secret_deletion(reference)
            pending.append({"reference": reference, "deleted": True})
        return pending

    def _delete_secret(self, reference: str) -> None:
        """Delete ONE owned secret of a generation that LOST its publication."""

        try:
            self.secret_store.delete(reference)
        except Exception as exc:  # noqa: BLE001 - the retired row stays discoverable
            raise ProviderSettingsError(
                "无法回收旧的 Provider 密钥。", code="provider_secret_unavailable"
            ) from exc

    def _reconcile_failed_publication(self, provider_id: str, reference: str) -> bool:
        """Reconcile ONE publication whose commit outcome is unknown.

        The owner row is the authority of the binding: when it already
        carries the reference, the commit landed and the generation is
        published.  Otherwise the generation LOST the publication: it is
        retired and its own key is collected, and the WINNER is never
        touched.
        """

        if self._row_carries_reference(provider_id, reference):
            self._publish_generation(reference)
            return True
        self._retire_allocated_generation(reference)
        try:
            self.secret_store.delete(reference)
        except Exception:  # noqa: BLE001 - the retired row stays the evidence
            pass
        else:
            # The key is gone: the LOSER records the exact cleanup and its
            # retained row stays the audit of the aborted publication.
            self._record_secret_deletion(reference)
        return False

    def _retire_generation(self, reference: str) -> bool:
        """Retire ONE generation when no live row references it."""

        with self._lock:
            still_referenced = self._conn.execute(
                "SELECT 1 FROM llm_providers WHERE api_key_ref = ?", (reference,)
            ).fetchone()
            if still_referenced is not None:
                return False
            self._conn.execute(
                "UPDATE llm_credential_generations SET state='retired',retired_at=? WHERE reference=?",
                (utc_now(), reference),
            )
        return True

    def _migrate_plaintext_provider_secrets(self) -> None:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, api_key FROM llm_providers WHERE api_key <> ''"
            ).fetchall()
        for row in rows:
            provider_id = str(row["id"])
            secret = str(row["api_key"])
            with self._lock:
                owned = self._conn.execute(
                    "SELECT * FROM llm_providers WHERE id = ?", (provider_id,)
                ).fetchone()
            secret_ref, _metadata_sha256, _created_at = self._allocate_generation(
                provider_id,
                provider_type=str(owned["type"]) if owned is not None else "",
                base_url=str(owned["base_url"]) if owned is not None else "",
                models=_from_json(owned["models_json"], []) if owned is not None else [],
                default_model=str(owned["default_model"]) if owned is not None else "",
                # A migrated plaintext secret keeps the LEGACY purpose: it
                # is never certified as an explicit save.
                trust_state="legacy_unverified",
            )
            try:
                self.secret_store.set(secret_ref, secret)
                self._verify_vault_readback(secret_ref, secret)
                with self._lock, self._conn:
                    migrated = self._conn.execute(
                        """
                        UPDATE llm_providers
                        SET api_key = '', secret_storage = ?, api_key_ref = ?, api_key_masked = ?
                        WHERE id = ? AND api_key = ? AND api_key_ref IS ?
                        """,
                        (
                            self.secret_store.storage_kind, secret_ref, mask_api_key(secret),
                            provider_id, secret, str(owned["api_key_ref"]) if owned is not None else None,
                        ),
                    )
                    if migrated.rowcount != 1:
                        # The provider row moved while the plaintext secret
                        # was migrated: the migration refuses instead of
                        # publishing over another writer's row.
                        raise ProviderSettingsError(
                            "The provider changed during the secret migration.",
                            code="provider_conflict",
                        )
                    self._conn.execute(
                        "UPDATE llm_credential_generations SET state='published'"
                        " WHERE reference=? AND state='allocated'",
                        (secret_ref,),
                    )
            except ProviderSettingsError:
                if not self._reconcile_failed_publication(provider_id, secret_ref):
                    raise
            except Exception as exc:
                if not self._reconcile_failed_publication(provider_id, secret_ref):
                    raise ProviderSettingsError(
                        "检测到历史明文 Provider 密钥，但系统凭据库迁移失败。",
                        code="provider_secret_migration_failed",
                    ) from exc

    def _read_models(self, value: Any) -> list[str]:
        if isinstance(value, list):
            models = [str(model).strip() for model in value if str(model).strip()]
        else:
            models = configured_deepseek_models()
        if not models:
            raise ProviderSettingsError("Provider models must not be empty.", code="model_invalid")
        return list(dict.fromkeys(models))

    def _validate_core_provider(self, value: Any) -> str | None:
        if value is None or value == "":
            return None
        provider = str(value)
        if provider not in ALLOWED_CORE_PROVIDERS:
            raise ProviderSettingsError("Unsupported coreProvider.", code="core_provider_missing")
        return provider

    def _validate_chat_provider(self, value: Any) -> dict[str, Any] | None:
        if value is None:
            return None
        if not isinstance(value, dict):
            raise ProviderSettingsError("chatProvider must be an object or null.", code="settings_invalid")
        core_provider = self._validate_core_provider(value.get("coreProvider"))
        if core_provider is None:
            raise ProviderSettingsError("chatProvider.coreProvider is required.", code="core_provider_missing")
        result: dict[str, Any] = {"coreProvider": core_provider}
        if isinstance(value.get("llmProviderId"), str):
            result["llmProviderId"] = value["llmProviderId"]
        if isinstance(value.get("model"), str):
            result["model"] = value["model"]
        return result

    def _validate_profiles(self, value: Any, default_provider_id: str | None, default_model: str | None, core_provider: str | None) -> dict[str, Any]:
        if not isinstance(value, dict):
            return default_profiles(core_provider, default_provider_id, default_model)
        defaults = default_profiles(core_provider, default_provider_id, default_model)
        result: dict[str, Any] = {}
        for profile_name in ("chat", "agent"):
            raw = value.get(profile_name)
            if not isinstance(raw, dict):
                result[profile_name] = defaults[profile_name]
                continue
            tool_policy = raw.get("toolPolicy") if isinstance(raw.get("toolPolicy"), dict) else {"mode": "disabled", "allowedTools": []}
            mode = tool_policy.get("mode") if tool_policy.get("mode") in {"disabled", "approval_allowlist"} else "disabled"
            allowed_tools = tool_policy.get("allowedTools") if isinstance(tool_policy.get("allowedTools"), list) else []
            result[profile_name] = {
                "profile": profile_name,
                "coreProvider": self._validate_core_provider(raw.get("coreProvider")) or defaults[profile_name]["coreProvider"],
                "llmProviderId": raw.get("llmProviderId") if isinstance(raw.get("llmProviderId"), str) else defaults[profile_name].get("llmProviderId"),
                "model": raw.get("model") if isinstance(raw.get("model"), str) else defaults[profile_name].get("model"),
                "toolPolicy": {"mode": mode, "allowedTools": [str(tool) for tool in allowed_tools]},
                "enabled": bool(raw.get("enabled", defaults[profile_name]["enabled"])),
            }
        return result

    def _profiles_with_chat_provider(self, profiles: dict[str, Any], chat_provider: dict[str, Any] | None, *, clear_model: bool = False) -> dict[str, Any]:
        result = dict(profiles)
        chat_profile = dict(result.get("chat") if isinstance(result.get("chat"), dict) else default_profiles()["chat"])
        if chat_provider is None:
            if clear_model:
                chat_profile.pop("llmProviderId", None)
                chat_profile.pop("model", None)
            result["chat"] = chat_profile
            return result
        chat_profile["coreProvider"] = chat_provider["coreProvider"]
        if "llmProviderId" in chat_provider:
            chat_profile["llmProviderId"] = chat_provider["llmProviderId"]
        if "model" in chat_provider:
            chat_profile["model"] = chat_provider["model"]
        result["chat"] = chat_profile
        return result

    def _fill_profile_provider_defaults(self, profiles: dict[str, Any], default_provider_id: str | None, default_model: str | None) -> dict[str, Any]:
        result: dict[str, Any] = {}
        for profile_name, raw in profiles.items():
            profile = dict(raw) if isinstance(raw, dict) else {}
            if not isinstance(profile.get("llmProviderId"), str) and isinstance(default_provider_id, str):
                profile["llmProviderId"] = default_provider_id
            if not isinstance(profile.get("model"), str) and isinstance(default_model, str):
                profile["model"] = default_model
            result[profile_name] = profile
        return result

    def _chat_provider_from_profiles(self, profiles: dict[str, Any]) -> dict[str, Any]:
        chat_profile = profiles.get("chat") if isinstance(profiles.get("chat"), dict) else default_profiles()["chat"]
        provider = {
            "coreProvider": self._validate_core_provider(chat_profile.get("coreProvider")) or "piagent",
        }
        if isinstance(chat_profile.get("llmProviderId"), str):
            provider["llmProviderId"] = chat_profile["llmProviderId"]
        if isinstance(chat_profile.get("model"), str):
            provider["model"] = chat_profile["model"]
        return provider

    def _normalize_settings_migration(self, value: Any) -> dict[str, Any]:
        if not isinstance(value, dict):
            return {}
        result: dict[str, Any] = {}
        if value.get(V1_10_PIAGENT_DEFAULT_MARKER) is True:
            result[V1_10_PIAGENT_DEFAULT_MARKER] = True
        if value.get(V1_10_MANUAL_CORE_PROVIDER_MARKER) is True:
            result[V1_10_MANUAL_CORE_PROVIDER_MARKER] = True
        return result

    def _settings_migration_for_save(self, current: dict[str, Any], body: dict[str, Any]) -> dict[str, Any]:
        existing = self._normalize_settings_migration(current.get("settingsMigration"))
        if V1_10_PIAGENT_DEFAULT_MARKER in existing:
            return existing
        # A user-initiated settings write from a V1.10 runtime is migration-aware,
        # but it is not the legacy auto-migration success marker.
        return {V1_10_MANUAL_CORE_PROVIDER_MARKER: True}

    def _needs_v1_10_piagent_migration(self, settings: dict[str, Any]) -> bool:
        migration = self._normalize_settings_migration(settings.get("settingsMigration"))
        if migration.get(V1_10_PIAGENT_DEFAULT_MARKER) is True:
            return False
        if migration.get(V1_10_MANUAL_CORE_PROVIDER_MARKER) is True:
            return False
        profiles = settings.get("profiles") if isinstance(settings.get("profiles"), dict) else {}
        chat_profile = profiles.get("chat") if isinstance(profiles.get("chat"), dict) else {}
        chat_provider = settings.get("chatProvider") if isinstance(settings.get("chatProvider"), dict) else {}
        return (
            settings.get("coreProvider") == "llm_direct"
            or chat_profile.get("coreProvider") == "llm_direct"
            or chat_provider.get("coreProvider") == "llm_direct"
        )

    def _apply_v1_10_piagent_migration(self, settings: dict[str, Any]) -> dict[str, Any]:
        profiles = self._validate_profiles(settings.get("profiles"), settings.get("defaultProviderId"), settings.get("defaultModel"), "piagent")
        chat_profile = dict(profiles.get("chat") if isinstance(profiles.get("chat"), dict) else default_profiles()["chat"])
        chat_profile["coreProvider"] = "piagent"
        profiles["chat"] = chat_profile
        profiles = self._fill_profile_provider_defaults(profiles, settings.get("defaultProviderId"), settings.get("defaultModel"))
        chat_provider = self._chat_provider_from_profiles(profiles)
        settings_migration = {V1_10_PIAGENT_DEFAULT_MARKER: True}
        updated_at = utc_now()
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO llm_settings(
                    id, default_provider_id, default_model, core_provider, chat_provider_json,
                    default_profile, profiles_json, settings_migration_json, updated_at
                )
                VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    settings.get("defaultProviderId"),
                    settings.get("defaultModel"),
                    chat_provider["coreProvider"],
                    _to_json(chat_provider),
                    settings.get("defaultProfile") or "chat",
                    _to_json(profiles),
                    _to_json(settings_migration),
                    updated_at,
                ),
            )
        return {
            "defaultProviderId": settings.get("defaultProviderId"),
            "defaultModel": settings.get("defaultModel"),
            "coreProvider": chat_provider["coreProvider"],
            "chatProvider": chat_provider,
            "defaultProfile": settings.get("defaultProfile") or "chat",
            "profiles": profiles,
            "settingsMigration": settings_migration,
            "updatedAt": updated_at,
        }
    def is_legacy_minimax_chat(self, provider_id: str) -> bool:
        """Identify a non-recipient chat row, without resolving any credential."""
        with self._lock:
            return self._conn.execute(
                """SELECT 1 FROM llm_providers WHERE id = ? AND enabled = 1
                   AND type = 'minimax' AND instr(coalesce(api_key_ref, ''), ':gen:') = 0""",
                (provider_id,),
            ).fetchone() is not None

    def provider_metadata(self, provider_id: str) -> dict[str, Any] | None:
        """The METADATA ONLY read of ONE LLM provider.

        It never touches the credential store: the native vault is not read
        for a metadata question.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)
            ).fetchone()
        if row is None:
            return None
        settings = self._settings_row()
        return self._present_provider(
            row, is_default=row["id"] == settings.get("defaultProviderId")
        )

    def verified_configuration(self, provider_id: str) -> dict[str, Any] | None:
        """The METADATA ONLY CONFIGURATION of a VERIFIED credential.

        It never touches the credential store: the state of the owned
        generation and the digest of the RECIPIENT DEFINING metadata are
        the facts.  A legacy locator, an unpublished generation or a
        drifted row is NOT verified and it never becomes a grant.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)
            ).fetchone()
            if row is None:
                return None
            locator = str(row["api_key_ref"] or "")
            if ":gen:" not in locator:
                return None
            generation = self._conn.execute(
                "SELECT * FROM llm_credential_generations WHERE reference = ?",
                (locator,),
            ).fetchone()
        if generation is None:
            return None
        if str(generation["state"]) != "published":
            return None
        if str(generation["trust_state"]) != "explicit_save":
            return None
        if str(generation["provider_id"]) != str(row["id"]):
            return None
        if str(generation["metadata_sha256"]) != self._credential_metadata_sha256(
            str(row["id"]),
            provider_type=str(row["type"]),
            base_url=str(row["base_url"]),
            default_model=str(row["default_model"]),
            models=_from_json(row["models_json"], []),
        ):
            return None
        return self._metadata_of(row)

    def provider_credential_snapshot(self, provider_id: str) -> dict[str, Any] | None:
        """The COHERENT credential snapshot of ONE LLM provider.

        The metadata and the secret come from the SAME owned row and the
        secret is resolved from its OWN locator, never by re-looking-up the
        public identifier.  A legacy row whose locator is the stable
        identifier is UNVERIFIED for the concept graph: it never becomes an
        outbound grant.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM llm_providers WHERE id = ? AND enabled = 1", (provider_id,)
            ).fetchone()
            if row is None:
                return None
            locator = str(row["api_key_ref"] or "")
            if ":gen:" not in locator:
                # A legacy or an unverified locator: the credential is never
                # resolved for the concept graph.
                return None
            generation = self._conn.execute(
                "SELECT * FROM llm_credential_generations WHERE reference = ?",
                (locator,),
            ).fetchone()
        if generation is None:
            return None
        if str(generation["state"]) != "published":
            # Only a PUBLISHED generation is a verified credential.
            return None
        if str(generation["trust_state"]) != "explicit_save":
            return None
        if str(generation["provider_id"]) != str(row["id"]):
            return None
        # The RECIPIENT DEFINING metadata of the row is recomputed and
        # compared with the digest that the generation carries: a drifted
        # row is NOT a verified credential and it never becomes a grant.
        if str(generation["metadata_sha256"]) != self._credential_metadata_sha256(
            str(row["id"]),
            provider_type=str(row["type"]),
            base_url=str(row["base_url"]),
            default_model=str(row["default_model"]),
            models=_from_json(row["models_json"], []),
        ):
            return None
        try:
            secret = self.secret_store.get(locator)
        except Exception as exc:
            raise ProviderSettingsError(
                "系统凭据库不可用。", code="provider_secret_unavailable"
            ) from exc
        if not secret:
            return None
        # The metadata comes from the SAME row as the key.
        snapshot = self._metadata_of(row)
        snapshot["apiKey"] = secret
        snapshot["credentialLocator"] = locator
        snapshot["credentialTrustState"] = "explicit_save"
        return snapshot

    def _metadata_of(self, row: sqlite3.Row) -> dict[str, Any]:
        """The METADATA of ONE owned provider row, including its MODEL."""

        settings = self._settings_row()
        return {
            "id": row["id"],
            "type": row["type"],
            "name": row["name"],
            "baseUrl": row["base_url"],
            "models": _from_json(row["models_json"], []),
            "defaultModel": row["default_model"],
            "isDefault": row["id"] == settings.get("defaultProviderId"),
            "apiKeyMasked": row["api_key_masked"] or mask_api_key(row["api_key"]),
            "secretStorage": row["secret_storage"],
            "testStatus": _from_json(row["test_status_json"], None),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }
