"""Real local mux/extraction; only the authorized downloader/network boundary is doubled."""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
import subprocess
import sys
import time
from fractions import Fraction
from pathlib import Path

import av
import pytest

from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import YtDlpMediaDownloader
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
    compare_observations, deserialize_mapping_observation, observe_container,
)
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError


SOURCE_A = "portal:bilibili:BV11fixture:41828944992:p1"
SOURCE_B = "portal:bilibili:BV12fixture:41828944993:p1"
TASK_ID = "media_task_" + "3" * 32
CONTEXT = {"acquisitionRecordId": "mar_" + "2" * 32, "dependencyGeneration": "depgen_" + "4" * 64, "consentRevision": 1}


def proof_arguments(entry, task_id=TASK_ID):
    return {"content_sha256": entry["contentSha256"], "cache_entry_generation": entry["cacheEntryGeneration"],
            "byte_length": entry["byteLength"], "task_id": task_id, "acquisition_record_id": CONTEXT["acquisitionRecordId"],
            "dependency_generation": CONTEXT["dependencyGeneration"], "consent_revision": CONTEXT["consentRevision"]}


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def ffmpeg(*arguments):
    executable = shutil.which("ffmpeg")
    assert executable, "a real local FFmpeg is required, not skip-as-pass"
    subprocess.run([executable, "-nostdin", "-v", "error", "-y", *map(str, arguments)], check=True, capture_output=True, timeout=30)


def downloader(tmp_path, *, cache=None, **kwargs):
    executable = Path(shutil.which("ffmpeg") or "/nonexistent")
    return YtDlpMediaDownloader(
        TaskArtifactSandbox(tmp_path / "artifacts"), yt_dlp=Path("/usr/bin/true"),
        yt_dlp_sha256=digest("/usr/bin/true"), ffmpeg=executable, ffmpeg_sha256=digest(executable),
        media_cache=cache, **kwargs,
    )


# ---------------------------------------------------------------------------
# GC-B6B-SOURCE-READINESS-REPAIR: the ACTUAL pending-proof predicates.
#
# These are UNIT fixtures of the OWNERS: the real downloader, the real
# cache, the real proof owners and the real durable writer stay in place and
# only the DOWNLOAD boundary is doubled.  Every case names the exact
# predicate that really failed; none of them is an absent-artifact oracle.
# ---------------------------------------------------------------------------


def _producer_owner_tuple(task_id):
    """The synthetic owner tuple of this offline unit fixture."""
    return {
        "taskId": task_id,
        "acquisitionRecordId": CONTEXT["acquisitionRecordId"],
        "sourceIdentity": SOURCE_A,
    }


def _owned_media(tmp_path):
    """REAL owned media: ONE file with a video and an audio stream."""
    target = Path(tmp_path) / "owned-media.mp4"
    ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2",
           "-f", "lavfi", "-i", "sine=frequency=440:duration=1.2",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-threads", "1",
           "-c:a", "aac", "-threads", "1", "-shortest", target)
    return target


def _synthetic_sessdata():
    """A FRESH explicitly authored synthetic SESSDATA record.

    The frozen credential owner stays REAL and unchanged: this record is
    authored here, it carries no real Cookie, no key, no vault value and
    no host material, and it is never read from the environment.
    """

    return {
        "name": "SESSDATA",
        "value": "synthetic-offline-sessdata-" + "9" * 32,
        "domain": ".bilibili.com",
        "path": "/",
        "secure": True,
        "httpOnly": True,
        "sameSite": "no_restriction",
        "expirationDate": None,
    }


def _owned_video_boundary(identity, media, *, owner_run, observe=False):
    """A DOWNLOAD boundary double with a REAL selection document.

    The selection carries a real video stream, so the selection predicate
    passes.  Without ``observe`` the double never runs the remux observer:
    the transport observation is NOT established and the lineage is not
    built.  With ``observe`` the double runs the PRODUCTION remux wrapper
    over the owned media, so the observation IS established and the real
    owners build the lineage.
    """

    # The selection describes COHERENT separate representations: an H264
    # video and an AAC audio with ORDERED selected ids.
    selected = [
        {"format_id": "v1", "vcodec": "h264", "acodec": "none",
         "width": 64, "height": 48, "protocol": "https"},
        {"format_id": "a1", "vcodec": "none", "acodec": "aac",
         "protocol": "https"},
    ]

    def download_boundary(command, *, capture_text=False, timeout=None, stop_event=None):
        if "--output" not in command:
            # The AUDIO EXTRACTION and every other command are NOT the
            # declared negative boundary: the REAL spawn owns them and the
            # double never fabricates a later stage.
            return owner_run(command, capture_text=capture_text, timeout=timeout,
                            stop_event=stop_event)
        destination = Path(command[command.index("--output") + 1])
        destination.write_bytes(media.read_bytes())
        events = "NAVIA_PP:Merger:started\nNAVIA_PP:Merger:finished\n"
        events += "NAVIA_PP:MoveFiles:started\nNAVIA_PP:MoveFiles:finished\n"
        if observe:
            wrapper = Path(command[command.index("--ffmpeg-location") + 1]) / "ffmpeg"
            # The EXACT disposable inputs of THIS merge: regular
            # single-link files directly in the destination's parent and
            # distinct from the final output.
            video = destination.with_suffix(".video.mp4")
            audio = destination.with_suffix(".audio.m4a")
            ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2",
                   "-an", "-c:v", "libx264", "-bf", "0", "-threads", "1", video)
            ffmpeg("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1.2",
                   "-vn", "-c:a", "aac", "-threads", "1", audio)
            try:
                subprocess.run([str(wrapper), "-nostdin", "-v", "error", "-y",
                                "-i", str(video), "-i", str(audio), "-c", "copy",
                                "-map", "0:v:0", "-map", "1:a:0", str(destination)],
                               check=True, capture_output=True, timeout=30)
            finally:
                # ONLY the exact fixture-created inputs are removed: never
                # a prefix and never a global cleanup.
                video.unlink(missing_ok=True)
                audio.unlink(missing_ok=True)
        return subprocess.CompletedProcess(command, 0,
            "NAVIA_FORMATS:" + json.dumps(selected)
            + "\nNAVIA_SOURCE_ID:" + json.dumps({
                "schemaVersion": "navia-selected-source/internal-v1",
                "adapterId": identity.adapter_id, "bvid": identity.media_id,
                "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
                "partIndex": identity.part_index,
                "selectedFormatIds": [item["format_id"] for item in selected],
            })
            + '\nNAVIA_DOWNLOAD_ID:"BV11fixture_p1"\nNAVIA_DOWNLOAD_COMPLETE:"BV11fixture_p1"\n',
            events)

    return download_boundary


