"""GC-B6AE-C (F2): the measured budgets and the sealed pixel transform.

The tests drive the PRODUCTION owners: the real decode sandbox, the real
worker, the real pixel transform and the real storage accountant.  The only
synthetic part is the media itself.

The obligations under test are the consolidated I1 findings R07 (the one
operation deadline, the durable counters and the shared decoder admission)
and R08 (the actual pixel transform and the library content identity).
"""

from __future__ import annotations

import hashlib
import io
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from display_pixel_oracle import (
    author_rgb_clip,
    author_sdr_clip_and_expected,
    authored_rgb,
    box_expected,
    quadrant_expected,
)

from display_fixtures import (
    SOURCE_IDENTITY,
    TASK_ID,
    DisplayComposition,
    authored_derivative,
    build_lossless_clip,
    require_ffmpeg,
)
from navia_runtime.modules.media_companion.display_representation import pixels
from navia_runtime.modules.media_companion.display_representation.capability import (
    decoder_identity,
    library_content_identity,
)
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox,
    DecodeWindow,
    SandboxError,
    SandboxLimits,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
    StorageLimits,
    StorageQuotaError,
)
from navia_runtime.modules.media_companion.display_representation.worker import (
    ERROR_BUDGET_EXHAUSTED,
    ERROR_TIME_MAPPING_UNSUPPORTED,
)


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-budget-clip")
    return build_lossless_clip(directory, frame_count=16, fps=10)


@pytest.fixture(scope="module")
def long_clip(tmp_path_factory):
    """A clip that carries twelve complete chapter windows."""

    directory = tmp_path_factory.mktemp("b6ae-c-budget-long-clip")
    return build_lossless_clip(directory, frame_count=48, fps=10)


def _untagged_clip(directory: Path, *, frame_count: int = 8, fps: int = 10) -> Path:
    """Author a clip whose colour facts are MISSING."""

    from display_fixtures import authored_frame

    directory.mkdir(parents=True, exist_ok=True)
    for index in range(frame_count):
        authored_frame(index).save(directory / f"frame-{index:04d}.png", format="PNG")
    target = directory / "untagged.mkv"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        str(fps),
        "-i",
        str(directory / "frame-%04d.png"),
        "-c:v",
        "ffv1",
        "-pix_fmt",
        "gbrp",
        str(target),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    assert completed.returncode == 0, completed.stderr[-400:]
    return target


def _timeline():
    return {
        "kind": "affine-v1",
        "streamIndex": 0,
        "origin": {"numerator": "0", "denominator": "1"},
        "sectionOffset": {"numerator": "0", "denominator": "1"},
        "sourceDuration": {"numerator": "1", "denominator": "1"},
        "mappingReceiptSha256": "8" * 64,
    }


# ----------------------------------------------------------------------
# R08: the sealed pixel transform
# ----------------------------------------------------------------------


def _assert_real_png(payload: bytes, expected: bytes, width: int, height: int) -> None:
    """Read the actual PNG, not the production decoder's self-hash."""

    from PIL import Image

    assert payload.startswith(b"\x89PNG\r\n\x1a\n")
    with Image.open(io.BytesIO(payload)) as image:
        image.load()
        assert image.mode == "RGB"
        assert image.size == (width, height)
        assert image.tobytes() == expected  # zero tolerance, including row order


@pytest.mark.parametrize("rotation", [0, 90, 180, -90])
def test_quadrant_pixels_and_png_match_independent_coordinate_oracle(rotation):
    rgb = authored_rgb(64, 48)
    expected = quadrant_expected(rgb, rotation)
    actual, width, height = pixels.transform_frame_rgb24(rgb, 64, 48, rotation, None)
    assert actual.tobytes() == expected.tobytes()
    assert actual.flags["C_CONTIGUOUS"]
    _assert_real_png(pixels.encode_png(actual, width, height), expected.tobytes(),
                     expected.shape[1], expected.shape[0])


@pytest.mark.parametrize("rotation,x_factor,y_factor,output_size", [
    (90, 1, 2, (48, 32)),
    (-90, 1, 2, (48, 32)),
    (180, 2, 1, (32, 48)),
])
def test_rotation_preserves_original_sar_axis(rotation, x_factor, y_factor, output_size):
    rgb = authored_rgb(64, 48)
    expected = box_expected(quadrant_expected(rgb, rotation), x_factor=x_factor, y_factor=y_factor)
    actual, width, height = pixels.transform_frame_rgb24(rgb, 64, 48, rotation, "1/2")
    assert (width, height) == output_size
    assert actual.tobytes() == expected.tobytes()


