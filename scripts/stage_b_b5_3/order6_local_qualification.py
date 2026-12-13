"""One-use order-6 supervisor with separate local and real admission."""
from __future__ import annotations

import asyncio
import array
import datetime as dt
import errno
import fcntl
import hashlib
import json
import math
import os
from pathlib import Path
import re
import select
import shutil
import signal
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import time
from types import SimpleNamespace


ROOT = Path(__file__).resolve().parents[2]
DESIGN = ROOT / "docs/active/project/design"
PACKET = ROOT / "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
CONTROL_PATH = DESIGN / "v3-execution-control.json"
PACKET_PATH = PACKET / "stage-control.json"
PREFIX = "242-hpreview-order6-runtime-ready-qualification-"
PLAN = DESIGN / "gc-stage-c-visual-workspace" / (PREFIX + "plan.json")
DEBIT = PLAN.with_name(PREFIX + "debit.json")
QUALIFICATION_GATE = "STAGE-C-HPREVIEW-ORDER6-RUNTIME-READY-QUALIFICATION"
QUALIFICATION_REF = "order6RuntimeReadyQualification"
# The third supplemental slot of the order-6 real diagnostic. It owns a
# fresh prefix, gate and references and spends the same supplemental
# authorization, package, effect budget and debit schema as the spent slots.
# The spent slots keep their bytes as history and are never rewritten.
REAL_PREFIX = "242-hpreview-order6-supplement-03-live-"
REAL_PLAN = PLAN.with_name(REAL_PREFIX + "plan.json")
REAL_REVIEW = PLAN.with_name(REAL_PREFIX + "review.json")
REAL_DEBIT = PLAN.with_name(REAL_PREFIX + "debit.json")
REAL_GATE = "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-LIVE"
REAL_PLAN_REF = "order6Supplement03Live"
REAL_REVIEW_REF = "order6Supplement03LiveReview"
# The durable standing reservation of the real run. The v2 debit keeps its
# field names; the digest it spends is the supplemental authorization.
REAL_DEBIT_SCHEMA = "navia-order6-real-transport-debit/v2"
REAL_AUTHORIZATION_KEY = "order6SupplementAuthorization"
REAL_AUTHORIZATION_SHA256 = (
    "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42")
REAL_PACKAGE_ID = "order6TransportDiagnosticSupplement"
REAL_SCHEMA = "navia-order6-real-transport-plan/v1"
REAL_EGRESS = "shared-runtime-downloader-app-only/v1"
REAL_COOKIE_ENV = "NAVIA_ORDER6_REAL_COOKIE_FILE"
REAL_BOOT_ENV = "NAVIA_ORDER6_REAL_BOOT_BINDING"
REAL_OUTER_NS_ENV = {"pid": "NAVIA_ORDER6_REAL_OUTER_PIDNS", "mnt": "NAVIA_ORDER6_REAL_OUTER_MNTNS"}
REAL_BVID = "BV1qM9fB8Eb2"
# The closed outcome vocabulary of the public view identity reader. It is the
# same set as ORDER6_PUBLIC_VIEW_OUTCOMES in order6_transport_diagnostic.mjs
# without its "accepted" member: every other member is a refusal.
PUBLIC_IDENTITY_REFUSALS = frozenset({
    "http_refused", "size_refused", "encoding_refused", "syntax_refused", "duplicate_key_refused",
    "unicode_refused", "depth_refused", "value_range_refused", "json_refused",
    "api_refused", "source_refused", "parts_refused", "cid_refused", "duration_refused",
})
REAL_COOKIE_FIELDS = ("dev", "ino", "size", "mtimeNs", "ctimeNs")
# The closed outcome vocabulary of the workspace step. It is the same set as
# ORDER6_WORKSPACE_OUTCOMES in order6_transport_diagnostic.mjs: every member
# is a stable code and no member carries an exception message, a URL, a
# credential detail or a private path.
WORKSPACE_OUTCOMES = frozenset({
    "isolation_unproved", "read_isolation_unproved", "page_unavailable", "page_not_blank", "route_refused",
    "navigation_refused", "deadline_refused", "permit_refused", "input_refused",
    "session_refused", "established",
})
# The private custody receipt of the owned root. It is written once, outside
# the repository, with operator-only permissions, and it never reaches the
# public stdout.
CUSTODY_DIR = Path("/tmp")
CUSTODY_PREFIX = "navia-order6-supplement-03-custody-"
CUSTODY_SCHEMA = "navia-order6-supplement-custody/v1"
EXTENSION = ROOT / "apps/chrome-extension/chrome-mv3-unpacked"
ENTRY = ROOT / "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"
SUPERVISOR = Path(__file__).resolve()
RUNTIME = ROOT / "services/local-runtime"
SCHEMA = "navia-order6-local-qualification-plan/v1"
SAFE = re.compile(r"[A-Za-z0-9_-]{1,96}\Z")
SHA = re.compile(r"[0-9a-f]{64}\Z")
EFFECT_KEY = "syntheticHeadlessBrowserMaximum"
EFFECT_KEYS = {
    EFFECT_KEY, "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
    "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
    "retryBudget", "reserveBudget", "runtimeMaximum", "publicMetadataRequestsMaximum",
}
REAL_LIVE_BUDGET = dict.fromkeys(EFFECT_KEYS, 0) | dict.fromkeys((
    "browserMaximum", "runtimeMaximum", "cookieReadsMaximum", "publicMetadataRequestsMaximum",
    "userMediaTasksMaximum", "downloadsMaximum",
), 1)
FIELDS = {
    "schemaVersion", "runId", "deadlineUtc", "sourcePins", "browserPath", "browserSha256",
    "browserBytes", "ytDlpPath", "ytDlpSha256", "pythonPath", "nodePath", "registration",
}
REAL_FIELDS = FIELDS | {"cookiePathSha256", "cookieBinding", "egressPolicy"}
WORKER_KEYS = {
    "schemaVersion", "status", "phase", "ownedProcessesClosed", "browserIsolationProved",
    "brokerRuntimeBound", "runtimeResult", "effects", "runtimeStartup",
}
WORKER_FLAGS = ("ownedProcessesClosed", "browserIsolationProved", "brokerRuntimeBound")
STARTUP_FLAGS = ("spawnObserved", "spawnFailed", "bootstrapSent", "readyAccepted")
STARTUP_CHILD_CODES = {
    "supervisor_authority_refused", "supervisor_confinement_refused", "supervisor_browser_refused",
    "runtime_import_failed", "runtime_unclassified", "confinement_refused", "peer_refused", "frame_refused",
    "listener_refused", "binding_refused", "root_refused", "app_import_refused", "vault_refused",
    "downloader_refused", "build_refused", "task_refused", "server_refused", "ready_refused", "ready_sent",
}
STARTUP_PARENT_CODES = {
    "bootstrap_pipe_missing", "bootstrap_frame_invalid", "bootstrap_write_failed", "bootstrap_deadline",
    "bootstrap_aborted", "ready_eof", "ready_ipc_lost", "ready_deadline", "ready_aborted", "ready_invalid",
}
RUNTIME_FLAGS = ("leaseMatched", "fixtureMatched", "diagnosticReached", "leaseCredentialsReleased", "taskCleanupProved")
LOCAL_EFFECTS = {
    "runtimeStarts": 1, "browserStarts": 1, "publicIdentityRequests": 0, "brokerRequests": 1, "privateClaims": 1,
    "providerRequests": 0, "graphRequests": 0, "publications": 0, "uploads": 0, "videoNavigations": 0,
    "ordinaryAcquisitions": 0, "asrRequests": 0, "retries": 0,
}
REAL_EFFECTS = {**LOCAL_EFFECTS, "publicIdentityRequests": 1, "cookieReadAttempts": 1}
INTERPRETERS = {
    "node": ("/usr/bin/node", "243fd8938011479f41b3de101842150fa990f33fbbb3f7aabd330857f2d79e1d"),
    "python": ("/usr/bin/python3.12", "6aadb2fdb67d93edade833a074619e6be6b060d25ef47b0cebb6f0aa952bd410"),
}
DROP = ("/usr/bin/setpriv", "--no-new-privs", "--bounding-set=-all", "--inh-caps=-all", "--ambient-caps=-all", "--")
PNPM = ROOT / "apps/chrome-extension/node_modules/.pnpm"
PLAYWRIGHT = PNPM / "playwright@1.60.0/node_modules/playwright"
PLAYWRIGHT_CORE = PNPM / "playwright-core@1.60.0/node_modules/playwright-core"
DEPENDENCIES = {
    RUNTIME / ".venv": "c25650b2d42c6d69d94ca6ae33634bea2bf19fb8b2c17fdf1be4f4ac0fca2928",
    PLAYWRIGHT: "703a2ee919996d8fc133d9ee6ea6881616759f4027c85b409c15c7edb7ec2fd2",
    PLAYWRIGHT_CORE: "f6857c25e81884dca9effacf23e4f6769423a78d319f4b943c0747877c4b4b62",
}


def read_json(raw):
    def unique(pairs):
        data = dict(pairs)
        if len(data) != len(pairs):
            raise ValueError("duplicate wire member")
        return data

    return json.loads(raw, object_pairs_hook=unique)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def plan_deadline_limit(plan):
    """The absolute deadline of a plan, without the launch window check."""
    raw = plan["deadlineUtc"]
    if type(raw) is not str or not raw.endswith("Z"):
        raise ValueError("deadline refused")
    return dt.datetime.fromisoformat(raw[:-1] + "+00:00").timestamp()


def deadline(plan):
    limit = plan_deadline_limit(plan)
    if not 0 < limit - time.time() <= 900:
        raise ValueError("deadline refused")
    return limit