class _AbsentEntryCache(MediaDownloadCache):
    """A cache double whose EXACT entry is absent after the download."""

    def lookup_exact(self, source_identity):
        return None


def _producer_record(private_root, task_id=TASK_ID):
    from navia_runtime.modules.media_companion import source_producer_diagnostics as producer

    return producer.read_producer_diagnostic(private_root, task_id)


def _run_pending_proof_case(tmp_path, *, context_provider, cache=None, observe=False, **recorders):
    """Drive the REAL downloader once and return its producer facts."""
    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionError,
    )

    private_root = tmp_path / "product-evidence"
    # The REAL cache owner is ALWAYS present: the download is never skipped
    # and the targeted fault never bypasses the intended owner.
    if cache is None:
        cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    owner = downloader(
        tmp_path, cache=cache,
        acquisition_context_provider=context_provider,
        source_producer_root=private_root,
        source_producer_identity_resolver=_producer_owner_tuple,
        audio_extraction_recorder=lambda **facts: None,
        **recorders,
    )
    owner._sandbox.create(TASK_ID)
    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    media = _owned_media(tmp_path)
    # The REAL spawn of the downloader owns every command that is NOT the
    # declared download boundary.
    real_run = YtDlpMediaDownloader._run.__get__(owner)
    owner._run = _owned_video_boundary(
        identity, media, owner_run=real_run, observe=observe,
    )
    acquired = None
    error = None
    try:
        # The synthetic credential is the ONLY credential material: the
        # frozen credential owner stays real and it is never bypassed.
        acquired = owner.acquire_audio(TASK_ID, identity, [_synthetic_sessdata()])
    except MediaAcquisitionError as failure:
        error = failure
    return {
        "record": _producer_record(private_root),
        "artifact": acquired.artifact if acquired is not None else None,
        "error": error,
        "cache": cache,
    }


def test_the_pending_proof_records_the_unavailable_acquisition_context(tmp_path):
    """S3: the CONTEXT predicate is recorded where it is really evaluated."""

    facts = _run_pending_proof_case(tmp_path, context_provider=lambda _task: None)
    record = facts["record"]
    assert record is not None
    # The artifact is acquired SEPARATELY: an absent output can never
    # impersonate the refusal that is under test.
    assert facts["artifact"] is not None, "the real acquisition must still produce its artifact"
    assert record["stages"]["pending_proof"]["outcome"] == "refused"
    assert record["stages"]["pending_proof"]["refusal"] == "pending_proof_context_unavailable"


def test_the_pending_proof_records_the_unavailable_observer_identity(tmp_path, monkeypatch):
    """S3: the OBSERVER IDENTITY predicate is its own fact."""
    from navia_runtime.modules.media_companion.acquisition import timeline_provenance

    def refuse_identity():
        raise RuntimeError("the observer identity is unavailable")

    monkeypatch.setattr(timeline_provenance, "probe_identity", refuse_identity)
    facts = _run_pending_proof_case(tmp_path, context_provider=lambda _task: dict(CONTEXT))
    record = facts["record"]
    assert record is not None
    assert facts["artifact"] is not None, "the real acquisition must still produce its artifact"
    assert record["stages"]["pending_proof"]["outcome"] == "refused"
    assert record["stages"]["pending_proof"]["refusal"] == "pending_proof_identity_unavailable"


def test_the_pending_proof_records_the_absent_transport_observation(tmp_path):
    """S4: the TRANSPORT OBSERVATION predicate is recorded where it failed."""

    facts = _run_pending_proof_case(tmp_path, context_provider=lambda _task: dict(CONTEXT))
    record = facts["record"]
    assert record is not None
    assert facts["artifact"] is not None, "the real acquisition must still produce its artifact"
    assert record["stages"]["pending_proof"]["outcome"] == "refused"
    assert record["stages"]["pending_proof"]["refusal"] == (
        "pending_proof_observation_transform_unproved"
    )


def test_the_pending_proof_records_the_absent_post_download_entry(tmp_path):
    """S3: the EXACT post-download entry predicate is its own fact."""

    cache = _AbsentEntryCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    facts = _run_pending_proof_case(
        tmp_path, context_provider=lambda _task: dict(CONTEXT), cache=cache,
        observe=True,
    )
    record = facts["record"]
    assert record is not None
    assert facts["artifact"] is not None, "the real acquisition must still produce its artifact"
    assert record["stages"]["pending_proof"]["outcome"] == "refused"
    assert record["stages"]["pending_proof"]["refusal"] == "pending_proof_cache_entry_absent"


def test_the_matched_no_fault_control_acquires_and_binds_the_real_proof(tmp_path):
    """The matched NO-FAULT control: the REAL owners succeed.

    The normal context, the REAL cache and the REAL observation are in
    place: the actual acquisition and its artifact exist, the pending
    proof is REACHED, the mapping finalization is REACHED and the cache
    binding is established by the actual owners.
    """

    facts = _run_pending_proof_case(
        tmp_path, context_provider=lambda _task: dict(CONTEXT), observe=True,
    )
    record = facts["record"]
    assert record is not None
    assert facts["error"] is None, "the matched control must not fail"
    assert facts["artifact"] is not None, "the real acquisition must produce its artifact"
    assert record["stages"]["pending_proof"]["outcome"] == "reached", record
    assert record["stages"]["pending_proof"]["refusal"] == "none", record
    assert record["stages"]["mapping_finalization"]["outcome"] == "reached", record
    entry = facts["cache"].lookup_exact(SOURCE_A)
    assert entry is not None, "the real cache must hold the actual downloaded bytes"
    receipt = facts["cache"].acquisition_provenance(SOURCE_A, **proof_arguments(entry))
    assert receipt is not None, "the actual owners must bind the cache proof"


