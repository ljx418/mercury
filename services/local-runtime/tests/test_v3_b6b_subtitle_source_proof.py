"""GC-B6B P1/P2 source proof: the SR1..SR8 decisive verification groups.

These are the regression groups of ONE repair, not a new release
denominator.  Every case drives the REAL owners on OWNED synthetic media:

* the real application composition (task, store, source authority, media
  cache, acquisition coordinator, downloader, remux observer, WAV
  extraction and staging, transcript service, materializer, synthesis
  service and display workspace);
* the real policy loader, the real handoff owner and the real credential
  owners.

Only the named external boundaries are doubled: the portal/download
transport, the authored subtitle HTTP content, the ASR model
availability/factory/load/inference (the substitute consumes the REAL
staged WAV), the local OCR recognition engine and the final Provider HTTP
transports.

No real Cookie, user media, model, Provider, network, browser, candidate,
review, sentinel or child authorization is involved.
"""

from __future__ import annotations

import json
import math
import os
import secrets
import struct
import subprocess
import sys
import wave
from pathlib import Path

import pytest

import binding_acquisition_fixture as fixture

TESTS_ROOT = Path(__file__).resolve().parent

#: The deterministic identity of the next resolve: it never collides with another
#: source's task in the shared coordinator.
NEXT_RESOLVE_TASK_ID = "media_task_" + "7b" * 16
RUNTIME_ROOT = TESTS_ROOT.parent


# ---------------------------------------------------------------------------
# The owned child runs of the route level groups.
# ---------------------------------------------------------------------------


def _spawn_route_child(case: str) -> dict:
    """Run ONE route in a FRESH, fully isolated process and return it.

    EVERY actual child invocation owns a FRESH random root beneath the
    existing owned parent.  The database, the tool root and the work root are
    derived from it, so a repeated collector never overwrites the
    observations of an earlier child and never reuses a name.  The module
    fixtures still CACHE their child: there is no child per assertion.
    """

    parent = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]).parent
    root = parent / f"sr-child-{case}-{secrets.token_hex(8)}"
    root.mkdir(parents=True, exist_ok=False)
    try:
        environment = fixture.scrubbed_environment(
            dict(os.environ), fixture.prepare_owned_roots(root)
        )
        fixture.materialize_pinned_tool(Path(environment[fixture.TOOL_ROOT_VARIABLE]))
        work = root / "work"
        work.mkdir(parents=True, exist_ok=True)
        code = (
            "import json, sys\n"
            f"sys.path.insert(0, {str(TESTS_ROOT)!r})\n"
            "from pathlib import Path\n"
            "import binding_acquisition_fixture as fixture\n"
            f"result = fixture.child_drive({case!r}, work=Path(sys.argv[1]))\n"
            "print(json.dumps(result))\n"
        )
        completed = subprocess.run(
            [sys.executable, "-c", code, str(work)],
            env=environment,
            capture_output=True,
            text=True,
            timeout=fixture.CHILD_TIMEOUT if hasattr(fixture, "CHILD_TIMEOUT") else 900,
        )
        # The ORIGINAL exit of the child is checked: a child that failed never
        # produces a result that a case may read.
        assert completed.returncode == 0, (
            f"the child exited {completed.returncode}: {completed.stderr[-3000:]}"
        )
        payload = None
        for line in reversed(completed.stdout.splitlines()):
            line = line.strip()
            if line.startswith("{"):
                try:
                    payload = json.loads(line)
                except json.JSONDecodeError:
                    payload = None
                break
        assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
        # A composition that failed inside the child is a refusal, never a
        # result: the case must not read a field of an unfinished composition.
        assert "error" not in payload, payload
        return payload
    finally:
        # The ACTUAL newly created child root is finalized on the success AND
        # on the failure.  The removal is never broadened: only this exact
        # root is touched.  A failed cleanup is OBSERVABLE, the ORIGINAL
        # failure context is preserved and the disappearance of the root is
        # asserted.
        pending = sys.exc_info()
        cleanup_error = fixture.finalize_owned_child_root(root)
        if cleanup_error is not None:
            if pending[0] is None:
                raise AssertionError(
                    "the owned child root survived its cleanup"
                ) from cleanup_error
            # The ORIGINAL failure is preserved and the cleanup failure is
            # chained under it: neither failure is lost.
            raise pending[1].with_traceback(pending[2]) from cleanup_error
        assert not root.exists(), "the owned child root survived its cleanup"


@pytest.fixture(scope="module")
def subtitle_route() -> dict:
    """The primary subtitle route with the real visual acquisition."""

    return _spawn_route_child("subtitle")


@pytest.fixture(scope="module")
def asr_route() -> dict:
    """The original ASR positive control."""

    return _spawn_route_child("asr")


# ---------------------------------------------------------------------------
# SR1: the real subtitle route reaches an admitted binding.
# ---------------------------------------------------------------------------


def test_sr1_the_subtitle_route_reaches_an_admitted_binding(subtitle_route):
    """SR1: the real route, the real proof and the real binding."""

    assert subtitle_route["acquisition"]["route"] == "credentialed_subtitle", subtitle_route
    assert subtitle_route["acquisition"]["fallbackReasonCodeCount"] == 0, subtitle_route
    workspace = subtitle_route["workspace"]
    assert workspace["bindingPresent"] is True, subtitle_route
    assert workspace["semanticState"] == "current", subtitle_route
    assert workspace["semanticGenerationId"], subtitle_route
    chain = subtitle_route["bindingChain"]
    assert chain["mappingReceiptPresent"] is True, subtitle_route
    assert chain["sourceConsumptionPresent"] is True, subtitle_route
    assert chain["audioOriginPresent"] is True, subtitle_route


def test_sr1_the_auxiliary_work_is_real_and_disclosed(subtitle_route):
    """SR1: the auxiliary consumption is real and structurally disclosed."""

    diagnostic = subtitle_route["sourceProof"]["diagnostic"]
    assert diagnostic is not None, subtitle_route
    assert diagnostic["outcome"] == "proved", diagnostic
    assert diagnostic["consumptionPublished"] is True, diagnostic
    assert diagnostic["attemptCount"] == 1, diagnostic
    # The auxiliary work publishes NO text and NO public transcript task and
    # it never counts as the primary ASR fallback.
    assert diagnostic["auxiliaryTextPublished"] is False, diagnostic
    assert diagnostic["publicTranscriptTaskCreated"] is False, diagnostic
    assert diagnostic["countsAsPrimaryAsr"] is False, diagnostic
    assert subtitle_route["sourceProof"]["audioConsumptionPresent"] is True, subtitle_route


def test_sr1_the_real_composition_reaches_a_bound_workspace(subtitle_route):
    """SR1: the real subtitle-first composition binds its own workspace."""

    diagnostic = subtitle_route.get("semanticBindingDiagnostic")
    assert diagnostic is not None, subtitle_route
    assert diagnostic["bindingBranch"] == "bound", diagnostic
    # The record was read from the CHILD's own private root.
    assert diagnostic["privateRootOwned"] is True, diagnostic


def test_sr1_the_asr_control_adds_no_extra_auxiliary_operation(asr_route):
    """SR1: the original ASR positive control keeps its own route."""

    assert asr_route["acquisition"]["route"] == "credentialed_media_asr", asr_route
    assert asr_route["workspace"]["bindingPresent"] is True, asr_route
    # The ASR acquisition already carries its proved mapping: the visual
    # materialization therefore performs NO auxiliary operation.
    assert asr_route["sourceProof"]["diagnostic"] is None, asr_route


# ---------------------------------------------------------------------------
# SR2: the time basis of each route.
# ---------------------------------------------------------------------------


def test_sr2_the_subtitle_route_keeps_the_movie_time(subtitle_route):
    """SR2: the subtitle times stay movie-time."""

    chapters = subtitle_route["semanticChapters"]
    assert chapters, subtitle_route
    # The first published chapter starts at the first SUBTITLE time, not at a
    # WAV-local time and not at a shifted time.
    assert chapters[0] == 0, subtitle_route
    assert chapters == sorted(chapters), subtitle_route


def test_sr2_the_primary_asr_offset_is_applied_exactly_once(asr_route):
    """SR2: the primary ASR receives the proved offset exactly once."""

    offset = asr_route["sourceProof"]["audioOriginMs"]
    assert offset is not None, asr_route
    chapters = asr_route["semanticChapters"]
    assert chapters, asr_route
    # The published chapter time is the WAV-local time translated by the
    # PROVED offset.  The translation is applied once: the offset is not
    # applied a second time anywhere in the published generation.
    assert chapters[0] == offset, (chapters, offset)


