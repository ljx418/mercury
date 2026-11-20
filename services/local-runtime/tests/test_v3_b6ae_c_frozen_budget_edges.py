"""T18 literal defaults, exercised at their production admission/guard owners.

Controlled settled charges are accounting inputs, not physical GiB objects.
The encoder double supplies byte counts, NOT valid PNGs or publication proof.
The aggregate overflow is a defensive counter case: twelve legal <=8 MiB
frames cannot exceed 96 MiB. Real byte/deletion/decoder proofs live elsewhere.
"""

from __future__ import annotations

import hashlib
import os
import shutil
from dataclasses import replace
from fractions import Fraction

import pytest

from display_fixtures import SOURCE_IDENTITY, TASK_ID, DisplayComposition, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import contracts, worker
from navia_runtime.modules.media_companion.display_representation.isolation import SandboxLimits
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError,
    _DecodedChapter,
)
from navia_runtime.modules.media_companion.display_representation.storage import StorageLimits


@pytest.fixture(scope="module")
def frozen_clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("frozen-budget-clip"), frame_count=48, fps=10)


@pytest.fixture
def composition(tmp_path, frozen_clip):
    owned = DisplayComposition(tmp_path / "composition")

    def produce(destination):
        shutil.copyfile(frozen_clip["path"], destination)
        destination.chmod(0o600)

    owned.cache.get_or_create(SOURCE_IDENTITY, produce)
    try:
        yield owned
    finally:
        owned.store.close()


def _settled_charge(accountant, task_id, amount):
    # Use the real durable accountant, without manufacturing physical files.
    reservation = accountant.reserve(scope="semantic", task_id=task_id)
    accountant.settle(reservation, actual_bytes=amount)
    return reservation


@pytest.mark.parametrize("scope", ["root", "task"])
@pytest.mark.parametrize("over", [0, 1], ids=["exact", "one-over"])
def test_literal_default_capacity_admission_preserves_head_and_slot(composition, monkeypatch, scope, over):
    limits = StorageLimits()
    assert limits.persistent_tool_root_bytes == 1073741824
    assert limits.persistent_task_bytes == 268435456
    assert limits.semantic_reservation_bytes == 16777216
    assert limits.display_reservation_bytes == 117440512
    composition.publish_task()
    old_head = composition.store.head(TASK_ID)
    semantic = composition.store.semantic_generation(TASK_ID, old_head["semanticGenerationId"])
    derivative_path = composition.private_root / semantic["relativePath"]
    old_bytes = derivative_path.read_bytes()
    assert len(old_bytes) == semantic["byteLength"]
    # Explicit existing semantic occupancy, in addition to the incoming reserve.
    _settled_charge(composition.accountant, TASK_ID, len(old_bytes))
    cap = 1073741824 if scope == "root" else 268435456
    before_admission = cap - 117440512 + over
    remaining = before_admission - len(old_bytes)
    if scope == "task":
        _settled_charge(composition.accountant, TASK_ID, remaining)
        assert composition.accountant.task_usage(TASK_ID) == before_admission
        assert before_admission + 117440512 < 1073741824
    else:
        index = 0
        while remaining:
            amount = min(remaining, 268435456)
            other_task = f"controlled-occupancy-{index}"
            _settled_charge(composition.accountant, other_task, amount)
            assert composition.accountant.task_usage(other_task) == amount
            remaining -= amount
            index += 1
        assert len(old_bytes) + 117440512 < 268435456
    assert composition.accountant.usage()["toolRootBytes"] == before_admission
    decoder_calls = []

    def forbidden_decoder():
        decoder_calls.append(True)
        raise AssertionError("quota admission must not enter the decoder")

    monkeypatch.setattr(composition.service, "_sandbox_factory", forbidden_decoder)
    body = composition.request_body()
    assert composition.store.display_operation_for_slot(
        TASK_ID, old_head["semanticGenerationId"], "chapter-display-local-v1"
    ) is None
    if over:
        with pytest.raises(DisplayOperationError) as raised:
            composition.service.request(TASK_ID, body)
        assert raised.value.code == "DISPLAY_STORAGE_QUOTA_EXCEEDED"
        assert raised.value.status == 507
        assert composition.store.latest_display_operation(TASK_ID) is None
        assert composition.store.display_operation_for_slot(
            TASK_ID, old_head["semanticGenerationId"], "chapter-display-local-v1"
        ) is None
        assert composition.accountant.usage()["toolRootBytes"] == before_admission
    else:
        admitted = composition.service.request(TASK_ID, body)
        assert admitted["state"] == "reserved"
        slot = composition.store.display_operation_for_slot(
            TASK_ID, old_head["semanticGenerationId"], "chapter-display-local-v1"
        )
        assert slot["operationId"] == admitted["operationId"]
        assert composition.accountant.usage()["toolRootBytes"] == cap
        if scope == "task":
            assert composition.accountant.task_usage(TASK_ID) == 268435456
        else:
            assert composition.accountant.task_usage(TASK_ID) == len(old_bytes) + 117440512
    assert decoder_calls == []
    assert composition.store.head(TASK_ID) == old_head
    assert derivative_path.read_bytes() == old_bytes
    assert list(composition.private_root.rglob("manifest.json")) == []
    assert list(composition.private_root.rglob("*.png")) == []


