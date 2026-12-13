"""One-shot, content-free diagnostic using the production synthesis adapter.

This module owns request and response bounds, not process admission. Importing it
does not resolve credentials, create a client, or dispatch anything.
"""

from __future__ import annotations

import json
import ctypes
import os
import pwd
import re
import select
import signal
import stat
import sys
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
from hmac import compare_digest
from pathlib import Path
from typing import Callable

import httpx

MAX_RESPONSE_BYTES = 64 * 1024
_PROBE_INPUT = {"connectionDiagnostic": True}
_PROBE_OUTPUT = {"probe": "ok"}
_PROBE_SYSTEM = 'Return only this JSON object: {"probe":"ok"}.'
_GATE = "bounded_synthesis_neutral_diagnostic"
_DIAGNOSTIC_RE = re.compile(r"hpreview-synthesis-neutral-\d{8}T\d{6}Z")
_RECIPIENT = "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc"
_PACKET = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
_BUDGET = dict.fromkeys(("runtimeMaximum", "browserMaximum", "cookieReadsMaximum", "userMediaTasksMaximum",
    "graphRequestsMaximum", "publicMetadataRequestsMaximum", "retryBudget", "reserveBudget"), 0) | {"providerRequestsMaximum": 1}
_SOURCE_PINS = frozenset((
    "apps/chrome-extension/e2e/lib/v3WpBVisibleSession/visionProvider.mjs",
    "scripts/stage_b_b5_3/lib/candidate_dependencies.mjs",
    "scripts/stage_b_b5_3/lib/owned_session.mjs",
    "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
    "scripts/stage_b_b5_3/lib/preview_standing_window.mjs",
    "scripts/stage_b_b5_3/lib/strict_json.mjs",
    "scripts/stage_b_b5_3/provider_synthesis_neutral_diagnostic.mjs",
    "scripts/verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py",
    "services/local-runtime/navia_runtime/app.py",
    "services/local-runtime/navia_runtime/provider_settings.py",
    "services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py",
    "services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py",
    "services/local-runtime/navia_runtime/modules/media_companion/vision/provider_settings.py",
    "services/local-runtime/scripts/v3_grounded_synthesis_neutral_child.py",
))


class _Refused(Exception):
    pass


