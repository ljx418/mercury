"""Physical PNG transfer boundaries and real post-decode counter retention.

The large-PNG tests replace only the child-output boundary, not filesystem
operations or PNG encoding. The small counter-retention tests use the real
namespace decoder. These are distinct proofs, with no skipped capabilities.
"""

from __future__ import annotations

import errno
import hashlib
import os
import stat
from pathlib import Path

import numpy as np
import pytest

from display_fixtures import build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import isolation, pixels, worker
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox, DecodeWindow, SandboxError, SandboxLimits, SandboxOutcome,
)
from navia_runtime.modules.media_companion.display_representation.storage import StorageLimits


@pytest.fixture(scope="module")
def legal_pngs():
    # No disk fixture copy: authored pixels and PNG payloads live only in RAM
    # until the child-output boundary writes their one owned staging inode.
    rng = np.random.default_rng(6179)
    payloads = []
    for _ in range(12):
        rgb = rng.integers(0, 256, size=(1280, 1280, 3), dtype=np.uint8)
        payload = pixels.encode_png(rgb, 1280, 1280)
        decoded, width, height = pixels.decode_png_rgb24(payload)
        assert (width, height) == (1280, 1280)
        assert np.array_equal(decoded, rgb)
        assert 0 < len(payload) <= SandboxLimits().png_bytes
        payloads.append(payload)
    assert sum(map(len, payloads)) > 56 * 1024**2
    assert sum(map(len, payloads)) < StorageLimits().display_reservation_bytes
    return tuple(payloads)


def _tree_bytes(root):
    logical = allocated = 0
    for path in root.rglob("*"):
        metadata = path.lstat()
        if stat.S_ISREG(metadata.st_mode):
            assert metadata.st_nlink == 1
            logical += metadata.st_size
            allocated += metadata.st_blocks * 512
    return logical, allocated


@pytest.mark.parametrize("fault", ["none", "cleanup", "exdev-after-first", "cancel-after-first", "fsync-after-first"])
def test_twelve_legal_pngs_never_duplicate_physical_owned_tree_bytes(
    tmp_path, monkeypatch, legal_pngs, fault
):
    operation = tmp_path / "operation"
    output = operation / "frames"
    source = tmp_path / "source-boundary"
    source.write_bytes(b"owned child-output boundary, not a decoder fixture")
    sandbox = DecodeSandbox(venv_lib_dir=tmp_path / "lib")
    sandbox.bind_owned_work_root(operation)
    cancelled = {"value": False}
    sandbox.bind_cancel_check(lambda: cancelled["value"])
    snapshots, moves, attempts = [], [], []
    replace, write_bytes, rmtree, fsync = os.replace, Path.write_bytes, isolation.shutil.rmtree, os.fsync

    def sample(label):
        logical, allocated = _tree_bytes(operation)
        snapshots.append((label, logical, allocated))
        cap = StorageLimits().display_reservation_bytes
        assert logical <= cap and allocated <= cap

    def write(path, payload):
        result = write_bytes(path, payload)
        if path.is_relative_to(operation):
            sample("write")
        return result

    def child(root, payload, descriptor, **kwargs):
        (root / "owned-control.json").write_bytes(b'{"owned":true}')
        frames = []
        for index, png in enumerate(legal_pngs):
            name = f"frame-{index:02d}.png"
            (root / "out" / name).write_bytes(png)
            frames.append({"pngFilename": name, "pngSha256": hashlib.sha256(png).hexdigest(),
                           "byteLength": len(png)})
        return SandboxOutcome(status="ok", frames=frames)

    def move(before, after):
        before, after = Path(before), Path(after)
        attempts.append((before, after))
        if fault == "exdev-after-first" and len(attempts) == 2:
            raise OSError(errno.EXDEV, "owned cross-filesystem boundary")
        original = before.stat()
        sample("before-move")
        replace(before, after)
        assert not os.path.lexists(before)
        moved = after.stat()
        assert (moved.st_dev, moved.st_ino, moved.st_size) == (
            original.st_dev, original.st_ino, original.st_size
        )
        moves.append((before, after))
        sample("after-move")
        if fault == "cancel-after-first":
            cancelled["value"] = True

    def sync(descriptor):
        if fault == "fsync-after-first" and moves and stat.S_ISDIR(os.fstat(descriptor).st_mode):
            raise OSError("owned directory durability fault")
        fsync(descriptor)

    def remove(root):
        assert Path(root) == sandbox.owned_scratch
        sample("before-cleanup")
        if fault != "none":
            raise PermissionError("owned exact scratch cleanup fault")
        rmtree(root)
        sample("after-cleanup")

    def no_copy(*args, **kwargs):
        pytest.fail("owned PNG transfer must not have a cross-filesystem copy fallback")

    monkeypatch.setattr(Path, "write_bytes", write)
    monkeypatch.setattr(sandbox, "_run_child", child)
    monkeypatch.setattr(isolation.os, "replace", move)
    monkeypatch.setattr(isolation.os, "fsync", sync)
    monkeypatch.setattr(isolation.shutil, "rmtree", remove)
    for name in ("copyfile", "copy", "copy2", "move"):
        monkeypatch.setattr(isolation.shutil, name, no_copy)
    arguments = dict(source_path=source, windows=[DecodeWindow(i, i * 100, (i + 1) * 100) for i in range(12)],
                     timeline={}, output_dir=output)
    if fault == "none":
        outcome = sandbox.decode(**arguments)
        assert outcome.ok and sandbox.cleanup_complete is True
        assert not os.path.lexists(sandbox.owned_scratch)
    else:
        with pytest.raises(SandboxError) as raised:
            sandbox.decode(**arguments)
        assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
        assert sandbox.cleanup_complete is False and sandbox.owned_scratch.is_dir()
    expected_moves = 1 if fault.endswith("after-first") else 12
    assert len(moves) == expected_moves
    assert len(attempts) == (2 if fault == "exdev-after-first" else expected_moves)
    for before, after in moves:
        assert not os.path.lexists(before) and after.is_file()
    sample("terminal")
    assert max(row[1] for row in snapshots) > 56 * 1024**2
    assert max(row[2] for row in snapshots) > 0
    assert _tree_bytes(operation)[0] == sum(map(len, legal_pngs)) + (0 if fault == "none" else len(b'{"owned":true}'))
    assert len(list(operation.rglob("*.png"))) == 12
    if fault == "cancel-after-first":
        assert sandbox.cancelled


