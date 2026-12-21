from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

from navia_runtime.modules.media_companion.acquisition import TaskArtifactSandbox
from navia_runtime.modules.media_companion.vision import FrameExtractionError, FrameExtractor, VisionMediaBinding


TASK_ID = "media_task_55555555555555555555555555555555"
SOURCE = "portal:synthetic:clip:1"
PAYLOAD = b"synthetic-video-bytes-" * 64
PROBE_STDOUT = json.dumps({"streams": [{"width": 640, "height": 360}], "format": {"duration": "3.000"}})


class RecordingRunner:
    """Synthetic ffprobe/ffmpeg stand-in: no external binary is executed."""

    def __init__(self, *, during_ffmpeg=None) -> None:
        self.probe_calls = 0
        self.ffmpeg_calls = 0
        self.during_ffmpeg = during_ffmpeg

    def __call__(self, command, **kwargs):
        if "-show_entries" in command:
            self.probe_calls += 1
            return subprocess.CompletedProcess(command, 0, PROBE_STDOUT, "")
        self.ffmpeg_calls += 1
        if self.during_ffmpeg is not None:
            self.during_ffmpeg()
        destination = Path(command[-1])
        frame = np.zeros((360, 640, 3), dtype=np.uint8)
        cv2.imwrite(str(destination), frame)
        return subprocess.CompletedProcess(command, 0, "", "")


def setup_binding(tmp_path: Path):
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    artifact = sandbox.write_bytes(TASK_ID, "video", PAYLOAD)
    binding = VisionMediaBinding(TASK_ID, SOURCE, artifact, hashlib.sha256(PAYLOAD).hexdigest(), 3000)
    return sandbox, binding


def new_extractor(sandbox: TaskArtifactSandbox, runner: RecordingRunner) -> FrameExtractor:
    return FrameExtractor(sandbox, ffmpeg_binary=sys.executable, ffprobe_binary=sys.executable, runner=runner)


def count_sha_calls(monkeypatch: pytest.MonkeyPatch) -> list[Path]:
    calls: list[Path] = []
    original = FrameExtractor._sha256

    def wrapper(path):
        calls.append(Path(path))
        return original(path)

    monkeypatch.setattr(FrameExtractor, "_sha256", staticmethod(wrapper))
    return calls


def test_same_immutable_source_is_verified_once_for_many_extracts(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    sandbox, binding = setup_binding(tmp_path)
    runner = RecordingRunner()
    extractor = new_extractor(sandbox, runner)
    sha_calls = count_sha_calls(monkeypatch)

    first_path, first_probe = extractor.bind(binding)
    frames = [extractor.extract(binding, 100 * index) for index in range(5)]

    assert runner.probe_calls == 1
    assert len(sha_calls) == 1
    assert runner.ffmpeg_calls == 5
    assert first_path == sandbox.private_path(TASK_ID, binding.artifact)
    assert (first_probe.duration_ms, first_probe.width_px, first_probe.height_px) == (3000, 640, 360)
    assert all((frame.width_px, frame.height_px) == (640, 360) for frame in frames)
    assert extractor.bind(binding)[1] == first_probe
    assert runner.probe_calls == 1


def test_stat_change_invalidates_the_cached_verification(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    sandbox, binding = setup_binding(tmp_path)
    runner = RecordingRunner()
    extractor = new_extractor(sandbox, runner)
    sha_calls = count_sha_calls(monkeypatch)

    extractor.bind(binding)
    media_path = sandbox.private_path(TASK_ID, binding.artifact)
    metadata = media_path.stat()
    os.utime(media_path, ns=(metadata.st_atime_ns, metadata.st_mtime_ns + 1_000_000))

    probe = extractor.bind(binding)[1]
    assert runner.probe_calls == 2
    assert len(sha_calls) == 2
    assert probe.duration_ms == 3000


def test_same_size_byte_change_is_rejected_and_not_cached(tmp_path: Path) -> None:
    sandbox, binding = setup_binding(tmp_path)
    runner = RecordingRunner()
    extractor = new_extractor(sandbox, runner)
    extractor.bind(binding)

    media_path = sandbox.private_path(TASK_ID, binding.artifact)
    with media_path.open("r+b") as handle:
        handle.write(b"X")

    for _ in range(2):
        with pytest.raises(FrameExtractionError) as raised:
            extractor.bind(binding)
        assert raised.value.code == "MEDIA_BINDING_INVALID"
    assert runner.probe_calls == 1


def test_source_change_during_extraction_is_detected_and_invalidated(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    sandbox, binding = setup_binding(tmp_path)
    media_path = sandbox.private_path(TASK_ID, binding.artifact)

    def mutate() -> None:
        metadata = media_path.stat()
        os.utime(media_path, ns=(metadata.st_atime_ns, metadata.st_mtime_ns + 1_000_000))

    runner = RecordingRunner(during_ffmpeg=mutate)
    extractor = new_extractor(sandbox, runner)
    sha_calls = count_sha_calls(monkeypatch)
    extractor.bind(binding)

    with pytest.raises(FrameExtractionError) as raised:
        extractor.extract(binding, 500)
    assert raised.value.code == "MEDIA_BINDING_INVALID"

    extractor.bind(binding)
    assert len(sha_calls) == 2
    assert runner.probe_calls == 2


def test_symlinked_source_is_rejected(tmp_path: Path) -> None:
    sandbox, binding = setup_binding(tmp_path)
    media_path = sandbox.private_path(TASK_ID, binding.artifact)
    decoy = tmp_path / "decoy.media"
    decoy.write_bytes(PAYLOAD)
    media_path.unlink()
    media_path.symlink_to(decoy)

    with pytest.raises(FrameExtractionError) as raised:
        new_extractor(sandbox, RecordingRunner()).bind(binding)
    assert raised.value.code == "MEDIA_BINDING_INVALID"


def test_distinct_bindings_are_verified_separately(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    sandbox, binding = setup_binding(tmp_path)
    runner = RecordingRunner()
    extractor = new_extractor(sandbox, runner)
    sha_calls = count_sha_calls(monkeypatch)

    extractor.bind(binding)
    other = VisionMediaBinding(
        binding.task_id,
        binding.source_identity,
        binding.artifact,
        binding.media_sha256,
        2950,
    )
    assert extractor.bind(other)[1].duration_ms == 3000
    assert runner.probe_calls == 2
    assert len(sha_calls) == 2

    out_of_tolerance = VisionMediaBinding(
        binding.task_id,
        binding.source_identity,
        binding.artifact,
        binding.media_sha256,
        1000,
    )
    with pytest.raises(FrameExtractionError) as raised:
        extractor.bind(out_of_tolerance)
    assert raised.value.code == "MEDIA_BINDING_INVALID"