@pytest.mark.parametrize(("failure", "refusal"), [
    ("artifact_exception", "mapping_artifact_unavailable"),
    ("proof_exception", "mapping_proof_failed"),
    ("binder_exception", "mapping_cache_binding_failed"),
    ("binder_refusal", "mapping_receipt_not_bound"),
])
def test_mapping_refusals_remain_distinct_through_the_acquisition(tmp_path, monkeypatch, failure, refusal):
    from navia_runtime.modules.media_companion.acquisition import proof_context
    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import TimelineProvenanceError

    entered = []
    proof_failure = []

    def unexpected(*args, **kwargs):
        entered.append(failure)
        raise OSError("synthetic payload must not leak")

    def refused(*args, **kwargs):
        entered.append(failure)
        return False

    if failure == "artifact_exception":
        finalize = YtDlpMediaDownloader._finalize_mapping

        def finalize_with_missing_artifact(owner, *args, **kwargs):
            with monkeypatch.context() as mapping_patch:
                mapping_patch.setattr(owner._sandbox, "private_path", unexpected)
                return finalize(owner, *args, **kwargs)

        monkeypatch.setattr(YtDlpMediaDownloader, "_finalize_mapping", finalize_with_missing_artifact)
    elif failure == "proof_exception":
        monkeypatch.setattr(proof_context, "finalize_acquisition_proof", unexpected)
    else:
        real_proof = proof_context.finalize_acquisition_proof

        def observe_proof(*args, **kwargs):
            try:
                return real_proof(*args, **kwargs)
            except TimelineProvenanceError as error:
                proof_failure.append((error.code, error.cause, error.predicate_code))
                raise
            except Exception as error:
                proof_failure.append(type(error).__name__)
                raise

        monkeypatch.setattr(proof_context, "finalize_acquisition_proof", observe_proof)
        monkeypatch.setattr(MediaDownloadCache, "bind_acquisition_receipt",
                            unexpected if failure == "binder_exception" else refused)
    dispatched = []
    facts = _run_pending_proof_case(
        tmp_path, context_provider=lambda _task: dict(CONTEXT), observe=True,
        consumption_recorder=lambda **kwargs: dispatched.append(kwargs),
    )
    assert entered == [failure], {"mapping": facts["record"]["stages"]["mapping_finalization"],
                                  "proofFailure": proof_failure}
    assert facts["artifact"] is not None and facts["error"] is None
    stages = facts["record"]["stages"]
    assert stages["pending_proof"] == {"outcome": "reached", "refusal": "none"}
    assert stages["mapping_finalization"] == {"outcome": "refused", "refusal": refusal}
    assert stages["callback_dispatch"] == {"outcome": "refused", "refusal": "callback_no_cache_provenance"}
    assert dispatched == []
    assert "synthetic payload" not in json.dumps(facts["record"])


def _owned_direct_media(tmp_path):
    """REAL owned synthetic A/V media with the known no-B-frame recipe."""

    target = Path(tmp_path) / "owned-direct.mp4"
    ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2",
           "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1.2",
           "-c:v", "libx264", "-bf", "0", "-threads", "1",
           "-c:a", "aac", "-threads", "1", "-shortest", target)
    return target


def _owned_direct_identity_boundary(
    identity, media, *, owner_run, foreign_source=False, omit_events=False,
):
    """A DOWNLOAD boundary double for the DIRECT identity observation.

    ONE coherent HTTP(S) representation carries the truthful known video
    and audio declarations, the v1 source document names the SAME source
    and part with the ordered selected ids, the download and completion
    ids are exact and the completion events are the paired MoveFiles
    only.  The observation channel stays EMPTY: the direct identity
    branch is the one under test and the DASH plus Merger setup remains
    a separate case.
    """

    selected = [{
        "format_id": "v1", "vcodec": "h264", "acodec": "aac",
        "width": 64, "height": 48, "protocol": "https",
    }]

    def download_boundary(command, *, capture_text=False, timeout=None, stop_event=None):
        if "--output" not in command:
            return owner_run(command, capture_text=capture_text, timeout=timeout,
                            stop_event=stop_event)
        destination = Path(command[command.index("--output") + 1])
        destination.write_bytes(media.read_bytes())
        events = "" if omit_events else (
            "NAVIA_PP:MoveFiles:started\nNAVIA_PP:MoveFiles:finished\n"
        )
        return subprocess.CompletedProcess(command, 0,
            "NAVIA_FORMATS:" + json.dumps(selected)
            + "\nNAVIA_SOURCE_ID:" + json.dumps({
                "schemaVersion": "navia-selected-source/internal-v1",
                "adapterId": identity.adapter_id,
                "bvid": "BV11other" if foreign_source else identity.media_id,
                "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
                "partIndex": identity.part_index,
                "selectedFormatIds": [item["format_id"] for item in selected],
            })
            + '\nNAVIA_DOWNLOAD_ID:"BV11fixture_p1"\nNAVIA_DOWNLOAD_COMPLETE:"BV11fixture_p1"\n',
            events)

    return download_boundary