def _unique_keys(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


class _OneBoundedSend:
    def __init__(self, client: httpx.Client, endpoint: httpx.URL, before_send: Callable[[], None]) -> None:
        self.client = client
        self.endpoint = endpoint
        self.before_send = before_send
        self.request_count = 0
        self.status: int | None = None
        self.business_ok = False
        self.failure = "no_request"

    def post(self, url: str, *, headers: dict[str, str], content: bytes) -> httpx.Response:
        if self.request_count or httpx.URL(url) != self.endpoint:
            self.failure = "send_boundary_refused"
            raise _Refused
        try:
            self.before_send()
        except Exception:
            self.failure = "send_boundary_refused"
            raise _Refused from None
        self.request_count += 1
        try:
            return self._post(headers, content)
        except httpx.TimeoutException:
            self.failure = "timeout"
            raise

    def _post(self, headers: dict[str, str], content: bytes) -> httpx.Response:
        with self.client.stream(
            "POST", self.endpoint, headers={**headers, "Accept-Encoding": "identity"}, content=content,
            follow_redirects=False,
        ) as response:
            self.status = response.status_code
            if self.status != 200:
                self.failure = "upstream_http_refusal"
                return httpx.Response(self.status, request=response.request)
            if response.headers.get("content-encoding", "identity").lower() != "identity":
                self.failure = "response_encoding_refused"
                raise _Refused
            body = bytearray()
            for chunk in response.iter_raw(chunk_size=4096):
                if len(body) + len(chunk) > MAX_RESPONSE_BYTES:
                    self.failure = "response_too_large"
                    raise _Refused
                body.extend(chunk)
            try:
                envelope = json.loads(body, object_pairs_hook=_unique_keys)
            except (ValueError, RecursionError):
                self.failure = "response_invalid"
                raise _Refused from None
            if not isinstance(envelope, dict):
                self.failure = "response_invalid"
                raise _Refused
            if "base_resp" in envelope:
                business = envelope["base_resp"]
                code = business.get("status_code") if isinstance(business, dict) else None
                if type(code) is not int or code != 0:
                    self.failure = "business_refused"
                    raise _Refused
            if envelope.get("error") is not None:
                self.failure = "business_refused"
                raise _Refused
            try:
                choices = envelope["choices"]
                if not isinstance(choices, list) or len(choices) != 1:
                    raise ValueError("invalid choices")
                choice = choices[0]
                message = choice["message"]
                finishes = [value for value in (choice.get("finish_reason"), message.get("finish_reason"))
                            if value is not None]
                if not finishes or any(value != "stop" for value in finishes) or message.get("refusal") not in (None, ""):
                    raise ValueError("neutral reply did not finish normally")
                text = message["content"]
                if not isinstance(text, str) or json.loads(text, object_pairs_hook=_unique_keys) != _PROBE_OUTPUT:
                    raise ValueError("invalid neutral reply")
            except (AttributeError, KeyError, TypeError, ValueError, RecursionError):
                self.failure = "response_invalid"
                raise _Refused from None
            self.business_ok = True
            return httpx.Response(self.status, content=bytes(body), request=response.request)


def probe_synthesis_adapter(
    adapter: MiniMaxGroundedSynthesisProvider, expected_recipient_sha256: str,
    *, client_factory: Callable[[], httpx.Client], before_send: Callable[[], None] = lambda: None,
) -> dict:
    """Return closed facts only. The caller must own and admit the process."""
    from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
    from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    facts = {"requestCount": 0, "upstreamHttpStatus": None, "recipientMatched": False,
             "neutralResponseValid": False, "failureClass": "recipient_mismatch"}
    if type(adapter) is not MiniMaxGroundedSynthesisProvider or not isinstance(expected_recipient_sha256, str):
        return facts
    try:
        snapshot = recipient_snapshot(adapter)
        endpoint = httpx.URL(str(adapter.provider["baseUrl"]).rstrip("/") + "/chat/completions")
        if not compare_digest(snapshot["providerConfigSha256"], expected_recipient_sha256):
            return facts
        if endpoint.scheme != "https" or not endpoint.host or endpoint.userinfo or endpoint.query or endpoint.fragment:
            return facts
    except (ValueError, TypeError, KeyError, httpx.InvalidURL):
        return facts
    facts["recipientMatched"] = True
    facts["failureClass"] = "transport_error"
    sender = None
    try:
        with client_factory() as client:
            sender = _OneBoundedSend(client, endpoint, before_send)

            @contextmanager
            def boundary():
                yield sender

            # Keep the resolved adapter's configuration and normal single-send
            # serializer/parser; do not enter its retrying or task-level method.
            owner = MiniMaxGroundedSynthesisProvider(adapter.provider, client_factory=boundary)
            reply = owner._complete_once(_PROBE_INPUT, system_prompt=_PROBE_SYSTEM, temperature=0)
        if sender.status == 200 and sender.business_ok and reply == _PROBE_OUTPUT and sender.request_count == 1:
            facts["neutralResponseValid"] = True
            facts["failureClass"] = "none"
        else:
            facts["failureClass"] = "response_invalid"
    except httpx.TimeoutException:
        facts["failureClass"] = "timeout"
    except (_Refused, MediaTaskStoreError):
        if sender is not None and sender.failure != "no_request":
            facts["failureClass"] = sender.failure
        elif sender is not None and sender.status == 200:
            facts["failureClass"] = "response_invalid"
    except httpx.HTTPError:
        facts["failureClass"] = "transport_error"
    if sender is not None:
        facts["requestCount"] = sender.request_count
        facts["upstreamHttpStatus"] = sender.status
    return facts


def _fixed_file(path: Path, max_bytes: int) -> bytes:
    if path.resolve(strict=True) != path:
        raise _Refused
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as handle:
        if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
            raise _Refused
        value = handle.read(max_bytes + 1)
        if len(value) > max_bytes:
            raise _Refused
        return value


def _owned_directory(path: Path) -> dict:
    if path.resolve(strict=True) != path:
        raise _Refused
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) != 0o700:
        raise _Refused
    return {"dev": info.st_dev, "ino": info.st_ino, "uid": info.st_uid}


