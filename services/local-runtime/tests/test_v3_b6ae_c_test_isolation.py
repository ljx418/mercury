"""GC-B6AE-C: the test-root isolation regression.

The runtime application opens its stores, its sandboxes and its caches at
IMPORT time.  A pytest run must therefore never inherit an ambient root:
the five ACTUAL owners are bound unconditionally to the owned pytest root.

The regression starts an ISOLATED pytest subprocess whose ambient
environment points at DECOY owned directories and proves that the imported
application globals use the owned pytest roots instead.  Only root and
schema metadata are observed; no private content, no key value and no media
is read, and no default root is read, swept or deleted.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

TESTS_ROOT = Path(__file__).resolve().parent
# The inner probe is a test function of the ALLOWED fixture module.  That
# module does not match the `test_*` pattern, so the suite never collects
# it; the isolated run below names it explicitly.
PROBE_ARGV = [
    sys.executable,
    "-m",
    "pytest",
    "tests/display_fixtures.py::test_isolation_probe",
    "-q",
    "-p",
    "no:cacheprovider"
]

#: The five ACTUAL owners of the application roots.
OWNED_VARIABLES = (
    "NAVIA_DB_PATH",
    "NAVIA_MEDIA_TASK_ROOT",
    "NAVIA_MEDIA_ASR_TASK_ROOT",
    "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT",
    "NAVIA_VISION_PROVIDER_DB_PATH",
)


def _decoy_environment(root: Path) -> dict[str, str]:
    """Return an ambient environment that points at DECOY owned roots."""

    environment = dict(os.environ)
    for name in OWNED_VARIABLES:
        environment.pop(name, None)
    decoys = root / "decoys"
    environment["NAVIA_ISOLATION_DECOY_ROOTS"] = os.pathsep.join(
        [
            str(decoys / "database"),
            str(decoys / "media-tasks"),
            str(decoys / "media-asr-tasks"),
            str(decoys / "downloads"),
            str(decoys / "provider"),
        ]
    )
    environment["NAVIA_DB_PATH"] = str(decoys / "database" / "navia.sqlite3")
    environment["NAVIA_MEDIA_TASK_ROOT"] = str(decoys / "media-tasks")
    environment["NAVIA_MEDIA_ASR_TASK_ROOT"] = str(decoys / "media-asr-tasks")
    environment["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"] = str(decoys / "downloads")
    environment["NAVIA_VISION_PROVIDER_DB_PATH"] = str(decoys / "provider" / "vision.sqlite3")
    # The decoy roots are created so that an accidental use is observable.
    for decoy in environment["NAVIA_ISOLATION_DECOY_ROOTS"].split(os.pathsep):
        Path(decoy).mkdir(parents=True, exist_ok=True)
    return environment


def test_the_application_roots_ignore_the_inherited_roots(tmp_path):
    """The imported globals use the owned pytest roots, never the decoys."""

    root = tmp_path / "isolation"
    root.mkdir(parents=True, exist_ok=True)
    environment = _decoy_environment(root)
    result_path = root / "probe.json"
    environment["NAVIA_ISOLATION_PROBE_RESULT"] = str(result_path)

    completed = subprocess.run(
        PROBE_ARGV,
        cwd=str(TESTS_ROOT.parent),
        env=environment,
        capture_output=True,
        text=True,
        timeout=600,
    )
    assert completed.returncode == 0, completed.stdout[-4000:] + completed.stderr[-4000:]
    assert result_path.is_file(), completed.stdout[-2000:]
    payload = json.loads(result_path.read_text(encoding="utf-8"))

    roots = payload["roots"]
    assert set(roots) == {
        "database",
        "mediaTaskRoot",
        "mediaAsrTaskRoot",
        "downloadCacheRoot",
        "visionProviderDb",
    }
    for label, value in roots.items():
        assert value, label
        assert "navia-pytest-runtime-" in value, (label, value)
        for decoy in payload["decoyRoots"]:
            assert not value.startswith(decoy), (label, value)
    # The application really opened its stores in the owned root.
    assert payload["databaseExists"] is True
    assert payload["visionProviderDbExists"] is True
    # The owned root is removed when the isolated run ends.
    owned_root = payload["ownedRoot"]
    assert owned_root
    assert not Path(owned_root).exists()


def test_the_decoy_roots_are_left_untouched(tmp_path):
    """An inherited decoy root is never written to."""

    root = tmp_path / "isolation-decoy"
    root.mkdir(parents=True, exist_ok=True)
    environment = _decoy_environment(root)
    decoys = [Path(value) for value in environment["NAVIA_ISOLATION_DECOY_ROOTS"].split(os.pathsep)]
    result_path = root / "probe.json"
    environment["NAVIA_ISOLATION_PROBE_RESULT"] = str(result_path)

    completed = subprocess.run(
        PROBE_ARGV,
        cwd=str(TESTS_ROOT.parent),
        env=environment,
        capture_output=True,
        text=True,
        timeout=600,
    )
    assert completed.returncode == 0, completed.stdout[-4000:] + completed.stderr[-4000:]
    for decoy in decoys:
        assert decoy.is_dir()
        assert list(decoy.iterdir()) == [], decoy


def test_the_current_process_is_already_isolated():
    """This process already runs inside the owned pytest roots."""

    for name in OWNED_VARIABLES:
        value = os.environ.get(name)
        assert value, name
        assert "navia-pytest-runtime-" in value, (name, value)


@pytest.mark.parametrize("name", OWNED_VARIABLES)
def test_every_owner_is_bound_to_the_owned_root(name):
    """Each of the five owners points into the same owned root."""

    value = Path(os.environ[name])
    # The database FILE only exists once the application opened it; the
    # owned parent always exists.
    assert value.parent.exists(), (name, value)
    root = next(
        path for path in [value, *value.parents] if path.name.startswith("navia-pytest-runtime-")
    )
    assert root.is_dir()
    for other in OWNED_VARIABLES:
        other_value = Path(os.environ[other])
        assert other_value == root or root in other_value.parents or other_value in root.parents
