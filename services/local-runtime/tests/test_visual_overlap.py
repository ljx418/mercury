"""Bounded visual overlap: local OCR + next-frame extraction overlapped with
the previous frame's governed vision dispatch.

The pipeline must stay bounded:
  * at most ONE governed dispatch in flight, on ONE worker;
  * exactly one dispatch per selected frame (no extra call);
  * the ordered evidence IDs/receipts are identical to the sequential order;
  * a cancellation is checked before every effect;
  * a failure stops the pipeline and never starts another dispatch;
  * every in-flight dispatch is drained BEFORE cleanup (quiesce).
"""

from __future__ import annotations

from pathlib import Path
from threading import Event, Lock
from types import SimpleNamespace

import pytest

import navia_runtime.modules.media_companion.product_materializer as module
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError


TASK = "media_task_" + "c" * 32
SOURCE = "portal:bilibili:BV1OverlapTEST:41828944992:1"


class Projection:
    def get(self, task_id: str):
        return {
            "taskId": task_id,
            "sourceIdentity": SOURCE,
            "sourceTitle": "重叠流水线标题",
            "state": "succeeded",
            "terminal": True,
            "segments": [
                {"segmentId": "seg_1", "startMs": 0, "endMs": 20_000, "text": "第一段真实转写内容"},
                {"segmentId": "seg_2", "startMs": 20_000, "endMs": 50_000, "text": "第二段真实转写内容"},
            ],
        }


class Consent:
    def __init__(self) -> None:
        self.state = "not_granted"

    def grant(self):
        self.state = "granted"
        return {"state": self.state}

    def revoke(self, task_id):
        self.state = "revoked"
        return {"state": self.state}


class Downloader:
    """The full-part route: one acquisition, then purely local extraction."""

    def __init__(self, sandbox: TaskArtifactSandbox) -> None:
        self._sandbox = sandbox
        self.acquisitions = 0

    def acquire_video(self, task_id, identity, access):
        self.acquisitions += 1
        return self._sandbox.write_bytes(task_id, "video", b"private-video"), 50_000


def _service(tmp_path: Path, sandbox: TaskArtifactSandbox, downloader, consent):
    return MediaProductMaterializer(
        MediaTaskStore(tmp_path / "runtime.sqlite3"),
        Projection(),
        tmp_path / "private",
        lease_store=object(),
        visual_sandbox=sandbox,
        visual_downloader=downloader,
        vision_consent=consent,
        vision_providers=object(),
        vision_adapters=object(),
    )


def test_overlap_prepares_next_frame_while_previous_dispatch_is_in_flight(tmp_path: Path, monkeypatch) -> None:
    sandbox = TaskArtifactSandbox(tmp_path / "visual")
    downloader = Downloader(sandbox)
    consent = Consent()
    events: list[str] = []
    second_local = Event()
    second_ocr = Event()
    lock = Lock()
    in_flight = {"current": 0, "max": 0, "vision": 0, "extract": 0, "ocr": 0}

    class Extractor:
        def __init__(self, owned):
            assert owned is sandbox

        def extract(self, binding, timestamp_ms):
            with lock:
                in_flight["extract"] += 1
                index = in_flight["extract"]
                events.append(f"extract:{index}")
            artifact = sandbox.write_bytes(TASK, "frame", b"frame-%d" % index)
            if index == 2:
                second_local.set()
            return SimpleNamespace(artifact=artifact, width_px=640, height_px=360)

    class Ocr:
        def __init__(self, owned):
            assert owned is sandbox

        def observe(self, task_id, artifact):
            with lock:
                in_flight["ocr"] += 1
                index = in_flight["ocr"]
                events.append(f"ocr:{index}")
            if index == 2:
                second_ocr.set()
            return SimpleNamespace(blocks=(SimpleNamespace(text=f"画面文字{index}"),))

    class Governed:
        def __init__(self, *args):
            pass

        def dispatch(self, selected):
            with lock:
                in_flight["vision"] += 1
                index = in_flight["vision"]
                in_flight["current"] += 1
                in_flight["max"] = max(in_flight["max"], in_flight["current"])
                events.append(f"dispatch_start:{index}")
            if index == 1:
                # The NEXT frame's local extraction must already be running
                # while THIS dispatch is still on the network.
                assert second_local.wait(timeout=5), "no overlap: the next frame was not extracted"
                assert second_ocr.wait(timeout=5), "no overlap: the next frame was not OCR'd"
            with lock:
                in_flight["current"] -= 1
                events.append(f"dispatch_end:{index}")
            return SimpleNamespace(caption=f"画面描述{index}")

    monkeypatch.setattr(module, "FrameExtractor", Extractor)
    monkeypatch.setattr(module, "LocalOcrAdapter", Ocr)
    monkeypatch.setattr(module, "GovernedMediaVisionAdapter", Governed)

    service = _service(tmp_path, sandbox, downloader, consent)
    monkeypatch.setattr(service, "_distributed_frame_timestamps", lambda duration_ms: (10_000, 40_000))

    result = service.materialize_visual(TASK, None)

    assert result["state"] == "ready"
    # Bounded: one dispatch per selected frame, one at a time, on one worker.
    assert in_flight["vision"] == 2
    assert in_flight["max"] == 1
    assert in_flight["extract"] == 2 and in_flight["ocr"] == 2
    assert downloader.acquisitions == 1
    # The overlap actually happened: frame 2 was extracted and OCR'd between
    # the start and the end of dispatch 1.
    assert events.index("extract:2") > events.index("dispatch_start:1")
    assert events.index("extract:2") < events.index("dispatch_end:1")
    assert events.index("ocr:2") < events.index("dispatch_end:1")
    # The ordered evidence is exactly the sequential order.
    catalog = result["projections"]["evidenceCatalog"]
    # The published catalog is ordered by the frozen generator; the APPEND
    # order survives in the per-task sequence of the artifact references.
    sequences: dict[str, list[int]] = {}
    for item in catalog:
        sequence = int(item["relativeArtifactRef"].rsplit("/", 1)[1].split(".")[0])
        sequences.setdefault(item["kind"], []).append(sequence)
    assert sorted(sequences) == ["frame", "ocr_block", "transcript", "vision_caption"]
    assert len(sequences["frame"]) == 2
    assert len(sequences["ocr_block"]) == 2
    assert len(sequences["vision_caption"]) == 2
    for index in (0, 1):
        # frame -> ocr_block -> vision_caption, exactly the sequential order.
        assert sequences["frame"][index] < sequences["ocr_block"][index] < sequences["vision_caption"][index]
    assert sequences["vision_caption"][0] < sequences["frame"][1]
    assert len({item["evidenceId"] for item in catalog}) == len(catalog)
    assert consent.state == "revoked"
    assert sandbox.active_task_count() == 0