def _pinned_store(path: Path, expected: dict) -> int:
    descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    info = os.fstat(descriptor)
    if {"dev": info.st_dev, "ino": info.st_ino, "uid": info.st_uid} != expected:
        os.close(descriptor)
        raise _Refused
    return descriptor


def _read_store_marker(directory: int, name: str) -> bytes:
    with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory), "rb") as handle:
        info = os.fstat(handle.fileno())
        value = handle.read(2049) if stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and info.st_nlink == 1 else b""
        if not value or len(value) > 2048:
            raise _Refused
        return value


def _custodian_matches(pid, token, parent: int) -> bool:
    if type(pid) is not int or pid <= 1 or not isinstance(token, str) or not token.isdecimal():
        return False
    try:
        stat_text = (Path("/proc") / str(pid) / "stat").read_text()
        fields = stat_text[stat_text.rfind(")") + 2:].split()
        return (fields[0] != "Z" and int(fields[1]) == parent and int(fields[2]) == pid
                and int(fields[3]) == pid and fields[19] == token)
    except (OSError, IndexError, ValueError):
        return False


def _admit_child(root: Path, plan_relative: str, plan_sha: str, owned: Path, claim_store: Path,
                 *, before_wire: bool = False) -> tuple[dict, float]:
    control_path = root / "docs/active/project/design/v3-execution-control.json"
    control_bytes = _fixed_file(control_path, 4 * 1024 * 1024)
    control = json.loads(control_bytes, object_pairs_hook=_unique_keys)
    gate, active = control["nextClaudeCodeGate"], control["activeDiagnosticAuthorization"]
    standing = control["standingDiagnosticRetryAuthorization"]
    attempt = gate.get("standingRunStartsUsed")
    windows = {
        7: ("route_a_standing_window_20261206", "2026-12-06T12:20:12Z", "2026-12-07T00:20:12Z"),
        8: ("route_a_renewed_window_20261207", "2026-12-07T04:12:00Z", "2026-12-07T16:12:00Z"),
    }
    if (gate.get("status") != _GATE or gate.get("kind") != _GATE or gate.get("owner") != "Codex"
            or control["coordinate"].get("state") != _GATE or control["coordinate"].get("stage") != "Stage C"
            or active.get("status") != "authorized_unconsumed" or active.get("consumed") is not False
            or control["currentAuthorization"].get("consumed") is not True
            or control["currentAuthorization"].get("runId") != "gc-b6b-20261206T165407Z"
            or gate.get("diagnosticBudget") != _BUDGET or type(attempt) is not int or attempt not in windows
            or any(type(value) is not int for value in gate["diagnosticBudget"].values())
            or standing.get("status") != "active_until_v3_completion_or_user_cancellation"
            or standing.get("perOperationRequestBudget") != 1 or standing.get("unboundedRetryAllowed") is not False
            or active.get("candidate") is not False or active.get("sameLockedProviderRequired") is not True
            or active.get("planPath") != plan_relative or active.get("planSha256") != plan_sha):
        raise _Refused
    diagnostic_id = active.get("diagnosticId")
    if (not isinstance(diagnostic_id, str) or not _DIAGNOSTIC_RE.fullmatch(diagnostic_id)
            or plan_relative != f"docs/active/project/design/gc-stage-c-visual-workspace/242-{diagnostic_id}-plan.json"):
        raise _Refused
    plan_bytes = _fixed_file(root / plan_relative, 65_536)
    if not compare_digest(sha256(plan_bytes).hexdigest(), plan_sha):
        raise _Refused
    plan = json.loads(plan_bytes, object_pairs_hook=_unique_keys)
    if attempt == 8 and (diagnostic_id != "hpreview-synthesis-neutral-20261207T041500Z"
                         or plan.get("successorRunId") != "gc-b6b-20261207T042000Z"):
        raise _Refused
    if (plan.get("schemaVersion") != "navia-hpreview-synthesis-neutral-plan/v1"
            or plan.get("diagnosticId") != diagnostic_id or plan.get("authorizationId") != active.get("authorizationId")
            or plan.get("recipientConfigSha256") != _RECIPIENT or plan.get("sharedStartNumber") != attempt + 1
            or plan.get("requestBudget") != 1 or plan.get("retries") != 0):
        raise _Refused
    review_relative = plan_relative.removesuffix("-plan.json") + "-review.json"
    review_bytes = _fixed_file(root / review_relative, 65_536)
    review_sha = sha256(review_bytes).hexdigest()
    review = json.loads(review_bytes, object_pairs_hook=_unique_keys)
    packet_bytes = _fixed_file(root / _PACKET / "stage-control.json", 4 * 1024 * 1024)
    manifest = _fixed_file(root / _PACKET / "PAYLOAD_MANIFEST.sha256", 8192)
    packet_sha = sha256(packet_bytes).hexdigest()
    packet = json.loads(packet_bytes, object_pairs_hook=_unique_keys)
    packet_rows = [line for line in manifest.decode("ascii").splitlines() if line.endswith("  stage-control.json")]
    binding = {key: active.get(key) for key in
               ("diagnosticId", "authorizationId", "planPath", "planSha256", "reviewPath", "reviewSha256")}
    if (active.get("reviewPath") != review_relative or active.get("reviewSha256") != review_sha
            or review.get("schemaVersion") != "navia-hpreview-synthesis-neutral-plan-review/v1"
            or review.get("result") != "READY_FOR_COORDINATOR_ACTIVATION" or review.get("independent") is not True
            or review.get("singleSendAndCustodyReviewed") is not True or review.get("planSha256") != plan_sha
            or review.get("diagnosticId") != diagnostic_id
            or packet_rows != [f"{packet_sha}  stage-control.json"] or packet.get("status") != _GATE
            or packet.get("coordinate") != control["coordinate"] or packet.get("diagnosticBinding") != binding
            or packet.get("diagnosticBudget") != gate["diagnosticBudget"]
            or packet.get("diagnosticClaimStoreIdentity") != plan.get("claimStoreIdentity")):
        raise _Refused
    profile, start, end = windows[attempt]
    starts = datetime.fromisoformat(plan["notBeforeUtc"])
    expires = datetime.fromisoformat(plan["expiresAtUtc"])
    now = datetime.now(timezone.utc)
    remaining = (expires - now).total_seconds()
    if not (datetime.fromisoformat(start) <= starts <= now < expires <= datetime.fromisoformat(end)
            and (expires - starts).total_seconds() <= 300 and 10 < remaining <= 300):
        raise _Refused
    store_name = "navia-hpreview-neutral-attempts-20261207" if attempt == 8 else "navia-hpreview-neutral-attempts"
    canonical_store = Path(pwd.getpwuid(os.getuid()).pw_dir) / ".local/state" / store_name
    if (claim_store != canonical_store or gate.get("claimStoreIdentity") != plan.get("claimStoreIdentity")
            or _owned_directory(claim_store) != gate["claimStoreIdentity"] or os.getsid(0) != os.getpid()):
        raise _Refused
    slot = sha256(f"{profile}-neutral-start-{attempt + 1}".encode()).hexdigest()
    directory = _pinned_store(claim_store, plan["claimStoreIdentity"])
    try:
        claim = json.loads(_read_store_marker(directory, f"{slot}.attempt"), object_pairs_hook=_unique_keys)
    finally:
        os.close(directory)
    if claim != {"schemaVersion": "navia-preview-attempt/v1", "runSha256": slot,
                 "authorizationSha256": sha256(plan["authorizationId"].encode()).hexdigest(),
                 "planSha256": plan_sha, "deleteByUtc": plan["expiresAtUtc"]}:
        raise _Refused
    if owned.parent != Path("/tmp") or not re.fullmatch(r"nnd-[a-zA-Z0-9]{6}", owned.name):
        raise _Refused
    _owned_directory(owned)
    owner = json.loads(_fixed_file(owned / "owner.json", 2048), object_pairs_hook=_unique_keys)
    custody_pid, custody_token = owner.get("custodianPid"), owner.get("custodianToken")
    if (not _custodian_matches(custody_pid, custody_token, os.getppid())
            or owner != {"diagnosticId": diagnostic_id, "planSha256": plan_sha, "reviewSha256": review_sha,
                 "packetSha256": packet_sha, "packetManifestSha256": sha256(manifest).hexdigest(), "parentPid": os.getppid(),
                 "providerMetadataSha256": sha256(_fixed_file(owned / "runtime/vision-providers.sqlite3", 262_144)).hexdigest(),
                 "custodianPid": custody_pid, "custodianToken": custody_token}):
        raise _Refused
    expected = {
        "NAVIA_DB_PATH": "runtime/navia.sqlite3", "NAVIA_VISION_PROVIDER_DB_PATH": "runtime/vision-providers.sqlite3",
        "NAVIA_MEDIA_TASK_ROOT": "media-tasks", "NAVIA_MEDIA_ASR_TASK_ROOT": "asr-tasks",
        "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": "media-cache", "HOME": "home", "TMPDIR": "tmp",
        "XDG_CACHE_HOME": "cache", "XDG_CONFIG_HOME": "config", "XDG_DATA_HOME": "data",
    }
    for key, suffix in expected.items():
        filename = owned / suffix
        if os.environ.get(key) != str(filename) or filename.resolve() != filename:
            raise _Refused
    if ((not before_wire and (owned / "runtime/navia.sqlite3").exists())
            or not (owned / "runtime/vision-providers.sqlite3").is_file()):
        raise _Refused
    directory = _pinned_store(claim_store, plan["claimStoreIdentity"])
    try:
        if before_wire and _read_store_marker(directory, f"{slot}.wire") != (plan_sha + "\n").encode():
            raise _Refused
        marker = f"{slot}.send" if before_wire else f"{slot}.wire"
        descriptor = os.open(marker, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory)
        with os.fdopen(descriptor, "wb") as handle:
            handle.write((plan_sha + "\n").encode())
            handle.flush()
            os.fsync(handle.fileno())
        os.fsync(directory)
    finally:
        os.close(directory)
    if before_wire:
        # The durable claim can block on fsync. A withdrawal during that
        # interval spends the attempt but must not let the request through.
        if (not _custodian_matches(custody_pid, custody_token, os.getppid())
                or _fixed_file(control_path, 4 * 1024 * 1024) != control_bytes
                or _fixed_file(root / _PACKET / "stage-control.json", 4 * 1024 * 1024) != packet_bytes
                or _fixed_file(root / _PACKET / "PAYLOAD_MANIFEST.sha256", 8192) != manifest
                or _fixed_file(root / plan_relative, 65_536) != plan_bytes
                or _fixed_file(root / review_relative, 65_536) != review_bytes):
            raise _Refused
    return plan, min(180.0, remaining - 10.0)


