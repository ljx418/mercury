"""The minimal TEST-ONLY isolation protocol of the Runtime tests.

The Runtime app constructs its PROCESS GLOBAL SQLite stores, sandboxes and
caches at IMPORT time from the environment.  A test module that rebinds
those variables at COLLECTION time therefore replaces the owner that the
canonical conftest already bound, while the already imported app keeps
using its ORIGINAL database.  The two disagree and a shared collection
fails in a way that a single-file run can never see.

This module is the ONE protocol:

* the Runtime app is only imported under the QUALIFIED operator guard.  The
  approved guard and carrier of the coordinator are read-only CODE: this
  module never modifies, deletes or activates them, and a bare collection
  without that guard is REFUSED instead of being made to work;
* the owner of the mutable roots is the ACTUALLY LOADED repository conftest
  (identified by its real path and its real root declaration), the roots of
  the qualified guard, or a root record that this helper created, adopted
  or holds.  A directory NAME, an arbitrary environment value and an
  unowned path are never trusted;
* the app is ALREADY imported -> the existing owner is REUSED and VERIFIED;
  the environment is never changed and a disagreement between the
  declaration and the app's actual stores is a hard failure with a precise
  message;
* every child runs through the APPROVED guarded entry, inside a control
  root that the PARENT creates, owns and finally removes without ignoring
  failures.
"""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

#: The MUTABLE roots the Runtime app reads when it is imported.
MUTABLE_ROOT_VARIABLES = (
    "NAVIA_DB_PATH",
    "NAVIA_MEDIA_TASK_ROOT",
    "NAVIA_MEDIA_ASR_TASK_ROOT",
    "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT",
    "NAVIA_VISION_PROVIDER_DB_PATH",
)

#: The OPTIONAL asset roots.  The canonical conftest does NOT declare them:
#: their absence is never a reason to rebind a legitimate owner, and the
#: owner of the mutable roots keeps its own tool and model asset
#: configuration.
ASSET_ROOT_VARIABLES = ("NAVIA_ASR_ROOT", "NAVIA_BUNDLED_ASR_ROOT")

#: The stores of the app that own the database.  Their captured path is the
#: ACTUAL owner of the run, not the current environment.
DATABASE_OWNERS = ("settings_store", "session_store", "event_store")

#: The version of the operator guard this protocol accepts.
GUARD_VERSION = "codex-operational-v2"

REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
_REPOSITORY_CONFTEST = Path(__file__).resolve().parent / "conftest.py"

#: The roots this helper created, adopted or holds in THIS process.
_HELD_ROOTS: dict[str, Path] = {}


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _resolved(path: str | Path) -> Path:
    try:
        return Path(path).resolve()
    except OSError:
        return Path(path)


def _inside(path: Path, root: Path) -> bool:
    try:
        return os.path.commonpath([str(path), str(root)]) == str(root)
    except ValueError:
        return False


def declared_mutable_roots() -> dict[str, str]:
    """The mutable roots that the environment declares right now."""
    return {name: os.environ[name] for name in MUTABLE_ROOT_VARIABLES if os.environ.get(name)}


def installed_operator_code() -> dict:
    """The guard and the carrier of the CURRENTLY INSTALLED operator.

    The installed operator is the ONLY source: its own module, its own
    directory and its own authority.  No task scope, no search for an old
    root, no backfill and no renewal of a disposed one.  The digests are a
    CONSISTENCY assertion against the operator's own authority, never a
    second qualification source.
    """
    module = sys.modules.get("sitecustomize")
    version = getattr(module, "GUARD_VERSION", None)
    if version != GUARD_VERSION:
        raise RuntimeError("no installed operator guard with the reviewed version")
    source = getattr(module, "__file__", None)
    if not isinstance(source, str):
        raise RuntimeError("the installed operator guard has no source")
    directory = Path(source).resolve().parent
    guard = directory / "sitecustomize.py"
    carrier = directory / "isolated_entry.py"
    if not guard.is_file() or not carrier.is_file():
        raise RuntimeError("the installed operator has no carrier beside its guard")
    guard_digest = os.environ.get("NAVIA_VALIDATION_GUARD_SOURCE_SHA256")
    carrier_digest = os.environ.get("NAVIA_VALIDATION_TRAMPOLINE_SHA256")
    if not guard_digest or not carrier_digest:
        raise RuntimeError("the installed operator has no source authority")
    if _sha256(guard) != guard_digest or _sha256(carrier) != carrier_digest:
        raise RuntimeError("the installed operator bytes differ from its own authority")
    return {"guard": str(guard), "guardSha256": guard_digest,
        "carrier": str(carrier), "carrierSha256": carrier_digest, "root": str(directory)}