def test_failure_while_a_dispatch_is_in_flight_quiesces_before_cleanup(tmp_path: Path, monkeypatch) -> None:
    sandbox = TaskArtifactSandbox(tmp_path / "visual")
    downloader = Downloader(sandbox)
    consent = Consent()
    events: list[str] = []
    dispatch_started = Event()
    release = Event()
    counters = {"vision": 0, "extract": 0}
    original_cleanup = sandbox.cleanup

    class Extractor:
        def __init__(self, owned):
            assert owned is sandbox

        def extract(self, binding, timestamp_ms):
            counters["extract"] += 1
            events.append(f"extract:{counters['extract']}")
            if counters["extract"] == 2:
                # The NEXT frame fails while the previous dispatch is in flight.
                raise RuntimeError("local extraction failed")
            artifact = sandbox.write_bytes(TASK, "frame", b"frame-1")
            return SimpleNamespace(artifact=artifact, width_px=640, height_px=360)

    class Ocr:
        def __init__(self, owned):
            assert owned is sandbox

        def observe(self, task_id, artifact):
            events.append("ocr")
            return SimpleNamespace(blocks=(SimpleNamespace(text="画面文字"),))

    class Governed:
        def __init__(self, *args):
            pass

        def dispatch(self, selected):
            counters["vision"] += 1
            events.append(f"dispatch_start:{counters['vision']}")
            dispatch_started.set()
            assert release.wait(timeout=10)
            events.append(f"dispatch_end:{counters['vision']}")
            return SimpleNamespace(caption="画面描述")

    def recording_cleanup(task_id):
        events.append("cleanup")
        return original_cleanup(task_id)

    monkeypatch.setattr(module, "FrameExtractor", Extractor)
    monkeypatch.setattr(module, "LocalOcrAdapter", Ocr)
    monkeypatch.setattr(module, "GovernedMediaVisionAdapter", Governed)
    monkeypatch.setattr(sandbox, "cleanup", recording_cleanup)

    service = _service(tmp_path, sandbox, downloader, consent)
    monkeypatch.setattr(service, "_distributed_frame_timestamps", lambda duration_ms: (10_000, 40_000))

    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=1) as pool:
        running = pool.submit(service.materialize_visual, TASK, None)
        assert dispatch_started.wait(timeout=10)
        release.set()
        with pytest.raises(MediaTaskStoreError) as failed:
            running.result(timeout=10)

    assert failed.value.code == "VISUAL_EVIDENCE_UNAVAILABLE"
    # STOP ON FAILURE: the failed pipeline never started another dispatch.
    assert counters["vision"] == 1
    # QUIESCE: the in-flight dispatch drained BEFORE the cleanup ran.
    assert events.index("dispatch_end:1") < events.index("cleanup")
    assert consent.state == "revoked"
    assert sandbox.active_task_count() == 0
    assert not (tmp_path / "private" / "evidence" / TASK).exists()