def _budget_owner_failure(kind):
    """A REAL budget-owner failure at the physical observation boundary.

    The exception is raised by the REAL budget owner itself: no cause is
    ever assigned by the test, no diagnostic record is authored and no
    budget is relaxed.  The untagged control is the ONLY exception that the
    test raises itself.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance

    def probe(path, *, _budget=None, **kwargs):
        assert _budget is not None, "the physical observation must carry the real budget"
        if kind == "time":
            _budget.limits = timeline_provenance.ObserverLimits(wall_clock_milliseconds=0)
            _budget.check()
        elif kind == "size":
            _budget.limits = timeline_provenance.ObserverLimits(metadata_bytes=64)
            _budget.encode({"payload": [1000000] * 40})
        elif kind == "invalid":
            _budget.encode({"payload": {1: "not a key"}})
        else:
            raise RuntimeError("an untagged observation failure")
        raise AssertionError("the real budget owner must refuse")

    return probe


def _run_direct_identity_route(
    tmp_path, *, consumer, failure=None, monkeypatch=None,
    foreign_source=False, omit_events=False, forbid_observation=False,
):
    """Drive ONE ACTUAL consumer through the DIRECT identity observation.

    The REAL credential owner, the REAL cache, the REAL extraction and the
    REAL proof owners stay in place: only the DOWNLOAD boundary is doubled
    and the declared physical-observation boundary is the ONLY injection
    point.  The caller NEVER invokes ``_cached_video`` directly.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance
    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionError,
    )

    private_root = tmp_path / "product-evidence"
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    # The task id of EACH consumer is a valid and DISTINCT hexadecimal
    # suffix: the video consumer never shares the audio one.
    task_id = "media_task_" + ("a" if consumer == "audio" else "b") * 32
    owner = downloader(
        tmp_path, cache=cache,
        acquisition_context_provider=lambda _task: dict(CONTEXT),
        source_producer_root=private_root,
        source_producer_identity_resolver=_producer_owner_tuple,
        audio_extraction_recorder=lambda **facts: None,
        consumption_recorder=lambda **facts: None,
    )
    owner._sandbox.create(task_id)
    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    media = _owned_direct_media(tmp_path)
    real_run = YtDlpMediaDownloader._run.__get__(owner)
    owner._run = _owned_direct_identity_boundary(
        identity, media, owner_run=real_run,
        foreign_source=foreign_source, omit_events=omit_events,
    )
    boundary = {"ran": False}
    if failure is not None:
        real_probe = _budget_owner_failure(failure)

        def probe(path, *, _budget=None, **kwargs):
            boundary["ran"] = True
            return real_probe(path, _budget=_budget, **kwargs)

        monkeypatch.setattr(timeline_provenance, "observe_container", probe)
    elif forbid_observation:
        def probe(path, *, _budget=None, **kwargs):
            boundary["ran"] = True
            raise AssertionError(
                "the physical observation must not run after the first predicate refused"
            )

        monkeypatch.setattr(timeline_provenance, "observe_container", probe)
    artifact = None
    duration_ms = None
    error = None
    try:
        if consumer == "audio":
            acquired = owner.acquire_audio(task_id, identity, [_synthetic_sessdata()])
            artifact = acquired.artifact
        else:
            # The video consumer returns the ACTUAL (artifact, duration)
            # tuple: the artifact is its first item and its duration is
            # positive.
            artifact, duration_ms = owner.acquire_video(
                task_id, identity, [_synthetic_sessdata()],
            )
            assert duration_ms is not None and duration_ms > 0, (
                "the actual video duration must be positive"
            )
    except MediaAcquisitionError as failure_error:
        error = failure_error
    return {
        "record": _producer_record(private_root, task_id),
        "artifact": artifact,
        "duration_ms": duration_ms,
        "error": error,
        "cache": cache,
        "task_id": task_id,
        "boundary": boundary,
    }


@pytest.mark.parametrize("consumer", ["audio", "video"])
@pytest.mark.parametrize("kind", ["time", "size", "invalid", "unknown"])
def test_the_direct_identity_route_classifies_the_real_budget_failures(
    tmp_path, monkeypatch, consumer, kind,
):
    """The DIRECT identity route classifies the REAL budget failures.

    The time, the size and the invalid failures are raised by the REAL
    budget owner at the declared physical-observation boundary and the
    untagged control stays absent: an unknown failure never becomes an
    exhausted one.  The legacy acquisition still succeeds, the mapping is
    still refused and the refused observation leaves NO cache provenance.
    """

    expected = {
        "time": "pending_proof_observation_budget_exhausted",
        "size": "pending_proof_observation_budget_exhausted",
        "invalid": "pending_proof_observation_invalid",
        "unknown": "pending_proof_observation_absent",
    }
    root = tmp_path / kind
    root.mkdir(parents=True, exist_ok=True)
    facts = _run_direct_identity_route(
        root, consumer=consumer, failure=kind, monkeypatch=monkeypatch,
    )
    record = facts["record"]
    assert record is not None, kind
    # The declared physical-observation boundary really ran.
    assert facts["boundary"]["ran"] is True, kind
    # The exact persisted refusal.
    assert record["stages"]["pending_proof"]["outcome"] == "refused", (kind, record)
    assert record["stages"]["pending_proof"]["refusal"] == expected[kind], (kind, record)
    # The legacy acquisition still succeeds and the mapping is still
    # refused.
    assert facts["error"] is None, (kind, facts["error"])
    assert facts["artifact"] is not None, kind
    assert record["stages"]["mapping_finalization"]["outcome"] != "reached", (kind, record)
    # The refused observation leaves NO cache provenance.
    entry = facts["cache"].lookup_exact(SOURCE_A)
    assert entry is not None, kind
    assert facts["cache"].acquisition_provenance(
        SOURCE_A, **proof_arguments(entry, facts["task_id"]),
    ) is None, kind


@pytest.mark.parametrize("consumer", ["audio", "video"])
def test_the_direct_identity_route_binds_the_real_proof_without_a_fault(
    tmp_path, consumer,
):
    """The matched NO-FAULT direct identity control.

    The real physical and audio observation completes, the extraction and
    the mapping are real and the cache receipt is bound by the actual
    owners.
    """

    facts = _run_direct_identity_route(tmp_path, consumer=consumer)
    record = facts["record"]
    assert record is not None
    assert facts["error"] is None, facts["error"]
    assert facts["artifact"] is not None
    assert record["stages"]["pending_proof"]["outcome"] == "reached", record
    assert record["stages"]["mapping_finalization"]["outcome"] == "reached", record
    entry = facts["cache"].lookup_exact(SOURCE_A)
    assert entry is not None, "the real cache must hold the actual downloaded bytes"
    receipt = facts["cache"].acquisition_provenance(
        SOURCE_A, **proof_arguments(entry, facts["task_id"]),
    )
    assert receipt is not None, "the actual owners must bind the cache receipt"