def _assert_production_recipient() -> None:
    from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
    from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
    from navia_runtime.modules.media_companion.vision.provider_settings import MINIMAX_ADAPTER_KIND, VisionProviderStore
    from navia_runtime.provider_settings import SettingsStore

    class NoSecrets:
        storage_kind = "metadata_only_forbidden"

        def get(self, *_args):
            raise _Refused

        set = delete = get

    settings = SettingsStore(os.environ["NAVIA_DB_PATH"], NoSecrets())
    with closing(settings._conn):
        # Fresh SettingsStore must use the same no-selected-Chat path as the
        # candidate Runtime. Never use the workstation's mutable Chat database.
        chat = settings.get_settings().get("chatProvider") or {}
        if not isinstance(chat, dict) or chat.get("llmProviderId"):
            raise _Refused

    store = VisionProviderStore(os.environ["NAVIA_VISION_PROVIDER_DB_PATH"], NoSecrets())
    with closing(store._conn):
        selected = store.selected_provider_id()
        metadata = store.verified_configuration(selected) if selected else None
        if (not metadata or metadata.get("adapterKind") != MINIMAX_ADAPTER_KIND
                or (metadata.get("testStatus") or {}).get("status") != "ok"
                or recipient_snapshot(MiniMaxGroundedSynthesisProvider(metadata))["providerConfigSha256"] != _RECIPIENT):
            raise _Refused