def bound_plan():
    data = PLAN.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    ref = {"path": PLAN.relative_to(ROOT).as_posix(), "sha256": sha}
    control = read_json((DESIGN / "v3-execution-control.json").read_bytes())
    packet = read_json((PACKET / "stage-control.json").read_bytes())
    gate = control["nextClaudeCodeGate"]
    effect = packet["previewOperationBudget"]
    if (gate.get("id") != QUALIFICATION_GATE or gate["status"] != "offline_qualification"
            or gate.get("kind") != "offline_qualification"
            or packet.get("status") != "offline_qualification"
            or gate.get(QUALIFICATION_REF) != ref or packet.get(QUALIFICATION_REF) != ref
            or packet.get("coordinate") != control.get("coordinate") or gate.get("visibleActionAllowed") is not False
            or type(effect) is not dict or effect.keys() != EFFECT_KEYS
            or type(effect.get(EFFECT_KEY)) is not int or effect[EFFECT_KEY] != 1
            or any(type(value) is not int or value != (1 if key == EFFECT_KEY else 0)
                   or gate.get(key) != value for key, value in effect.items())):
        raise ValueError("order-6 qualification authority refused")
    plan = read_json(data)
    if (type(plan) is not dict or plan.keys() != FIELDS or plan["schemaVersion"] != SCHEMA
            or type(plan["runId"]) is not str or SAFE.fullmatch(plan["runId"]) is None):
        raise ValueError("order-6 qualification plan refused")
    deadline(plan)
    return plan, sha


def bound_real_plan(*, root=ROOT, control_path=CONTROL_PATH, packet_path=PACKET_PATH,
                    plan_path=REAL_PLAN, review_path=REAL_REVIEW):
    control = read_json(control_path.read_bytes())
    packet = read_json(packet_path.read_bytes())
    gate = control["nextClaudeCodeGate"]
    if (gate.get("id") != REAL_GATE or gate.get("kind") != "bounded_real_diagnostic"
            or gate.get("status") != "bounded_real_diagnostic" or packet.get("status") != "bounded_real_diagnostic"
            or gate.get("owner") != "Codex" or gate.get("entrypoint") != SUPERVISOR.relative_to(ROOT).as_posix()
            or gate.get("contractPolicy") != "none" or packet.get("contractPolicy") != "none"
            or control.get("coordinate", {}).get("stage") != "Stage C"
            or packet.get("coordinate") != control.get("coordinate")
            or any(gate.get(key) is not False or packet.get(key) is not False
                   for key in ("visibleActionAllowed", "implementationAllowed", "fullGatesAllowed"))):
        raise ValueError("real transport authority refused")
    budget = packet.get("previewOperationBudget")
    if (type(budget) is not dict or budget.keys() != REAL_LIVE_BUDGET.keys()
            or any(type(budget[key]) is not int or type(gate.get(key)) is not int
                   or budget[key] != value or gate[key] != value for key, value in REAL_LIVE_BUDGET.items())):
        raise ValueError("real transport effect budget refused")
    # The standing reservation the debit carries must name the supplemental
    # authorization of this slot. The control and the stage packet must hold
    # exactly the same one; an old, stolen or missing authorization is
    # refused.
    authorization = control.get(REAL_AUTHORIZATION_KEY)
    if (type(authorization) is not dict or authorization.keys() != {"path", "sha256"}
            or authorization["sha256"] != REAL_AUTHORIZATION_SHA256
            or packet.get(REAL_AUTHORIZATION_KEY) != authorization):
        raise ValueError("real transport supplement authorization refused")

    def read_record(path, key, limit):
        ref = gate.get(key)
        if (type(ref) is not dict or ref.keys() != {"path", "sha256"} or packet.get(key) != ref
                or ref["path"] != path.relative_to(root).as_posix() or path.resolve(strict=True) != path):
            raise ValueError("real transport reference refused")
        with path.open("rb") as stream:
            data = stream.read(limit + 1)
        if not 0 < len(data) <= limit or hashlib.sha256(data).hexdigest() != ref["sha256"]:
            raise ValueError("real transport record drift")
        return read_json(data), ref

    plan, ref = read_record(plan_path, REAL_PLAN_REF, 128 * 1024)
    review, _ = read_record(review_path, REAL_REVIEW_REF, 16 * 1024)
    if (type(review) is not dict or review.keys() != {"schemaVersion", "plan", "independent", "reviewerAgentId",
                                                     "result", "externalActionsMaximum"}
            or review["schemaVersion"] != "navia-order6-real-transport-review/v1"
            or review["plan"] != ref or review["independent"] is not True or review["result"] != "READY"
            or type(review["reviewerAgentId"]) is not str or not review["reviewerAgentId"].strip()
            or type(review["externalActionsMaximum"]) is not int or review["externalActionsMaximum"] != 0):
        raise ValueError("real transport review refused")
    if (type(plan) is not dict or plan.keys() != REAL_FIELDS or plan["schemaVersion"] != REAL_SCHEMA
            or plan["egressPolicy"] != REAL_EGRESS or type(plan["runId"]) is not str
            or SAFE.fullmatch(plan["runId"]) is None or not valid_real_cookie_binding(plan)):
        raise ValueError("real transport plan refused")
    deadline(plan)
    return plan, ref["sha256"]


def verify_build(plan, *, real=False):
    pins = plan["sourcePins"]
    required = {p.relative_to(ROOT).as_posix() for p in (
        SUPERVISOR, ENTRY, RUNTIME / "navia_runtime/modules/media_companion/acquisition/order6_diagnostic.py",
        EXTENSION / "manifest.json", EXTENSION / "background.js",
    )}
    if type(pins) is not dict or not required <= pins.keys():
        raise ValueError("qualification freeze refused")
    for relative, expected in pins.items():
        candidate = ROOT / relative
        if (not candidate.is_relative_to(ROOT) or candidate.resolve(strict=True) != candidate
                or type(expected) is not str or not SHA.fullmatch(expected) or digest(candidate) != expected):
            raise ValueError("qualification source drift")
    for p in EXTENSION.rglob("*"):
        if p.is_symlink() or (p.is_file() and p.relative_to(ROOT).as_posix() not in pins):
            raise ValueError("qualification extension closure incomplete")
    if (type(plan["browserBytes"]) is not int or plan["browserBytes"] != 278568152
            or plan["browserSha256"] != "2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801"):
        raise ValueError("qualification native browser pin refused")
    for name in ("browser", "ytDlp", "python", "node"):
        path = Path(plan[name + "Path"])
        if not path.is_absolute() or not path.is_file():
            raise ValueError("qualification tool unavailable")
        if name in {"browser", "ytDlp"} and digest(path) != plan[name + "Sha256"]:
            raise ValueError("qualification tool drift")
        if name in INTERPRETERS and (str(path.resolve(strict=True)), digest(path)) != INTERPRETERS[name]:
            raise ValueError("qualification interpreter drift")
    if Path(plan["browserPath"]).stat().st_size != plan["browserBytes"]:
        raise ValueError("qualification native browser size drift")
    reg = plan["registration"]
    registration = REAL_PLAN.with_name(REAL_PREFIX + "registration.json") if real else PLAN.with_name(PREFIX + "registration.json")
    if (type(reg) is not dict or reg.keys() != {"path", "sha256"}
            or reg["path"] != registration.relative_to(ROOT).as_posix()
            or digest(ROOT / reg["path"]) != reg["sha256"]):
        raise ValueError("qualification approval drift")


def valid_real_cookie_binding(plan):
    binding = plan.get("cookieBinding")
    return (
        type(binding) is dict and binding.keys() == {"pathSha256", "fileIdentity"}
        and type(plan.get("cookiePathSha256")) is str and SHA.fullmatch(plan["cookiePathSha256"]) is not None
        and binding["pathSha256"] == plan["cookiePathSha256"]
        and type(binding["fileIdentity"]) is dict and binding["fileIdentity"].keys() == set(REAL_COOKIE_FIELDS)
        and all(type(value) is str and re.fullmatch(r"(0|[1-9][0-9]{0,23})", value) is not None
                for value in binding["fileIdentity"].values())
    )


def verify_real_cookie_metadata(plan):
    """Check only the approved path and stat identity; never open the input."""
    raw = os.environ.get(REAL_COOKIE_ENV)
    try:
        if not raw or not valid_real_cookie_binding(plan):
            raise ValueError
        candidate = Path(raw)
        if (str(candidate) != raw or not candidate.is_absolute() or candidate.resolve(strict=True) != candidate
                or hashlib.sha256(raw.encode("utf-8")).hexdigest() != plan["cookiePathSha256"]):
            raise ValueError
        info = candidate.lstat()
        values = (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)
        if (not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= 256 * 1024
                or dict(zip(REAL_COOKIE_FIELDS, map(str, values), strict=True)) != plan["cookieBinding"]["fileIdentity"]):
            raise ValueError
    except (OSError, ValueError, UnicodeError):
        raise ValueError("real transport credential metadata refused") from None
    return raw


def process_start(pid):
    return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[19]


def namespace(pid, name):
    return os.readlink(f"/proc/{pid}/ns/{name}")


def only_loopback():
    if socket.if_nameindex() != [(1, "lo")]:
        raise ValueError("unexpected qualification network interface")
    if subprocess.check_output(["/usr/sbin/ip", "route", "show", "table", "main"]).strip():
        raise ValueError("unexpected qualification route")


def identity(path_or_fd):
    info = os.fstat(path_or_fd) if type(path_or_fd) is int else path_or_fd.lstat()
    return {"device": str(info.st_dev), "inode": str(info.st_ino)}


def minimal_env():
    return {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "PYTHONDONTWRITEBYTECODE": "1"}


def process_unprivileged(pid):
    status = dict(row.split(":", 1) for row in Path(f"/proc/{pid}/status").read_text().splitlines() if ":" in row)
    return (status["NoNewPrivs"].strip() == "1"
            and all(int(status[key], 16) == 0 for key in ("CapEff", "CapPrm", "CapAmb")))


def runtime_module():
    # Execute frozen source, not any bytecode cached before the source mount.
    cache = Path(os.environ["NAVIA_ORDER6_LOCAL_RUNTIME_ROOT"]) / ".qualification-pycache"
    if cache.exists() or cache.is_symlink():
        raise ValueError("qualification bytecode directory refused")
    sys.pycache_prefix = str(cache)
    sys.path.insert(0, str(RUNTIME))
    from navia_runtime.modules.media_companion.acquisition import order6_diagnostic
    return order6_diagnostic