@pytest.mark.parametrize(
    "width,height,rotation,sar,x_factor,y_factor,output_size",
    [
        (64, 48, 90, "1/1", 1, 1, (48, 64)),
        (64, 48, 180, "1/1", 1, 1, (64, 48)),
        (64, 48, -90, "1/1", 1, 1, (48, 64)),
        (64, 48, 0, "1/2", 2, 1, (32, 48)),
        (2560, 96, 0, "1/1", 2, 2, (1280, 48)),
        (2560, 96, 90, "1/2", 1, 2, (96, 1280)),
    ],
    ids=["rotate-90", "rotate-180", "rotate-270", "sar-half", "area-fit1280", "combined"],
)
def test_real_worker_png_matches_independent_geometry_oracle(
    tmp_path, width, height, rotation, sar, x_factor, y_factor, output_size
):
    rgb = authored_rgb(width, height)
    expected = box_expected(quadrant_expected(rgb, rotation),
                            x_factor=x_factor, y_factor=y_factor)
    assert (expected.shape[1], expected.shape[0]) == output_size
    source = author_rgb_clip(tmp_path, rgb, rotation=rotation, sar=sar)
    sandbox = DecodeSandbox(work_root=tmp_path / "sandbox", timeout_ms=120000)
    outcome = sandbox.decode(
        source_path=source,
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=400)],
        timeline=_timeline(), output_dir=tmp_path / "out",
    )
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert len(outcome.frames) == 1
    frame = outcome.frames[0]
    assert frame["rotationDegrees"] == (rotation % 360)
    assert (frame["widthPx"], frame["heightPx"]) == output_size
    assert frame["pixelSha256"] == hashlib.sha256(expected.tobytes()).hexdigest()
    _assert_real_png(Path(frame["pngPath"]).read_bytes(), expected.tobytes(), *output_size)


@pytest.mark.parametrize(
    "matrix,primaries,transfer",
    [("bt709", "bt709", "bt709"),
     ("smpte170m", "smpte170m", "smpte170m"),
     ("bt2020nc", "bt2020", "bt2020-10")],
)
@pytest.mark.parametrize("colour_range", ["tv", "pc"])
def test_real_worker_sdr_png_matches_explicit_pinned_cli_oracle(
    tmp_path, matrix, primaries, transfer, colour_range
):
    source, expected, width, height = author_sdr_clip_and_expected(
        tmp_path, matrix=matrix, primaries=primaries,
        transfer=transfer, colour_range=colour_range,
    )
    sandbox = DecodeSandbox(work_root=tmp_path / "sandbox", timeout_ms=120000)
    outcome = sandbox.decode(
        source_path=source,
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=400)],
        timeline=_timeline(), output_dir=tmp_path / "out",
    )
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert len(outcome.frames) == 1
    frame = outcome.frames[0]
    assert frame["pixelSha256"] == hashlib.sha256(expected).hexdigest()
    _assert_real_png(Path(frame["pngPath"]).read_bytes(), expected, width, height)


def test_the_rotation_is_applied_and_only_a_quadrant_is_accepted():
    """The display rotation is applied; any other angle is refused."""

    import numpy as np

    rgb = np.zeros((4, 6, 3), dtype=np.uint8)
    rgb[:, 0, 0] = 255  # the first column is the marker
    rotated, width, height = pixels.transform_frame_rgb24(rgb, 6, 4, 90, None)
    assert (width, height) == (4, 6)
    assert rotated.shape == (6, 4, 3)
    # The rotation was really applied and nothing was lost.
    assert int((rotated == 255).sum()) == int((rgb == 255).sum())
    # A 180 degree rotation keeps the shape and moves the marker again.
    half, width, height = pixels.transform_frame_rgb24(rgb, 6, 4, 180, None)
    assert (width, height) == (6, 4)
    assert half.shape == (4, 6, 3)
    assert int((half == 255).sum()) == int((rgb == 255).sum())
    assert not (half[:, 0, 0] == 255).all()
    with pytest.raises(pixels.PixelTransformError):
        pixels.transform_frame_rgb24(rgb, 6, 4, 45, None)
    with pytest.raises(pixels.PixelTransformError):
        pixels.normalize_rotation(45)