# ---------------------------------------------------------------------------
# The direct owner cases: the proof operation, the consumer and the handoff.
# ---------------------------------------------------------------------------


def _write_pcm_wav(path: Path, *, seconds: float = 1.0, rate: int = 16000) -> tuple[int, int]:
    """Author an OWNED PCM WAV and return its (bytes, duration ms)."""

    frames = int(rate * seconds)
    payload = b"".join(struct.pack("<h", 0) for _ in range(frames))
    with wave.open(str(path), "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(rate)
        writer.writeframes(payload)
    return len(payload), round(frames * 1000 / rate)


@pytest.fixture(scope="module")
def owned_app():
    """The application with the owned doubles, restored on ANY exit.

    The setup and the teardown are the SHARED boundary of the owned
    fixture: the ENTRY objects are snapshotted before any double is
    installed, they are restored in REVERSE order on ANY exit including a
    failed setup, and a still live owned task aborts the execution BEFORE
    the doubles are restored.  No external guard is installed here and the
    child-only route doubles remain child-only.
    """

    boundary = fixture.OwnedDoublesBoundary()
    try:
        yield boundary.setup()
    finally:
        try:
            boundary.teardown()
        except fixture.OwnedDoublesNotQuiescent as error:
            # The owned work is still live: the doubles are NOT restored and
            # the pytest execution is ABORTED before anything else runs.
            pytest.exit(str(error))


def test_sr3_a_primary_request_owns_the_task_before_any_staging(owned_app):
    """SR3: a conflicting primary request refuses before the staging."""

    from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import ArtifactRef

    task_id = "media_task_" + "e" * 32
    sandbox = owned_app.media_acquisition_coordinator.sandbox
    sandbox.create(task_id)
    wav = sandbox.create_private_temp(task_id, suffix=".wav")
    payload, duration_ms = _write_pcm_wav(wav)
    artifact = sandbox.publish_private_temp(task_id, "audio", wav)
    audio = AcquisitionAudioRef(
        task_id=task_id,
        source_identity="portal:bilibili:BV11sr3:1:p1",
        acquisition_record_id="mar_" + "e" * 32,
        artifact=ArtifactRef(
            task_id=task_id,
            artifact_id=artifact.artifact_id,
            kind=artifact.kind,
            byte_length=artifact.byte_length,
            sha256=artifact.sha256,
        ),
        duration_ms=duration_ms,
        sample_rate_hz=16000,
        channels=1,
        sample_width_bytes=2,
    )
    # A primary transcript request OWNS this task: the auxiliary proof must
    # refuse BEFORE it touches any staging directory.
    owned_app.media_transcript_service.create(
        type("Request", (), {"audio": audio})()  # type: ignore[arg-type]
    )
    try:
        with pytest.raises(Exception) as raised:
            owned_app.media_transcript_service.prove_consumption(audio=audio)
        assert "TASK" in str(getattr(raised.value, "code", "")) or "TASK" in str(raised.value)
    finally:
        try:
            owned_app.media_transcript_service.cancel(task_id)
        except Exception:
            # The cleanup of a queued primary request is the OWNER's fact.
            pass
        sandbox.cleanup(task_id)


def test_sr3_the_proof_reservation_is_removed_after_the_operation(owned_app):
    """SR3: the reservation never leaks into the next operation."""

    service = owned_app.media_transcript_service
    assert not service._proof_reservations  # noqa: SLF001 - the private state is the subject


def test_sr4_a_cleanup_failure_is_terminal_and_publishes_no_proof(owned_app, tmp_path):
    """SR4: a staging cleanup failure keeps the proof unpublished."""

    from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import ArtifactRef

    task_id = "media_task_" + "f" * 32
    # The auxiliary proof stages from the VISUAL sandbox.
    sandbox = owned_app.media_visual_sandbox
    sandbox.create(task_id)
    wav = sandbox.create_private_temp(task_id, suffix=".wav")
    _write_pcm_wav(wav, seconds=30.5)
    artifact = sandbox.publish_private_temp(task_id, "audio", wav)
    audio = AcquisitionAudioRef(
        task_id=task_id,
        source_identity="portal:bilibili:BV11sr4:1:p1",
        acquisition_record_id="mar_" + "f" * 32,
        artifact=ArtifactRef(
            task_id=task_id,
            artifact_id=artifact.artifact_id,
            kind=artifact.kind,
            byte_length=artifact.byte_length,
            sha256=artifact.sha256,
        ),
        duration_ms=30500,
        sample_rate_hz=16000,
        channels=1,
        sample_width_bytes=2,
    )

    service = owned_app.media_transcript_service
    original_stager = service._proof_stager  # noqa: SLF001

    class FailingStager:
        """A stager whose cleanup FAILS: the proof must not be published."""

        tasks_root = original_stager.tasks_root

        def stage(self, reference):
            return original_stager.stage(reference)

        def cleanup(self, task):
            raise RuntimeError("owned staging cleanup failure")

    service._proof_stager = FailingStager()  # noqa: SLF001
    try:
        # A cleanup failure is TERMINAL: it fails the task instead of only
        # losing a binding.
        with pytest.raises(Exception) as raised:
            service.prove_consumption(audio=audio)
    finally:
        service._proof_stager = original_stager  # noqa: SLF001
    assert getattr(raised.value, "code", "") == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", raised.value


def test_sr5_a_cancelled_proof_publishes_no_consumption(owned_app):
    """SR5: a cancelled proof publishes nothing."""

    from threading import Event

    from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import ArtifactRef

    task_id = "media_task_" + "9" * 32
    # The auxiliary proof stages from the VISUAL sandbox.
    sandbox = owned_app.media_visual_sandbox
    sandbox.create(task_id)
    wav = sandbox.create_private_temp(task_id, suffix=".wav")
    _write_pcm_wav(wav)
    artifact = sandbox.publish_private_temp(task_id, "audio", wav)
    audio = AcquisitionAudioRef(
        task_id=task_id,
        source_identity="portal:bilibili:BV11sr5:1:p1",
        acquisition_record_id="mar_" + "9" * 32,
        artifact=ArtifactRef(
            task_id=task_id,
            artifact_id=artifact.artifact_id,
            kind=artifact.kind,
            byte_length=artifact.byte_length,
            sha256=artifact.sha256,
        ),
        duration_ms=1000,
        sample_rate_hz=16000,
        channels=1,
        sample_width_bytes=2,
    )
    cancelled = Event()
    cancelled.set()
    result = owned_app.media_transcript_service.prove_consumption(
        audio=audio, cancel_event=cancelled
    )
    assert result["outcome"] == "refused", result
    assert result["consumptionPublished"] is False, result


def test_sr6_a_proved_acquisition_is_never_re_proved(asr_route, subtitle_route):
    """SR6: the complete same-acquisition proof is reused."""

    composition = asr_route["cacheComposition"]
    # The ASR acquisition ALREADY proved the media: the visual use of the
    # SAME acquisition was served from the cache and the doubled transport
    # recorded NO new download for it.
    assert composition["visualUseServedFromCache"] is True, composition
    assert composition["downloadCallsAfterVisual"] == composition["downloadCallsBeforeVisual"]
    # The cache entry, its content, its expiry and the proved receipt kept
    # their identity: no retag, no renewal and no second acquisition.
    assert composition["cacheEntryGenerationUnchanged"] is True, composition
    assert composition["cacheContentUnchanged"] is True, composition
    assert composition["cacheExpiryUnchanged"] is True, composition
    assert composition["proofIdentityUnchanged"] is True, composition

    # The subtitle route owns a DIFFERENT source: its cache entry and its
    # proved receipt are its own, and the first source is untouched.
    other = subtitle_route["otherSource"]
    assert other["cacheAfterVisual"]["entryPresent"] is True, other
    assert other["cacheAfterVisual"]["proofForOwnTask"] is True, other
    # The subtitle acquisition of the other source downloads NO media: its
    # media arrives with its own visual acquisition, which then owns its own
    # cache entry and its own proved receipt.
    assert other["downloadCallsForOtherSource"] == 0, other
    assert other["downloadCallsForOtherVisual"] >= 1, other
    assert subtitle_route["cacheComposition"]["controlCacheUnchangedAfterOtherSource"] is True


def test_sr7_a_completed_consumption_survives_and_an_unfinished_handoff_does_not(owned_app):
    """SR7: the recovery rules of the handoff and the consumption."""

    owner = owned_app.media_processing_handoff_owner
    task_id = "media_task_" + "a" * 32
    # An unfinished handoff is NOT resumable after a restart: the owner
    # reads the durable row and refuses a foreign runtime owner epoch.
    row = owned_app.media_outline_task_store.load_processing_handoff(task_id)
    assert row is None, row
    assert owner.load(task_id) is None
    # The stop latch is monotonic and observable by the native host.
    event = owner.stop_event(task_id)
    assert event.is_set() is False
    assert owner.request_stop(task_id, "credential_revoke") is True
    assert owner.request_stop(task_id, "credential_revoke") is False
    assert event.is_set() is True
    assert owner.stop_reason(task_id) == "credential_revoke"
    assert owner.structural_diagnostic(task_id)["stopped"] is True


def test_sr8_the_compatibility_and_the_diagnostics_are_unchanged(subtitle_route, asr_route):
    """SR8: the unchanged routes and the structural diagnostics."""

    for route in (subtitle_route, asr_route):
        diagnostic = route["sourceProof"]["diagnostic"]
        if diagnostic is None:
            continue
        # The private structural diagnostic carries enums, counts and
        # booleans only: no text, no media, no private path, no credential
        # and no Provider identity.
        assert set(diagnostic) == {
            "taskId", "outcome", "failureCode", "attemptCount", "consumptionPublished",
            "segmentCount", "publicTranscriptTaskCreated", "auxiliaryTextPublished",
            "countsAsPrimaryAsr",
        }, diagnostic
        serialized = json.dumps(diagnostic, ensure_ascii=False)
        for forbidden in ("synthetic-local-value", "apiKey", "http://", "https://", "/mnt/", ".wav"):
            assert forbidden not in serialized, (forbidden, diagnostic)
    # The primary route selection is unchanged on both routes.
    assert subtitle_route["acquisition"]["route"] == "credentialed_subtitle"
    assert asr_route["acquisition"]["route"] == "credentialed_media_asr"
    # The eight Provider request ceiling is untouched: the auxiliary work
    # performs NO Provider request at all.
    assert subtitle_route["semantic"]["quality"]["failureCodes"] == []


# ---------------------------------------------------------------------------
# SR9: the decisive R1/R9 composition.
#
# The early handoff is proved by the REAL acquisition, the REAL download and
# the REAL bytes.  The expiry is a CONTROLLED clock crossing the lease's own
# expiry, and the reuse is performed by a NEW visual downloader instance.
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def sr9_route() -> dict:
    """The decisive composition of the early handoff and its reuse."""

    return _spawn_route_child("sr9")


def test_sr9_the_early_handoff_is_real_and_the_expiry_is_controlled(sr9_route):
    """SR9: the real handoff, the real proof and the real expiry."""

    assert "before" in sr9_route, sr9_route
    before = sr9_route["before"]
    # The early handoff is a REAL row of the REAL owner.
    assert before["handoffPresent"] is True, sr9_route
    assert before["handoffState"] in {"committed", "consumed"}, sr9_route
    assert before["verifiedLocalInput"] is True, sr9_route
    assert before["credentialMaterialReleased"] is True, sr9_route
    # The auxiliary proof really ran, exactly once.
    assert before["proofAttemptCount"] == 1, sr9_route
    assert before["proofOutcome"] == "proved", sr9_route
    # The cache entry of THIS acquisition carries its proved receipt.
    assert before["cache"]["entryPresent"] is True, sr9_route
    assert before["cache"]["proofForOwnTask"] is True, sr9_route
    # The credential authority is REALLY expired after the controlled
    # advance: the expiry is an observed refusal, never a simulated one.
    assert "expiry" in sr9_route, sr9_route
    assert sr9_route["expiry"]["credentialRefused"] is True, sr9_route
    assert sr9_route["expiry"]["code"] == "V3_MEDIA_LEASE_EXPIRED", sr9_route
    # This route NEVER synthesizes and NEVER reads the workspace: the
    # display owner makes NO binding decision here and NO private record
    # exists.  The absence is the truthful observation and a bound head is
    # never fabricated.
    diagnostic = sr9_route.get("semanticBindingDiagnostic")
    assert diagnostic is None, sr9_route


def test_sr9_a_new_visual_downloader_reuses_the_cache(sr9_route):
    """SR9: the reuse needs no credential, no download and no second ASR."""

    assert "reuse" in sr9_route, sr9_route
    reuse = sr9_route["reuse"]
    assert reuse["reused"] is True, sr9_route
    assert reuse["durationMs"] > 0, sr9_route
    # NO credential was resolved: the reuse precedes the credential.
    assert reuse["credentialRequests"] == 0, sr9_route
    # NO download happened.
    assert reuse["downloadCallsAfter"] == reuse["downloadCallsBefore"], sr9_route
    # NO second auxiliary consumption happened.
    assert reuse["proofAttemptCount"] == 1, sr9_route
    # The cache identity and its lifetime are unchanged: no retag, no
    # renewal and no re-observation.
    assert reuse["cacheEntryGenerationUnchanged"] is True, sr9_route
    assert reuse["cacheContentUnchanged"] is True, sr9_route
    assert reuse["cacheExpiryUnchanged"] is True, sr9_route
    assert reuse["proofIdentityUnchanged"] is True, sr9_route


def test_sr9_a_task_without_an_early_handoff_never_reuses(sr9_route):
    """SR9: the paired refusal of the reuse."""

    assert "reuseWithoutHandoff" in sr9_route, sr9_route
    refusal = sr9_route["reuseWithoutHandoff"]
    assert refusal["reused"] is False, sr9_route
    # The visual step needed a credential: the reuse did NOT happen.
    assert refusal["credentialRequests"] == 1, sr9_route
    # The expired authority refused it.
    assert refusal["code"] == "V3_MEDIA_LEASE_EXPIRED", sr9_route
    # And nothing was downloaded.
    assert refusal["downloadCallsAfter"] == refusal["downloadCallsBefore"], sr9_route


def test_sr9_an_expiry_before_the_commit_aborts_the_handoff(sr9_route):
    """SR9: the paired refusal of the commit."""

    assert "expiryBeforeCommit" in sr9_route, sr9_route
    commit = sr9_route["expiryBeforeCommit"]
    # The media bytes existed: the download really happened.
    assert commit["downloadCalls"] >= 1, sr9_route
    # The natural expiry aborted the commit and the step failed closed.
    assert commit["status"] != 200, sr9_route
    assert commit["code"] == "V3_MEDIA_LEASE_EXPIRED", sr9_route
    # An aborted commit leaves nothing behind.
    assert commit["handoffPresent"] is False, sr9_route


# ---------------------------------------------------------------------------
# SR9: the decisive composition of the PRIMARY ASR route.
#
# The subtitle composition above keeps its own valid positive control.  This
# case adds the primary acquisition, the REAL consumption and the handoff
# that exists BEFORE the inference, and the FIRST visual step after the
# natural expiry.
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def sr9_asr_route() -> dict:
    """The decisive primary-ASR composition."""

    return _spawn_route_child("sr9asr")


def test_sr9_the_primary_asr_hands_off_before_the_inference(sr9_asr_route):
    """SR9: the primary acquisition, the real consumption and the handoff."""

    assert "before" in sr9_asr_route, sr9_asr_route
    before = sr9_asr_route["before"]
    # The REAL primary route ran: the authored subtitle was not available.
    assert sr9_asr_route["acquisition"]["route"] == "credentialed_media_asr", sr9_asr_route
    # The early handoff is a REAL row of the REAL owner.
    assert before["handoffPresent"] is True, sr9_asr_route
    assert before["handoffState"] in {"committed", "consumed"}, sr9_asr_route
    assert before["verifiedLocalInput"] is True, sr9_asr_route
    assert before["credentialMaterialReleased"] is True, sr9_asr_route
    # The REAL consumption exists.
    assert before["consumptionPresent"] is True, sr9_asr_route
    # The inference REALLY happened: the observation is installed at the
    # ACTUAL ML factory delegate, so this is the number of real calls.
    assert before["transcribeCount"] == 1, sr9_asr_route
    # At the CALL POINT of the inference the REAL handoff already existed:
    # the observation reads the durable row of its owner, it never fills one
    # in.
    assert before["handoffPresentAtInference"] is True, sr9_asr_route
    # The handoff exists BEFORE the inference: the verified local input was
    # handed off while the authority was still valid, never after the model
    # returned.
    assert before["handoffHandedOffAt"] < before["inferenceAt"], sr9_asr_route
    # The cache entry carries the proved receipt of THIS acquisition.
    assert before["cache"]["entryPresent"] is True, sr9_asr_route
    assert before["cache"]["proofForOwnTask"] is True, sr9_asr_route
    # The PRIMARY observed the OWNER's actual stop Event: the inference, the
    # acquisition processes and the auxiliary ASR share ONE latch and never
    # a mirrored one.
    assert before["stopEventIsOwnerEvent"] is True, sr9_asr_route
    assert before["stopEventSet"] is False, sr9_asr_route
    # The credential authority is REALLY expired after the controlled advance.
    assert sr9_asr_route["expiry"]["credentialRefused"] is True, sr9_asr_route
    assert sr9_asr_route["expiry"]["code"] == "V3_MEDIA_LEASE_EXPIRED", sr9_asr_route


@pytest.fixture(scope="module")
def sr9_revoke_route() -> dict:
    """The primary ASR route with an ACTIVE revoke of its authority."""

    return _spawn_route_child("sr9asr-revoke")


@pytest.fixture(scope="module")
def sr9_expiry_revoke_route() -> dict:
    """The primary ASR route with a NATURAL expiry and the original token."""

    return _spawn_route_child("sr9asr-expiry-revoke")


def test_sr9_the_active_revoke_stops_the_actual_primary(sr9_revoke_route):
    """SR9: the active revoke stops the ACTUAL primary at its barrier."""

    route = sr9_revoke_route
    assert "consumer" in route, route
    consumer = route["consumer"]
    # The inference REALLY reached the provider barrier and observed the
    # SAME Event of the owner.
    assert consumer["transcribeCount"] == 1, route
    assert consumer["stopObservedAtBarrier"] is True, route
    # The ACTUAL work stopped and the primary published NO private result,
    # NO consumption and NO success.
    assert consumer["ownerStopped"] is True, route
    assert consumer["stopReason"] == "credential_revoke", route
    assert consumer["privateResultPresent"] is False, route
    assert consumer["consumptionPresent"] is False, route
    assert route["transcript"]["state"] == "cancelled", route
    assert route["stop"]["triggered"] is True, route
    # The diagnostic consistency: a REVOKED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route


def test_sr9_the_expiry_and_the_original_token_stop_the_actual_primary(sr9_expiry_revoke_route):
    """SR9: the natural expiry and the ORIGINAL token stop the primary."""

    route = sr9_expiry_revoke_route
    assert "consumer" in route, route
    consumer = route["consumer"]
    assert consumer["transcribeCount"] == 1, route
    assert consumer["stopObservedAtBarrier"] is True, route
    assert consumer["ownerStopped"] is True, route
    assert consumer["stopReason"] == "credential_revoke", route
    assert consumer["privateResultPresent"] is False, route
    assert consumer["consumptionPresent"] is False, route
    assert route["transcript"]["state"] == "cancelled", route
    # The diagnostic consistency: an EXPIRED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route


@pytest.fixture(scope="module")
def sr9_persistent_route() -> dict:
    """The primary ASR route with the GENUINE persistent authority."""

    return _spawn_route_child("sr9asr-persistent-disable")


def test_sr9_the_persistent_disable_stops_the_actual_primary(sr9_persistent_route):
    """SR9: the persistent generation change stops the ACTUAL primary.

    THIS acquisition really selected the PERSISTENT authority and its
    generation: a task-lease consumer with an unrelated owner latch would
    not satisfy the duty.
    """

    route = sr9_persistent_route
    assert "authority" in route, route
    assert route["authority"]["mode"] == "persistent_session", route
    assert route["authority"]["generation"], route
    consumer = route["consumer"]
    # The inference REALLY reached the provider barrier and observed the
    # SAME Event of the owner.
    assert consumer["transcribeCount"] == 1, route
    assert consumer["stopObservedAtBarrier"] is True, route
    # The ACTUAL work stopped and the primary published NO private result,
    # NO consumption and NO success.
    assert consumer["ownerStopped"] is True, route
    assert consumer["privateResultPresent"] is False, route
    assert consumer["consumptionPresent"] is False, route
    assert route["transcript"]["state"] == "cancelled", route
    # The diagnostic consistency: a STOPPED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route


def test_sr9_the_first_visual_after_the_expiry_uses_no_credential(sr9_asr_route):
    """SR9: the first visual needs no credential, no download and no ASR."""

    assert "visual" in sr9_asr_route, sr9_asr_route
    visual = sr9_asr_route["visual"]
    assert visual["status"] == 200, sr9_asr_route
    # NO credential was resolved: the authority was already expired, so a
    # resolved credential would have refused the whole step.
    assert visual["credentialSelects"] == 0, sr9_asr_route
    # NO download happened: the CACHE owner served the verified input.
    assert visual["noDownload"] is True, sr9_asr_route
    # NO further ASR ran.
    assert visual["noFurtherAsr"] is True, sr9_asr_route
    # The durable consumption of the primary acquisition survives.
    assert visual["consumptionPresent"] is True, sr9_asr_route
    # The cache identity and its lifetime are unchanged: no retag, no
    # renewal and no re-observation.
    assert visual["cacheEntryGenerationUnchanged"] is True, sr9_asr_route
    assert visual["cacheContentUnchanged"] is True, sr9_asr_route
    assert visual["cacheExpiryUnchanged"] is True, sr9_asr_route
    assert visual["proofIdentityUnchanged"] is True, sr9_asr_route


# ---------------------------------------------------------------------------
# SR10: the two failure classes of the auxiliary proof.
#
# A failure BEFORE the inference and a failure AFTER the real consumption
# are NOT the same fact: the first never ran the model and the second did.
# Neither of them publishes a durable consumption, and neither of them is
# ever retried.
# ---------------------------------------------------------------------------


def _proof_audio(owned_app, task_id: str, *, acquisition_record_id: str):
    """Author an OWNED auxiliary proof input in the VISUAL sandbox."""

    from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import ArtifactRef

    sandbox = owned_app.media_visual_sandbox
    sandbox.create(task_id)
    wav = sandbox.create_private_temp(task_id, suffix=".wav")
    # The authored transcript spans the authored 30 s media: the proof input
    # must cover it, otherwise the transcript is out of bounds.
    _write_pcm_wav(wav, seconds=30.5)
    artifact = sandbox.publish_private_temp(task_id, "audio", wav)
    return AcquisitionAudioRef(
        task_id=task_id,
        source_identity="portal:bilibili:BV11sr10:1:p1",
        acquisition_record_id=acquisition_record_id,
        artifact=ArtifactRef(
            task_id=task_id,
            artifact_id=artifact.artifact_id,
            kind=artifact.kind,
            byte_length=artifact.byte_length,
            sha256=artifact.sha256,
        ),
        duration_ms=30500,
        sample_rate_hz=16000,
        channels=1,
        sample_width_bytes=2,
    )


def _failed_proof(owned_app, task_id, *, acquisition_record_id, fail_on_load, fail_cleanup):
    """Run ONE auxiliary proof that fails and return its structural facts."""

    import hashlib

    from navia_runtime.modules.media_companion.asr.provider import (
        AsrProviderError,
        RawAsrTranscript,
    )

    service = owned_app.media_transcript_service
    consumer = owned_app.media_source_proof_consumer
    original_factory = service._provider_factory  # noqa: SLF001 - the boundary is the subject
    original_stager = service._proof_stager  # noqa: SLF001
    calls = {"load": 0, "transcribe": 0, "close": 0}
    task_root = original_stager.tasks_root

    class RecordingProvider:
        """The doubled provider that records what REALLY happened."""

        def load(self):
            calls["load"] += 1
            if fail_on_load:
                raise AsrProviderError("V3_ASR_PROCESS_FAILED", "owned load failure")

        def transcribe(self, audio, *, timeout, cancel_event):
            # The REAL staged WAV is read: the substitute consumes it.
            path = task_root / audio.task_id / audio.relative_path
            payload = path.read_bytes()
            self.consumed_sha256 = hashlib.sha256(payload).hexdigest()
            calls["transcribe"] += 1
            return RawAsrTranscript(
                provider_id="funasr_edge_local",
                model_id="funasr-sensevoice-small-q8",
                task_id=audio.task_id,
                format="srt",
                text=fixture.AUTHORED_TRANSCRIPT_SRT,
                elapsed_seconds=0.1,
                vad_segment_count=len(fixture.AUTHORED_TRANSCRIPT_SEGMENTS),
            )

        def close(self):
            calls["close"] += 1

    class ObservedStager:
        """The REAL stager with ONE observation injected."""

        tasks_root = original_stager.tasks_root

        def stage(self, reference):
            return original_stager.stage(reference)

        def cleanup(self, task):
            if fail_cleanup:
                raise RuntimeError("owned staging cleanup failure")
            return original_stager.cleanup(task)

        def _validate_recovery_owner(self, task_id, directory):
            # The validation is the REAL one: a substituted stager must not
            # turn a pre-inference failure into a post-consumption one.
            return original_stager._validate_recovery_owner(task_id, directory)

    audio = _proof_audio(owned_app, task_id, acquisition_record_id=acquisition_record_id)
    service._provider_factory = lambda: RecordingProvider()  # noqa: SLF001
    service._proof_stager = ObservedStager()  # noqa: SLF001
    facts: dict[str, object] = {"raised": False, "code": None}
    try:
        result = consumer.prove(
            task_id=task_id,
            source_identity=audio.source_identity,
            acquisition_record_id=acquisition_record_id,
            audio=audio,
        )
        facts["result"] = result
    except Exception as error:  # noqa: BLE001 - the refusal is the fact
        facts["raised"] = True
        facts["code"] = getattr(error, "code", None)
    facts["calls"] = dict(calls)
    facts["diagnostic"] = consumer.diagnostics(task_id)
    facts["consumptionPresent"] = service.private_audio_consumption(task_id) is not None
    # A failed proof is NEVER retried, not even after a failure.
    facts["retryRefused"] = False
    facts["retryCode"] = None
    try:
        consumer.prove(
            task_id=task_id,
            source_identity=audio.source_identity,
            acquisition_record_id=acquisition_record_id,
            audio=audio,
        )
    except Exception as error:  # noqa: BLE001 - the refusal is the fact
        facts["retryRefused"] = True
        facts["retryCode"] = getattr(error, "code", None)
    finally:
        service._provider_factory = original_factory  # noqa: SLF001
        service._proof_stager = original_stager  # noqa: SLF001
    return facts


def test_sr10_the_pre_inference_failure_never_ran_the_model(owned_app):
    """SR10: the failure BEFORE the inference."""

    facts = _failed_proof(
        owned_app,
        "media_task_" + "4" * 32,
        acquisition_record_id="mar_" + "4" * 32,
        fail_on_load=True,
        fail_cleanup=False,
    )
    # The model never ran: the load failed before the inference.
    assert facts["calls"]["transcribe"] == 0, facts
    assert facts["calls"]["load"] == 1, facts
    # NO durable consumption exists.
    assert facts["consumptionPresent"] is False, facts
    # The failure is disclosed as an ordinary refusal.
    diagnostic = facts["diagnostic"]
    assert diagnostic is not None, facts
    assert diagnostic["outcome"] == "refused", facts
    assert diagnostic["consumptionPublished"] is False, facts
    assert diagnostic["failureCode"] == "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED", facts
    # The attempt is consumed and never repeated.
    assert facts["retryRefused"] is True, facts
    assert facts["retryCode"] == "V3_MEDIA_SOURCE_PROOF_ATTEMPTED", facts


def test_sr10_the_post_consumption_failure_ran_the_model_and_published_nothing(owned_app):
    """SR10: the failure AFTER the real consumption."""

    facts = _failed_proof(
        owned_app,
        "media_task_" + "5" * 32,
        acquisition_record_id="mar_" + "5" * 32,
        fail_on_load=False,
        fail_cleanup=True,
    )
    # The inference REALLY happened: the model consumed the staged WAV.
    assert facts["calls"]["transcribe"] == 1, facts
    assert facts["calls"]["load"] == 1, facts
    # The cleanup failure is TERMINAL: it is not a lost binding.
    assert facts["raised"] is True, facts
    assert facts["code"] == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", facts
    # NO durable consumption exists: the consumption is published only
    # AFTER the provider, the staging and the input cleanups.
    assert facts["consumptionPresent"] is False, facts
    diagnostic = facts["diagnostic"]
    assert diagnostic is not None, facts
    assert diagnostic["outcome"] == "failed", facts
    assert diagnostic["consumptionPublished"] is False, facts
    # The attempt is consumed and never repeated.
    assert facts["retryRefused"] is True, facts
    assert facts["retryCode"] == "V3_MEDIA_SOURCE_PROOF_ATTEMPTED", facts


def test_sr10_the_next_resolve_never_attaches_a_cancelled_created_task(owned_app):
    """F2/F4: the REAL next resolve after a failed lifetime registration.

    The created task that never executed is cancelled through the existing
    projection cancellation owner, and the source it held is released: the
    next fresh task is created instead of attaching to a task that never
    ran.
    """

    from dataclasses import replace

    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionRequest,
    )

    coordinator = owned_app.media_acquisition_coordinator
    # ONE legal identity: the playback unit of the source identity and the
    # playback unit of the request are the SAME.  The request validator
    # refuses a mismatch and it is not relaxed here.
    playback_unit_id = "41828944992"
    source_identity = f"portal:bilibili:BV11sr10resolve:{playback_unit_id}:p1"
    request = MediaAcquisitionRequest(
        task_id="media_task_" + "6" * 32,
        source_identity=source_identity,
        adapter_id="bilibili",
        media_id="BV11sr10resolve",
        playback_unit_id=playback_unit_id,
        part_id="p1",
        consent_policy_id="bilibili-media-consent/v1",
        consent_policy_revision=2,
    )
    first = coordinator.resolve(request)
    assert first["disposition"] == "created", first
    # The registration failed: the task THIS attempt created is cancelled.
    coordinator.cancel(first["authoritativeTaskId"])
    # The never-executed task ID is never reused for a retry.  The refusal is
    # proved HERE: after the cancellation and BEFORE any new active task
    # exists, so it can never be the attachment of a later task.
    with pytest.raises(Exception) as reused:
        coordinator.resolve(request)
    assert "TERMINAL" in str(getattr(reused.value, "code", "")), reused.value
    # The REAL next resolve creates a NEW task with ITS OWN deterministic
    # identity: the shared coordinator never receives another source's task
    # id from this case.
    second = coordinator.resolve(replace(request, task_id=NEXT_RESOLVE_TASK_ID))
    assert second["disposition"] == "created", second
    assert second["authoritativeTaskId"] != first["authoritativeTaskId"], second
    # The OWNED work is closed and keeps its terminal identity: the shared
    # coordinator is never cleared to hide a collision.
    coordinator.cancel(second["authoritativeTaskId"])
    assert coordinator.get(second["authoritativeTaskId"])["state"] == "cancelled"
    assert coordinator.get(first["authoritativeTaskId"])["state"] == "cancelled"