def worker_binding(*, real=False):
    """The verified plan and its digest for the worker process."""
    plan, sha = bound_real_plan() if real else bound_plan()
    plan_path, debit_path = (REAL_PLAN, REAL_DEBIT) if real else (PLAN, DEBIT)
    if (os.environ.get("NAVIA_ORDER6_LOCAL_PLAN_PATH") != str(plan_path)
            or os.environ.get("NAVIA_ORDER6_LOCAL_PLAN_SHA256") != sha):
        raise ValueError("qualification worker plan refused")
    if real:
        if debit_path.read_bytes() != debit_payload(plan["runId"], sha, real=True):
            raise ValueError("real worker debit refused")
    elif read_json(debit_path.read_bytes()) != read_json(debit_payload(plan["runId"], sha)):
        raise ValueError("qualification worker debit refused")
    return plan, sha


def worker_plan(*, real=False):
    return worker_binding(real=real)[0]


# The late-claim authority of the real run.
#
# The Runtime clears the environment before the App is imported, so the two
# launcher plan pins are GONE when the claim arrives. The authority is the
# binding that was verified at startup: it stays in memory and is re-checked
# against the active gate, the reviewed plan, the time bound and the exact
# v2 debit. The environment is never read, restored or forwarded here.


def claim_authority_current(*, startup_plan, startup_sha, current_plan, current_sha,
                             debit_bytes, expected_debit_bytes, deadline_limit, now):
    """The decision over the gathered facts of the real claim authority.

    Every fact is passed in: the function reads no file, no environment
    variable and no global state. The startup binding is the authority: the
    current binding must be exactly it, the consumed debit must be exactly
    the expected v2 debit and the time bound must still be open.
    """
    if (current_plan is None or current_sha is None or current_plan != startup_plan
            or current_sha != startup_sha or debit_bytes != expected_debit_bytes
            or not 0 < deadline_limit - now <= 900):
        return False
    return True


def real_claim_authority_holds(plan, sha, *, root=ROOT, control_path=CONTROL_PATH,
                               packet_path=PACKET_PATH, plan_path=REAL_PLAN,
                               review_path=REAL_REVIEW, debit_path=REAL_DEBIT):
    """Re-check the real claim authority against the STARTUP binding.

    The active gate, the reviewed plan, the time bound and the exact v2
    debit are re-read and compared with the binding verified at startup. A
    refusal is a False and never an exception, so a refusal stays
    distinguishable from a fault.
    """
    try:
        current, current_sha = bound_real_plan(root=root, control_path=control_path,
                                                packet_path=packet_path, plan_path=plan_path,
                                                review_path=review_path)
        debit_bytes = debit_path.read_bytes()
        expected = debit_payload(plan["runId"], sha, real=True)
        limit = plan_deadline_limit(plan)
    except (OSError, ValueError, TypeError, KeyError):
        return False
    return claim_authority_current(startup_plan=plan, startup_sha=sha, current_plan=current,
                                   current_sha=current_sha, debit_bytes=debit_bytes,
                                   expected_debit_bytes=expected, deadline_limit=limit, now=time.time())


def real_claim_approved(*, claimed, admission, root, binding, admitted_boot, browser_bound,
                         authority_holds):
    """The real late-claim predicate.

    Every fact is passed in: the function reads no environment variable and
    no mutable global. The claim is approved only when it is the FIRST
    claim, the browser is still bound, the admission carries exactly the
    admitted identity and the authority still holds.
    """
    if (claimed or admitted_boot is None or not browser_bound() or admission.root != root
            or admission.task_id != binding["taskId"] or admission.build_sha256 != binding["buildSha256"]
            or admission.identity != admitted_boot.identity
            or admission.deadline != admitted_boot.deadline or not authority_holds()):
        return False
    return True


def real_pid1_netns(plan):
    argv = Path("/proc/1/cmdline").read_bytes().split(b"\0")
    expected = list(map(os.fsencode, (plan["pythonPath"], "-I", "-B", str(SUPERVISOR), "--contained-real")))
    if (len(argv) != 7 or argv[:5] != expected or argv[-1] != b""
            or re.fullmatch(rb"net:\[[1-9][0-9]+\]", argv[5]) is None):
        raise ValueError("real supervisor provenance refused")
    netns = argv[5].decode("ascii")
    if os.getpid() == 1:
        if namespace("self", "net") != netns:
            raise ValueError("real supervisor network identity refused")
    elif any(namespace("self", name) != os.environ.get(key) for name, key in REAL_OUTER_NS_ENV.items()):
        # The dropped process cannot dereference a capable PID1's namespace links.
        raise ValueError("real supervisor namespace stamp refused")
    return netns


def verify_real_outer(plan):
    if os.getuid() == 0 or not process_unprivileged("self") or namespace("self", "net") != real_pid1_netns(plan):
        raise ValueError("real outer confinement refused")


def print_fingerprint(*, real=False):
    if not real:
        only_loopback()
    plan = worker_plan(real=real)
    if real:
        if REAL_COOKIE_ENV in os.environ:
            raise ValueError("real fingerprint environment refused")
        verify_real_outer(plan)
    diagnostic = runtime_module()
    from navia_runtime.modules.media_companion.dependencies.catalog import FFMPEG_SHA256
    tools = SimpleNamespace(_yt_dlp=Path(plan["ytDlpPath"]), _yt_dlp_sha256=plan["ytDlpSha256"],
                            _ffmpeg=Path("/usr/bin/ffmpeg"), _ffmpeg_sha256=FFMPEG_SHA256)
    print(diagnostic.diagnostic_build_sha256(tools))
    return 0


def run_runtime(args, *, confined, real=False):
    fd = 5
    info = os.fstat(fd)
    if not (stat.S_ISFIFO(info.st_mode) or stat.S_ISSOCK(info.st_mode)):
        raise ValueError("qualification Runtime startup channel refused")
    reported = False

    def report_startup(code):
        nonlocal reported
        if reported or not re.fullmatch(r"[a-z_]{3,48}", code):
            return
        reported = True
        try:
            os.write(fd, f"NAVIA_ORDER6_STARTUP:{code}\n".encode("ascii"))
        except OSError:
            pass  # A disconnected observer does not authorize a new attempt.

    try:
        if real:
            return run_runtime_real(args, report_startup)
        return run_runtime_owned(args, confined=confined, report_startup=report_startup)
    except Exception:
        report_startup("runtime_unclassified")
        raise


def run_runtime_owned(args, *, confined, report_startup):
    try:
        plan = worker_plan()
    except (OSError, ValueError, TypeError, KeyError):
        report_startup("supervisor_authority_refused")
        raise
    try:
        only_loopback()
    except (OSError, ValueError, subprocess.SubprocessError):
        report_startup("supervisor_confinement_refused")
        raise
    if not confined and not process_unprivileged("self"):
        os.execv("/usr/bin/setpriv", [
            "/usr/bin/setpriv", "--no-new-privs", "--bounding-set=-all", "--inh-caps=-all",
            "--ambient-caps=-all", plan["pythonPath"], "-I", "-B", str(SUPERVISOR), "--runtime-confined", *args,
        ])
    if not process_unprivileged("self"):
        report_startup("supervisor_confinement_refused")
        raise ValueError("qualification Runtime privilege drop refused")
    os.set_inheritable(5, False)
    chrome_pid, chrome_start, chrome_netns = int(args[0]), args[1], args[2]
    keeper_pid = int(os.environ["NAVIA_ORDER6_LOCAL_KEEPER_PID"])
    root = Path(os.environ["NAVIA_ORDER6_LOCAL_RUNTIME_ROOT"])
    cookie = bytes.fromhex(os.environ["NAVIA_ORDER6_LOCAL_LISTENER_COOKIE"])
    browser = Path(plan["browserPath"]).resolve(strict=True)

    def browser_bound():
        return (chrome_netns != namespace("self", "net") and namespace(keeper_pid, "net") == chrome_netns
                and namespace(chrome_pid, "net") == chrome_netns and process_start(chrome_pid) == chrome_start
                and Path(f"/proc/{chrome_pid}/exe").resolve(strict=True) == browser
                and process_unprivileged(chrome_pid) and time.time() < deadline(plan))

    def verify_bootstrap(boot):
        return bool(browser_bound() and boot.root == root and boot.common["runId"] == plan["runId"]
                    and boot.identity.playback_unit_id == "123" and boot.identity.part_count == 2
                    and boot.identity.duration_seconds == 2.0)

    claimed = False

    def claim(admission):
        nonlocal claimed
        if claimed or admission.root != root or not browser_bound():
            return False
        claimed = True
        return True

    try:
        if not browser_bound():
            raise ValueError("qualification browser identity refused")
    except (OSError, ValueError, TypeError):
        report_startup("supervisor_browser_refused")
        raise
    try:
        diagnostic = runtime_module()
    except (OSError, ImportError, RuntimeError, ValueError):
        report_startup("runtime_import_failed")
        raise
    completed = asyncio.run(diagnostic._run_inherited_order6_local_qualification(
        3, 4, yt_dlp_path=Path(plan["ytDlpPath"]), expected_listener_cookie=cookie,
        verify_bootstrap=verify_bootstrap, claim_qualification=claim, startup_observer=report_startup,
    ))
    return 0 if completed is True else 1


def real_claim_callback(*, plan, sha, root, binding, admitted_boot, browser_bound, authority_holds=None):
    """The composed real claim callback.

    The callback owns the one-shot: it approves the FIRST eligible claim
    and refuses every later one. The admitted boot is read at the instant
    of the claim, and the authority is the startup binding re-checked
    against the active gate, the reviewed plan, the time bound and the
    exact v2 debit.
    """
    claimed = False

    def holds():
        if authority_holds is not None:
            return authority_holds()
        return real_claim_authority_holds(plan, sha)

    def claim(admission):
        nonlocal claimed
        if not real_claim_approved(claimed=claimed, admission=admission, root=root, binding=binding,
                                   admitted_boot=admitted_boot(), browser_bound=browser_bound,
                                   authority_holds=holds):
            return False
        claimed = True
        return True

    return claim