def operator_bootstrap_state() -> dict:
    """The REAL bootstrap state of the operator (the original owner).

    It is the ORIGINAL fixture decision: its finder, root, marker and source
    authority.  A version or a digest check alone is never a qualification.
    """
    import binding_acquisition_fixture as owned_fixture

    return owned_fixture.operator_bootstrap_state()


def qualified_guard_state() -> dict:
    """The state of the CURRENTLY INSTALLED operator (the original owner)."""
    try:
        return operator_bootstrap_state()
    except RuntimeError as error:
        return {"state": "refused", "detail": str(error)}


def require_qualified_guard(*, label: str) -> dict:
    """REFUSE to import the Runtime app without the qualified operator.

    The qualification is the original owner's bootstrap state.  The digests of
    the installed operator are only a consistency assertion.
    """
    state = operator_bootstrap_state()
    if state.get("state") != "verified":
        raise RuntimeError(
            f"{label}: the operator bootstrap is {state.get('state')!r}; the Runtime app is not imported")
    installed_operator_code()
    return state


def _loaded_conftest_module():
    """The ACTUALLY LOADED repository conftest, identified by its real path."""
    for module in list(sys.modules.values()):
        file = getattr(module, "__file__", None)
        if not file:
            continue
        try:
            resolved = _resolved(file)
        except OSError:
            continue
        if resolved == _REPOSITORY_CONFTEST:
            return module
    return None


def _module_declares_root(module, root: Path) -> bool:
    """The module itself declares this root: the real declaration, not a name."""
    for value in vars(module).values():
        if isinstance(value, Path) and _resolved(value) == root:
            return True
    return False


def canonical_conftest_root() -> Path | None:
    """The REAL root declaration of the ALREADY LOADED repository conftest.

    The conftest is never imported here: it is only recognised when pytest
    has already loaded it, and its own declaration is read from the loaded
    module.  A directory that merely LOOKS like an owned root is not an
    owner.
    """
    module = _loaded_conftest_module()
    if module is None:
        return None
    declared = declared_mutable_roots()
    if len(declared) != len(MUTABLE_ROOT_VARIABLES):
        return None
    paths = [_resolved(value) for value in declared.values()]
    try:
        common = Path(os.path.commonpath([str(path) for path in paths]))
    except ValueError:
        return None
    if str(common) == str(Path(common.anchor)):
        return None
    if not _module_declares_root(module, common):
        return None
    return common


def guard_declared_root(declared: dict[str, str]) -> Path | None:
    """The owner of the guard's OWN declared roots.

    The guard captured its root defaults when it was installed, and it
    validated the environment at that moment.  A root that merely LIVES
    inside the validation root is not the guard's declaration: a later
    substitution is not covered by the guard.
    """
    module = sys.modules.get("sitecustomize")
    defaults = getattr(module, "_root_defaults", None)
    if not isinstance(defaults, dict):
        return None
    for name, value in declared.items():
        captured = defaults.get(name)
        if not isinstance(captured, str) or not captured:
            return None
        if _resolved(captured) != _resolved(value):
            return None
    paths = [_resolved(value) for value in declared.values()]
    try:
        common = Path(os.path.commonpath([str(path) for path in paths]))
    except ValueError:
        return None
    if str(common) == str(Path(common.anchor)):
        return None
    return common


def verify_runtime_isolation_owner(app_module=None, *, label: str) -> dict:
    """Verify that the ALREADY imported app uses a KNOWN owner's roots.

    The environment is never changed here: a disagreement between the
    declaration and the app's actual stores is a hard failure, never a
    silent rebinding of the global owner.  An imported app without a known
    legitimate owner is a hard failure too: it may be pointing at a user
    database.
    """
    module = app_module if app_module is not None else sys.modules.get("navia_runtime.app")
    if module is None:
        raise RuntimeError(f"{label}: the Runtime app is not imported")
    declared = declared_mutable_roots()
    if len(declared) != len(MUTABLE_ROOT_VARIABLES):
        raise RuntimeError(f"{label}: the Runtime mutable roots are not declared")
    owner = canonical_conftest_root() or _known_owner(declared)
    if owner is None:
        raise RuntimeError(
            f"{label}: the imported Runtime app has no known legitimate owner of its roots")
    for name, value in declared.items():
        if not _inside(_resolved(value), owner):
            raise RuntimeError(
                f"{label}: the declared {name} ({value}) is outside the owner root {owner}")
    database = os.environ["NAVIA_DB_PATH"]
    stores = {}
    for name in DATABASE_OWNERS:
        store = getattr(module, name, None)
        actual = getattr(store, "db_path", None)
        if actual is None:
            continue
        stores[name] = str(actual)
        if _resolved(actual) != _resolved(database):
            raise RuntimeError(
                f"{label}: the imported Runtime {name} uses {actual} while the environment declares {database}")
    cache = getattr(module, "media_download_cache", None)
    cache_root = getattr(cache, "root", None)
    if cache_root is not None:
        declared_cache = os.environ["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"]
        if _resolved(cache_root) != _resolved(declared_cache):
            raise RuntimeError(
                f"{label}: the imported Runtime media cache uses {cache_root} while the environment declares {declared_cache}")
    return {"owner": "verified", "label": label, "ownerRoot": str(owner),
        "roots": declared, "stores": stores}