# ---------------------------------------------------------------------------
# The concentrated evidence groups of the 2026-11-09 review.
#
# Four shared compositions over the REAL owners: the acquisition and handoff
# lifecycle, the handoff authorization and recovery, the auxiliary
# consumption and the single clock budget with the final time axis.  Every
# case names the R group it completes, the production owner it drives and
# the observation it makes.  No new framework, no new gate.
# ---------------------------------------------------------------------------


def _observing_proof(
    owned_app,
    task_id,
    *,
    audio,
    acquisition_record_id,
    provider_options=None,
    budget_seconds=None,
    cancel_event=None,
    release_input=None,
):
    """Run ONE auxiliary proof against the REAL transcript service.

    The service, its stager, its validation, its budget and its cleanup
    owners are NOT replaced: only the MODEL boundary is observed.  The
    observation records what the service ACTUALLY did.
    """

    service = owned_app.media_transcript_service
    consumer = owned_app.media_source_proof_consumer
    original_factory = service._provider_factory  # noqa: SLF001 - the boundary is the subject
    original_stager = service._proof_stager  # noqa: SLF001
    installed = fixture.install_observing_provider(
        service,
        lane_holder=service._execution_lock,  # noqa: SLF001
        **(provider_options or {}),
    )
    provider_class = installed["provider"]
    calls = installed["calls"]
    service._provider_factory = lambda: provider_class()  # noqa: SLF001
    facts: dict[str, object] = {"raised": False, "code": None, "result": None}
    try:
        facts["result"] = consumer.prove(
            task_id=task_id,
            source_identity=audio.source_identity,
            acquisition_record_id=acquisition_record_id,
            audio=audio,
            cancel_event=cancel_event,
            budget_seconds=budget_seconds,
            release_input=release_input,
        )
    except Exception as error:  # noqa: BLE001 - the refusal is the fact
        facts["raised"] = True
        facts["code"] = getattr(error, "code", None)
    finally:
        service._provider_factory = original_factory  # noqa: SLF001
        service._proof_stager = original_stager  # noqa: SLF001
    facts["calls"] = list(calls)
    facts["consumptionPresent"] = service.private_audio_consumption(task_id) is not None
    facts["diagnostic"] = consumer.diagnostics(task_id)
    return facts