@pytest.mark.parametrize("over", [False, True])
def test_prior_read_charge_uses_original_allowance_and_real_worker_reader(tmp_path, monkeypatch, over):
    source = tmp_path / "source"
    source.write_bytes(b"abcdefgh")
    sandbox = DecodeSandbox(venv_lib_dir=tmp_path / "lib", work_root=tmp_path / "work",
                            limits=SandboxLimits(input_bytes_read=8))
    sandbox.bind_input_read_charge(3)

    def read_boundary(root, payload, descriptor, **kwargs):
        assert payload["limits"]["inputBytesRead"] == 5
        reader = worker.CountingSource(os.dup(descriptor), payload["limits"]["inputBytesRead"])
        try:
            assert reader.read(5) == b"abcde"
            if over:
                with pytest.raises(worker.WorkerError) as raised:
                    reader.read(1)
                assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
                return SandboxOutcome(status="error", error_code=raised.value.code,
                                      counters={"inputBytesRead": reader.bytes_read})
            return SandboxOutcome(status="ok", counters={"inputBytesRead": reader.bytes_read})
        finally:
            reader.close()

    monkeypatch.setattr(sandbox, "_run_child", read_boundary)
    outcome = sandbox.decode(source_path=source, windows=[DecodeWindow(0, 0, 100)], timeline={})
    assert outcome.ok is not over
    assert outcome.counters["inputBytesRead"] == 5  # Decode only, never the prior verification charge.
    assert 3 + outcome.counters["inputBytesRead"] == 8
    assert sandbox._limits.input_bytes_read == 8


def test_read_charge_one_over_fails_before_decode_or_scratch_creation(tmp_path):
    sandbox = DecodeSandbox(venv_lib_dir=tmp_path / "lib", limits=SandboxLimits(input_bytes_read=8))
    sandbox.bind_input_read_charge(8)
    with pytest.raises(SandboxError) as raised:
        sandbox.bind_input_read_charge(9)
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert sandbox.owned_scratch is None and sandbox.cleanup_complete is None


@pytest.fixture(scope="module")
def small_real_clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("real-postdecode-counters"), frame_count=6, fps=10)


@pytest.mark.parametrize("fault", ["collection", "scratch-cleanup"])
def test_real_small_decode_counters_survive_postdecode_failure(tmp_path, monkeypatch, small_real_clip, fault):
    sandbox = DecodeSandbox(work_root=tmp_path / "operation", timeout_ms=120000)
    observed = []
    run_child = sandbox._run_child

    def measure(*args, **kwargs):
        outcome = run_child(*args, **kwargs)
        assert outcome.ok, (outcome.error_code, outcome.detail)
        observed.append(dict(outcome.counters))
        return outcome

    def collection_failure(*args):
        raise SandboxError("DISPLAY_DECODE_FAILED", "owned post-decode collection fault")

    def removal_failure(root):
        assert Path(root) == sandbox.owned_scratch
        raise PermissionError("owned post-decode removal fault")

    monkeypatch.setattr(sandbox, "_run_child", measure)
    if fault == "collection":
        monkeypatch.setattr(sandbox, "_collect_frames", collection_failure)
    else:
        monkeypatch.setattr(isolation.shutil, "rmtree", removal_failure)
    timeline = {"kind": "affine-v1", "streamIndex": 0, "origin": {"numerator": "0", "denominator": "1"},
                "sectionOffset": {"numerator": "0", "denominator": "1"},
                "sourceDuration": {"numerator": "3", "denominator": "5"}, "mappingReceiptSha256": "0" * 64}
    with pytest.raises(SandboxError) as raised:
        sandbox.decode(source_path=Path(small_real_clip["path"]), windows=[DecodeWindow(0, 0, 500)],
                       timeline=timeline, output_dir=tmp_path / "operation" / "frames")
    assert raised.value.code == ("DISPLAY_CLEANUP_FAILED" if fault == "scratch-cleanup" else "DISPLAY_DECODE_FAILED")
    assert len(observed) == 1 and raised.value.counters == observed[0]
    assert raised.value.counters["decodedFrames"] > 0
    assert raised.value.counters["inputBytesRead"] > 0
    assert raised.value.counters["pngCount"] == 1
    assert sandbox.cleanup_complete is (fault == "collection")