def test_the_direct_identity_route_persists_the_source_mismatch_reason(tmp_path, monkeypatch):
    """The SOURCE MISMATCH is a PERSISTED outer-catch route reason.

    The DOWNLOAD boundary publishes a FOREIGN v1 source document while
    the selection, the download ids and the completion events stay valid.
    The first explicit predicate refuses, the physical observation is NOT
    called, the legacy artifact still succeeds and NO cache provenance
    exists.
    """

    facts = _run_direct_identity_route(
        tmp_path, consumer="audio", monkeypatch=monkeypatch,
        foreign_source=True, forbid_observation=True,
    )
    record = facts["record"]
    assert record is not None
    # The physical observation boundary was NOT called: the first explicit
    # predicate refused.
    assert facts["boundary"]["ran"] is False, "the physical observation must not be called"
    assert facts["error"] is None, facts["error"]
    assert facts["artifact"] is not None
    # The exact persisted refusal of the refused stage.
    assert record["stages"]["pending_proof"]["outcome"] == "refused", record
    assert record["stages"]["pending_proof"]["refusal"] == (
        "pending_proof_observation_source_mismatch"
    ), record
    # The refused observation leaves NO cache provenance.
    entry = facts["cache"].lookup_exact(SOURCE_A)
    assert entry is not None
    assert facts["cache"].acquisition_provenance(
        SOURCE_A, **proof_arguments(entry, facts["task_id"]),
    ) is None


def test_the_direct_identity_route_persists_the_missing_postprocessor_reason(tmp_path, monkeypatch):
    """The MISSING POSTPROCESSOR is a PERSISTED outer-catch route reason.

    The DOWNLOAD boundary omits the postprocessor completion events while
    the source, the selection and the download completion stay valid.  The
    first explicit predicate refuses, the physical observation is NOT
    called, the legacy artifact still succeeds and NO cache provenance
    exists.
    """

    facts = _run_direct_identity_route(
        tmp_path, consumer="audio", monkeypatch=monkeypatch,
        omit_events=True, forbid_observation=True,
    )
    record = facts["record"]
    assert record is not None
    assert facts["boundary"]["ran"] is False, "the physical observation must not be called"
    assert facts["error"] is None, facts["error"]
    assert facts["artifact"] is not None
    assert record["stages"]["pending_proof"]["outcome"] == "refused", record
    assert record["stages"]["pending_proof"]["refusal"] == (
        "pending_proof_observation_postprocessor_absent"
    ), record
    entry = facts["cache"].lookup_exact(SOURCE_A)
    assert entry is not None
    assert facts["cache"].acquisition_provenance(
        SOURCE_A, **proof_arguments(entry, facts["task_id"]),
    ) is None


