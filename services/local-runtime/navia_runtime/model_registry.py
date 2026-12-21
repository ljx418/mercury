"""Account-scoped, read-only model discovery. No generation or selection here."""
from datetime import datetime, timezone
import json
from threading import Lock
from time import monotonic

import httpx

from .model_discovery import normalize_models, valid_model_id

MINIMAX_MULTIMODAL = ("MiniMax-M4", "MiniMax-M4-Highspeed", "MiniMax-M3.1-Flash")
MINIMAX_LEGACY = ("MiniMax-M3", "MiniMax-M3.1-Flash-Preview")
MINIMAX_CHAT = (*MINIMAX_LEGACY, *MINIMAX_MULTIMODAL)
DEEPSEEK_CHAT = ("deepseek-flash", "deepseek-v4-pro", "deepseek-v4-flash", "deepseek-chat", "deepseek-reasoner")
CHAT_CATALOGS = {
    ("minimax", "https://api.minimaxi.com/v1"): ("MiniMax-M3", *MINIMAX_MULTIMODAL),
    ("minimax", "https://api.minimax.io/v1"): MINIMAX_CHAT,
    ("deepseek", "https://api.deepseek.com"): DEEPSEEK_CHAT,
}


def chat_choices(provider):
    # Saved metadata is also used for credential verification. Never rewrite it.
    known = CHAT_CATALOGS.get((provider["type"], provider["baseUrl"]), ())
    return list(dict.fromkeys([*known, *provider["models"]]))


# URL comes from the local adapter, never from the catalog or the submitted form.
DISCOVERY = {"https://api.deepseek.com": "https://api.deepseek.com/models",
             "https://api.openai.com/v1": "https://api.openai.com/v1/models"}


def minimax_options(model, limit, temperature=0.1):
    if model in MINIMAX_LEGACY:
        return {"thinking": {"type": "disabled"}, "temperature": temperature,
                "max_completion_tokens": limit}
    if model in MINIMAX_MULTIMODAL:
        # M4 cannot disable thinking; leave sampling to the provider.
        return {"max_completion_tokens": limit}
    raise ValueError("unknown MiniMax vision wire format")


def fetch_models(endpoint, key):
    with httpx.Client(timeout=6, follow_redirects=False) as client:
        with client.stream("GET", endpoint, headers={"Authorization": f"Bearer {key}"}) as response:
            response.raise_for_status()
            data = bytearray()
            for block in response.iter_bytes(chunk_size=16384):
                data.extend(block)
                if len(data) > 1_048_576:
                    raise ValueError("catalog size")
    payload = json.loads(data)
    if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
        raise ValueError("catalog format")
    rows = normalize_models(payload)
    if not rows:
        raise ValueError("no models")
    return rows


class ModelRegistry:
    def __init__(self, fetch=fetch_models):
        self._fetch = fetch
        self._cache = {}
        self._lock = Lock()
        self._inflight = set()

    def read(self, source, base, defaults, config, credentials, refresh):
        configured = config and config.get("baseUrl") == base
        if not configured:
            config = {}
        key = (source, base, config.get("id"), config.get("updatedAt"))
        endpoint = DISCOVERY.get(base)
        status = "unsupported" if not endpoint else "unconfigured" if not configured else "builtin"
        # Network only on deliberate refresh. Coalesce repeated clicks for 30s.
        with self._lock:
            entry = self._cache.get(key)
            if entry:
                status = "cache" if monotonic() - entry[0] < 86400 else "stale"
            start = (refresh and configured and endpoint and key not in self._inflight
                     and (not entry or monotonic() - entry[0] >= 30))
            if start:
                self._inflight.add(key)
        failure = None
        if start:
            try:
                private = credentials()
                if (not private or private.get("baseUrl") != base or not private.get("apiKey")
                        or private.get("id") != config.get("id")
                        or private.get("updatedAt") != config.get("updatedAt")):
                    raise RuntimeError("credential changed")
                rows = self._fetch(endpoint, private["apiKey"])
                entry = (monotonic(), datetime.now(timezone.utc).isoformat(), rows)
                with self._lock:
                    self._cache[key] = entry
                    if len(self._cache) > 32:
                        self._cache.pop(next(iter(self._cache)))
                status = "live"
            except (httpx.HTTPError, ValueError, KeyError, OSError, RuntimeError) as exc:
                if isinstance(exc, httpx.HTTPStatusError):
                    failure = {401: "供应商拒绝了当前凭据", 403: "账号无目录权限",
                               429: "目录查询受限，请稍后再试"}.get(
                        exc.response.status_code, f"目录服务返回 HTTP {exc.response.status_code}")
                elif isinstance(exc, (httpx.HTTPError, OSError)):
                    failure = "无法连接供应商目录"
                elif isinstance(exc, (RuntimeError, KeyError)):
                    failure = "请检查本机凭据是否有效"
                else:
                    failure = "目录格式不兼容"
                status = "stale" if entry else "failed"
            finally:
                with self._lock:
                    self._inflight.discard(key)
        current = config.get("model") or config.get("defaultModel")
        known = {r["modelId"]: r for r in entry[2]} if entry else {}
        saved = config.get("models")
        extras = [m for m in saved if valid_model_id(m)] if isinstance(saved, list) else []
        ids = dict.fromkeys([*known, *defaults, *extras, current])
        models = []
        for mid in ids:
            if not valid_model_id(mid):
                continue
            meta = {"id": mid}
            if mid in MINIMAX_CHAT and base in ("https://api.minimax.io/v1", "https://api.minimaxi.com/v1"):
                meta.update(inputModalities=["text", "image"], vision=True)
                if mid in MINIMAX_MULTIMODAL:
                    meta.update(contextWindow=1_000_000, reasoning=True, streaming=True, toolCalling=True)
            if base == "https://api.deepseek.com" and mid in ("deepseek-flash", "deepseek-v4-flash", "deepseek-v4-pro"):
                meta.update(vision=mid != "deepseek-v4-pro", reasoning=True, toolCalling=True)
            row = normalize_models({"data": [meta]})[0]
            row.update({k: v for k, v in known.get(mid, {}).items() if v is not None})
            if row["inputModalities"]:
                row["vision"] = "image" in row["inputModalities"]
            verified = current == mid and (config.get("testStatus") or {}).get("status") == "ok"
            row.update(providerId=source, displayName=row["displayName"] or mid,
                       endpointRegion="cn" if base == "https://api.minimaxi.com/v1" else "default",
                       protocol="responses" if base == "https://api.openai.com/v1" else "chat_completions",
                       availability=("listed" if mid in known else "not_listed") if entry and status != "stale" else "unknown",
                       verificationStatus="verified" if verified else "unverified",
                       discoverySource=("live" if status == "live" else "cache") if mid in known else
                       "builtin" if mid in defaults else "custom",
                       lastUpdatedAt=entry[1] if mid in known else None)
            models.append(row)
        return {"models": models, "status": status, "failure": failure}