def run_runtime_real(args, report_startup):
    os.set_inheritable(5, False)
    try:
        plan, sha = worker_binding(real=True)
    except (OSError, ValueError, TypeError, KeyError):
        report_startup("supervisor_authority_refused")
        raise
    try:
        verify_real_outer(plan)
        if REAL_COOKIE_ENV in os.environ:
            raise ValueError("real Runtime environment refused")
    except (OSError, ValueError, TypeError, KeyError):
        report_startup("supervisor_confinement_refused")
        raise
    raw = os.environ[REAL_BOOT_ENV]
    if not 0 < len(raw) <= 1024 or any(not 32 <= ord(character) <= 126 for character in raw):
        raise ValueError("real Runtime binding refused")
    binding = read_json(raw)
    if (type(binding) is not dict
            or binding.keys() != {"nonce", "taskId", "buildSha256", "extensionId", "deadlineEpochMs", "identity"}
            or any(type(binding[key]) is not str or re.fullmatch(pattern, binding[key]) is None
                   for key, pattern in (("nonce", r"[0-9a-f]{32}"), ("taskId", r"media_task_[0-9a-f]{32}"),
                                        ("buildSha256", SHA), ("extensionId", r"[a-p]{32}")))
            or type(binding["deadlineEpochMs"]) is not int
            or not time.time() * 1000 < binding["deadlineEpochMs"] <= deadline(plan) * 1000):
        raise ValueError("real Runtime binding refused")
    expected = binding["identity"]
    if (type(expected) is not dict or expected.keys() != {"bvid", "cid", "partIndex", "partCount", "durationSeconds"}
            or expected["bvid"] != REAL_BVID or type(expected["cid"]) is not str
            or re.fullmatch(r"[1-9][0-9]{0,15}", expected["cid"]) is None
            or type(expected["partIndex"]) is not int or expected["partIndex"] != 1
            or type(expected["partCount"]) is not int or not 1 <= expected["partCount"] <= 65536
            or type(expected["durationSeconds"]) not in (int, float)
            or not math.isfinite(expected["durationSeconds"]) or expected["durationSeconds"] <= 0):
        raise ValueError("real Runtime identity refused")
    chrome_pid, chrome_start, chrome_netns = int(args[0]), args[1], args[2]
    keeper_pid = int(os.environ["NAVIA_ORDER6_LOCAL_KEEPER_PID"])
    keeper_start = process_start(keeper_pid)
    root = Path(os.environ["NAVIA_ORDER6_LOCAL_RUNTIME_ROOT"])
    listener_cookie = bytes.fromhex(os.environ["NAVIA_ORDER6_LOCAL_LISTENER_COOKIE"])
    browser = Path(plan["browserPath"]).resolve(strict=True)
    parent_pid = os.getppid()
    parent_start = process_start(parent_pid)
    if chrome_pid <= 1 or keeper_pid <= 1 or parent_pid <= 1 or len(listener_cookie) != 8:
        raise ValueError("real Runtime process binding refused")

    def browser_bound():
        try:
            return (os.getppid() == parent_pid and process_start(parent_pid) == parent_start
                    and chrome_netns != namespace("self", "net") and namespace(keeper_pid, "net") == chrome_netns
                    and process_start(keeper_pid) == keeper_start and namespace(chrome_pid, "net") == chrome_netns
                    and namespace(chrome_pid, "user") == namespace(keeper_pid, "user")
                    and process_start(chrome_pid) == chrome_start and Path(f"/proc/{chrome_pid}/exe").resolve(strict=True) == browser
                    and process_unprivileged(chrome_pid) and process_unprivileged(keeper_pid)
                    and time.time() * 1000 < binding["deadlineEpochMs"])
        except (OSError, ValueError, KeyError, IndexError):
            return False

    def matches(source):
        return (source.adapter_id == "bilibili" and source.media_id == expected["bvid"]
                and source.playback_unit_id == expected["cid"]
                and source.part_index == expected["partIndex"] and source.part_count == expected["partCount"]
                and source.duration_seconds == expected["durationSeconds"])

    admitted_boot = None

    def verify(boot, listener):
        nonlocal admitted_boot
        if (admitted_boot is not None or not browser_bound() or boot.root != root or boot.parent_pid != parent_pid
                or boot.common["runId"] != plan["runId"]
                or any(boot.common[key] != binding[key] for key in ("nonce", "taskId", "buildSha256"))
                or boot.extension_id != binding["extensionId"] or boot.deadline_epoch_ms != binding["deadlineEpochMs"]
                or listener.getsockopt(socket.SOL_SOCKET, 71, 8) != listener_cookie or not matches(boot.identity)):
            return False
        admitted_boot = boot
        return True

    # The Runtime clears the environment before the App is imported, so the
    # launcher plan pins are GONE at the late claim. The authority is the
    # binding verified at startup: it is re-checked against the active
    # gate, the reviewed plan, the time bound and the exact v2 debit
    # without reading the environment.
    claim = real_claim_callback(plan=plan, sha=sha, root=root, binding=binding,
                                admitted_boot=lambda: admitted_boot, browser_bound=browser_bound)

    if not browser_bound():
        report_startup("supervisor_browser_refused")
        raise ValueError("real Runtime browser identity refused")
    try:
        diagnostic = runtime_module()
    except (OSError, ImportError, RuntimeError, ValueError):
        report_startup("runtime_import_failed")
        raise
    completed = asyncio.run(diagnostic._run_inherited_order6(
        3, 4, yt_dlp_path=Path(plan["ytDlpPath"]), verify_browser_isolation=verify, claim_admission=claim,
    ))
    return 0 if completed is True else 1


def keeper(fd):
    if namespace("self", "net") == namespace(os.getppid(), "net"):
        raise ValueError("keeper did not enter isolated network")
    only_loopback()
    subprocess.run(["/usr/sbin/ip", "link", "set", "dev", "lo", "up"], check=True)
    os.execv(DROP[0], [*DROP, sys.executable, "-I", "-B", str(SUPERVISOR), "--keeper-listener", str(fd)])


def keeper_listener(fd):
    if not process_unprivileged("self"):
        raise ValueError("keeper privilege drop refused")
    only_loopback()
    with socket.socket(fileno=fd) as parent, socket.socket() as listener:
        listener.bind(("127.0.0.1", 17861))
        listener.listen(16)
        with socket.socket() as namespace_socket:
            cookie = namespace_socket.getsockopt(socket.SOL_SOCKET, 71, 8)
        socket.send_fds(parent, [b"order6-listener" + cookie], [listener.fileno()])
        if parent.recv(1):
            raise ValueError("keeper received unsupported command")
    return 0


def debit_payload(run_id, plan_sha, *, real=False):
    if real:
        # The real debit carries the DURABLE standing reservation: the
        # authorization it spends, the package it belongs to and the exact
        # effect counters the real gate reserves.
        return json.dumps({"schemaVersion": REAL_DEBIT_SCHEMA, "runId": run_id, "planSha256": plan_sha,
                           "order6AttemptsMaximum": 1,
                           "standingAuthorizationSha256": REAL_AUTHORIZATION_SHA256,
                           "packageId": REAL_PACKAGE_ID, "reservedEffects": REAL_LIVE_BUDGET},
                          sort_keys=True, separators=(",", ":")).encode("ascii") + b"\n"
    return json.dumps({"schemaVersion": "navia-order6-local-debit/v1", "runId": run_id, "planSha256": plan_sha,
                       "syntheticChromiumStartsMaximum": 1},
                      sort_keys=True, separators=(",", ":")).encode("ascii") + b"\n"