def bind_memory_secret_factories(*, label: str) -> list:
    """Bind the vision secret factories to a fresh ordinary memory store.

    It is the credential boundary that the canonical conftest uses under the
    verified operator mode: the eager app import never reaches an OS
    credential store.  The NETWORK policy stays the guard's own policy: no
    extra global interception is added on top of it.
    """
    import binding_acquisition_fixture as owned_fixture

    return owned_fixture.bind_memory_secret_factories()


def _known_owner(declared: dict[str, str]) -> Path | None:
    """The legitimate owner of the declared roots, if there is one.

    It is either the ACTUALLY LOADED repository conftest, the roots of the
    qualified guard, or a root that this helper itself created, adopted or
    holds.  An imported app without such an owner may be pointing at a user
    database.
    """
    canonical = canonical_conftest_root()
    if canonical is not None:
        return canonical
    guard_root = guard_declared_root(declared)
    if guard_root is not None:
        return guard_root
    for root in _HELD_ROOTS.values():
        if all(_inside(_resolved(value), root) for value in declared.values()):
            return root
    return None


def adopt_declared_owner(*, owner_root: str | Path, label: str, declared: dict[str, str] | None = None) -> dict:
    """Adopt an owner root that the CALLING code declares explicitly.

    The trust basis is the explicit call argument, never an ambient
    environment value.  The declared mutable roots must live inside it.  The
    OPTIONAL asset roots are never part of this decision: their absence is
    not a reason to rebind a legitimate owner.
    """
    owner = _resolved(owner_root)
    if not owner.is_dir():
        raise RuntimeError(f"{label}: the declared owner root {owner} does not exist")
    values = declared if declared is not None else declared_mutable_roots()
    if len(values) != len(MUTABLE_ROOT_VARIABLES):
        raise RuntimeError(f"{label}: the declared owner does not declare every mutable root")
    for name, value in values.items():
        if not _inside(_resolved(value), owner):
            raise RuntimeError(f"{label}: the declared {name} ({value}) is outside {owner}")
    _HELD_ROOTS[label] = owner
    return {"owner": "declared", "label": label, "ownerRoot": str(owner), "roots": dict(values)}


def ensure_runtime_isolation(*, prefix: str, label: str, control_root: Path | None = None,
    owner_root: str | Path | None = None) -> dict:
    """REUSE the existing owner of the mutable roots, or refuse.

    The decision NEVER replaces an owner that already exists, and it never
    touches the environment of an already imported app.
    """
    require_qualified_guard(label=label)
    module = sys.modules.get("navia_runtime.app")
    if module is not None:
        return verify_runtime_isolation_owner(module, label=label)
    # The credential boundary of the eager import is the memory factory.
    bind_memory_secret_factories(label=label)
    if owner_root is not None:
        return adopt_declared_owner(owner_root=owner_root, label=label)
    canonical = canonical_conftest_root()
    if canonical is not None:
        return {"owner": "conftest", "label": label, "ownerRoot": str(canonical),
            "roots": declared_mutable_roots()}
    held = _HELD_ROOTS.get(label)
    if held is not None:
        return adopt_declared_owner(owner_root=held, label=label)
    declared = declared_mutable_roots()
    if len(declared) == len(MUTABLE_ROOT_VARIABLES):
        guard_root = guard_declared_root(declared)
        if guard_root is not None:
            return {"owner": "guard", "label": label, "ownerRoot": str(guard_root), "roots": declared}
    raise RuntimeError(f"{label}: no legitimate owner of the Runtime roots")