def test_r1_the_temporary_credentials_and_the_cookiefile_are_released(sr9_route):
    """R1: the credential dependent acquisition releases its temporaries.

    The observation is the REAL state of the owners: the temporary
    cookiefile of the download is GONE and the credential material of the
    lease is REALLY released.  The persistent flag of the handoff is not the
    subject.  The observation carries a count and a boolean only: no
    credential content and no credential length is persisted.
    """

    assert "commit" in sr9_route, sr9_route
    commit = sr9_route["commit"]
    # The observation happened at the REAL commit boundary.
    assert commit["observed"] is True, sr9_route
    # The LEASE material of the selected context was ALREADY empty when the
    # real commit was about to be delegated.  The caller's temporary
    # credentials LIST is cleared by the production order
    # credentials.clear() -> _release_access() -> _commit_handoff() on the
    # SAME selected context; that order is a static fact of the production
    # source and the list itself is not captured here.
    assert commit["leaseMaterialEmptyAtCommit"] is True, sr9_route
    # The SAME temporary cookiefile was ALREADY gone at that boundary.
    assert commit["cookiePathAbsent"] is True, sr9_route
    # The real commit was delegated unchanged.
    assert commit["delegated"] is True, sr9_route
    # The handoff really exists: the commit was not a substitute.
    assert "before" in sr9_route, sr9_route
    assert sr9_route["before"]["handoffPresent"] is True, sr9_route
    # The supporting facts of the capture: the container was full and the
    # cookiefile existed DURING the download.
    assert "release" in sr9_route, sr9_route
    release = sr9_route["release"]
    assert release["cookiePathPresentAtDownload"] is True, sr9_route
    assert release["credentialsPresentAtDownload"] is True, sr9_route
    assert release["cookiePathPresentAfter"] is False, sr9_route
    assert release["temporaryCookieFileCount"] == 0, sr9_route
    assert release["credentialMaterialReleased"] is True, sr9_route