@pytest.mark.parametrize("over", [0, 1], ids=["exact", "one-over"])
def test_literal_png_encoder_output_size_guard_only(tmp_path, frozen_clip, monkeypatch, over):
    """Actual decode/transform and worker guard; controlled bytes are NOT PNGs."""
    limits = SandboxLimits()
    assert limits.png_bytes == 8388608
    encoded = b"\0" * (8388608 + over)
    encoder_calls = []

    def controlled_encoder(rgb, width, height):
        assert width > 0 and height > 0
        assert rgb.size == width * height * 3
        encoder_calls.append((width, height))
        return encoded

    monkeypatch.setattr(worker._pixels(), "encode_png", controlled_encoder)
    output = tmp_path / "worker" / "out"
    with frozen_clip["path"].open("rb") as handle:
        source_fd = os.dup(handle.fileno())
        payload = {
            "limits": limits.as_payload(),
            "sourceFd": source_fd,
            "outputDir": str(output),
            "phaseToken": "a" * 32,
            "timeline": {
                "kind": "affine-v1", "streamIndex": 0,
                "origin": {"numerator": "0", "denominator": "1"},
                "sectionOffset": {"numerator": "0", "denominator": "1"},
                "sourceDuration": {"numerator": "24", "denominator": "5"},
                "mappingReceiptSha256": "8" * 64,
            },
            "requests": [{
                "chapterIndex": 0, "startMs": 0, "endMs": 400,
                "frameId": "00000000-0000-4000-8000-000000000001",
            }],
        }
        try:
            if over:
                with pytest.raises(worker.WorkerError) as raised:
                    worker.run(payload)
                assert raised.value.code == worker.ERROR_BUDGET_EXHAUSTED
                assert raised.value.detail == "png exceeds the byte limit"
                assert raised.value.counters["decodedFrames"] > 0
                assert raised.value.counters["pngCount"] == 0
                assert raised.value.counters["pngBytes"] == 0
                assert list(output.glob("*.png")) == []
            else:
                result = worker.run(payload)
                assert result["status"] == "ok"
                assert result["counters"]["pngCount"] == 1
                assert result["counters"]["pngBytes"] == 8388608
                frame = result["frames"][0]
                assert frame["byteLength"] == 8388608
                assert frame["pngSha256"] == hashlib.sha256(encoded).hexdigest()
                target = output / frame["pngFilename"]
                assert target.stat().st_size == 8388608
                assert hashlib.sha256(target.read_bytes()).hexdigest() == frame["pngSha256"]
        finally:
            # run() normally owns/closes the duplicate, including WorkerError.
            try:
                os.fstat(source_fd)
            except OSError:
                pass
            else:
                os.close(source_fd)
    assert len(encoder_calls) == 1
    assert list(tmp_path.rglob("manifest.json")) == []