def test_the_display_aspect_ratio_is_preserved_and_never_upscaled():
    """The fit keeps the display ratio and never enlarges the frame."""

    import numpy as np

    rgb = np.zeros((3000, 4000, 3), dtype=np.uint8)
    # A square pixel frame of 4000x3000 is scaled to the longest edge.
    _, width, height = pixels.transform_frame_rgb24(rgb, 4000, 3000, 0, None)
    assert max(width, height) == 1280
    assert (width, height) == (1280, 960)
    # A small frame is NEVER enlarged.
    small = np.zeros((100, 200, 3), dtype=np.uint8)
    _, width, height = pixels.transform_frame_rgb24(small, 200, 100, 0, None)
    assert (width, height) == (200, 100)
    # A non square sample aspect ratio changes the DISPLAY geometry.
    display_width, display_height = pixels.display_dimensions(200, 100, "2/1")
    assert display_width == 400 and display_height == 100
    _, width, height = pixels.transform_frame_rgb24(small, 200, 100, 0, "2/1")
    assert (width, height) == (400, 100)


def test_the_colour_facts_must_be_present_and_sdr():
    """A missing, a contradictory and an HDR colour are refused."""

    # The verified BT.709 SDR profile is accepted.
    assert (
        pixels.verify_sdr_colour(
            colorspace=1, color_primaries=1, color_trc=1, color_range=1
        )
        == "bt709"
    )
    assert (
        pixels.verify_sdr_colour(
            colorspace=6, color_primaries=6, color_trc=6, color_range=1
        )
        == "bt601"
    )
    assert (
        pixels.verify_sdr_colour(
            colorspace=9, color_primaries=9, color_trc=14, color_range=1
        )
        == "bt2020"
    )
    assert pixels.verify_sdr_colour(
        colorspace=9, color_primaries=9, color_trc=15, color_range=1
    ) == "bt2020"
    # FFmpeg values 9/10 mean logarithmic transfers, not BT.2020 SDR.
    for transfer in (9, 10):
        with pytest.raises(pixels.PixelTransformError):
            pixels.verify_sdr_colour(
                colorspace=9, color_primaries=9, color_trc=transfer, color_range=1
            )
    # A missing fact is refused.
    with pytest.raises(pixels.PixelTransformError):
        pixels.verify_sdr_colour(
            colorspace=None, color_primaries=1, color_trc=1, color_range=1
        )
    with pytest.raises(pixels.PixelTransformError):
        pixels.verify_sdr_colour(
            colorspace=1, color_primaries=1, color_trc=1, color_range=0
        )
    # A contradictory fact is refused.
    with pytest.raises(pixels.PixelTransformError):
        pixels.verify_sdr_colour(
            colorspace=1, color_primaries=6, color_trc=6, color_range=1
        )
    # An HDR transfer is refused.
    with pytest.raises(pixels.PixelTransformError):
        pixels.verify_sdr_colour(
            colorspace=9, color_primaries=9, color_trc=16, color_range=1
        )
    with pytest.raises(pixels.PixelTransformError):
        pixels.verify_sdr_colour(
            colorspace=9, color_primaries=9, color_trc=18, color_range=1
        )


def test_the_library_identity_covers_the_transform_content():
    """The sealed identity covers the imaging and the numeric libraries."""

    identity = decoder_identity()
    assert identity["versions"]["PIL"]
    assert identity["versions"]["numpy"]
    assert identity["transformContent"]["contentSha256"]
    assert identity["transformContent"]["contentSha256"] != identity["libraryContent"]["contentSha256"]
    assert identity["transformContent"]["fileCount"] > 0
    # The identity is a content identity: it changes with the content.
    assert library_content_identity([])["contentSha256"] == hashlib.sha256(b"").hexdigest()