def test_r3_the_wav_deletion_failure_of_the_downloader_is_terminal(owned_app):
    """R3: the production downloader deletes the WAV it owns.

    The owner of the WAV is the downloader itself.  The OS deletion fails
    and the failure is a terminal cleanup failure: no consumption and no
    provenance are published.  The staging cleanup is NOT the subject here.
    """

    task_id = "media_task_" + "8" * 32
    acquisition_record_id = "mar_" + "8" * 32
    audio = _proof_audio(owned_app, task_id, acquisition_record_id=acquisition_record_id)

    # The REAL downloader of the application: the owner of the WAV.  The
    # FROZEN pinned tool of the product is bound EXPLICITLY: there is no
    # default root fallback and the tool hash is not changed.
    tool_path = fixture.frozen_pinned_tool_path()
    assert tool_path.is_file(), "the frozen pinned tool is not installed"
    downloader = owned_app.build_media_downloader(
        owned_app.media_visual_sandbox, yt_dlp_path=tool_path, strict=True
    )
    assert downloader is not None

    sandbox = owned_app.media_visual_sandbox
    original_delete = sandbox.delete_artifact
    deletion_reached = {"count": 0}

    def failing_delete(task, artifact):
        # The callback IS the deletion owner boundary: it must be reached.
        deletion_reached["count"] += 1
        raise OSError("owned OS delete failure")

    sandbox.delete_artifact = failing_delete  # type: ignore[method-assign]
    try:
        # The REAL owner path: the downloader's own deletion of the WAV it
        # published fails at the operating system.
        with pytest.raises(Exception) as deleted:
            downloader._delete_owned_audio(task_id, audio.artifact)  # noqa: SLF001
        assert "OS delete failure" in str(deleted.value)
        # The deletion owner was REALLY reached.
        assert deletion_reached["count"] >= 1

        def release_input():
            # The REAL release of the input WAV: the owning downloader
            # removes the artifact it published.
            downloader._delete_owned_audio(task_id, audio.artifact)  # noqa: SLF001

        facts = _observing_proof(
            owned_app,
            task_id,
            audio=audio,
            acquisition_record_id=acquisition_record_id,
            release_input=release_input,
        )
        # The REAL staged WAV was read before the release was attempted.
        assert any(str(call).startswith("consumed:") for call in facts["calls"]), facts
        # The cleanup failure is TERMINAL: it is not a lost binding.
        assert facts["raised"] is True, facts
        assert facts["code"] == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", facts
        # No consumption and no provenance are published.
        assert facts["consumptionPresent"] is False, facts
    finally:
        sandbox.delete_artifact = original_delete  # type: ignore[method-assign]


