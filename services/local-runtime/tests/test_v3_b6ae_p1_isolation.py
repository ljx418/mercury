"""GC-B6AE P1: the decode sandbox is a real, kernel enforced boundary.

Every assertion in this module is measured *inside* the sandbox.  A missing
capability is a failure, never a skipped pass.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from navia_runtime.modules.media_companion.display_representation import capability
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox,
    SandboxLimits,
)

WORKER_MARKER = "/dp/worker.py"


def _worker_pids() -> list:
    """Return the host pids of every live sandbox worker."""

    found = []
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        try:
            with open(f"/proc/{entry}/cmdline", "rb") as handle:
                cmdline = handle.read().split(b"\x00")
        except OSError:
            continue
        if any(part.decode("utf-8", "replace") == WORKER_MARKER for part in cmdline):
            found.append(int(entry))
    return found


@pytest.fixture(scope="module")
def sandbox(tmp_path_factory):
    work_root = tmp_path_factory.mktemp("b6ae-isolation-work")
    return DecodeSandbox(work_root=work_root, timeout_ms=120000)


def test_capability_receipt_is_positive(sandbox, tmp_path):
    """Every required isolation fact is measured and proven."""

    decoy = tmp_path / "external-media.mkv"
    decoy.write_bytes(b"this is not a media file but it looks like one")
    outcome = sandbox.probe(external_media_paths=[decoy])
    assert outcome.ok, (outcome.error_code, outcome.detail)

    receipt = capability.build_capability_receipt(outcome.probe or {})
    assert receipt["verdict"] == "supported", receipt["reasons"]
    assert receipt["missingFacts"] == []
    for fact in capability.REQUIRED_FACTS:
        assert receipt["facts"][fact] is True, fact

    probe = receipt["probe"]
    assert probe["socketCreated"] is False
    assert probe["socketErrno"] == 1  # EPERM
    assert probe["etcReadable"] is False
    assert probe["mntReadable"] is False
    assert probe["externalMediaOpened"] is False
    assert probe["pidNamespaceInitPid"] == 1
    assert probe["addressSpaceLimit"] == str(SandboxLimits().address_space_bytes)
    assert probe["fileSizeLimit"] == str(SandboxLimits().file_size_bytes)
    assert receipt["decoder"]["versions"]["pyav"] == "19.0.1"
    assert receipt["decoder"]["libraryContent"]["contentSha256"]


def test_worker_inherits_only_the_standard_descriptors(sandbox):
    """No unrelated file descriptor reaches the decode worker."""

    outcome = sandbox.probe(probe_case="descriptors")
    assert outcome.ok
    descriptors = (outcome.probe or {}).get("inheritedDescriptors")
    assert descriptors is not None
    assert set(descriptors) <= {0, 1, 2}


def test_memory_limit_is_enforced_by_the_kernel(sandbox):
    """A 512 MiB allocation inside a 1 GiB address space fails."""

    outcome = sandbox.probe(probe_case="memory")
    assert outcome.ok
    case = (outcome.probe or {}).get("case") or {}
    assert case.get("allocationRefused") is True


def test_output_file_size_limit_is_enforced_by_the_kernel(sandbox):
    """A file larger than the sealed PNG limit cannot be written."""

    outcome = sandbox.probe(probe_case="fileSize")
    assert outcome.ok
    case = (outcome.probe or {}).get("case") or {}
    assert case.get("writeRefused") is True


def test_parent_death_stops_the_worker(tmp_path):
    """When the Runtime dies the decode worker dies with it."""

    helper = tmp_path / "holder.py"
    helper.write_text(
        "import sys\n"
        "sys.path.insert(0, {services!r})\n"
        "from pathlib import Path\n"
        "from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox\n"
        "sandbox = DecodeSandbox(work_root=Path({root!r}), timeout_ms=600000)\n"
        "sandbox.probe(probe_case='hold', probe_hold_seconds=120.0)\n".format(
            services=str(Path(__file__).resolve().parents[1]),
            root=str(tmp_path / "work"),
        ),
        encoding="utf-8",
    )
    before = set(_worker_pids())
    process = subprocess.Popen(
        [sys.executable, str(helper)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    try:
        deadline = time.monotonic() + 60
        started = set()
        while time.monotonic() < deadline:
            started = set(_worker_pids()) - before
            if started:
                break
            time.sleep(0.2)
        assert started, "the sandbox worker never started"
        os.kill(process.pid, 9)
        process.wait(timeout=30)
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            alive = set(_worker_pids()) & started
            if not alive:
                break
            time.sleep(0.2)
        assert not (set(_worker_pids()) & started), "the decode worker outlived its parent"
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=30)


def test_missing_source_is_refused_before_any_worker(sandbox, tmp_path):
    """An absent source never starts a decode."""

    from navia_runtime.modules.media_companion.display_representation.isolation import SandboxError

    with pytest.raises(SandboxError) as raised:
        sandbox.decode(
            source_path=tmp_path / "absent.mkv",
            windows=[{"chapter_index": 0, "start_ms": 0, "end_ms": 1000}],
            timeline={},
        )
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"