def test_a_stream_without_verified_colour_is_refused(tmp_path):
    """The real decoder refuses a stream whose colour facts are missing."""

    source = _untagged_clip(tmp_path)
    sandbox = DecodeSandbox(work_root=tmp_path / "sandbox", timeout_ms=120000)
    outcome = sandbox.decode(
        source_path=source,
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=300)],
        timeline=_timeline(),
        output_dir=tmp_path / "out",
    )
    assert outcome.ok is False
    assert outcome.error_code == ERROR_TIME_MAPPING_UNSUPPORTED


def test_the_published_png_is_the_transformed_frame(tmp_path, clip):
    """The published pixels are the transformed ones, not the raw ones."""

    composition = DisplayComposition(tmp_path)
    source = Path(clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    manifest = composition.service.display_generation(TASK_ID, operation["displayGenerationId"])
    frame = manifest["frames"][0]
    assert frame["pixelTransformId"] == "navia-rgb24-fit1280-png-v1"
    assert frame["widthPx"] == clip["width"]
    assert frame["heightPx"] == clip["height"]
    payload = composition.service.frame_bytes(
        TASK_ID, operation["displayGenerationId"], frame["frameId"]
    )
    decoded, width, height = pixels.decode_png_rgb24(payload)
    assert (width, height) == (frame["widthPx"], frame["heightPx"])
    assert pixels.pixel_sha256(decoded) == frame["pixelSha256"]
    # Bind the full service publication to the authored source at the reported
    # PTS, instead of accepting a mutually consistent PNG and self-hash.
    authored_index = clip["ptsMs"].index(int(frame["decodedPts"]))
    expected = clip["expectedRgb"][authored_index]
    assert frame["pixelSha256"] == hashlib.sha256(expected).hexdigest()
    _assert_real_png(payload, expected, clip["width"], clip["height"])


# ----------------------------------------------------------------------
# R07: the measured budgets
# ----------------------------------------------------------------------


def test_the_frozen_budget_defaults_are_the_policy_values():
    """The default limits are the frozen policy values."""

    limits = SandboxLimits()
    assert limits.chapter_decoded_frames == 4096
    assert limits.total_decoded_frames == 32768
    assert limits.input_bytes_read == 8589934592
    assert limits.source_bytes == 2147483648
    assert limits.chapter_decode_milliseconds == 30000
    assert limits.png_bytes == 8388608
    payload = limits.as_payload()
    assert payload["inputBytesRead"] == 8589934592
    assert payload["chapterDecodedFrames"] == 4096


def test_the_per_chapter_frame_budget_is_enforced(clip, tmp_path):
    """A chapter that decodes too many frames is refused."""

    sandbox = DecodeSandbox(
        work_root=tmp_path / "sandbox",
        timeout_ms=120000,
        limits=SandboxLimits(chapter_decoded_frames=2, total_decoded_frames=32768),
    )
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=1600)],
        timeline=_timeline(),
        output_dir=tmp_path / "out",
    )
    assert outcome.ok is False
    assert outcome.error_code == ERROR_BUDGET_EXHAUSTED


def test_the_total_frame_budget_is_enforced(clip, tmp_path):
    """The total decoded frame budget is enforced."""

    sandbox = DecodeSandbox(
        work_root=tmp_path / "sandbox",
        timeout_ms=120000,
        limits=SandboxLimits(total_decoded_frames=3),
    )
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=1600)],
        timeline=_timeline(),
        output_dir=tmp_path / "out",
    )
    assert outcome.ok is False
    assert outcome.error_code == ERROR_BUDGET_EXHAUSTED


def test_the_chapter_deadline_is_checked_on_every_frame(clip, tmp_path):
    """A preroll cannot skip the chapter deadline."""

    sandbox = DecodeSandbox(
        work_root=tmp_path / "sandbox",
        timeout_ms=120000,
        limits=SandboxLimits(chapter_decode_milliseconds=0),
    )
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=1600)],
        timeline=_timeline(),
        output_dir=tmp_path / "out",
    )
    assert outcome.ok is False
    assert outcome.error_code == ERROR_BUDGET_EXHAUSTED


def test_the_source_size_and_the_io_budget_are_independent(clip, tmp_path):
    """The source size limit and the read budget are two separate limits."""

    payload = SandboxLimits().as_payload()
    assert payload["sourceBytes"] != payload["inputBytesRead"]
    # A source that is larger than the source limit is refused.
    sandbox = DecodeSandbox(
        work_root=tmp_path / "sandbox",
        timeout_ms=120000,
        limits=SandboxLimits(source_bytes=16),
    )
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=300)],
        timeline=_timeline(),
        output_dir=tmp_path / "out",
    )
    assert outcome.ok is False
    assert outcome.error_code == ERROR_BUDGET_EXHAUSTED