def test_the_observation_budget_classifies_its_own_refusals(tmp_path):
    """D6: the budget OWNER classifies its own refusals.

    A valid elapsed budget is accepted, a clock ROLLBACK and malformed
    metadata are invalid budget facts and the ENCODED byte overflow is a
    proved exhaustion.  The public code and the public detail stay exactly
    as they were.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    limits = timeline.OBSERVER_LIMITS
    # The VALID elapsed budget is accepted: there is no refusal at all.
    valid = timeline._ObservationBudget(
        limits, time.monotonic() + 60, started_ns=time.monotonic_ns(),
    )
    valid.check()
    # A CLOCK ROLLBACK is an invalid budget fact and never an exhaustion.
    rolled = timeline._ObservationBudget(
        limits, time.monotonic() + 60, started_ns=time.monotonic_ns(),
    )
    rolled.consumed_ns = time.monotonic_ns() + 10_000_000
    with pytest.raises(timeline.TimelineProvenanceError) as rollback:
        rolled.check()
    assert rollback.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert rollback.value.cause == timeline.OBSERVATION_CAUSE_CLOCK_INVALID
    # MALFORMED metadata is an invalid budget fact and not an exhaustion.
    malformed = timeline._ObservationBudget(limits, time.monotonic() + 60)
    with pytest.raises(timeline.TimelineProvenanceError) as invalid:
        malformed.encode({"payload": {1: "not a key"}})
    assert invalid.value.cause == timeline.OBSERVATION_CAUSE_METADATA_MALFORMED
    # The ENCODED-ONLY overflow: the preliminary estimate passes and the
    # REAL encoded size does not.
    small = timeline.ObserverLimits(metadata_bytes=64)
    overflow = timeline._ObservationBudget(small, time.monotonic() + 60)
    with pytest.raises(timeline.TimelineProvenanceError) as exhausted:
        overflow.encode({"payload": [1000000] * 40})
    assert exhausted.value.cause == timeline.OBSERVATION_CAUSE_SIZE_EXHAUSTED
    # The public detail is unchanged: the private cause never replaces it.
    assert "limit" in exhausted.value.message
    # The GENUINE elapsed deadline exhaustion is an exhaustion.
    elapsed = timeline._ObservationBudget(
        timeline.ObserverLimits(wall_clock_milliseconds=0),
        time.monotonic() + 60, started_ns=time.monotonic_ns(),
    )
    with pytest.raises(timeline.TimelineProvenanceError) as expired:
        elapsed.check()
    assert expired.value.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED
    # The IMPORT of a MALFORMED budget state carries its own cause: it is
    # an invalid budget fact and never an exhaustion.
    with pytest.raises(timeline.TimelineProvenanceError) as malformed:
        timeline.import_observation_budget({"unexpected": True}, expected_state={})
    assert malformed.value.cause == timeline.OBSERVATION_CAUSE_STATE_MALFORMED
    assert malformed.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    # The INVALID LIMITS of a transported budget state are a KNOWN
    # malformed fact: the cause is tagged at the import decision branch and
    # the public detail is unchanged.
    state = timeline.export_observation_budget(timeline.start_observation_budget())
    invalid_limits = dict(state)
    invalid_limits["limits"] = dict(invalid_limits["limits"])
    invalid_limits["limits"]["metadata_bytes"] = 1 << 40
    with pytest.raises(timeline.TimelineProvenanceError) as limits:
        timeline.import_observation_budget(invalid_limits, expected_state=invalid_limits)
    assert limits.value.cause == timeline.OBSERVATION_CAUSE_STATE_MALFORMED
    assert limits.value.message == "the observation budget limits exceed policy"
    assert limits.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    # The INVALID INTEGER state of a transported budget is a KNOWN
    # malformed fact and never an exhaustion.
    invalid_integer = dict(state)
    invalid_integer["readBytes"] = -1
    with pytest.raises(timeline.TimelineProvenanceError) as integer:
        timeline.import_observation_budget(invalid_integer, expected_state=invalid_integer)
    assert integer.value.cause == timeline.OBSERVATION_CAUSE_STATE_MALFORMED
    assert integer.value.message == "an observation integer is invalid"
    # The VALID transported state is still imported: the tagging never
    # refuses an intact budget.
    imported = timeline.import_observation_budget(state, expected_state=state)
    assert imported.proof_id == state["proofId"]


def test_cache_lineage_is_per_source_generation_not_last_download(tmp_path):
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    calls = []

    def producer(name):
        def produce(path):
            calls.append(name)
            path.write_bytes(name.encode())
            return {"observedRepresentation": name}
        return produce

    first = cache.get_or_create(SOURCE_A, producer("A"))
    generation = cache.lookup_exact(SOURCE_A)["cacheEntryGeneration"]
    cache.get_or_create(SOURCE_B, producer("B"))
    again = cache.get_or_create(SOURCE_A, producer("SHOULD-NOT-RUN"))
    assert first == again and calls == ["A", "B"]
    assert cache.lookup_exact(SOURCE_A)["cacheEntryGeneration"] == generation
    arguments = proof_arguments(cache.lookup_exact(SOURCE_A))
    assert cache.acquisition_provenance(SOURCE_A, **arguments) is None, "producer dictionaries are not durable proof authority"
    cases = json.loads((Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae/product/cases.json").read_text())
    # This is a strict-schema cache/CAS unit fixture, not a media proof. The
    # actual encoded media/observer proof is exercised separately below.
    receipt = dict(cases["cases"][0]["instance"], sourceIdentity=SOURCE_A, outputVideoSha256=digest(first))
    assert cache.bind_acquisition_receipt(SOURCE_A, **arguments, receipt=receipt)
    assert cache.acquisition_provenance(SOURCE_A, **arguments) == receipt
    assert cache.acquisition_provenance(SOURCE_B, **arguments) is None
    for name, changed in (("task_id", "media_task_" + "5" * 32), ("acquisition_record_id", "mar_" + "5" * 32),
                          ("dependency_generation", "depgen_" + "5" * 64), ("consent_revision", 2), ("byte_length", 2),
                          ("cache_entry_generation", "55555555-5555-4555-8555-555555555555")):
        assert cache.acquisition_provenance(SOURCE_A, **dict(arguments, **{name: changed})) is None
    stored = cache._conn.execute("SELECT acquisition_provenance_json FROM media_download_cache WHERE source_identity=?", (SOURCE_A,)).fetchone()[0]
    persisted = json.loads(stored)
    assert set(persisted) == set(receipt)
    assert not {"presentation", "payloads", "inputObservation"}.intersection(persisted)
    assert not cache.bind_acquisition_receipt(SOURCE_A, **arguments, receipt={**receipt, "inputObservation": {"payloads": []}})
    cache.remove(SOURCE_A)
    replacement = cache.get_or_create(SOURCE_A, producer("A2"))
    assert cache.lookup_exact(SOURCE_A)["cacheEntryGeneration"] != generation
    assert not cache.bind_acquisition_receipt(SOURCE_A, **arguments, receipt=receipt)
    assert cache.acquisition_provenance(SOURCE_A, **proof_arguments(cache.lookup_exact(SOURCE_A))) is None


def test_cache_proof_migration_refuses_newer_shared_store_before_ddl(tmp_path):
    from navia_runtime.modules.media_companion.task_store import _SUPPORTED_SCHEMA_VERSION

    path = tmp_path / "newer.sqlite3"
    with sqlite3.connect(path) as connection:
        connection.execute("CREATE TABLE media_outline_schema_versions(version INTEGER PRIMARY KEY, applied_at TEXT)")
        connection.execute(
            "INSERT INTO media_outline_schema_versions VALUES (?, 'owned-fixture')",
            (_SUPPORTED_SCHEMA_VERSION + 1,),
        )
    before = path.read_bytes()
    with pytest.raises(MediaTaskStoreError) as rejected:
        MediaDownloadCache(tmp_path / "cache", path)
    assert rejected.value.code == "V3_MEDIA_STORE_VERSION_UNSUPPORTED"
    assert path.read_bytes() == before
    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall() == [("media_outline_schema_versions",)]


@pytest.mark.parametrize("mode", ["identity", "affine_remux"])
def test_actual_frozen_downloader_reports_completed_postprocessor_chain(tmp_path, mode):
    from navia_runtime.modules.media_companion.dependencies import catalog
    from navia_runtime.modules.media_companion.dependencies.manager import MediaDependencyManager

    manager = object.__new__(MediaDependencyManager)
    manager._root = Path(__file__).resolve().parents[3] / ".navia/managed-tools"
    tool = manager._version_dir(catalog.YT_DLP_EXPECTED_SHA256) / "yt-dlp"
    assert tool.is_file(), "the real pinned downloader is required; missing capability is not a skipped pass"
    assert digest(tool) == catalog.YT_DLP_EXPECTED_SHA256
    output = tmp_path / "owned-output.mp4"
    if mode == "affine_remux":
        ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2", "-an", "-c:v", "libx264", "-threads", "1", tmp_path / "video.mp4")
        ffmpeg("-f", "lavfi", "-i", "sine=duration=1.2", "-vn", "-c:a", "aac", "-threads", "1", tmp_path / "audio.m4a")
    else:
        output.write_bytes(b"owned metadata-only move fixture; no decoder claim")
    script = r'''
import contextlib, io, json, socket, sys
from pathlib import Path
def no_network(*args, **kwargs):
    raise AssertionError("the postprocessor channel oracle cannot use a network")
socket.create_connection = no_network
socket.getaddrinfo = no_network
socket.socket.connect = no_network
socket.socket.connect_ex = no_network
sys.path.insert(0, sys.argv[1])
from yt_dlp import YoutubeDL, parse_options
from yt_dlp.postprocessor.ffmpeg import FFmpegMergerPP
from yt_dlp.postprocessor.movefilesafterdownload import MoveFilesAfterDownloadPP
from yt_dlp.extractor.bilibili import BiliBiliIE
from types import SimpleNamespace
root = Path(sys.argv[2])
options = parse_options([
    "--ignore-config", "--no-plugin-dirs", "--no-update", "--no-colors",
    "--progress-template", "postprocess:NAVIA_PP:%(progress.postprocessor)s:%(progress.status)s",
    "--print", "before_dl:NAVIA_DOWNLOAD_ID:%(id)j",
    "--print", "after_move:NAVIA_DOWNLOAD_COMPLETE:%(id)j",
]).ydl_opts
options["ffmpeg_location"] = sys.argv[4]
class OwnedBiliExtractor(BiliBiliIE):
    @property
    def is_logged_in(self):
        return False
    def _download_webpage_handle(self, url, *args, **kwargs):
        return "owned", SimpleNamespace(url=url)
    def _search_json(self, pattern, webpage, name, *args, **kwargs):
        if name == "initial state":
            return {"videoData": {"bvid": "BV11fixture", "title": "owned", "cid": 123,
                    "pages": [{"cid": 123}, {"cid": 456}], "rights": {}}}
        return {}
    def _download_json(self, *args, **kwargs):
        return {"data": [{"page": 1, "part": "one"}, {"page": 2, "part": "two"}]}
    def _download_playinfo(self, bvid, cid, *args, **kwargs):
        self.observed_identity = (bvid, cid)
        return {"dash": {}}
    def extract_formats(self, *args, **kwargs):
        return [{"format_id": "owned", "url": "owned", "vcodec": "h264", "acodec": "aac"}]
    def _get_chapters(self, *args, **kwargs):
        return []
    def extract_subtitles(self, *args, **kwargs):
        return {}
    def extract_comments(self, *args, **kwargs):
        return None
out, err = io.StringIO(), io.StringIO()
info = {"id": "BV11fixture_p1", "title": "owned", "filepath": str(root / "owned-output.mp4"),
        "ext": "mp4", "__files_to_move": {}}
with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
    owner = YoutubeDL(options)
    for part, cid in [(1, 123), (2, 456)]:
        extractor = OwnedBiliExtractor(owner)
        extracted = extractor._real_extract(f"https://www.bilibili.com/video/BV11fixture?p={part}")
        assert extracted["id"] == f"BV11fixture_p{part}"
        assert extractor.observed_identity == ("BV11fixture", cid)
    owner.run_all_pps("before_dl", info)
    if sys.argv[3] == "affine_remux":
        info["__files_to_merge"] = [str(root / "video.mp4"), str(root / "audio.m4a")]
        info["requested_formats"] = [{"vcodec": "h264", "acodec": "none", "protocol": "https", "url": "owned-video"},
                                     {"vcodec": "none", "acodec": "aac", "protocol": "https", "url": "owned-audio"}]
        info = owner.run_pp(FFmpegMergerPP(owner), info)
    info = owner.run_pp(MoveFilesAfterDownloadPP(owner), info)
    owner.run_all_pps("after_move", info)
print(json.dumps({"stdout": out.getvalue(), "stderr": err.getvalue()}))
'''
    completed = subprocess.run([sys.executable, "-c", script, str(tool), str(tmp_path), mode,
                                str(Path(shutil.which("ffmpeg")).parent)],
                               capture_output=True, text=True, timeout=30)
    assert completed.returncode == 0, completed.stderr
    channels = json.loads(completed.stdout)
    actual = subprocess.CompletedProcess([], 0, channels["stdout"], channels["stderr"])
    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    assert YtDlpMediaDownloader._postprocessor_mode(actual, identity=identity) == mode
    assert "NAVIA_DOWNLOAD_COMPLETE:\"BV11fixture_p1\"" in actual.stdout
    assert "NAVIA_PP:MoveFiles:started" in actual.stderr
    for altered in (
        subprocess.CompletedProcess([], 0, "", actual.stderr),
        subprocess.CompletedProcess([], 0, actual.stdout, ""),
        subprocess.CompletedProcess([], 0, actual.stdout * 2, actual.stderr),
        subprocess.CompletedProcess([], 0, actual.stdout, actual.stderr + "NAVIA_PP:Unknown:started\n"),
        subprocess.CompletedProcess([], 0, actual.stdout, actual.stderr.replace("MoveFiles:finished", "MoveFiles:unknown")),
        subprocess.CompletedProcess([], 0, actual.stdout.replace('NAVIA_DOWNLOAD_COMPLETE:"BV11fixture_p1"', 'NAVIA_DOWNLOAD_COMPLETE:"BV12fixture_p1"'), actual.stderr),
        subprocess.CompletedProcess([], 0, actual.stdout.replace('NAVIA_DOWNLOAD_ID:"BV11fixture_p1"', 'NAVIA_DOWNLOAD_ID:"BV11fixture_p2"'), actual.stderr),
    ):
        assert YtDlpMediaDownloader._postprocessor_mode(altered, identity=identity) is None


@pytest.mark.parametrize("mutation", ["url", "missing_video", "two_videos", "bad_dimensions", "bad_id"])
def test_selected_format_projection_refuses_unbounded_or_ambiguous_metadata(mutation):
    video = {"format_id": "v1", "vcodec": "avc1.64001f", "acodec": "none", "width": 64, "height": 48}
    formats = [dict(video), {"format_id": "a1", "vcodec": "none", "acodec": "mp4a.40.2"}]
    if mutation == "url":
        formats[0]["url"] = "private-input"
    elif mutation == "missing_video":
        formats = formats[1:]
    elif mutation == "two_videos":
        formats = [video, dict(video)]
    elif mutation == "bad_dimensions":
        formats[0]["width"] = True
    else:
        formats[0]["format_id"] = "private/input"
    assert YtDlpMediaDownloader._selected_representations(formats) is None


@pytest.mark.parametrize("mutation", ["none", "cid", "bvid", "part", "partIndex", "partCount",
                                    "duration", "format", "extra", "missing", "duplicate", "boolean"])
def test_selected_source_marker_binds_every_original_identity_and_format(mutation):
    identity = MediaIdentity("bilibili", "BV11fixture", "123", "p1", 1, 2, 2.0)
    formats = [{"format_id": "v1"}]
    document = {
        "schemaVersion": "navia-selected-source/internal-v1", "adapterId": "bilibili",
        "bvid": "BV11fixture", "playbackUnit": "123", "part": "p1", "partIndex": 1,
        "selectedFormatIds": ["v1"],
    }
    fields = {"cid": ("playbackUnit", "456"), "bvid": ("bvid", "BV12fixture"),
              "part": ("part", "p2"), "partIndex": ("partIndex", 2), "partCount": ("partCount", 3),
              "duration": ("durationSeconds", 9.0), "format": ("selectedFormatIds", ["v2"]),
              "extra": ("unknown", "unapproved"), "boolean": ("partIndex", True)}
    if mutation in fields:
        key, value = fields[mutation]
        document[key] = value
    elif mutation == "missing":
        del document["playbackUnit"]
    output = "NAVIA_SOURCE_ID:" + json.dumps(document) + "\n"
    if mutation == "duplicate":
        output *= 2
    assert YtDlpMediaDownloader._selected_source_agrees(output, identity, formats) is (mutation == "none")


def test_real_mux_captures_predeleted_inputs_and_compares_actual_output(tmp_path, monkeypatch):
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    extracted = []
    owner = downloader(tmp_path, cache=cache, acquisition_context_provider=lambda _task: dict(CONTEXT),
                       audio_extraction_recorder=lambda **facts: extracted.append(facts))
    owner._sandbox.create(TASK_ID)
    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    observed_inputs = []

    def download_boundary(command, *, capture_text=False, timeout=None, stop_event=None):
        # The production passes the optional timeout and stop keywords even
        # when they are None: the boundary accepts them without changing the
        # real mux, PCM, cache and byte oracles.  It is a higher-level unit
        # double and never a cancellation proof.
        assert "--no-plugin-dirs" in command and "--no-write-info-json" in command
        assert "--tool-sha256" in command and "--cid" in command
        destination = Path(command[command.index("--output") + 1])
        wrapper = Path(command[command.index("--ffmpeg-location") + 1]) / "ffmpeg"
        video, audio = destination.with_suffix(".video.mp4"), destination.with_suffix(".audio.m4a")
        ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2", "-an", "-c:v", "libx264", "-bf", "0", "-threads", "1", video)
        ffmpeg("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1.2", "-vn", "-c:a", "aac", "-threads", "1", audio)
        observed_inputs.append(observe_container(video))
        subprocess.run([str(wrapper), "-nostdin", "-v", "error", "-y", "-i", str(video), "-i", str(audio), "-c", "copy", "-map", "0:v:0", "-map", "1:a:0", str(destination)], check=True, capture_output=True, timeout=30)
        video.unlink()
        audio.unlink()
        selected = [{"format_id": "v1", "vcodec": "h264", "acodec": "none", "width": 64, "height": 48}, {"format_id": "a1", "vcodec": "none", "acodec": "aac"}]
        return subprocess.CompletedProcess(command, 0,
            "NAVIA_FORMATS:" + json.dumps(selected)
            + "\nNAVIA_SOURCE_ID:" + json.dumps({
                "schemaVersion": "navia-selected-source/internal-v1", "adapterId": "bilibili",
                "bvid": identity.media_id, "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
                "partIndex": identity.part_index, "selectedFormatIds": [item["format_id"] for item in selected],
            })
            + '\nNAVIA_DOWNLOAD_ID:"BV11fixture_p1"\nNAVIA_DOWNLOAD_COMPLETE:"BV11fixture_p1"\n',
            "NAVIA_PP:Merger:started\nNAVIA_PP:Merger:finished\n"
            "NAVIA_PP:MoveFiles:started\nNAVIA_PP:MoveFiles:finished\n")

    monkeypatch.setattr(owner, "_run", download_boundary)
    monkeypatch.setattr(owner, "_netscape_cookiefile", lambda _credentials: "# synthetic boundary; no user Cookie\n")
    acquired = owner.acquire_audio(TASK_ID, identity, [])
    entry = cache.lookup_exact(SOURCE_A)
    receipt = cache.acquisition_provenance(SOURCE_A, **proof_arguments(entry))
    assert receipt is not None, "actual same-acquisition pre/post inputs and extracted WAV must yield a strict receipt"
    assert receipt["transformClass"] == "affine_remux"
    assert receipt["samplePayloadSequenceSha256"] == observed_inputs[0].sample_payload_sequence_sha256
    assert receipt["packetCount"] == 12
    assert receipt["inputOrigin"] == {"numerator": "0", "denominator": "1"}
    assert receipt["audioOutputSha256"] == acquired.artifact.sha256 == extracted[0]["audio_output_sha256"]
    assert owner._pending_proofs == {}, "sample vectors must be discarded when the acquisition closes"
    assert "inputObservation" not in receipt and "presentation" not in receipt
    assert len(list(cache.root.iterdir())) == 1, "only the existing complete cache object is retained"
    owner._sandbox.cleanup(TASK_ID)


@pytest.mark.parametrize("offset", [0, 2])
def test_actual_decoded_pcm_pts_matches_resampled_timeline_without_extra_probe(tmp_path, monkeypatch, offset):
    source = tmp_path / "authored.mp4"
    ffmpeg("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=10:duration=1.2", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1.2", "-c:v", "libx264", "-bf", "0", "-threads", "1", "-c:a", "aac", "-output_ts_offset", offset, source)
    with av.open(str(source)) as container:
        audio = container.streams.audio[0]
        first_packet = next(packet for packet in container.demux(audio) if packet.pts is not None)
        assert Fraction(first_packet.pts) * Fraction(audio.time_base) < offset, "fixture must actually contain AAC priming"
    with av.open(str(source)) as container:
        audio = container.streams.audio[0]
        decoded = next(container.decode(audio))
        resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
        first_pcm = resampler.resample(decoded)[0]
        expected_pts = Fraction(first_pcm.pts) * Fraction(first_pcm.time_base)
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    owner = downloader(tmp_path, cache=cache, audio_extraction_recorder=lambda **_facts: None)
    wav = tmp_path / "actual.wav"
    def no_unbudgeted_probe(*_args, **_kwargs):
        raise AssertionError("the extraction must not open another unbudgeted container probe")
    monkeypatch.setattr(av, "open", no_unbudgeted_probe)
    assert owner._extract_audio(source, wav) == expected_pts
    assert wav.is_file() and wav.stat().st_size > 44
