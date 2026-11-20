"""GC-B6B binding diagnosis: the acquisition-to-workspace reproduction (BD01..BD06).

This is the ONLY new test file of the reviewed tests-only packet
``docs/active/project/design/gc-b6b-binding-diagnosis/`` and of its
consolidated corrective
``docs/active/project/design/gc-b6b-binding-diagnosis-corrective-review.md``.

The cases drive the REAL application composition in a FRESH process whose
mutable roots are owned and bound BEFORE the application is imported.  Only
the named external boundaries are doubled; no receipt, mapping, head,
binding or workspace document is ever authored by a fixture.

THE TARGET IS DELIBERATELY RED
    The primary subtitle target asserts the INTENDED positive binding, the
    same assertion the ASR control asserts.  When the production cannot
    satisfy it, the case fails with its ORIGINAL non-zero exit: that red
    result is the diagnosis.  The expectation is never weakened to null,
    the target is never marked expected-failure, and no assertion is
    relaxed to make the target pass.

THE CAUSE IS NEVER GUESSED
    The first refusal is classified from the DELEGATING observation of the
    real owners.  A cause is named only when the owner that owns it was
    actually observed to refuse.  An absent result, an explicit refusal and
    an unknown observation stay three distinct facts.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

import binding_acquisition_fixture as fixture

TESTS_ROOT = Path(__file__).resolve().parent

#: The two cases the packet requires: the ASR positive control and the
#: primary subtitle target.
CONTROL_CASE = "asr"
TARGET_CASE = "subtitle"

#: The outer bound of ONE child run.
CHILD_TIMEOUT_SECONDS = 900

#: The frozen branch enums of the binding chain.  A branch outside this
#: set is a diagnostic failure, never an invented cause.
BINDING_BRANCHES = (
    "no_semantic_head",
    "no_semantic_generation",
    "mapping_absent",
    "source_consumption_absent",
    "binding_absent",
    "bound",
    "unknown",
)


def _child_environment(root: Path) -> dict[str, str]:
    owned = fixture.prepare_owned_roots(root)
    # The already installed pinned downloader is materialized in the OWNED
    # tool root before the child process starts: the child never resolves a
    # tool outside its own roots.
    fixture.materialize_pinned_tool(Path(owned[fixture.TOOL_ROOT_VARIABLE]))
    return fixture.scrubbed_environment(dict(os.environ), owned)


def _spawn_child(case: str, root: Path, environment: dict[str, str]):
    """Run the child driver in a FRESH process with the owned environment."""

    work = root / f"work-{case}"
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
        timeout=CHILD_TIMEOUT_SECONDS,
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
    return completed, payload


def _digest_tree(root: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        digest.update(str(path.relative_to(root)).encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()


@pytest.fixture(scope="module")
def control_child(tmp_path_factory):
    """The genuine ASR control: one run, shared by BD02, BD05 and BD06."""

    root = tmp_path_factory.mktemp("bd-control")
    environment = _child_environment(root)
    return _spawn_child(CONTROL_CASE, root, environment)


@pytest.fixture(scope="module")
def target_child(tmp_path_factory):
    """The primary subtitle target: one run, shared by BD03 and BD04."""

    root = tmp_path_factory.mktemp("bd-target")
    environment = _child_environment(root)
    return _spawn_child(TARGET_CASE, root, environment)


def test_bd01_local_isolation_and_real_guards(tmp_path):
    """BD01: the isolation is proved and the guards really refuse."""

    root = tmp_path / "bd01"
    root.mkdir(parents=True, exist_ok=True)
    environment = _child_environment(root)
    # The five Runtime roots, the two ASR roots and the tool root are owned.
    for name in (
        fixture.OWNED_FILE_ROOTS
        + fixture.OWNED_DIRECTORY_ROOTS
        + fixture.ASR_MODEL_ROOTS
        + (fixture.TOOL_ROOT_VARIABLE,)
    ):
        value = environment[name]
        assert str(root) in value, name
        assert Path(value).is_relative_to(root), name
        if name in fixture.OWNED_FILE_ROOTS:
            # A database file: only its PARENT is created and the file name
            # is supplied.
            assert not Path(value).exists(), name
            assert Path(value).parent.is_dir(), name
        else:
            assert Path(value).is_dir(), name
    # Every inherited PATH alias is either absent or owned: no owner may
    # resolve a path outside the fixture.
    for alias in fixture.SCRUBBED_PATH_ALIASES:
        if alias in environment:
            assert str(root) in environment[alias], alias
    # The aliases that carry a VALUE are replaced by an authored synthetic
    # value; the inherited value never survives.
    for alias in ("NAVIA_LOCAL_FILES_TOKEN", "NAVIA_LOCAL_FILES_EXTENSION_ID"):
        assert environment.get(alias) != os.environ.get(alias), alias
    # The pinned tool is materialized in the OWNED tool root and verified.
    tool = fixture.materialize_pinned_tool(Path(environment[fixture.TOOL_ROOT_VARIABLE]))
    assert tool["dependencyId"] == "yt-dlp"
    assert len(tool["sha256"]) == 64
    # The guards are installed before any composition AND they really
    # refuse: a representative forbidden call is observed to be rejected.
    # The ONE shared scope restores the ACTUAL ENTRY objects afterwards, so
    # the parent never keeps a refusal that belongs to this case alone.
    with fixture.external_guard_scope() as scope:
        assert "external-socket-guard" in scope["guards"]
        assert "os-credential-store-guard" in scope["guards"]
        assert scope["probes"]["networkCallRefused"] is True, scope["probes"]
        assert scope["probes"]["osCredentialCallRefused"] is True, scope["probes"]
    # The ACTUAL ENTRY objects are back: the restoration is the scope's own
    # reverse order and not a hand written restore.
    for container, name, original in scope["entries"]:
        assert getattr(container, name) is original, name


def _guard_entries():
    """The ACTUAL six ENTRY objects the shared scope captures."""

    import socket

    from navia_runtime.modules.media_companion.vision import provider_settings

    return [
        socket.create_connection,
        socket.getaddrinfo,
        socket.socket.connect,
        socket.socket.connect_ex,
        provider_settings.KeyringSecretStore.__init__,
        provider_settings.WindowsCredentialVaultSecretStore.__init__,
    ]


def test_bd01_the_guard_scope_restores_the_entries_after_a_setup_failure(monkeypatch):
    """BD01: a failing SETUP still restores the ACTUAL ENTRY objects."""

    before = _guard_entries()
    # The probe of the scope refuses to prove the real refusals.
    monkeypatch.setattr(
        fixture,
        "probe_external_guards",
        lambda: {"networkCallRefused": False, "osCredentialCallRefused": False},
    )
    with pytest.raises(AssertionError):
        with fixture.external_guard_scope():
            pass
    # The restoration happens through the scope's own finally.
    assert _guard_entries() == before


def test_bd01_the_guard_scope_restores_the_entries_after_a_body_failure():
    """BD01: a failing BODY still restores the ACTUAL ENTRY objects."""

    before = _guard_entries()
    with pytest.raises(RuntimeError):
        with fixture.external_guard_scope():
            raise RuntimeError("owned body failure")
    assert _guard_entries() == before


def test_bd02_the_asr_control_reaches_a_real_binding(control_child):
    """BD02: the genuine ASR control must reach an admitted binding."""

    completed, payload = control_child
    assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
    stages = payload.get("stages", [])
    assert stages, payload
    execute = [stage for stage in stages if stage["stage"] == "acquisition-execute"]
    assert execute and execute[0]["status"] in (200, 201), payload
    # The control really used the ASR route: the primary subtitle route was
    # not used and no ASR fallback was silently substituted.
    acquisition = payload.get("acquisition", {})
    assert acquisition.get("route") == "credentialed_media_asr", payload
    assert acquisition.get("transcriptPresent") is True, payload
    workspace = payload.get("workspace", {})
    # The control must reach a REAL immutable generation and an ADMITTED
    # binding.  If it cannot, the case reports the first proven refusal
    # instead of inventing a working control.
    assert workspace.get("semanticState") == "current", payload
    assert workspace.get("bindingPresent") is True, payload
    assert workspace.get("semanticGenerationId"), payload
    # The real owners agree with the workspace: the whole provenance chain
    # is present for the control.
    chain = payload.get("bindingChain", {})
    assert chain.get("branch") == "bound" or chain.get("sourceConsumptionPresent") is True, payload
    # The real proof owner was observed to PRODUCE a receipt for this
    # acquisition: the control's binding is not an accident.
    outcomes = payload.get("ownerOutcomes", {})
    assert outcomes.get("proof_finalization", {}).get("produced", 0) >= 1, outcomes
    assert outcomes.get("portal_consumption", {}).get("projected", 0) >= 1, outcomes


def test_bd03_the_primary_subtitle_target_stays_red_and_reports_its_branch(target_child):
    """BD03: the primary subtitle target is a red diagnostic, not a pass."""

    completed, payload = target_child
    assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
    stages = payload.get("stages", [])
    execute = [stage for stage in stages if stage["stage"] == "acquisition-execute"]
    assert execute and execute[0]["status"] in (200, 201), payload
    # The primary route is the one that ran, and NO ASR fallback was used.
    acquisition = payload.get("acquisition", {})
    assert acquisition.get("route") == "credentialed_subtitle", payload
    assert acquisition.get("fallbackReasonCodeCount") == 0, payload
    # The actual semantic publication happened.
    assert payload.get("semantic", {}).get("quality", {}).get("status") in {
        "complete", "limited"
    }, payload
    workspace = payload.get("workspace", {})
    # THE INTENDED ASSERTION: the primary subtitle route must reach the
    # SAME admitted binding as the control.  This expectation is never
    # weakened to null and the case is never marked as an expected
    # failure: when the production cannot satisfy it, this case exits
    # non-zero and that red result IS the diagnosis.
    assert workspace.get("bindingPresent") is True, workspace
    assert workspace.get("semanticGenerationId"), workspace


def test_bd04_the_first_refusal_is_observed_not_guessed(target_child):
    """BD04: the first refusal is classified by delegated observation."""

    completed, payload = target_child
    assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
    outcomes = payload.get("ownerOutcomes", {})
    assert outcomes, payload
    chain = payload.get("bindingChain", {})
    assert chain, payload
    # The semantic generation WAS published: the refusal is not in the
    # semantic publication, it is in the provenance chain below it.
    assert chain.get("semanticHeadPresent") is True, payload
    assert chain.get("semanticGenerationPresent") is True, payload

    finalization = outcomes.get("proof_finalization", {})
    consumption = outcomes.get("portal_consumption", {})
    mapping = outcomes.get("mapping_receipt", {})
    source = outcomes.get("source_consumption", {})
    binding = outcomes.get("current_binding", {})
    workspace = payload.get("workspace", {})

    # The branch is derived from the OBSERVED owner outcomes.  An absent
    # result, an explicit refusal and an unobserved owner stay distinct.
    # The case observes EITHER an honestly bound result or its actual
    # refusal: it never requires a rejection after the repair succeeded.
    if workspace.get("bindingPresent") is True:
        branch = "bound"
        cause = "none"
    elif finalization.get("refused", 0) >= 1:
        branch = "mapping_absent"
        cause = "proof_finalization_refused"
    elif finalization.get("unknown_error", 0) >= 1:
        branch = "unknown"
        cause = "unknown"
    elif mapping.get("absent", 0) >= 1 and not finalization:
        branch = "mapping_absent"
        cause = "unknown"
    elif consumption.get("refused", 0) >= 1 and source.get("absent", 0) >= 1:
        branch = "source_consumption_absent"
        cause = "consumption_refused"
    elif source.get("absent", 0) >= 1:
        branch = "source_consumption_absent"
        cause = "unknown"
    elif binding.get("absent", 0) >= 1:
        branch = "binding_absent"
        cause = "unknown"
    else:
        branch = "unknown"
        cause = "unknown"

    assert branch in BINDING_BRANCHES, (branch, payload)
    # A cause is named ONLY when the owner that owns it was observed to
    # refuse.  A missing mapping is never called a proved cause.
    if cause == "proof_finalization_refused":
        assert finalization.get("refused", 0) >= 1, payload
    if cause == "consumption_refused":
        assert consumption.get("refused", 0) >= 1, payload
    if cause == "unknown":
        assert not finalization.get("refused", 0), payload
    # An unclassified exception is never reported as an expected refusal.
    assert finalization.get("unknown_error", 0) == 0 or cause == "unknown", payload
    # The workspace agrees with the observed chain.
    workspace = payload.get("workspace", {})
    assert workspace.get("bindingPresent") is (branch == "bound"), payload
    # The refusal (or the bound result) was observed on the REAL owner, not
    # inferred from a message: the outcome classes are counted, never
    # guessed.
    if branch == "bound":
        assert binding.get("present", 0) >= 1, outcomes
        assert source.get("present", 0) >= 1, outcomes
    else:
        assert mapping.get("absent", 0) >= 1 or source.get("absent", 0) >= 1, outcomes


def test_bd05_the_real_provenance_refusals_cannot_create_a_binding(control_child):
    """BD05: wrong/missing acquisition, source and audio consumption refuse."""

    completed, payload = control_child
    assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
    # THE POSITIVE PRECURSOR IS REACHED: the control has its binding and
    # its immutable semantic generation before any mutation.
    workspace = payload.get("workspace", {})
    assert workspace.get("bindingPresent") is True, payload
    mutations = payload.get("provenanceMutations", {})
    assert mutations, payload
    refusals = mutations.get("refusals", {})

    # (1) a wrong acquisition and (2) a missing acquisition are refused by
    # the REAL consumption owner, on the task that already has a binding.
    assert refusals.get("wrongAcquisitionRefused") is True, payload
    assert refusals.get("missingAcquisitionRefused") is True, payload
    # (3) a wrong source is refused by the same real owner.
    assert refusals.get("wrongSourceRefused") is True, payload

    # (4) the ACTUAL audio consumption is corrupted (never authored): the
    # real workspace owner must then refuse the binding.
    assert mutations.get("audioConsumptionCorrupted") is True, payload
    after = mutations.get("workspaceAfterAudioCorruption", {})
    assert after.get("bindingPresent") is False, payload
    # The semantic artifact BYTES are re-read through the production's own
    # reference and are UNCHANGED, and so is the head and the raw source
    # lifetime.
    assert mutations.get("semanticArtifactBytesObserved") is True, payload
    assert mutations.get("semanticArtifactBytesUnchanged") is True, payload
    assert mutations.get("headUnchanged") is True, payload
    assert mutations.get("authorityEpochUnchanged") is True, payload
    assert mutations.get("semanticGenerationIdUnchanged") is True, payload
    assert mutations.get("semanticDerivativeSha256Unchanged") is True, payload
    assert mutations.get("sourceReceiptBytesUnchanged") is True, payload
    # The mutation really changed the audio consumption receipt and
    # nothing else.
    assert mutations.get("audioConsumptionReceiptChanged") is True, payload


def test_bd06_the_same_acquisition_cache_use_and_the_other_source(control_child):
    """BD06: the same acquisition's cache use and the other source."""

    completed, payload = control_child
    assert payload is not None, f"the child produced no result: {completed.stderr[-3000:]}"
    composition = payload.get("cacheComposition", {})
    assert composition, payload
    # The CALL-LEVEL evidence: the visual use of the SAME acquisition was
    # served from the cache entry and triggered NO new download.
    assert composition.get("downloadCallsAfterVisual") is not None, payload
    assert composition.get("visualUseServedFromCache") is True, payload
    # The cache entry of the SAME acquisition is unchanged: no new entry,
    # no new content and NO raw lifetime extension.
    assert composition.get("cacheEntryGenerationUnchanged") is True, payload
    assert composition.get("cacheContentUnchanged") is True, payload
    assert composition.get("cacheExpiryUnchanged") is True, payload
    # The proved receipt of the SAME acquisition kept its identity: no old
    # proof is retagged.
    assert composition.get("proofIdentityUnchanged") is True, payload

    # The DIFFERENT task and source were driven through the REAL
    # acquisition, cache and visual owners.
    other = payload.get("otherSource", {})
    assert other, payload
    assert other.get("outlineStatus") == 201, payload
    assert other.get("acquisitionCreateStatus") == 201, payload
    assert other.get("acquisitionResolveStatus") == 201, payload
    assert other.get("acquisitionExecuteStatus") == 200, payload
    # The other source really downloaded through the real owner.
    assert (other.get("downloadCallsForOtherSource") or 0) >= 1, payload
    # It has its OWN cache entry and its OWN proved receipt.
    other_cache = other.get("cache", {})
    assert other_cache.get("entryPresent") is True, payload
    assert other_cache.get("proofForOwnTask") is True, payload
    # The other source's receipt is bound to its OWN acquisition, never to
    # the first source's.
    first = composition.get("after", {})
    assert other_cache.get("proofAcquisitionRecordId") != first.get("proofAcquisitionRecordId"), payload
    # The first source's cache and proof are unchanged after the other
    # source ran: no retagging and no lifetime extension.
    assert composition.get("controlCacheUnchangedAfterOtherSource") is True, payload
    # The other source's OWN visual materialization succeeded.
    assert other.get("materializeVisualStatus") == 200, payload
    assert other.get("downloadCallsForOtherVisual") == 0, payload
    # The control's workspace is read FRESH after BD06 and before any
    # destructive mutation: the binding is present at that moment.
    fresh = payload.get("controlWorkspaceBeforeMutations", {})
    assert fresh.get("bindingPresent") is True, payload
    assert fresh.get("semanticState") == "current", payload