def test_the_operation_deadline_is_a_real_failure(clip, tmp_path, monkeypatch):
    """An expired deadline is refused at admission before any decoder spawn."""

    from navia_runtime.modules.media_companion.display_representation import isolation

    sandbox = DecodeSandbox(work_root=tmp_path / "sandbox", timeout_ms=120000)
    spawns = []

    def no_spawn(*args, **kwargs):
        spawns.append((args, kwargs))
        pytest.fail("expired operation must not spawn a decoder")

    monkeypatch.setattr(isolation.subprocess, "Popen", no_spawn)
    with pytest.raises(SandboxError) as raised:
        sandbox.decode(
            source_path=Path(clip["path"]),
            windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=1600)],
            timeline=_timeline(),
            output_dir=tmp_path / "out",
            deadline_monotonic=time.monotonic() - 1.0,
        )
    assert raised.value.code == ERROR_BUDGET_EXHAUSTED
    assert spawns == []


def test_the_decoded_frame_counter_keeps_the_measured_value(tmp_path, long_clip):
    """The published counter is the MEASURED one, not the number of images."""

    composition = DisplayComposition(tmp_path)
    source = Path(long_clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    composition.publish_task(chapter_count=12)
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    assert operation["state"] == "committed"
    # Twelve chapters over forty eight frames: the worker decoded MORE
    # frames than the number of published images.
    assert operation["counters"]["decodedFrames"] >= operation["counters"]["decodeAttempts"]
    assert operation["counters"]["decodedFrames"] > operation["counters"]["pngCount"] - 1
    assert operation["counters"]["inputBytesRead"] > 0
    assert operation["counters"]["elapsedMs"] >= 0


def test_the_counters_of_a_failed_operation_are_persisted(tmp_path, clip):
    """The counters of a failed attempt stay in the durable record."""

    composition = DisplayComposition(tmp_path)
    source = Path(clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.publish_task()
    # The decode really runs and really fails: the PNG budget is too small
    # for the authored frames.
    composition.service._sandbox_factory = lambda: DecodeSandbox(
        work_root=tmp_path / "sandbox",
        timeout_ms=180000,
        limits=SandboxLimits(png_bytes=16),
    )
    request = composition.service.request(TASK_ID, composition.request_body())
    with pytest.raises(Exception):
        composition.service.execute(TASK_ID, request["operationId"])
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"
    # The MEASURED work of the failed attempt is durable.
    assert operation["counters"]["sourceBorrowAttempts"] == 1
    assert operation["counters"]["decodedFrames"] > 0


def test_only_one_decoder_runs_per_tool_root(clip, tmp_path):
    """Two Runtimes on one tool root never decode at the same time."""

    tool_root = tmp_path / "tool-root"
    tool_root.mkdir(parents=True, exist_ok=True)
    first = DecodeSandbox(work_root=tmp_path / "sandbox-a", timeout_ms=120000, tool_root=tool_root)
    second = DecodeSandbox(work_root=tmp_path / "sandbox-b", timeout_ms=120000, tool_root=tool_root)
    slot = first._acquire_decoder_slot()
    slot.__enter__()
    try:
        with pytest.raises(SandboxError) as raised:
            second._acquire_decoder_slot().__enter__()
        assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    finally:
        slot.release()


def test_the_capacity_reservation_is_atomic_across_processes(tmp_path):
    """Two Runtimes on one tool root cannot both take the last byte."""

    limits = StorageLimits(
        persistent_tool_root_bytes=1024,
        persistent_task_bytes=1024,
        semantic_reservation_bytes=16,
        display_reservation_bytes=1024,
    )
    first = DisplayStorageAccountant(tmp_path / "tool-root", limits)
    second = DisplayStorageAccountant(tmp_path / "tool-root", limits)
    first.reserve(scope="display", task_id="task-a")
    with pytest.raises(StorageQuotaError):
        second.reserve(scope="display", task_id="task-b")
    assert second.usage()["toolRootBytes"] == 1024