def _main(args: list[str]) -> int:
    try:
        if len(args) != 4:
            return 1
        plan_relative, plan_sha, owned, store = args
        root = Path(__file__).resolve().parents[3]
        if Path.cwd().resolve() != root:
            return 1
        parent = os.getppid()
        # Linux PR_SET_PDEATHSIG: close the race against supervisor death
        # before doing any admission work or importing the Runtime.
        if parent <= 1 or ctypes.CDLL(None, use_errno=True).prctl(1, signal.SIGKILL, 0, 0, 0) != 0:
            return 1
        if os.getppid() != parent:
            return 1
        # The supervisor releases this pipe only after the independent
        # custodian has checked and retained this detached group.
        readable, _, _ = select.select([0], [], [], 5)
        if not readable or os.read(0, 65) != (plan_sha + "\n").encode():
            return 1
        plan, timeout = _admit_child(root, plan_relative, plan_sha, Path(owned), Path(store))
        if not isinstance(plan.get("sourcePins"), dict) or set(plan["sourcePins"]) != _SOURCE_PINS:
            return 1
        for relative, digest in plan["sourcePins"].items():
            if (not isinstance(relative, str) or Path(relative).is_absolute() or ".." in Path(relative).parts
                    or sha256(_fixed_file(root / relative, 4 * 1024 * 1024)).hexdigest() != digest):
                return 1
        if (not Path(sys.prefix).resolve().is_relative_to(root / "services/local-runtime")
                or sha256(_fixed_file(Path(sys.executable).resolve(), 40 * 1024 * 1024)).hexdigest()
                != plan["pythonIdentity"]["binarySha256"]):
            return 1
        send_by = datetime.fromisoformat(plan["expiresAtUtc"]).timestamp() - 10
        remaining = send_by - datetime.now(timezone.utc).timestamp()
        if remaining <= 0:
            return 1
        signal.signal(signal.SIGALRM, signal.SIG_DFL)
        signal.pthread_sigmask(signal.SIG_UNBLOCK, {signal.SIGALRM})
        signal.setitimer(signal.ITIMER_REAL, remaining)
        _assert_production_recipient()

        # Import the application only after the durable claim and isolated
        # paths are checked; do not start FastAPI or its lifespan hooks.
        from navia_runtime.app import create_grounded_media_synthesis_provider

        adapter = create_grounded_media_synthesis_provider()
        remaining = send_by - datetime.now(timezone.utc).timestamp()
        if remaining <= 0:
            return 1

        def before_send():
            _admit_child(root, plan_relative, plan_sha, Path(owned), Path(store), before_wire=True)
            if datetime.now(timezone.utc).timestamp() >= send_by or os.getppid() != parent:
                raise _Refused

        facts = probe_synthesis_adapter(adapter, plan["recipientConfigSha256"],
            client_factory=lambda: httpx.Client(transport=httpx.HTTPTransport(retries=0, trust_env=False),
                timeout=min(timeout, remaining), follow_redirects=False, trust_env=False), before_send=before_send)
        print(json.dumps(facts, separators=(",", ":")))
        return 0
    except Exception:  # Never print a provider, local configuration, or credential exception.
        return 1


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