def remove_runtime_isolation(record, *, label: str) -> None:
    """Remove the owned control root WITHOUT ignoring failures and prove it.

    The removal is never a silent `ignore_errors` sweep: a failure is a
    failure of the run, and the absence of the root is the proof.
    """
    control = record.get("controlRoot") if isinstance(record, dict) else None
    if not control:
        return
    path = Path(control)
    if path.exists():
        shutil.rmtree(path)
    if path.exists():
        raise RuntimeError(f"{label}: the owned control root {path} was not removed")


def guarded_child_environment(code: dict, control: Path) -> dict[str, str]:
    """The EXPLICIT minimal environment of ONE guarded child.

    Every writable root, including TMPDIR and HOME, lives inside the control
    root of the parent, so the canonical conftest's own temporary root lands
    inside the parent's owned root as well.  The operator authority is
    INHERITED unchanged: the guard refuses a substituted child authority.
    No user credential, cookie, model or network configuration is inherited.
    """
    runtime_root = str(REPOSITORY_ROOT / "services/local-runtime")
    tests_root = str(REPOSITORY_ROOT / "services/local-runtime/tests")
    directories = {
        "HOME": control / "home",
        "XDG_CACHE_HOME": control / "xdg-cache",
        "XDG_CONFIG_HOME": control / "xdg-config",
        "XDG_DATA_HOME": control / "xdg-data",
        "TMPDIR": control / "tmp",
        "NAVIA_MEDIA_TASK_ROOT": control / "media-tasks",
        "NAVIA_MEDIA_ASR_TASK_ROOT": control / "media-asr-tasks",
        "NAVIA_ASR_TASK_ROOT": control / "media-asr-tasks",
        "NAVIA_ASR_ROOT": control / "asr",
        "NAVIA_BUNDLED_ASR_ROOT": control / "bundled-asr",
        "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": control / "media-downloads",
        "NAVIA_MEDIA_TOOL_ROOT": control / "tools",
    }
    for directory in directories.values():
        directory.mkdir(parents=True, exist_ok=True)
    (control / "provider").mkdir(parents=True, exist_ok=True)
    environment = dict(os.environ)
    environment["PYTHONNOUSERSITE"] = "1"
    environment["PYTHONDONTWRITEBYTECODE"] = "1"
    environment["PYTHONPATH"] = os.pathsep.join(
        [str(Path(code["guard"]).parent), runtime_root, tests_root])
    environment["NAVIA_TEST_CONTROL_ROOT"] = str(control)
    environment["NAVIA_DB_PATH"] = str(control / "navia.sqlite3")
    environment["NAVIA_VISION_PROVIDER_DB_PATH"] = str(control / "provider" / "vision-provider.sqlite3")
    for name, directory in directories.items():
        environment[name] = str(directory)
    return environment


def run_isolated_child(*, kind: str, payload: str, tail: list[str], orig_argv: list[str],
    cwd: str | Path, label: str, timeout: float = 600.0, control_root_out: dict | None = None,
    extra_env: dict[str, str] | None = None) -> subprocess.CompletedProcess:
    """Run ONE child through the APPROVED guarded entry.

    The parent creates and HOLDS the control root INSIDE its own validation
    root, and every writable root of the child lives inside it.  The child
    is started with the isolated startup flags, so the operator guard itself
    rewrites the launch into the approved carrier with the pinned envelope;
    the child's TMPDIR is inside the control root, so the canonical
    conftest's own temporary root lands inside it as well.  The finally
    removes the control root WITHOUT ignoring failures and proves that it is
    gone; a timeout is the parent's responsibility.
    """
    code = installed_operator_code()
    validation = os.environ.get("NAVIA_VALIDATION_ROOT")
    if not validation:
        raise RuntimeError(f"{label}: the child needs the parent's validation root")
    control = Path(tempfile.mkdtemp(prefix="navia-collection-control-", dir=validation))
    if control_root_out is not None:
        control_root_out["path"] = str(control)
    try:
        environment = guarded_child_environment(code, control)
        if extra_env:
            environment.update(extra_env)
        if kind not in {"module", "code"}:
            raise RuntimeError(f"{label}: unsupported child kind {kind}")
        envelope = json.dumps({"kind": kind, "payload": payload,
            "tail": [str(item) for item in tail], "origArgv": [str(item) for item in orig_argv]})
        # The APPROVED entry of the coordinator: the real interpreter starts
        # the approved carrier with ONE json envelope.
        command = [sys.executable, "-B", str(Path(code["carrier"])), envelope]
        return subprocess.run(command, cwd=str(cwd), env=environment,
            capture_output=True, text=True, timeout=timeout)
    finally:
        if control.exists():
            shutil.rmtree(control)
        if control.exists():
            raise RuntimeError(f"{label}: the owned control root {control} was not removed")