def test_r3_the_model_close_failure_is_terminal(owned_app):
    """R3: the model boundary close failure is a terminal cleanup failure."""

    facts = _observing_proof(
        owned_app,
        "media_task_" + "b" * 32,
        audio=_proof_audio(
            owned_app,
            "media_task_" + "b" * 32,
            acquisition_record_id="mar_" + "b" * 32,
        ),
        acquisition_record_id="mar_" + "b" * 32,
        provider_options={"fail_close": True},
    )
    # The close REALLY failed.
    assert "close" in facts["calls"], facts
    # The native lane was still HELD while the provider was closed.
    assert "lane-held-at-close:True" in facts["calls"], facts
    # The cleanup failure is TERMINAL.
    assert facts["raised"] is True, facts
    assert facts["code"] == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", facts
    # No consumption and no provenance are published.
    assert facts["consumptionPresent"] is False, facts


def test_r5_the_proof_owns_the_task_before_the_primary_request(owned_app):
    """R5: the proof holds the reservation and the primary request refuses."""

    import hashlib
    from threading import Event, Thread

    service = owned_app.media_transcript_service
    task_id = "media_task_" + "c" * 32
    acquisition_record_id = "mar_" + "c" * 32
    audio = _proof_audio(owned_app, task_id, acquisition_record_id=acquisition_record_id)

    reached_model = Event()
    release_model = Event()

    def load_hook():
        # The proof stops AT the model boundary: it really holds its
        # reservation while it waits.
        reached_model.set()
        release_model.wait(timeout=30)

    holder: dict[str, object] = {}

    def run_proof():
        holder["facts"] = _observing_proof(
            owned_app,
            task_id,
            audio=audio,
            acquisition_record_id=acquisition_record_id,
            provider_options={"load_hook": load_hook},
        )

    worker = Thread(target=run_proof, daemon=True)
    worker.start()
    try:
        assert reached_model.wait(timeout=30) is True
        # The reservation of the proof is REALLY held.
        assert task_id in service._proof_reservations  # noqa: SLF001
        # The IDENTITY of the proof's staged input and of its owner manifest
        # BEFORE the primary's refusal.
        staged_root = service._proof_stager.tasks_root / task_id  # noqa: SLF001
        staged_audio = staged_root / "audio" / "current-part.wav"
        manifest = staged_root / "owner.json"
        assert staged_audio.is_file()
        assert manifest.is_file()
        before = (
            hashlib.sha256(staged_audio.read_bytes()).hexdigest(),
            hashlib.sha256(manifest.read_bytes()).hexdigest(),
        )
        # The primary request for the SAME task refuses.
        primary = type("Request", (), {"audio": audio})()
        with pytest.raises(Exception) as refused:
            service.create(primary)
        assert "TASK" in str(getattr(refused.value, "code", "")) or "TASK" in str(refused.value)
        # The proof's staged input and its owner manifest are UNCHANGED: the
        # refused primary created nothing and cleaned nothing.
        after = (
            hashlib.sha256(staged_audio.read_bytes()).hexdigest(),
            hashlib.sha256(manifest.read_bytes()).hexdigest(),
        )
        assert before == after
    finally:
        # The release of the barrier and the join ALWAYS run: a failed
        # assertion never leaves the worker behind.
        release_model.set()
        worker.join(timeout=60)
    assert worker.is_alive() is False
    # The proof finishes and the reservation is released.
    assert task_id not in service._proof_reservations  # noqa: SLF001
    facts = holder.get("facts") or {}
    assert facts.get("consumptionPresent") is True, facts