def write_debit(data, *, real=False):
    target = REAL_DEBIT if real else DEBIT
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    if real:
        dir_fd = os.open(target.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(dir_fd)
        finally:
            os.close(dir_fd)


def write_custody_receipt(root, run_id, plan_sha):
    """Bind the owned root and the run in a private operator-only receipt.

    The receipt is written once, outside the repository, with mode 0600. It
    carries the absolute owned root with its device, inode and owner, and the
    run identity. It carries no credential and never reaches the public
    stdout. Every uncertainty is refused instead of reported.
    """
    if (type(run_id) is not str or SAFE.fullmatch(run_id) is None
            or type(plan_sha) is not str or SHA.fullmatch(plan_sha) is None):
        raise ValueError("custody receipt identity refused")
    try:
        info = root.lstat()
        canonical = root.resolve(strict=True)
    except OSError:
        raise ValueError("custody receipt root refused") from None
    if (not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o700
            or info.st_uid != os.getuid() or root.parent != CUSTODY_DIR or canonical != root):
        raise ValueError("custody receipt root refused")
    payload = json.dumps({
        "schemaVersion": CUSTODY_SCHEMA, "slot": REAL_PREFIX, "runId": run_id, "planSha256": plan_sha,
        "root": str(root), "rootDev": str(info.st_dev), "rootIno": str(info.st_ino), "rootUid": str(info.st_uid),
    }, sort_keys=True, separators=(",", ":")).encode("ascii") + b"\n"
    target = CUSTODY_DIR / (CUSTODY_PREFIX + run_id + ".json")
    try:
        fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    except OSError:
        raise ValueError("custody receipt refused") from None
    with os.fdopen(fd, "wb") as handle:
        handle.write(payload)
        handle.flush()
        os.fsync(handle.fileno())
    dir_fd = os.open(target.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(dir_fd)
    finally:
        os.close(dir_fd)
    return target


def public_supervisor_result(*, schema, run_id, debited, node_exited, keeper_exited, owned_root_removed,
                             owned_namespace_empty, owned_mount_unmounted, failure_phase, operation):
    """The public facts of one supervisor run. It carries no private path.

    The synthetic receipt keeps its exact previous keys. Only the real slot
    reports the separate cleanup facts.
    """
    facts = {"schemaVersion": schema, "runId": run_id, "debited": debited, "nodeExited": node_exited,
             "keeperExited": keeper_exited, "ownedRootRemoved": owned_root_removed}
    if owned_namespace_empty is not None and owned_mount_unmounted is not None:
        facts["ownedNamespaceEmpty"] = owned_namespace_empty
        facts["ownedMountUnmounted"] = owned_mount_unmounted
    facts["failurePhase"] = failure_phase
    facts["operation"] = operation
    return facts


def same_root_identity(root, dev, ino):
    """Whether the path is still the very directory that was created."""
    try:
        info = root.lstat()
    except OSError:
        return False
    return stat.S_ISDIR(info.st_mode) and info.st_dev == dev and info.st_ino == ino


def stop_child(child):
    if child.poll() is None:
        child.terminate()
        try:
            child.wait(timeout=4)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait(timeout=4)


def namespace_empty(owned):
    for child in Path("/proc").iterdir():
        if not child.name.isdecimal() or int(child.name) == os.getpid():
            continue
        try:
            netns = namespace(child.name, "net")
        except (FileNotFoundError, ProcessLookupError):
            continue
        except PermissionError:
            return False
        if netns in owned:
            return False
    return True


def real_tree_empty(plan, owned):
    if os.getpid() != 1 or real_pid1_netns(plan) in owned:
        return False
    # Named children have been joined. Reap adopted, already-exited children;
    # a still-live or otherwise unproved descendant prevents root disposal.
    try:
        while os.waitpid(-1, os.WNOHANG)[0] != 0:
            pass
    except ChildProcessError:
        pass
    return namespace_empty(owned) and all(not entry.name.isdecimal() or entry.name == "1"
                                         for entry in Path("/proc").iterdir())


def probe_node_keeper(plan, keeper):
    # Exercise the same restricted Node-to-nsenter path before the debit.
    child_probe = r"""
const fs=require('fs'), assert=require('node:assert/strict'), [net,user]=process.argv.slice(1);
assert.equal(fs.readlinkSync('/proc/self/ns/net'),net);
assert.equal(fs.readlinkSync('/proc/self/ns/user'),user);
const s=fs.readFileSync('/proc/self/status','ascii');
assert.match(s,/^NoNewPrivs:\s+1$/m);
assert.ok(['Prm','Eff','Amb'].every(k=>new RegExp('^Cap'+k+':\\s+0+$','m').test(s)));
"""
    node_probe = """
const fs=require('fs'), assert=require('node:assert/strict'), cp=require('node:child_process');
const [pid,net,user,probe]=process.argv.slice(1);
assert.equal(fs.readlinkSync('/proc/'+pid+'/ns/net'),net);
assert.equal(fs.readlinkSync('/proc/'+pid+'/ns/user'),user);
assert.notEqual(fs.readlinkSync('/proc/self/ns/net'),net);
cp.execFileSync('/usr/bin/nsenter',['--target',pid,'--user','--net','--preserve-credentials','--',
  '/usr/bin/setpriv','--no-new-privs','--',process.execPath,'-e',probe,net,user],{timeout:4000,stdio:'pipe'});
"""
    subprocess.run([*DROP, plan["nodePath"], "-e", node_probe, str(keeper["pid"]),
                    keeper["netns"], keeper["userns"], child_probe], check=True, env=minimal_env(),
                   timeout=5, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def receive_listener(channel, expected_pid):
    # Verify kernel sender identity and close any received descriptors on a refusal.
    data, ancillary, flags, _ = channel.recvmsg(
        32, socket.CMSG_SPACE(struct.calcsize("3i")) + socket.CMSG_SPACE(array.array("i").itemsize),
        socket.MSG_CMSG_CLOEXEC,
    )
    received, credentials = [], []
    for level, kind, raw in ancillary:
        if level == socket.SOL_SOCKET and kind == socket.SCM_RIGHTS:
            ints = array.array("i")
            ints.frombytes(raw[:len(raw) - len(raw) % ints.itemsize])
            received.extend(ints)
        if level == socket.SOL_SOCKET and kind == socket.SCM_CREDENTIALS and len(raw) == struct.calcsize("3i"):
            credentials.append(struct.unpack("3i", raw))
    if (flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC) or len(received) != 1 or len(credentials) != 1
            or credentials[0][:2] != (expected_pid, os.getuid()) or len(data) != 23
            or not data.startswith(b"order6-listener") or data[-8:] == b"\0" * 8):
        for fd in received:
            os.close(fd)
        raise ValueError("qualification listener transfer refused")
    return received[0], data[-8:]


def mount_pins(plan, root, mounted):
    def mount_readonly(copy, target):
        subprocess.run(["/usr/bin/mount", "--bind", str(copy), str(target)], check=True, stderr=subprocess.DEVNULL)
        mounted.append(target)
        subprocess.run(["/usr/bin/mount", "-o", "remount,bind,ro", str(target)], check=True, stderr=subprocess.DEVNULL)

    for relative, expected in sorted(plan["sourcePins"].items()):
        target = ROOT / relative
        copy = root / relative
        copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(target, copy)
        copy.chmod(target.stat().st_mode & 0o555)
        if digest(copy) != expected:
            raise ValueError("qualification mount source drift")
        mount_readonly(copy, target)

    # Exact local package trees are installed assets, not sources. Reflink
    # where possible; otherwise privately copy this bounded tested runtime.
    if ((ROOT / "apps/chrome-extension/node_modules/playwright").resolve(strict=True) != PLAYWRIGHT
            or (PLAYWRIGHT.parent / "playwright-core").resolve(strict=True) != PLAYWRIGHT_CORE
            or shutil.disk_usage(root).free < 9 * 1024 ** 3):
        raise ValueError("qualification dependency roots or headroom refused")
    total = 0
    for target, expected in DEPENDENCIES.items():
        copy = root / "deps" / target.name
        if target.resolve(strict=True) != target or not target.is_dir():
            raise ValueError("qualification dependency root refused")
        total += sum(child.stat().st_size for child in target.rglob("*") if not child.is_symlink() and child.is_file())
        if total > 1024 ** 3:
            raise ValueError("qualification dependency size refused")
        copy.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["/usr/bin/cp", "-ax", "--reflink=auto", str(target), str(copy)], check=True,
                       stderr=subprocess.DEVNULL)
        material = hashlib.sha256()
        for child in sorted(copy.rglob("*")):
            if child.is_symlink():
                marker = b"L" + child.readlink().as_posix().encode()
            elif child.is_file():
                marker = b"F" + digest(child).encode("ascii")
            else:
                continue
            material.update(child.relative_to(copy).as_posix().encode() + b"\0" + marker + b"\n")
        if material.hexdigest() != expected or shutil.disk_usage(root).free < 8 * 1024 ** 3:
            raise ValueError("qualification dependency snapshot drift or exhausted headroom")
        mount_readonly(copy, target)


def validate_controls(plan):
    for validator in ("verify_v3_execution_control.py", "verify_v3_stage_packet.py"):
        subprocess.run([plan["pythonPath"], "-B", str(ROOT / "scripts" / validator)], check=True,
                       cwd=ROOT, env=minimal_env(), stdout=subprocess.DEVNULL)


def prepare_fixture(plan, browser_root, env, *, real=False):
    role = "--prepare-real-transport-fixture" if real else "--prepare-local-qualification-fixture"
    prepared = subprocess.run(
        [*DROP, plan["nodePath"], str(ENTRY), role, str(browser_root)],
        cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        timeout=min(10, max(0.1, deadline(plan) - time.time())), check=True,
    ).stdout
    if not 0 < len(prepared) <= 1024 or not prepared.isascii() or prepared.count(b"\n") != 1 or not prepared.endswith(b"\n"):
        raise ValueError("qualification fixture receipt framing refused")
    fixture = read_json(prepared)
    if (type(fixture) is not dict or fixture.keys() != {"path", "device", "inode", "treeSha256"}
            or not all(type(value) is str for value in fixture.values()) or not SHA.fullmatch(fixture["treeSha256"])):
        raise ValueError("qualification fixture receipt refused")
    location = Path(fixture["path"])
    if (location.parent != browser_root or str(location) != fixture["path"]
            or not re.fullmatch(r"navia-b5-3-ext-[A-Za-z0-9]{6}", location.name)
            or location.resolve(strict=True) != location or not location.is_dir()):
        raise ValueError("qualification fixture path refused")
    stat = location.stat(follow_symlinks=False)
    if (stat.st_uid != os.getuid() or stat.st_mode & 0o777 != 0o700
            or (str(stat.st_dev), str(stat.st_ino)) != (fixture["device"], fixture["inode"])):
        raise ValueError("qualification fixture root identity refused")
    return fixture


def chrome_stamp(binary):
    info = binary.lstat()
    if not stat.S_ISREG(info.st_mode):
        raise ValueError("qualification browser stamp refused")
    return [str(value) for value in (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)]


def prepare_chromium_wrapper(plan, browser_root, fixture, keeper, env, *, real=False):
    wrapper = browser_root / "chrome-exec"
    binding = json.dumps({"keeper": keeper, "chromeStamp": chrome_stamp(Path(plan["browserPath"])),
                          "profile": str(browser_root / "profile"), "fixture": fixture["path"],
                          "wrapper": str(wrapper)}, separators=(",", ":"), ensure_ascii=True)
    # Node startup marks inherited CDP descriptors close-on-exec; the Python
    # trampoline and its namespace execs preserve Playwright's descriptors.
    suffix = "-real" if real else ""
    trampoline = (f"#!{plan['pythonPath']} -I\nimport os, sys\n"
                  f"os.execv(sys.executable, [sys.executable, '-I', '-B', {str(SUPERVISOR)!r}, "
                  f"'--chromium-wrapper{suffix}', {binding!r}, *sys.argv[1:]])\n").encode("ascii")
    fd = os.open(wrapper, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o700)
    with os.fdopen(fd, "wb") as stream:
        stream.write(trampoline)
    witness = {**identity(wrapper), "sha256": digest(wrapper)}
    probe = subprocess.Popen([*DROP, plan["pythonPath"], "-I", "-B", str(SUPERVISOR), f"--chrome-cdp-probe{suffix}", str(wrapper)],
                             cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL, start_new_session=True)
    probe_passed = False
    try:
        if probe.wait(timeout=min(10, max(0.1, deadline(plan) - time.time()))) != 0:
            raise ValueError("qualification browser pipe probe refused")
        probe_passed = True
    finally:
        # The wrapper's exec chain remains in the probe's own process group.
        if not probe_passed:
            try:
                os.killpg(probe.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            probe.wait(timeout=5)
    if {**identity(wrapper), "sha256": digest(wrapper)} != witness:
        raise ValueError("qualification browser wrapper changed after pipe probe")
    return witness


def chromium_cdp_open():
    for fd in (3, 4):
        info = os.fstat(fd)
        if not os.get_inheritable(fd) or not (stat.S_ISFIFO(info.st_mode) or stat.S_ISSOCK(info.st_mode)):
            raise ValueError("qualification CDP descriptor refused")
    for path in Path("/proc/self/fd").iterdir():
        if path.name.isdecimal() and int(path.name) > 4:
            try:
                os.fstat(int(path.name))
            except OSError as error:
                if error.errno == errno.EBADF:  # scandir's now-closed enumerator
                    continue
                raise
            raise ValueError("qualification browser inherited an extra descriptor")


def chromium_wrapper(raw, argv, *, real=False):
    plan, sha = bound_real_plan() if real else bound_plan()
    plan_path, debit_path = (REAL_PLAN, REAL_DEBIT) if real else (PLAN, DEBIT)
    if (os.environ.get("NAVIA_ORDER6_LOCAL_PLAN_PATH") != str(plan_path)
            or os.environ.get("NAVIA_ORDER6_LOCAL_PLAN_SHA256") != sha):
        raise ValueError("qualification browser plan refused")
    binding = read_json(raw)
    if type(binding) is not dict or binding.keys() != {"keeper", "chromeStamp", "profile", "fixture", "wrapper"}:
        raise ValueError("qualification browser wrapper binding refused")
    keeper = binding["keeper"]
    if (type(keeper) is not dict or keeper.keys() != {"pid", "start", "netns", "userns"}
            or type(keeper["pid"]) is not int or keeper["pid"] <= 1 or process_start(keeper["pid"]) != keeper["start"]
            or any(namespace(keeper["pid"], key) != keeper[key + "ns"] for key in ("net", "user"))):
        raise ValueError("qualification browser keeper refused")
    binary = Path(plan["browserPath"])
    wrapper, fixture, profile = (Path(binding[key]) for key in ("wrapper", "fixture", "profile"))
    root = wrapper.parent
    if (os.getuid() == 0 or not process_unprivileged("self") or binary.resolve(strict=True) != binary
            or chrome_stamp(binary) != binding["chromeStamp"] or wrapper.resolve(strict=True) != wrapper
            or root.parent.parent != Path("/tmp") or root.name != "br" or not root.parent.name.startswith("n6local-")
            or wrapper.name != "chrome-exec" or fixture.parent != root or fixture.resolve(strict=True) != fixture
            or profile != root / "profile"):
        raise ValueError("qualification browser executable or root refused")
    chromium_cdp_open()
    contained = argv[:1] == ["--order6-contained"]
    if real:
        outer = real_pid1_netns(plan)
        if (REAL_COOKIE_ENV in os.environ or REAL_BOOT_ENV in os.environ or keeper["netns"] == outer
                or namespace("self", "net") != (keeper["netns"] if contained else outer)):
            raise ValueError("real browser environment or namespace refused")
    if not real or contained:
        only_loopback()
    if contained:
        argv = argv[1:]
    probe = argv == ["--order6-cdp-probe"]
    if probe:
        if os.path.lexists(debit_path):
            raise ValueError("qualification pipe probe phase refused")
    else:
        worker_plan(real=real)
        required = {"--remote-debugging-": "--remote-debugging-pipe", "--user-data-dir=": f"--user-data-dir={profile}",
                    "--load-extension=": f"--load-extension={fixture}",
                    "--disable-extensions-except=": f"--disable-extensions-except={fixture}"}
        if (not {"--headless", "--mute-audio", "--no-proxy-server"} <= set(argv)
                or any([arg for arg in argv if arg.startswith(prefix)] != [value] for prefix, value in required.items())):
            raise ValueError("qualification browser argv refused")
    python = plan["pythonPath"]
    suffix = "-real" if real else ""
    if not contained:
        if namespace("self", "net") == keeper["netns"]:
            raise ValueError("qualification browser outer namespace refused")
        os.execv("/usr/bin/nsenter", ["nsenter", "--target", str(keeper["pid"]), "--user", "--net",
                 "--preserve-credentials", "--", "/usr/bin/setpriv", "--no-new-privs", "--", python,
                 "-I", "-B", str(SUPERVISOR), f"--chromium-wrapper{suffix}", raw, "--order6-contained", *argv])
    if any(namespace("self", key) != keeper[key + "ns"] for key in ("net", "user")):
        raise ValueError("qualification browser containment refused")
    if probe:
        os.execv(python, [python, "-I", "-B", str(SUPERVISOR), f"--chrome-cdp-probe-terminal{suffix}",
                         keeper["netns"], keeper["userns"]])
    os.execv(binary, [str(binary), *argv])


def chrome_cdp_probe(wrapper, *, real=False):
    plan, _ = bound_real_plan() if real else bound_plan()
    if real:
        verify_real_outer(plan)
        if REAL_COOKIE_ENV in os.environ:
            raise ValueError("real browser probe environment refused")
    location = Path(wrapper)
    info = location.lstat()
    if (os.path.lexists(REAL_DEBIT if real else DEBIT) or not process_unprivileged("self") or not stat.S_ISREG(info.st_mode)
            or info.st_uid != os.getuid() or info.st_mode & 0o777 != 0o700 or info.st_nlink != 1
            or location.resolve(strict=True) != location or location.name != "chrome-exec" or location.parent.name != "br"
            or location.parents[2] != Path("/tmp") or not location.parents[1].name.startswith("n6local-")):
        raise ValueError("qualification pipe probe authority refused")
    ingress, remote_in = socket.socketpair()
    egress, remote_out = socket.socketpair()
    with ingress, remote_in, egress, remote_out:
        read_fd = fcntl.fcntl(remote_in, fcntl.F_DUPFD_CLOEXEC, 10)
        write_fd = fcntl.fcntl(remote_out, fcntl.F_DUPFD_CLOEXEC, 10)
        try:
            pid = os.posix_spawn(wrapper, [wrapper, "--order6-cdp-probe"], os.environ,
                                 file_actions=[(os.POSIX_SPAWN_DUP2, read_fd, 3),
                                               (os.POSIX_SPAWN_DUP2, write_fd, 4)])
        finally:
            os.close(read_fd)
            os.close(write_fd)
        remote_in.close()
        remote_out.close()
        reaped = False
        try:
            ingress.sendall(b"cdp3")
            ingress.shutdown(socket.SHUT_WR)
            egress.settimeout(5)
            output = egress.makefile("rb")
            with output:
                observed = output.read(64)
            _, status = os.waitpid(pid, 0)
            reaped = True
            if status != 0 or observed != f"cdp4:{pid}\n".encode("ascii"):
                raise ValueError("qualification pipe probe result refused")
        finally:
            if not reaped:
                try:
                    os.kill(pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                os.waitpid(pid, 0)
    return 0


def chrome_cdp_probe_terminal(netns, userns, *, real=False):
    if real:
        plan, _ = bound_real_plan()
        if real_pid1_netns(plan) == netns or REAL_COOKIE_ENV in os.environ:
            raise ValueError("real browser terminal provenance refused")
    if (os.path.lexists(REAL_DEBIT if real else DEBIT) or not process_unprivileged("self") or namespace("self", "net") != netns
            or namespace("self", "user") != userns):
        raise ValueError("qualification pipe probe terminal refused")
    only_loopback()
    chromium_cdp_open()
    with os.fdopen(3, "rb") as stream:
        if stream.read(5) != b"cdp3":
            raise ValueError("qualification pipe probe payload refused")
    reply = f"cdp4:{os.getpid()}\n".encode("ascii")
    return 0 if os.write(4, reply) == len(reply) else 1


def real_runtime_receipt(runtime, observed):
    def count(value, low, high):
        return type(value) is int and low <= value <= high

    if (type(observed) is not dict or observed.keys() != {"metadataSends", "mediaSends"}
            or any(value is not None and not count(value, 0, maximum)
                   for value, maximum in zip((observed["metadataSends"], observed["mediaSends"]), (32, 2), strict=True))):
        return False
    unknown = observed == {"metadataSends": None, "mediaSends": None}
    if runtime is None:
        return unknown
    if (type(runtime) is not dict or runtime.keys() != {"schemaVersion", "phase", "diagnostic", "taskCleanupProved"}
            or runtime["schemaVersion"] != "navia-order6-diagnostic/internal-v1"
            or runtime["phase"] not in {
                "binding_refused", "admission_refused", "deadline", "lease_refused", "coordinator_refused",
                "cleanup_incomplete", "cancelled", "unknown", "candidate_ranking_refused",
                "candidate_validated_without_permit", "permit_not_sent", "ipc_frame_refused",
                "source_or_projection_refused", "pre_permit_transport_refused", "transport_failed_after_permit",
                "remux_failed", "observation_complete", "direct_observation_unproved", "remux_observation_unproved",
            } or (runtime["taskCleanupProved"] is not None and type(runtime["taskCleanupProved"]) is not bool)):
        return False
    evidence = runtime["diagnostic"]
    complete = runtime["phase"] == "observation_complete"
    if evidence is None:
        return unknown and runtime["phase"] not in {
            "observation_complete", "direct_observation_unproved", "remux_observation_unproved",
        }
    if (type(evidence) is not dict or evidence.keys() != {"parentSelection", "requestFacts", "transport", "observation",
                                                         "childExitObserved", "leaseCredentialsReleased"}
            or type(evidence["childExitObserved"]) is not bool
            or (evidence["leaseCredentialsReleased"] is not None and type(evidence["leaseCredentialsReleased"]) is not bool)
            or evidence["parentSelection"] not in {None, "no_candidate", "frame_rejected", "candidate_validated",
                                                     "ranking_refused", "verified_permit_not_sent", "permit_sent"}
            or evidence["transport"] not in {None, "complete", "configuration_refused", "selection_refused",
                                             "request_refused", "http_failed", "response_invalid", "response_read_failed",
                                             "native_download_failed", "tool_failed", "remux_failed", "cancelled", "deadline"}
            or evidence["observation"] not in {None, "complete", "not_entered", "descriptor_unproved", "selection_unproved",
                                               "postprocessor_unproved", "output_unproved", "direct_video_refused",
                                               "direct_audio_refused", "direct_serialization_refused", "remux_missing",
                                               "remux_invalid", "remux_failure", "size_exhausted", "time_exhausted",
                                               "child_exit_unproved", "cancelled", "deadline"}):
        return False
    facts = evidence["requestFacts"]
    if facts is None:
        return unknown and not complete
    if (type(facts) is not dict or facts.keys() != {"candidateSubmitted", "permitAccepted", "metadataSends",
                                                   "mediaSends", "railsCompleted"}
            or not evidence["childExitObserved"] or type(facts["candidateSubmitted"]) is not bool
            or type(facts["permitAccepted"]) is not bool or not count(facts["metadataSends"], 0, 32)
            or not count(facts["mediaSends"], 0, 2) or not count(facts["railsCompleted"], 0, facts["mediaSends"])
            or facts["mediaSends"] - facts["railsCompleted"] > 1
            or (facts["candidateSubmitted"] and facts["metadataSends"] == 0)
            or (facts["permitAccepted"] and (not facts["candidateSubmitted"] or evidence["parentSelection"] != "permit_sent"))
            or (facts["mediaSends"] > 0 and not facts["permitAccepted"])
            or any(facts[key] != value for key, value in observed.items())):
        return False
    return not complete or (runtime["taskCleanupProved"] is True and evidence["transport"] == "complete"
                            and evidence["observation"] == "complete" and evidence["leaseCredentialsReleased"] is True
                            and facts["permitAccepted"] and facts["mediaSends"] == facts["railsCompleted"] > 0)


def worker_receipt(raw, *, real=False):
    if (not 0 < len(raw) <= 8192
            or (real and (not raw.isascii() or raw.count(b"\n") != 1 or not raw.endswith(b"\n")
                          or any(not 32 <= byte <= 126 for byte in raw[:-1])))):
        return None
    value = read_json(raw)
    keys = WORKER_KEYS | {"observedRequests", "publicIdentityOutcome", "workspaceOutcome"} if real else WORKER_KEYS
    schema = "navia-order6-real-transport-worker/v1" if real else "navia-order6-local-qualification-worker/v1"
    closed = "closed" if real else "qualified"
    if (type(value) is not dict or value.keys() != keys or value["schemaVersion"] != schema
            or value["status"] not in {closed, "refused", "cleanup_unproved"}
            or value["phase"] not in {"prerequisites", "admission", "identity", "allocation", "isolation",
                                      "runtime", "workspace", "broker", "handoff", "observed"}
            or any(type(value[key]) is not bool for key in WORKER_FLAGS)):
        return None
    runtime, effects = value["runtimeResult"], value["effects"]
    if not real and runtime is not None and (
        type(runtime) is not dict or runtime.keys() != {"schemaVersion", "phase", *RUNTIME_FLAGS}
        or runtime["schemaVersion"] != "navia-order6-qualification/internal-v1"
        or runtime["phase"] not in {"fixture_consumed", "fixture_refused", "binding_refused", "admission_refused",
                                    "lease_refused", "deadline", "cancelled", "cleanup_incomplete", "unknown"}
        or any(runtime[key] is not None and type(runtime[key]) is not bool for key in RUNTIME_FLAGS)
    ):
        return None
    limits = REAL_EFFECTS if real else LOCAL_EFFECTS
    if effects is not None and (
        type(effects) is not dict or effects.keys() != limits.keys()
        or any(type(count) is not int or not 0 <= count <= limits[key] for key, count in effects.items())
    ):
        return None
    startup = value["runtimeStartup"]
    if startup is not None:
        if (type(startup) is not dict or startup.keys() != {*STARTUP_FLAGS, "childCode", "parentCode", "terminal"}
                or any(type(startup[key]) is not bool for key in STARTUP_FLAGS)
                or (startup["spawnFailed"] and startup["spawnObserved"])
                or (startup["bootstrapSent"] and not startup["spawnObserved"])
                or (startup["readyAccepted"] and (not startup["bootstrapSent"] or startup["parentCode"] is not None))
                or any(startup[name] is not None and (type(startup[name]) is not str or startup[name] not in codes)
                       for name, codes in (("childCode", STARTUP_CHILD_CODES), ("parentCode", STARTUP_PARENT_CODES)))):
            return None
        terminal = startup["terminal"]
        if (type(terminal) is not dict or terminal.keys() != {"observed", "exitCode", "signal"}
                or type(terminal["observed"]) is not bool or (terminal["observed"] and not startup["spawnObserved"])
                or (terminal["exitCode"] is not None and (type(terminal["exitCode"]) is not int or not 0 <= terminal["exitCode"] <= 255))
                or (terminal["signal"] is not None and (type(terminal["signal"]) is not str or terminal["signal"] not in signal.Signals.__members__))
                or (terminal["exitCode"] is not None and terminal["signal"] is not None)
                or (not terminal["observed"] and (terminal["exitCode"] is not None or terminal["signal"] is not None))):
            return None
    if real:
        outcome = value["publicIdentityOutcome"]
        workspace = value["workspaceOutcome"]
        if ((outcome is not None and (type(outcome) is not str
                                     or (outcome != "accepted" and outcome not in PUBLIC_IDENTITY_REFUSALS)))
                or (workspace is not None and (type(workspace) is not str
                                               or workspace not in WORKSPACE_OUTCOMES))
                or (workspace is not None
                    and value["phase"] not in {"workspace", "broker", "handoff", "observed"})
                or (value["status"] == "closed" and workspace != "established")
                or not real_runtime_receipt(runtime, value["observedRequests"])
                or (effects is not None and (effects["publicIdentityRequests"] != int(outcome is not None)
                       or ((effects["browserStarts"] or effects["runtimeStarts"]) and outcome != "accepted")
                       or (effects["cookieReadAttempts"] and (startup is None or not startup["readyAccepted"]))))
                or (startup is not None and startup["readyAccepted"] and startup["childCode"] is not None)):
            return None
        if outcome in PUBLIC_IDENTITY_REFUSALS and (
            value["phase"] != "identity" or value["status"] == "closed" or startup is not None or runtime is not None
            or value["browserIsolationProved"] or value["brokerRuntimeBound"]
            or effects != {key: int(key == "publicIdentityRequests") for key in REAL_EFFECTS}
        ):
            return None
        if value["status"] == "closed" and (
            not all(value[key] for key in WORKER_FLAGS) or outcome != "accepted" or effects != REAL_EFFECTS
            or runtime is None or startup is None or not startup["terminal"]["observed"] or not startup["readyAccepted"]
        ):
            return None
        return value
    if value["status"] == "qualified" and (
        not all(value[key] for key in WORKER_FLAGS) or value["phase"] != "observed"
        or runtime is None or runtime["phase"] != "fixture_consumed"
        or not all(runtime[key] is True for key in RUNTIME_FLAGS) or effects != LOCAL_EFFECTS
        or startup is None or not startup["terminal"]["observed"] or not startup["readyAccepted"]
        or startup["childCode"] != "ready_sent"
    ):
        return None
    return value


def read_real_worker(node, payload, until):
    # At most PIPE_BUF bytes in the sole request; read at most one closed result.
    frame = len(payload).to_bytes(4, "big") + payload
    with node.stdin as ingress:
        if len(frame) > os.fpathconf(ingress.fileno(), "PC_PIPE_BUF") or ingress.write(frame) != len(frame):
            raise ValueError("real worker capsule write refused")
    result = bytearray()
    with node.stdout as egress:
        while len(result) <= 8192:
            remaining = until - time.time()
            if remaining <= 0 or not select.select([egress], [], [], remaining)[0]:
                raise ValueError("real worker result deadline")
            chunk = os.read(egress.fileno(), 8193 - len(result))
            if not chunk:
                node.wait(timeout=max(0.001, until - time.time()))
                return worker_receipt(bytes(result), real=True)
            result.extend(chunk)
    raise ValueError("real worker result too large")


def run_contained(host_netns, *, real=False):
    if (os.getpid() != 1 or not re.fullmatch(r"net:\[[1-9][0-9]+\]", host_netns)
            or (namespace("self", "net") == host_netns) != real):
        raise ValueError("qualification outer namespace refused")
    bound = bound_real_plan if real else bound_plan
    plan_path, debit_path = (REAL_PLAN, REAL_DEBIT) if real else (PLAN, DEBIT)
    plan, sha = bound()
    if real:
        if os.getuid() == 0 or real_pid1_netns(plan) != host_netns:
            raise ValueError("real private PID/mount namespace refused")
    else:
        only_loopback()
    verify_build(plan, real=real)
    validate_controls(plan)
    if shutil.disk_usage("/tmp").free < 8 * 1024 ** 3 or os.path.lexists(debit_path):
        raise ValueError("qualification storage or one-use debit refused")
    root = Path(tempfile.mkdtemp(prefix="n6local-", dir="/tmp"))
    root_stat = root.lstat()
    root_dev, root_ino = root_stat.st_dev, root_stat.st_ino
    runtime_root, browser_root = root / "rt", root / "br"
    runtime_root.mkdir(mode=0o700)
    browser_root.mkdir(mode=0o700)
    parent, child = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
    keeper_proc = node_proc = None
    result = None
    phase = "sealed_snapshot"
    failure = None
    safe_cleanup = node_started = False
    debit = None
    debit_uncertain = False
    mounted = []
    owned_namespaces = set() if real else {namespace("self", "net")}
    try:
        if real:
            # The custody receipt binds the owned root and the run before any
            # credential use. It is private, exclusive and outside the
            # repository, and it is retained even when a proof stays unknown.
            phase = "custody_receipt"
            write_custody_receipt(root, plan["runId"], sha)
        phase = "sealed_snapshot"
        mount_pins(plan, root / "sealed", mounted)
        node_probe = r"const s=require('fs').readFileSync('/proc/self/status','ascii');if(!/^NoNewPrivs:\s+1$/m.test(s)||!['Prm','Eff','Amb','Bnd'].every(k=>new RegExp('^Cap'+k+':\\s+0+$','m').test(s)))process.exit(1)"
        subprocess.run([*DROP, plan["nodePath"], "-e", node_probe], check=True, env=minimal_env(), timeout=5)
        env = {**minimal_env(), "HOME": str(browser_root), "TMPDIR": str(browser_root),
               "NAVIA_ORDER6_LOCAL_PLAN_SHA256": sha, "NAVIA_ORDER6_LOCAL_PLAN_PATH": str(plan_path)}
        if real:
            env.update({key: namespace("self", name) for name, key in REAL_OUTER_NS_ENV.items()})
        phase = "fixture_preparation"
        fixture = prepare_fixture(plan, browser_root, env, real=real)
        phase = "keeper_listener"
        with parent, child:
            parent.settimeout(5)
            parent.setsockopt(socket.SOL_SOCKET, socket.SO_PASSCRED, 1)
            keeper_proc = subprocess.Popen([
                "/usr/bin/unshare", "--user", "--map-current-user", "--keep-caps", "--net",
                plan["pythonPath"], "-I", "-B", str(SUPERVISOR), "--keeper", str(child.fileno()),
            ], pass_fds=(child.fileno(),), env=minimal_env(), stderr=subprocess.DEVNULL)
            child.close()
            received, keeper_cookie = receive_listener(parent, keeper_proc.pid)
            with socket.socket(fileno=received) as listener:
                outer = {name + "ns": namespace("self", name) for name in ("net", "user")}
                pid = keeper_proc.pid
                owned_keeper = {"pid": pid, "start": process_start(pid), **{
                    name + "ns": namespace(pid, name) for name in ("net", "user")
                }}
                if (outer["netns"] == owned_keeper["netns"] or not listener.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN)
                        or listener.getsockname() != ("127.0.0.1", 17861)
                        or listener.getsockopt(socket.SOL_SOCKET, 71, 8) != keeper_cookie
                        or not process_unprivileged(pid)):
                    raise ValueError("qualification listener identity refused")
                owned_namespaces.add(owned_keeper["netns"])
                probe_node_keeper(plan, owned_keeper)
                phase = "cdp_descriptors"
                wrapper = prepare_chromium_wrapper(plan, browser_root, fixture, owned_keeper, env, real=real)
                phase = "admission"
                if bound() != (plan, sha):
                    raise ValueError("qualification authority changed before debit")
                cookie_path = verify_real_cookie_metadata(plan) if real else None
                debit_bytes = debit_payload(plan["runId"], sha, real=real)
                debit_ref = {"path": str(debit_path), "sha256": hashlib.sha256(debit_bytes).hexdigest()}
                control = {
                    "schemaVersion": ("navia-order6-real-transport-launch/v1" if real
                                      else "navia-order6-local-qualification-launch/v1"),
                    "plan": {key: value for key, value in plan.items() if key != "sourcePins"},
                    "runtimeRoot": str(runtime_root), "browserRoot": str(browser_root), "extensionRoot": str(EXTENSION),
                    "fixture": fixture,
                    "wrapper": wrapper,
                    "keeper": owned_keeper, "outer": outer,
                    "listener": {"fd": listener.fileno(), **identity(listener.fileno()),
                                 "netnsCookie": listener.getsockopt(socket.SOL_SOCKET, 71, 8).hex()},
                    "supervisor": {"pid": os.getpid(), "start": process_start(os.getpid())},
                    "debit": debit_ref,
                }
                payload = json.dumps(control, ensure_ascii=True, separators=(",", ":"), allow_nan=False).encode("ascii")
                if not 0 < len(payload) <= 4092:
                    raise ValueError("qualification capsule too large")
                try:
                    write_debit(debit_bytes, real=real)
                except OSError:
                    if real and os.path.lexists(debit_path):
                        debit_uncertain = True
                    raise
                debit = debit_ref
                phase = "worker"
                role = "--real-transport-worker" if real else "--local-qualification-worker"
                worker_env = {**env, REAL_COOKIE_ENV: cookie_path} if real else env
                node_proc = subprocess.Popen([*DROP, plan["nodePath"], str(ENTRY), role],
                                             cwd=ROOT, env=worker_env, pass_fds=(listener.fileno(),), stdin=subprocess.PIPE,
                                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True)
                node_started = True
                if real:
                    result = read_real_worker(node_proc, payload, deadline(plan))
                else:
                    output, _ = node_proc.communicate(len(payload).to_bytes(4, "big") + payload,
                                                      timeout=max(0.1, deadline(plan) - time.time()))
                    result = worker_receipt(output)
                safe_cleanup = (type(result) is dict and result.get("ownedProcessesClosed") is True)
    except (OSError, ValueError, TypeError, KeyError, OverflowError, subprocess.SubprocessError):
        failure = phase
    finally:
        parent.close()
        child.close()
        if node_proc is not None and node_proc.poll() is None:
            os.killpg(node_proc.pid, signal.SIGKILL)
            node_proc.wait(timeout=5)
        if keeper_proc is not None:
            try:
                keeper_proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                stop_child(keeper_proc)
        no_owned_processes = real_tree_empty(plan, owned_namespaces) if real else namespace_empty(owned_namespaces)
        safe_cleanup = safe_cleanup and no_owned_processes
        unmounted = True
        for target in reversed(mounted):
            result_close = subprocess.run(["/usr/bin/umount", str(target)], stderr=subprocess.DEVNULL)
            unmounted = result_close.returncode == 0 and unmounted
        safe_cleanup = safe_cleanup and unmounted
        released = no_owned_processes and unmounted and (not node_started or safe_cleanup)
        if real:
            # The owned root is released only when it is still the very
            # directory that was created. Its contents are never opened.
            released = released and same_root_identity(root, root_dev, root_ino)
        if released:
            shutil.rmtree(root)
    clean = not root.exists()
    schema = "navia-order6-real-transport-supervisor-result/v1" if real else "navia-order6-local-supervisor-result/v1"
    print(json.dumps(public_supervisor_result(
        schema=schema, run_id=plan["runId"],
        debited=None if real and debit_uncertain else debit is not None,
        node_exited=node_proc is not None and node_proc.poll() is not None,
        keeper_exited=keeper_proc is not None and keeper_proc.poll() is not None,
        owned_root_removed=clean,
        owned_namespace_empty=no_owned_processes if real else None,
        owned_mount_unmounted=unmounted if real else None,
        failure_phase=failure, operation=result), separators=(",", ":")))
    return 0 if (safe_cleanup and clean and result.get("status") == ("closed" if real else "qualified")
                 and node_proc.returncode == 0 and keeper_proc.returncode == 0) else 1


def main():
    args = sys.argv[1:]
    if len(args) == 2 and args[0] in {"--keeper", "--keeper-listener"}:
        return (keeper if args[0] == "--keeper" else keeper_listener)(int(args[1]))
    if len(args) == 2 and args[0] in {"--contained", "--contained-real"}:
        return run_contained(args[1], real=args[0] == "--contained-real")
    if args in (["--fingerprint"], ["--fingerprint-real"]):
        return print_fingerprint(real=args[0] == "--fingerprint-real")
    if len(args) >= 3 and args[0] in {"--chromium-wrapper", "--chromium-wrapper-real"}:
        return chromium_wrapper(args[1], args[2:], real=args[0] == "--chromium-wrapper-real")
    if len(args) == 2 and args[0] in {"--chrome-cdp-probe", "--chrome-cdp-probe-real"}:
        return chrome_cdp_probe(args[1], real=args[0] == "--chrome-cdp-probe-real")
    if len(args) == 3 and args[0] in {"--chrome-cdp-probe-terminal", "--chrome-cdp-probe-terminal-real"}:
        return chrome_cdp_probe_terminal(args[1], args[2], real=args[0] == "--chrome-cdp-probe-terminal-real")
    if len(args) == 4 and args[0] in {"--runtime", "--runtime-confined", "--runtime-real"}:
        return run_runtime(args[1:], confined=args[0] != "--runtime", real=args[0] == "--runtime-real")
    if args not in (["--qualify"], ["--qualify-real"]):
        raise ValueError("unsupported local qualification entry")
    real = args == ["--qualify-real"]
    plan, sha = bound_real_plan() if real else bound_plan()
    verify_build(plan, real=real)
    validate_controls(plan)
    env = minimal_env()
    if real:
        if os.path.lexists(REAL_DEBIT) or bound_real_plan() != (plan, sha):
            raise ValueError("real one-use admission refused")
        env[REAL_COOKIE_ENV] = verify_real_cookie_metadata(plan)
    return subprocess.run([
        "/usr/bin/unshare", "--user", "--map-current-user", "--keep-caps", *([] if real else ["--net"]), "--mount", "--pid",
        "--fork", "--kill-child", "--mount-proc", "--propagation", "private",
        plan["pythonPath"], "-I", "-B", str(SUPERVISOR), "--contained-real" if real else "--contained", namespace("self", "net"),
    ], cwd=ROOT, env=env).returncode


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, TypeError, KeyError, IndexError, OverflowError, subprocess.SubprocessError):
        schema = ("navia-order6-real-transport-supervisor-result/v1" if sys.argv[1:2] in
                  (["--qualify-real"], ["--contained-real"]) else "navia-order6-local-supervisor-result/v1")
        print(json.dumps({"schemaVersion": schema, "status": "refused_or_unproved"}, separators=(",", ":")))
        raise SystemExit(1)