@pytest.mark.parametrize("over", [0, 1], ids=["exact", "one-over"])
def test_literal_aggregate_counter_guard_defensive_not_publication(composition, monkeypatch, over):
    """Controlled measurements exercise _prepare_publication, not installation.

    The +1 measurement is deliberately impossible for twelve legal <=8 MiB
    frames; no valid-publication or physical 96 MiB occupancy claim is made.
    """
    derivative = composition.publish_task(chapter_count=12)
    old_head = composition.store.head(TASK_ID)
    admitted = composition.service.request(TASK_ID, composition.request_body())
    operation_id = admitted["operationId"]
    reserved = composition.store.display_operation(operation_id)
    counters = {**reserved["counters"], "sourceBorrowAttempts": 1, "decodeAttempts": 12,
                "decodedFrames": 12}
    operation = composition.store.transition_display_operation(
        operation_id, expected_state="reserved", new_state="decoding", counters=counters,
    )
    receipt = composition.input_authority.load_source_consumption(TASK_ID)
    assert receipt is not None
    chapters = composition.service._derivative_chapters(derivative)
    decoded = []
    for index, chapter in enumerate(chapters):
        pts = chapter["startMs"] + chapter["endMs"]
        midpoint = Fraction(pts, 2000)
        decoded.append(_DecodedChapter(
            chapter_index=index, start_ms=chapter["startMs"], end_ms=chapter["endMs"],
            frame_id=f"00000000-0000-4000-8000-{index + 1:012x}",
            decoded_pts=pts, decode_ordinal=index, stream_index=0,
            time_base={"numerator": "1", "denominator": "2000"},
            timeline_time={"numerator": str(midpoint.numerator), "denominator": str(midpoint.denominator)},
            png_sha256="a" * 64, pixel_sha256="b" * 64,
            byte_length=8388608, width_px=16, height_px=12,
            png_path=composition.root / f"controlled-not-written-{index}.png",
        ))
    manifest = composition.service._build_manifest(
        task_id=TASK_ID, operation=operation, receipt=receipt, derivative=derivative,
        chapters=chapters, decoded=decoded, timeline=receipt["timelineMapping"],
    )
    # First establish a schema-valid manifest at the exact literal cap. Only
    # the untrusted measured aggregate changes in the defensive overflow case.
    assert len(manifest["frames"]) == 12
    assert sum(frame["byteLength"] for frame in manifest["frames"]) == 100663296
    if over:
        decoded[0] = replace(decoded[0], byte_length=8388609)
    observed = []
    package = contracts.package()
    original_validate = package.validate

    def observe_actual_guard(schema_id, value):
        if schema_id == contracts.CONTRACT_SCHEMA_IDS["counters"]:
            observed.append(dict(value))
        return original_validate(schema_id, value)

    monkeypatch.setattr(package, "validate", observe_actual_guard)
    if over:
        with pytest.raises(DisplayOperationError) as raised:
            composition.service._prepare_publication(TASK_ID, operation_id, manifest, decoded)
        assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
        assert raised.value.status == 422
        assert isinstance(raised.value.__cause__, contracts.DisplayContractError)
    else:
        prepared = composition.service._prepare_publication(TASK_ID, operation_id, manifest, decoded)
        assert prepared["counters"]["pngBytes"] == 100663296
    assert len(observed) == 1
    assert observed[0]["pngBytes"] == 100663296 + over
    assert observed[0]["pngCount"] == 12
    assert observed[0]["decodeAttempts"] == 12
    assert observed[0]["decodedFrames"] == 12
    assert observed[0]["sourceBorrowAttempts"] == 1
    # Isolate the one overflowing property using the same real validator.
    original_validate(contracts.CONTRACT_SCHEMA_IDS["counters"],
                      {**observed[0], "pngBytes": 100663296})
    assert composition.store.head(TASK_ID) == old_head
    assert composition.store.display_operation(operation_id)["state"] == "decoding"
    assert list(composition.private_root.rglob("manifest.json")) == []
    assert list(composition.private_root.rglob("*.png")) == []