def test_r6_the_input_drift_during_the_real_inference_is_refused(owned_app):
    """R6: the staged bytes change WHILE the model is running."""

    task_id = "media_task_" + "d" * 32
    acquisition_record_id = "mar_" + "d" * 32

    drift = {"fired": False}

    def transcribe_hook(path):
        # The REAL staged bytes change during the inference.
        drift["fired"] = True
        path.write_bytes(path.read_bytes() + b"owned-drift")

    facts = _observing_proof(
        owned_app,
        task_id,
        audio=_proof_audio(
            owned_app, task_id, acquisition_record_id=acquisition_record_id
        ),
        acquisition_record_id=acquisition_record_id,
        provider_options={"transcribe_hook": transcribe_hook},
    )
    # The inference REALLY happened and the REAL staged WAV was read.
    assert "transcribe" in facts["calls"], facts
    assert any(str(call).startswith("consumed:") for call in facts["calls"]), facts
    # The drift hook REALLY fired during the inference.
    assert drift["fired"] is True, facts
    # The REAL service refused the consumption: the staged input no longer
    # matches the owner manifest of the staging.
    assert facts["raised"] is True, facts
    assert facts["code"] == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", facts
    assert facts["consumptionPresent"] is False, facts


def test_r6_the_cancellation_during_the_close_refuses_the_publication(owned_app):
    """R6: the cancellation arrives WHILE the provider is closing."""

    from threading import Event

    cancelled = Event()

    closing = {"fired": False}

    def close_hook():
        # The cancellation arrives during the real run, at the close.
        closing["fired"] = True
        cancelled.set()

    task_id = "media_task_" + "1" * 32
    acquisition_record_id = "mar_" + "1" * 32
    facts = _observing_proof(
        owned_app,
        task_id,
        audio=_proof_audio(
            owned_app, task_id, acquisition_record_id=acquisition_record_id
        ),
        acquisition_record_id=acquisition_record_id,
        provider_options={"close_hook": close_hook},
        cancel_event=cancelled,
    )
    # The close REALLY happened and the cancellation hook fired.
    assert "close" in facts["calls"], facts
    assert closing["fired"] is True, facts
    assert any(str(call).startswith("consumed:") for call in facts["calls"]), facts
    # The publication is refused: no consumption fact exists.
    result = facts.get("result") or {}
    assert result.get("outcome") == "refused", facts
    assert result.get("consumptionPublished") is False, facts
    assert facts["consumptionPresent"] is False, facts


def test_r7_the_wait_for_the_native_lane_is_cancellable(owned_app):
    """R7: the wait for the ONE lane is bounded and cancellable."""

    import time
    from threading import Event, Thread

    service = owned_app.media_transcript_service
    task_id = "media_task_" + "2" * 32
    acquisition_record_id = "mar_" + "2" * 32
    audio = _proof_audio(owned_app, task_id, acquisition_record_id=acquisition_record_id)
    # ONLY the transcript service module's time dependency is replaced: the
    # process global clock, the threads and the test timeouts keep the real
    # time.
    controlled = fixture.install_controlled_clock(service)
    cancelled = Event()
    holder: dict[str, object] = {}

    def run_proof():
        holder["facts"] = _observing_proof(
            owned_app,
            task_id,
            audio=audio,
            acquisition_record_id=acquisition_record_id,
            cancel_event=cancelled,
            budget_seconds=600.0,
        )

    # The lane is BUSY: the proof really waits for it.
    assert service._execution_lock.acquire(timeout=5) is True  # noqa: SLF001
    try:
        worker = Thread(target=run_proof, daemon=True)
        worker.start()
        # The proof is waiting for the lane.
        time.sleep(0.25)
        # The cancellation arrives WHILE the proof waits for the lane.
        cancelled.set()
        worker.join(timeout=30)
        assert worker.is_alive() is False
    finally:
        service._execution_lock.release()  # noqa: SLF001
        controlled["restore"]()
    facts = holder.get("facts") or {}
    # The model was never reached: the wait returned at once.
    assert facts.get("calls") == [], facts
    assert facts.get("consumptionPresent") is False, facts


def test_r7_the_load_and_the_close_share_the_one_budget(owned_app):
    """R7: the load and the close are part of the ONE monotonic budget."""

    service = owned_app.media_transcript_service
    # ONLY the transcript service module's time dependency is replaced: the
    # budget is exhausted WITHOUT sleeping for the limit.
    controlled = fixture.install_controlled_clock(service)
    clock = controlled["clock"]
    try:
        def load_hook():
            # The load consumes the budget of the operation.
            clock.advance(30.0)

        task_id = "media_task_" + "5dfe900e3a407d3f4b1a34c055ffb29d"
        acquisition_record_id = "mar_" + "5dfe900e3a407d3f4b1a34c055ffb29d"
        load_facts = _observing_proof(
            owned_app,
            task_id,
            audio=_proof_audio(
                owned_app, task_id, acquisition_record_id=acquisition_record_id
            ),
            acquisition_record_id=acquisition_record_id,
            provider_options={"load_hook": load_hook},
            budget_seconds=10.0,
        )
        # The load REALLY happened and the inference never started.
        assert "load" in load_facts["calls"], load_facts
        assert "transcribe" not in load_facts["calls"], load_facts
        # The budget that ran out during the load refuses the publication
        # with the REAL budget failure code: any refusal would not pass.
        assert load_facts["raised"] is False, load_facts
        load_result = load_facts["result"] or {}
        assert load_result.get("outcome") == "refused", load_facts
        assert load_result.get("failureCode") == "V3_MEDIA_TRANSCRIPT_PROCESS_TIMEOUT", load_facts
        assert load_result.get("consumptionPublished") is False, load_facts
        assert load_facts["consumptionPresent"] is False, load_facts

        def close_hook():
            # The close crosses the deadline of the SAME budget.
            clock.advance(30.0)

        close_task = "media_task_" + "ebe452c174cfcca0e08d339788c625bf"
        close_facts = _observing_proof(
            owned_app,
            close_task,
            audio=_proof_audio(
                owned_app, close_task, acquisition_record_id="mar_" + "ebe452c174cfcca0e08d339788c625bf"
            ),
            acquisition_record_id="mar_" + "ebe452c174cfcca0e08d339788c625bf",
            provider_options={"close_hook": close_hook},
            budget_seconds=10.0,
        )
        # The whole operation happened.
        assert "load" in close_facts["calls"], close_facts
        assert "transcribe" in close_facts["calls"], close_facts
        assert "close" in close_facts["calls"], close_facts
        # The ONE lane covered the whole operation and the release order is
        # load, transcribe, close.
        assert "lane-held-at-close:True" in close_facts["calls"], close_facts
        assert close_facts["calls"].index("close") > close_facts["calls"].index("transcribe")
        # The budget that ran out during the close refuses the publication
        # with the REAL budget failure code.
        assert close_facts["raised"] is False, close_facts
        close_result = close_facts["result"] or {}
        assert close_result.get("outcome") == "refused", close_facts
        assert close_result.get("failureCode") == "V3_MEDIA_TRANSCRIPT_PROCESS_TIMEOUT", close_facts
        assert close_result.get("consumptionPublished") is False, close_facts
        assert close_facts["consumptionPresent"] is False, close_facts
    finally:
        controlled["restore"]()


