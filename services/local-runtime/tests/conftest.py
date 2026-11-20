from __future__ import annotations

import atexit
import os
import shutil
import tempfile
from pathlib import Path


# navia_runtime.app creates process-global SQLite stores, sandboxes and
# caches at import time.  Keep every pytest module away from the user's
# real roots, including legacy tests that intentionally call
# settings_store.clear().
#
# GC-B6AE-C test-root isolation: the roots are bound UNCONDITIONALLY to the
# single owned pytest root.  An inherited ambient value (a decoy, a previous
# run or the default) must never win: the app reads exactly these five
# variable owners.
_PYTEST_RUNTIME_ROOT = Path(tempfile.mkdtemp(prefix="navia-pytest-runtime-"))
_PYTEST_MEDIA_TASKS = _PYTEST_RUNTIME_ROOT / "media-tasks"
_PYTEST_MEDIA_ASR_TASKS = _PYTEST_RUNTIME_ROOT / "media-asr-tasks"
_PYTEST_DOWNLOAD_CACHE = _PYTEST_RUNTIME_ROOT / "media-downloads"
_PYTEST_PROVIDER_DB = _PYTEST_RUNTIME_ROOT / "provider" / "vision-provider.sqlite3"

for _directory in (
    _PYTEST_RUNTIME_ROOT,
    _PYTEST_MEDIA_TASKS,
    _PYTEST_MEDIA_ASR_TASKS,
    _PYTEST_DOWNLOAD_CACHE,
    _PYTEST_PROVIDER_DB.parent,
):
    _directory.mkdir(parents=True, exist_ok=True)

# The five ACTUAL owners of the app, bound unconditionally.
os.environ["NAVIA_DB_PATH"] = str(_PYTEST_RUNTIME_ROOT / "navia.sqlite3")
os.environ["NAVIA_MEDIA_TASK_ROOT"] = str(_PYTEST_MEDIA_TASKS)
os.environ["NAVIA_MEDIA_ASR_TASK_ROOT"] = str(_PYTEST_MEDIA_ASR_TASKS)
os.environ["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"] = str(_PYTEST_DOWNLOAD_CACHE)
os.environ["NAVIA_VISION_PROVIDER_DB_PATH"] = str(_PYTEST_PROVIDER_DB)
# The older alias is kept only because an existing owner consumes it; it
# points at the SAME owned ASR task subtree.
os.environ["NAVIA_ASR_TASK_ROOT"] = str(_PYTEST_MEDIA_ASR_TASKS)


# The verified operator mode.  AFTER the five owned roots are bound, the
# ALREADY LOADED genuine sitecustomize guard and its version marker are
# RECOGNIZED here.  The guard is NEVER imported to activate it: only
# sys.modules is inspected.
#
# * both absent  -> the normal factory is preserved and NOTHING is bound;
# * both present -> the verified operator mode;
# * partial, malformed or mismatched -> this refuses IMMEDIATELY.
import sys

import binding_acquisition_fixture as _owned_fixture

_BOOTSTRAP_STATE = _owned_fixture.operator_bootstrap_state()
if _BOOTSTRAP_STATE["state"] == "verified":
    # Under the verified operator mode the vision secret factory is bound to
    # a fresh ORDINARY memory store BEFORE any application collection, so
    # the eager application import never reaches the native credential store.
    # The native classes, their constructors and their storage_kind stay
    # real, the native access is never retried and no operating system proof
    # is faked.
    _owned_fixture.bind_memory_secret_factories()


@atexit.register
def _cleanup_pytest_runtime_root() -> None:
    shutil.rmtree(_PYTEST_RUNTIME_ROOT, ignore_errors=True)
