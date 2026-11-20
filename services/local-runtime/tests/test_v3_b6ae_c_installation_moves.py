"""Measure the installer transfer, not semantic admission or publication."""

import errno
import os
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

from test_v3_b6ae_c_sandbox_physical_moves import legal_pngs, _tree_bytes
from navia_runtime.modules.media_companion.display_representation import service as owner
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant, StorageLimits


@pytest.mark.parametrize("fault", ["none", "exdev-after-first", "fsync-after-first"])
def test_installation_keeps_one_reserved_physical_png_copy(tmp_path, monkeypatch, legal_pngs, fault):
    root = tmp_path / "owned"
    staging = root / "staging"
    staging.mkdir(parents=True)
    accountant = DisplayStorageAccountant(tmp_path / "accounting")
    reservation = accountant.reserve(scope="display", task_id="media_task_" + "a" * 32)
    cap = StorageLimits().display_reservation_bytes
    assert accountant.task_usage("media_task_" + "a" * 32) == cap
    frames = []
    for index, payload in enumerate(legal_pngs):
        source = staging / f"{index}.png"
        source.write_bytes(payload)
        frames.append(SimpleNamespace(frame_id=f"frame-{index}", png_path=source))
    service = object.__new__(owner.DisplayRepresentationService)
    service._generations_root = root / "generations"
    service._cleanup_reserved_milliseconds = 5000
    now = time.monotonic_ns()
    operation = {"operationStartedMonotonicNs": now, "operationDeadlineMonotonicNs": now + 120_000_000_000}
    snapshots, moves, attempts = [], [], []
    replace, fsync = os.replace, os.fsync

    def sample():
        logical, allocated = _tree_bytes(root)
        snapshots.append((logical, allocated))
        assert logical <= cap and allocated <= cap

    def transfer(source, destination):
        source, destination = Path(source), Path(destination)
        if source.suffix != ".png":
            return replace(source, destination)
        attempts.append((source, destination))
        sample()
        if fault == "exdev-after-first" and len(attempts) == 2:
            raise OSError(errno.EXDEV, "owned filesystem boundary")
        before = source.stat()
        replace(source, destination)
        assert not source.exists()
        after = destination.stat()
        assert (before.st_dev, before.st_ino, before.st_size) == (after.st_dev, after.st_ino, after.st_size)
        moves.append((source, destination))
        sample()

    def sync(descriptor):
        if fault == "fsync-after-first" and moves:
            raise OSError("owned installation durability fault")
        return fsync(descriptor)

    def no_copy(*args, **kwargs):
        pytest.fail("installation must not duplicate its reservation through a copy fallback")

    monkeypatch.setattr(owner.os, "replace", transfer)
    monkeypatch.setattr(owner.os, "fsync", sync)
    monkeypatch.setattr(owner.shutil, "copyfile", no_copy)
    arguments = ("media_task_" + "a" * 32, "00000000-0000-4000-8000-000000000001",
                 {"ownedPhysicalTransferBoundary": True}, frames, staging)
    if fault == "none":
        service._install_generation(*arguments, operation=operation)
        assert len(moves) == 12
        assert not list(staging.glob("*.png"))
    else:
        with pytest.raises(OSError) as raised:
            service._install_generation(*arguments, operation=operation)
        if fault == "exdev-after-first":
            assert raised.value.errno == errno.EXDEV
        else:
            assert str(raised.value) == "owned installation durability fault"
        assert len(moves) == 1
    sample()
    assert max(value[0] for value in snapshots) > 56 * 1024**2
    assert len(list(root.rglob("*.png"))) == 12
    # A failed transfer has not proved deletion: the charge stays owned.
    assert accountant.task_usage("media_task_" + "a" * 32) == cap
    assert reservation