def test_r8_the_final_catalog_carries_the_translated_and_the_movie_times(
    asr_route, subtitle_route
):
    """R8: the FINAL catalog of the immutable generation.

    The catalog is read from the durable store of the product: the
    compaction buckets of the transcript, the head and the catalog hash of
    the generation.  The ASR route carries the translated time and the
    subtitle route keeps the movie time.
    """

    asr_catalog = asr_route["catalog"]
    subtitle_catalog = subtitle_route["catalog"]
    # The catalog is the durable one and the head points at its generation.
    assert asr_catalog["itemCount"] > 0, asr_catalog
    assert asr_catalog["semanticGenerationId"], asr_catalog
    assert asr_catalog["catalogSha256"], asr_catalog
    assert subtitle_catalog["itemCount"] > 0, subtitle_catalog
    assert subtitle_catalog["semanticGenerationId"], subtitle_catalog
    assert subtitle_catalog["catalogSha256"], subtitle_catalog
    # The transcript buckets exist in both catalogs.
    assert asr_catalog["transcriptItems"], asr_catalog
    assert subtitle_catalog["transcriptItems"], subtitle_catalog
    # The PRODUCTION canonical is reproduced and bound to the ACTUAL
    # generation record: the head points at the generation whose catalog
    # hash is the one the product computed.
    assert asr_catalog["recomputedCatalogSha256"] == asr_catalog["catalogSha256"], asr_catalog
    assert subtitle_catalog["recomputedCatalogSha256"] == subtitle_catalog["catalogSha256"], subtitle_catalog
    # EVERY bucket carries an exact start and end, not only the first point.
    for catalog in (asr_catalog, subtitle_catalog):
        for bucket in catalog["buckets"]:
            assert isinstance(bucket["startMs"], int), (catalog, bucket)
            assert isinstance(bucket["endMs"], int), (catalog, bucket)
            assert bucket["endMs"] > bucket["startMs"], (catalog, bucket)
    # The subtitle route keeps the MOVIE time: it is never shifted.
    assert subtitle_catalog["transcriptItems"][0]["startMs"] == 0, subtitle_catalog
    # The ASR route starts at its own proved origin.  The current real DASH
    # fixture has a ZERO origin and is NOT forced to be non-zero: the non
    # zero positive control lives in the 250 ms audio lineage fixture.
    offset = asr_route["sourceProof"]["audioOriginMs"]
    assert offset is not None, asr_route
    assert type(offset) is int, asr_route
    assert asr_catalog["transcriptItems"][0]["startMs"] == offset, asr_catalog
    # The EXACT expected anchor arrays of the compaction buckets.  The
    # authored transcript is SIX segments over 0..29500 ms: fewer than
    # twelve and shorter than 45000 ms, so the real compaction produces
    # EXACTLY ONE transcript bucket.  The expectation is NOT derived from
    # the observed catalog and no second bucket is invented.
    assert [
        (item["startMs"], item["endMs"]) for item in subtitle_catalog["transcriptItems"]
    ] == [(0, 29500)], subtitle_catalog
    assert [
        (item["startMs"], item["endMs"]) for item in asr_catalog["transcriptItems"]
    ] == [(offset, 29500 + offset)], asr_catalog
    # The current DASH fixture authors the SAME transcript text and times
    # for both routes and its origin is ZERO, so the two catalogs carry the
    # same content and the same hash.  Each route is bound to ITS OWN
    # generation record above and the non zero origin proof lives in the
    # 250 ms audio lineage fixture.


def test_r9_the_old_local_handle_cannot_be_revived_after_the_owner_changed(sr9_asr_route):
    """R9: a new runtime owner may not revive the old local handle."""

    restart = sr9_asr_route["restart"]
    # The runtime owner epoch really changed.
    assert restart["runtimeOwnerEpochChanged"] is True, sr9_asr_route
    # The old local handle is NOT revived: the durable row belongs to the
    # previous owner.
    assert restart["localHandleRevived"] is False, sr9_asr_route
    # The completed consumption stays readable.
    assert restart["consumptionReadable"] is True, sr9_asr_route


@pytest.fixture(scope="module")
def acquire_cancel_route() -> dict:
    """The ACTUAL acquisition with a running owned child and a real cancel."""

    return _spawn_route_child("acquire-cancel")


@pytest.fixture(scope="module")
def acquire_revoke_route() -> dict:
    """The ACTUAL acquisition with a running owned child and a revoke."""

    return _spawn_route_child("acquire-revoke")


@pytest.fixture(scope="module")
def acquire_expiry_route() -> dict:
    """The ACTUAL acquisition with a running owned child and an expiry."""

    return _spawn_route_child("acquire-expiry")


def test_sr9_the_executing_cancel_stops_the_running_owned_child(acquire_cancel_route):
    """SR9: the executing cancel stops the ACTUAL running owned child."""

    route = acquire_cancel_route
    assert "cancel" in route, route
    # The owned child REALLY ran: its own readiness signal, not the
    # before-spawn counter.
    assert route["childReady"] is True, route
    # The executing cancel keeps its existing 409.
    assert route["cancel"]["refused"] is True, route
    assert route["cancel"]["code"] == "V3_MEDIA_ACQUISITION_IN_PROGRESS", route
    assert route["cancel"]["status"] == 409, route
    # The stop reached the task and the ENTIRE owned group exited.
    assert route["stop"]["ownerStopped"] is True, route
    assert route["ownedGroup"]["pids"], route
    assert route["ownedGroup"]["gone"] is True, route
    # The worker owns its cleanup and the acquisition failed.
    assert route["workerFinished"] is True, route
    assert route["acquisition"]["failed"] is True, route
    # The cancellation ENDED the acquisition BEFORE the original download
    # deadline: a natural timeout could not have produced this result.
    assert route["acquisition"]["beforeDeadline"] is True, route
    assert route["acquisition"]["code"] == "V3_MEDIA_TASK_CANCELLED", route
    assert route["ownedGroupExited"] is True, route
    # The COOKIE of the selected download and the STAGING of the task are
    # gone: the worker owned that cleanup.
    assert route["cookie"]["residualCount"] == 0, route
    assert route["staging"]["residualCount"] == 0, route
    # NO handoff and NO consumption exist.
    assert route["handoff"]["present"] is False, route
    assert route["consumption"]["present"] is False, route
    # The diagnostic consistency: a CANCELLED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route


def test_sr9_the_revoked_authority_stops_the_running_owned_child(acquire_revoke_route):
    """SR9: the revoked authority stops the running owned child."""

    route = acquire_revoke_route
    assert route["childReady"] is True, route
    assert route["ownedGroup"]["pids"], route
    assert route["ownedGroup"]["gone"] is True, route
    assert route["stop"]["ownerStopped"] is True, route
    assert route["workerFinished"] is True, route
    assert route["acquisition"]["failed"] is True, route
    # The revocation ENDED the acquisition BEFORE the original download
    # deadline: a natural timeout could not have produced this result.
    assert route["acquisition"]["beforeDeadline"] is True, route
    assert route["acquisition"]["code"] == "V3_MEDIA_TASK_CANCELLED", route
    assert route["ownedGroupExited"] is True, route
    assert route["cookie"]["residualCount"] == 0, route
    assert route["staging"]["residualCount"] == 0, route
    assert route["handoff"]["present"] is False, route
    assert route["consumption"]["present"] is False, route
    # The diagnostic consistency: a REVOKED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route


def test_sr9_the_expired_authority_stops_the_running_owned_child(acquire_expiry_route):
    """SR9: the EXISTING download deadline ends the running owned child.

    The expiry is NOT a post-handoff token revoke: no consumed handoff
    exists while the child downloads, so the bounded credential-dependent
    download deadline is what ends the acquisition.
    """

    route = acquire_expiry_route
    assert route["childReady"] is True, route
    assert route["ownedGroup"]["pids"], route
    assert route["ownedGroup"]["gone"] is True, route
    assert route["workerFinished"] is True, route
    # The coordinator preserves expected route failures, returning no input
    # rather than throwing. The exact failed media route is still observable.
    assert route["acquisition"]["failed"] is False, route
    assert route["acquisition"]["outcome"] == "awaiting_public_subtitle", route
    assert route["acquisition"]["inputPresent"] is False, route
    assert {"route": "credentialed_media_asr", "failureCode": "V3_MEDIA_PLATFORM_REJECTED"} in route["acquisition"]["failures"], route
    # The acquisition ran INTO the download deadline: it ended AT the
    # deadline and not before it.
    assert route["acquisition"]["elapsedSeconds"] >= route["downloadBudgetSeconds"] * 0.9, route
    assert route["acquisition"]["code"] is None, route
    assert route["ownedGroupExited"] is True, route
    # The expiry-only path requires NO revoke latch.
    assert route["stop"]["ownerStopped"] is False, route
    assert route["cookie"]["residualCount"] == 0, route
    assert route["staging"]["residualCount"] == 0, route
    assert route["handoff"]["present"] is False, route
    assert route["consumption"]["present"] is False, route
    # The diagnostic consistency: an EXPIRED task never claims a bound
    # binding.  The private record is absent or it names another branch.
    diagnostic = route.get("semanticBindingDiagnostic")
    assert diagnostic is None or diagnostic["bindingBranch"] != "bound", route