# ---------------------------------------------------------------------------
# BD07: the primary observes the OWNER's actual stop Event and a stop-first
# ordering never publishes a late result.
#
# These are REAL owner cases: the REAL handoff owner, the REAL transcript
# service, the REAL stager and the REAL credential owners.  Only the ASR
# provider is doubled, because the provider is the named external boundary.
# ---------------------------------------------------------------------------

BD07_TASK_ID = "media_task_" + "7" * 32
BD07_SOURCE = "portal:bilibili:BV11bd07:41828944992:1"


def _bd07_wav() -> bytes:
    import struct
    import wave
    from io import BytesIO

    buffer = BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(16000)
        writer.writeframes(struct.pack("<h", 0) * 1600)
    return buffer.getvalue()


def test_bd07_the_primary_observes_the_owner_event_and_never_publishes_after_a_stop(tmp_path):
    """The primary observes the OWNER's Event and a stop-first refuses it."""

    from navia_runtime.modules.media_companion.acquisition.audio_ref import TaskAudioStager
    from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
    from navia_runtime.modules.media_companion.acquisition.transcript_service import (
        SenseVoiceTranscriptService,
        TranscriptTask,
    )
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
    from navia_runtime.modules.media_companion.asr.provider import RawAsrTranscript
    from navia_runtime.modules.media_companion.bilibili_policy import (
        SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    from navia_runtime.modules.media_companion.processing_handoff import ProcessingHandoffOwner
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(BD07_TASK_ID, BD07_SOURCE)
    store.reserve_source_authority(
        BD07_SOURCE, BD07_TASK_ID, "bilibili",
        "bilibili-media-consent/v1",
        SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    pinned = fixture.compose_pinned_access_owner(
        BD07_TASK_ID,
        root=tmp_path,
        # The REAL authority epoch of the store that owns the task.
        authority_epoch=store.source_authority_epoch,
    )
    owner = ProcessingHandoffOwner(
        store=store, leases=pinned.leases, access=pinned.owner
    )
    access = pinned.owner.select(
        task_id=BD07_TASK_ID, adapter_id="bilibili", lease_id=pinned.lease_id
    )
    # The EARLY binding of the local work happens BEFORE any credential copy
    # and before any process starts.
    assert owner.register_early_acquisition(task_id=BD07_TASK_ID, access=access) is True
    # The REAL handoff commit marks the lease consumed and establishes the
    # selected context of the task.
    payload = tmp_path / "owned-video.mp4"
    payload.write_bytes(b"owned-video-bytes" * 64)
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    owner.commit(
        task_id=BD07_TASK_ID,
        source_identity=BD07_SOURCE,
        access=access,
        acquisition_record_id="mar_" + "1" * 32,
        dependency_generation="depgen_owned",
        input_path=payload,
        input_sha256=hashlib.sha256(payload.read_bytes()).hexdigest(),
        byte_length=payload.stat().st_size,
        cache_entry_generation="entry-generation",
        original_source_created_at=now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        original_source_expires_at=(now + timedelta(hours=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
    )

    sandbox = TaskArtifactSandbox(tmp_path / "acquisition")
    sandbox.create(BD07_TASK_ID)
    artifact = sandbox.write_bytes(BD07_TASK_ID, "audio", _bd07_wav())
    reference = AcquisitionAudioRef(
        task_id=BD07_TASK_ID,
        source_identity=BD07_SOURCE,
        acquisition_record_id="mar_" + "1" * 32,
        artifact=artifact,
        duration_ms=100,
        sample_rate_hz=16000,
        channels=1,
        sample_width_bytes=2,
    )
    observed: dict[str, object] = {}

    class StoppingProvider:
        """The named external boundary: the ASR provider."""

        def load(self) -> None:
            return None

        def transcribe(self, audio, *, timeout, cancel_event):
            observed["cancel_event"] = cancel_event
            return RawAsrTranscript(
                provider_id="owned-provider",
                model_id="owned-model",
                task_id=audio.task_id,
                format="srt",
                text="1\n00:00:00,000 --> 00:00:00,100\nowned\n",
                elapsed_seconds=0.1,
                vad_segment_count=1,
            )

        def close(self) -> None:
            # The stop arrives AFTER the inference and BEFORE the
            # publication: the publication gate must refuse it.
            owner.request_stop(BD07_TASK_ID, "task_cancel")

    service = SenseVoiceTranscriptService(
        TaskAudioStager(sandbox, tmp_path / "asr"),
        StoppingProvider,
        sandbox.cleanup,
    )
    service.create(TranscriptTask(reference), stop_owner=owner)
    result = service.run(BD07_TASK_ID)
    # The inference observed the OWNER's actual Event: there is no mirrored
    # event and no second stop latch.
    assert observed["cancel_event"] is owner.stop_event(BD07_TASK_ID)
    # The stop-first ordering never publishes a late result.
    assert result["state"] == "cancelled", result
    assert result["result"]["failureCode"] == "V3_MEDIA_TRANSCRIPT_CANCELLED", result
    with pytest.raises(Exception):
        service.private_segments(BD07_TASK_ID)
    assert owner.stopped(BD07_TASK_ID) is True
    # The late-close stop leaves NO consumption: the durable proof of the
    # local processing is never published.
    assert service.private_audio_consumption(BD07_TASK_ID) is None
