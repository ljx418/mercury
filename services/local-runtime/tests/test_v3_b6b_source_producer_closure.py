"""GC-B6B: the SOURCE PRODUCER CLOSURE.

The cases drive the REAL guarded producer chain of the media companion:

    pending proof -> mapping finalization -> callback dispatch ->
    qualification -> atomic write completion -> display reader

No seeded proof, receipt, head or binding exists here.  The real app, the
real store, the real coordinator, the pinned downloader, the real FFmpeg
remux observation, the real materializer, the real source and semantic
publication and the real display reader are the owners under test; only
the external network, Provider, model and OCR boundaries are doubled by the
existing fixture.

The cases assert the STRUCTURAL facts of the chain and of the strict
diagnostic states.  A stage that was never reached stays unreached: it is
never a success and never a zero.
"""

from __future__ import annotations

import ast
import hashlib
import json
import os
import secrets
import shutil
import subprocess
import sys
import threading
from pathlib import Path

import pytest

import binding_acquisition_fixture as fixture
from navia_runtime.modules.media_companion import source_producer_diagnostics as producer
from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
    YtDlpMediaDownloader,
)
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.task_store import MediaTaskStore

#: The EXISTING production spawn seam, captured at IMPORT time.  The
#: fixture's transport boundary replaces the class attribute at RUN time and
#: the ownership recording of the production seam is the one under test
#: here: the accessor stays strict and no ownership metadata is ever
#: injected by hand.
_PRODUCTION_SPAWN_PROCESS = YtDlpMediaDownloader._spawn_process

TESTS_ROOT = Path(__file__).resolve().parent

TASK_ID = "media_task_" + "c" * 32
SOURCE = "portal:bilibili:BV11binding:41828944992:p1"


def _real_mapping_receipt() -> dict:
    """A REAL mapping receipt of the frozen contract.

    The receipt is VALID against the APPROVED package: every field is
    present, the rationals are canonical and the owner validates it before
    the case uses it.  A placeholder or an invented receipt is never used
    to drive a write.
    """

    from navia_runtime.modules.media_companion.display_representation.contracts import (
        CONTRACT_SCHEMA_IDS,
        package,
    )

    receipt = {
        "schemaVersion": "navia-mapping-receipt/v1",
        "policyId": "bilibili-full-part-presentation/v1",
        "acquisitionRecordId": "mar_" + "1" * 32,
        "sourceIdentity": SOURCE,
        "pageIdentitySha256": "1" * 64,
        "selectedRepresentationSha256": "2" * 64,
        "inputTrackSha256": "3" * 64,
        "outputVideoSha256": "4" * 64,
        "streamIndex": 0,
        "inputTimeBase": {"numerator": "1", "denominator": "1"},
        "outputTimeBase": {"numerator": "1", "denominator": "1"},
        "inputOrigin": {"numerator": "0", "denominator": "1"},
        "outputOrigin": {"numerator": "0", "denominator": "1"},
        "sectionOffset": {"numerator": "0", "denominator": "1"},
        "movieDuration": {"numerator": "1", "denominator": "1"},
        "packetCount": 1,
        "inputPresentationSequenceSha256": "5" * 64,
        "outputPresentationSequenceSha256": "6" * 64,
        "samplePayloadSequenceSha256": "7" * 64,
        "transformClass": "identity",
        "probeIdentitySha256": "8" * 64,
        "remuxIdentitySha256": "9" * 64,
        "audioStreamIndex": None,
        "audioTimeBase": None,
        "audioOrigin": None,
        "audioOutputOrigin": None,
        "audioOutputSha256": None,
    }
    # The receipt is a REAL receipt of the frozen contract.
    package().validate(CONTRACT_SCHEMA_IDS["mappingReceipt"], receipt)
    return receipt


def _valid_source_document_arguments() -> dict:
    """The arguments of a REAL source document.

    They satisfy the frozen contract: the receipt is VALID and the failure
    under test is the atomic write itself, never a malformed document.
    The timeline mapping is the one the REAL owner derives from the REAL
    mapping receipt.
    """

    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
        timeline_mapping_from_receipt,
    )

    return {
        "source_binding_id": "11111111-2222-4333-8444-555555555555",
        "acquisition_record_id": "mar_" + "1" * 32,
        "cache_entry_generation": "22222222-2222-4222-8222-222222222222",
        "source_media_sha256": "a" * 64,
        "byte_length": 16,
        "created_at_utc": "2026-01-01T00:00:00.000Z",
        "expires_at_utc": "2099-01-01T00:00:00.000Z",
        "consent_revision": 1,
        "dependency_generation": "depgen_" + "b" * 64,
        "probe_identity_sha256": "c" * 64,
        "stream_index": 0,
        "timeline_mapping": timeline_mapping_from_receipt(_real_mapping_receipt()),
    }


def _producer_observation(**overrides) -> dict:
    """The EXACT private observation object of ONE producer record."""

    observation = {
        "descriptorState": producer.OBSERVATION_DESCRIPTOR_NOT_CHECKED,
        "lastObservationPhase": producer.OBSERVATION_PHASE_NOT_ENTERED,
        "exceptionFamily": producer.OBSERVATION_EXCEPTION_NONE,
        "causeClass": producer.OBSERVATION_CAUSE_NONE,
        "enteredCount": 0,
        "completedCount": 0,
        "transport": producer.default_transport_fact(),
    }
    observation.update(overrides)
    return observation


def _owned_private_root(tmp_path: Path) -> Path:
    private_root = tmp_path / "product-evidence"
    private_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    return private_root


def _spawn_route_child(case: str) -> dict:
    """Run ONE real route in a FRESH, fully isolated owned process."""

    parent = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]).parent
    root = parent / f"spc-child-{case}-{secrets.token_hex(8)}"
    root.mkdir(parents=True, exist_ok=False)
    payload: object = None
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
        # The child's OWN error class is the fact: the payload is never
        # truncated into an unreadable blob.
        assert "error" not in payload, payload.get("error")
        return payload
    finally:
        # The RETURNED structured payload of this child is serialized into
        # the KNOWN owned root of this run BEFORE the child root is
        # finalized: the actual route facts of this acquisition survive the
        # cleanup and they never enter the repository.
        owned = Path(os.environ["TMPDIR"]).parent
        try:
            (owned / f"route-{case}-payload.json").write_text(
                json.dumps(payload, ensure_ascii=False, indent=1, sort_keys=True) + chr(10),
                encoding="utf-8",
            )
        except (OSError, TypeError, ValueError):
            pass
        # The EXACT newly created child root is finalized on the success AND
        # on the failure: no owned root survives this helper.
        shutil.rmtree(root, ignore_errors=True)


# ---------------------------------------------------------------------------
# The matrix rows of the REAL guarded chain.
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def dash_pair_route() -> dict:
    """The COLD SEPARATE audio/video route of the real chain.

    The network really answered the SEPARATE video and audio
    representations and the DOWNLOADER's own selection document really lists
    more than one representation: the proof is the transport's own answer,
    never the preference of the route.
    """

    return _spawn_route_child("subtitle")


@pytest.fixture(scope="module")
def single_container_route() -> dict:
    """The AUTHORED PROGRESSIVE (durl) network input of the real chain.

    The authored transport inputs are CORRECT: the quality lives in
    play_info.quality and the durl length is in milliseconds, exactly as the
    pinned extractor reads them.  The pinned extractor declares a
    progressive representation without a codec, so the selection predicate
    refuses it: this case is an honest NEGATIVE and it is NOT the single
    audio/video-container positive.
    """

    return _spawn_route_child("single-file")


@pytest.fixture(scope="module")
def readiness_route() -> dict:
    """The REAL readiness composition of the single audio/video container.

    The ASR availability is NOT authored here: the product's own model
    manager inspects the VERIFIED owned readiness assets and the product's
    own dependency manager decides the current generation.  The composition
    needs those assets, so it is only driven where they exist.
    """

    required = os.environ.get("NAVIA_TEST_READINESS_REQUIRED") == "1"
    assets = os.environ.get("NAVIA_TEST_PREFLIGHT_ASR_ROOT")
    if required:
        # The readiness domain is REQUIRED: a missing asset or binding is
        # BLOCKED, never a skip-as-pass.
        assert assets, (
            "the required readiness assets are absent: the S5 case is BLOCKED"
        )
    elif not assets:
        pytest.skip(
            "the S5 readiness domain was NOT activated: this omission is NOT an S5 pass"
        )
    return _spawn_route_child("readiness")


@pytest.fixture(scope="module")
def single_av_route() -> dict:
    """The SINGLE audio/video container input of the real chain.

    The authored API response declares ONE video representation and NO audio
    declaration, so the pinned extractor leaves the audio codec genuinely
    unspecified, and the owned transport answers that representation with
    the REAL local FFmpeg container that carries BOTH streams.  The pinned
    extractor, the real cache, the real timeline/mapping, the real
    qualification and the real durable writer consume it.
    """

    return _spawn_route_child("single-av")


@pytest.fixture(scope="module")
def native_dash_route() -> dict:
    return _spawn_route_child("native-observed-dash")


@pytest.fixture(scope="module")
def native_single_av_route() -> dict:
    return _spawn_route_child("native-observed-single-av")


def _assert_native_observed_positive(route: dict) -> dict:
    stages = _stage_facts(route)
    assert all(row["outcome"] == producer.OUTCOME_REACHED for row in stages.values()), stages
    assert route.get("sourceDocumentDigests"), route.get("stages")
    binding = route["sourceDocumentBinding"]
    assert binding["receiptSourceMediaSha256"] == binding["cacheContentSha256"]
    assert route["workspace"]["bindingPresent"] is True
    observed = route["nativeObservation"]
    assert observed["preadRestored"] is True
    assert observed["observationErrors"] == observed["overflowCount"] == 0
    assert observed["descriptorBindingCount"] >= 1
    assert observed["launchRequestsProveExecution"] is False
    reports = observed["launchRequestReports"]
    assert reports, "missing child audit facts are not a positive"
    for report in reports:
        assert report["auditHookRegistered"] is True
        assert report["errorCount"] == report["overflowCount"] == 0
        for request in report["requests"]:
            assert request["event"] == "subprocess.Popen"
            assert request["launchRequestOnly"] is True
            assert request["effectiveCwd"]
            assert isinstance(request["environmentWasExplicit"], bool)
            assert set(request["environmentValues"]) <= set(
                fixture.REPORTED_ENVIRONMENT_NAMES
            ) | {
                "NAVIA_B6_FIXTURE_MODE", "NAVIA_B6_FIXTURE_ENTRY", "NAVIA_B6_FIXTURE_ARGV",
                "NAVIA_B6_FIXTURE_RUNTIME_ROOT", "NAVIA_B6_FIXTURE_ARCHIVE",
                "NAVIA_B6_FIXTURE_ARCHIVE_BYTES", "NAVIA_B6_FIXTURE_ARCHIVE_SHA256",
                "NAVIA_B6_FIXTURE_CAPTURED_EXECUTABLE", "NAVIA_B6_FIXTURE_INVOCATION",
                "NAVIA_B6_FIXTURE_PROBES", "NAVIA_B6_FIXTURE_FACTS",
            }
    assert observed["toolPins"]["/usr/bin/ffmpeg"] == (
        "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41"
    )
    assert observed["toolPins"]["/usr/bin/ffprobe"] == (
        "272f6ebc634a63d9c8b4ca68e964119d980f25154e5aa2c35e5487da48e9a58f"
    )
    return observed


def test_spc_native_transport_dash_genuine_positive_and_actual_requests(native_dash_route):
    observed = _assert_native_observed_positive(native_dash_route)
    reads = observed["transportReads"]
    assert reads, "the real premux parent must have read its actual descriptor"
    assert all(row["classification"] == "valid_json" for row in reads), reads
    assert all(row["receivedBytes"] > 0 and row["offset"] == 0 for row in reads)
    requests = [request for report in observed["launchRequestReports"] for request in report["requests"]]
    merges = [row for row in requests if Path(row["executable"]).name == "ffmpeg"
              and isinstance(row["argv"], list) and "-i" in row["argv"]]
    assert merges, "an assumed merge argv is not an observed native request"
    assert any(Path(row["executable"]).parent.name.startswith(".premux_") for row in merges)


def test_spc_native_transport_identity_has_no_fabricated_read(native_single_av_route):
    observed = _assert_native_observed_positive(native_single_av_route)
    assert observed["transportReads"] == [], "no pread is absence, not an empty payload"


@pytest.mark.parametrize("payload,expected", [
    (b"", "empty"), (b"INVALID", "invalid_sentinel"),
    (b'{"authored":true}', "valid_json"), (b'{"truncated":', "other"),
    (b'{"x":1,"x":2}', "other"), (b'{"x":NaN}', "other"),
])
def test_spc_native_transport_synthetic_classifier_not_live_cause(payload, expected):
    assert fixture._classify_native_transport(payload) == expected


def test_spc_native_transport_pread_delegates_once_and_returns_original(tmp_path, monkeypatch):
    from navia_runtime.modules.media_companion.task_store import process_start_token

    descriptor = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
    original = os.pread
    calls = []

    def counted(*args, **kwargs):
        value = original(*args, **kwargs)
        calls.append((args, kwargs, value))
        return value

    try:
        os.fchmod(descriptor, 0o600)
        os.write(descriptor, b'{"authored":true}')
        # Synthetic descriptor unit only: this is NOT a pending/source proof.
        (tmp_path / "config.json").write_text(json.dumps({
            "executable": "/usr/bin/ffmpeg", "mediaRoot": str(tmp_path),
            "factsOwnerPid": os.getpid(), "factsOwnerStart": process_start_token(os.getpid()),
            "factsDescriptor": descriptor,
        }), encoding="utf-8")
        (tmp_path / "config.json").chmod(0o600)
        monkeypatch.setattr(os, "pread", counted)
        with fixture._native_transport_observation(owned_root=tmp_path) as state:
            fixture._bind_native_observation(["--ffmpeg-location", str(tmp_path)])
            returned = os.pread(descriptor, 4096, 0)
            assert calls == [((descriptor, 4096, 0), {}, returned)]
            assert returned is calls[0][2] is state["reads"][0]["payload"]
        assert os.pread is counted
        facts = fixture._native_observation_facts(state)
        assert facts["preadRestored"] and facts["observationErrors"] == 0
        assert facts["transportReads"][0]["classification"] == "valid_json"
    finally:
        os.close(descriptor)


def test_spc_native_transport_observer_restores_on_exception(tmp_path):
    original = os.pread
    with pytest.raises(RuntimeError, match="authored unit stop"):
        with fixture._native_transport_observation(owned_root=tmp_path) as state:
            raise RuntimeError("authored unit stop")
    assert os.pread is original and state["restored"]


@pytest.fixture
def premux_channel(tmp_path):
    from navia_runtime.modules.media_companion.task_store import process_start_token

    descriptors = []

    def create(*, current=True, executable=None, media_root=None):
        root = tmp_path / f"channel-{len(descriptors)}"
        root.mkdir(mode=0o700)
        descriptor = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
        descriptors.append(descriptor)
        os.fchmod(descriptor, 0o600)
        document = {
            "executable": str(sys.executable if executable is None else executable),
            "mediaRoot": str(tmp_path if media_root is None else media_root),
            "factsOwnerPid": os.getpid(), "factsOwnerStart": process_start_token(os.getpid()),
            "factsDescriptor": descriptor,
        }
        if current:
            document["invocationId"] = secrets.token_hex(16)
        target = root / "config.json"
        target.write_text(json.dumps(document), encoding="utf-8")
        target.chmod(0o600)
        return {"path": target, "fd": descriptor, "document": document}

    try:
        yield create
    finally:
        for descriptor in descriptors:
            os.close(descriptor)


@pytest.mark.parametrize("current", [False, True])
def test_spc_premux_exact_config_profiles(premux_channel, current):
    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    channel = premux_channel(current=current)
    assert wrapper._load_config(str(channel["path"])) == channel["document"]
    assert ("invocationId" in channel["document"]) is current


@pytest.mark.parametrize("nonce", [None, False, True, 12, "", "z" * 32, "a" * 31, "a" * 33])
def test_spc_premux_malformed_current_config_never_downgrades(premux_channel, monkeypatch, nonce):
    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    channel = premux_channel()
    channel["document"]["invocationId"] = nonce
    channel["path"].write_text(json.dumps(channel["document"]), encoding="utf-8")
    monkeypatch.setattr(wrapper.os, "execv", lambda *args: pytest.fail("malformed current config dispatched"))
    assert wrapper.main(str(channel["path"]), ["-version"]) == 78


@pytest.mark.parametrize("operation", producer.PREMUX_FAILURE_OPERATIONS)
def test_spc_premux_failure_codec_is_bounded_and_has_no_exception_content(operation):
    error = ValueError("SYNTHETIC private /owned/input Cookie SESSDATA Provider response body")
    raw = producer.encode_premux_failure(error, operation=operation, invocation_id="d" * 32)
    document = json.loads(raw)
    assert len(raw) <= producer.PREMUX_FAILURE_MAXIMUM_BYTES
    assert producer.premux_failure_is_admissible(
        document, expected_invocation_id="d" * 32, descriptor_bound=True, encoded_size=len(raw),
    )
    assert document["exceptionFamily"] == "value" and document["causeClass"] == "untagged"
    assert all(value not in raw.decode() for value in ("SYNTHETIC", "/owned/input", "Cookie", "SESSDATA", "Provider"))


@pytest.mark.parametrize("cause,expected", [
    ("time_exhausted", "time_exhausted"), ("size_exhausted", "size_exhausted"),
    ("clock_invalid", "invalid"), ("metadata_malformed", "invalid"),
    ("state_malformed", "invalid"), ("state_foreign", "invalid"),
    ("state_rollback", "invalid"), (None, "untagged"), ("unknown", "untagged"),
])
def test_spc_premux_only_true_budget_owner_causes_are_classified(cause, expected):
    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import TimelineProvenanceError

    actual = TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "SYNTHETIC", cause=cause)
    raw = producer.encode_premux_failure(actual, operation="merge_observation", invocation_id="d" * 32)
    assert json.loads(raw)["causeClass"] == expected
    impostor = ValueError("SYNTHETIC")
    impostor.cause = cause
    assert json.loads(producer.encode_premux_failure(
        impostor, operation="merge_observation", invocation_id="d" * 32,
    ))["causeClass"] == "untagged"


@pytest.mark.parametrize("mutation", [
    "foreign", "unbound", "truthy-bound", "extra", "missing", "unknown-phase",
    "wrong-schema", "nonce-type", "fake-budget-cause", "oversized", "mixed",
])
def test_spc_premux_invalid_failure_is_not_typed_evidence(mutation):
    document = json.loads(producer.encode_premux_failure(
        ValueError("SYNTHETIC"), operation="merge_observation", invocation_id="d" * 32,
    ))
    bound = True
    if mutation == "foreign":
        document["invocationId"] = "e" * 32
    elif mutation == "unbound":
        bound = False
    elif mutation == "truthy-bound":
        bound = 1
    elif mutation == "extra":
        document["stderr"] = "SYNTHETIC"
    elif mutation == "missing":
        document.pop("operation")
    elif mutation == "unknown-phase":
        document["operation"] = "guessed"
    elif mutation == "wrong-schema":
        document["schemaVersion"] = "navia-premux-failure/internal-v9"
    elif mutation == "nonce-type":
        document["invocationId"] = 12
    elif mutation == "fake-budget-cause":
        document["causeClass"] = "time_exhausted"
    elif mutation == "mixed":
        document["inputObservation"] = {}
    raw = json.dumps(document).encode()
    if mutation == "oversized":
        raw += b" " * 512
    assert not producer.premux_failure_is_admissible(
        document, expected_invocation_id="d" * 32, descriptor_bound=bound, encoded_size=len(raw),
    )
    fact = producer.transport_read_fact(raw, parsed=True, document=document,
                                       expected_invocation_id="d" * 32, descriptor_bound=bound)
    assert fact["payloadClass"] == "invalid_envelope" and fact["wrapperFailure"] is None


@pytest.mark.parametrize("state,size,kind,wrapper", [
    ("not_read", 0, "not_checked", None), ("read_failed", None, "empty", None),
    ("read", 0, "not_checked", None), ("read", 0, "success_envelope", None),
    ("read", 1, "empty", None), ("read", True, "success_envelope", None),
    ("read", -1, "legacy_invalid", None), ("read", 16777217, "invalid_json", None),
    ("read", 1, "failure_envelope", None),
    ("read", 1, "success_envelope", {"operation": "encoding"}),
])
def test_spc_premux_transport_cross_field_refusals(state, size, kind, wrapper):
    assert not producer.transport_fact_is_admissible({
        "readState": state, "byteCount": size, "payloadClass": kind, "wrapperFailure": wrapper,
    })


@pytest.mark.parametrize("kind,size,accepted", [
    ("failure_envelope", 512, True), ("failure_envelope", 513, False),
    ("legacy_invalid", 6, False), ("legacy_invalid", 7, True), ("legacy_invalid", 8, False),
])
def test_spc_premux_whole_record_payload_count_bounds(kind, size, accepted):
    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    trace = producer.ProducerTrace(task_id=TASK_ID, acquisition_record_id="mar_" + "a" * 32, source_identity=SOURCE)
    record = trace.snapshot()
    record["observation"].update({
        "descriptorState": "ready", "lastObservationPhase": "transport_read", "enteredCount": 1,
        "exceptionFamily": "value", "causeClass": "untagged",
        "transport": {"readState": "read", "byteCount": size, "payloadClass": kind,
                      "wrapperFailure": {
                          "operation": "merge_observation", "exceptionFamily": "timeline",
                          "causeClass": "untagged",
                          "ownerCode": producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED,
                          "predicateCode": None, "wrappedExceptionFamily": None,
                          "catalogSha256": catalog["sha256"],
                      } if kind == "failure_envelope" else None},
    })
    record["stages"]["pending_proof"] = {"outcome": "refused", "refusal": "pending_proof_observation_absent"}
    assert producer.record_is_admissible(record) is accepted


def test_v78_mapping_refusal_persists_only_closed_owner_facts(tmp_path):
    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import TimelineProvenanceError

    trace = producer.ProducerTrace(task_id=TASK_ID, acquisition_record_id="mar_" + "a" * 32, source_identity=SOURCE)
    for error, expected in [
        (TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "/private/test", cause="time_exhausted"),
         "mapping_proof_time_exhausted"),
        (TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "/private/test", cause="invented"),
         "mapping_proof_failed"),
        (ValueError("time_exhausted /private/test"), "mapping_proof_failed"),
    ]:
        assert producer.mapping_proof_refusal(error) == expected
    trace.reach(producer.STAGE_PENDING_PROOF)
    trace.refuse(producer.STAGE_MAPPING_FINALIZATION, "mapping_proof_time_exhausted")
    saved = trace.persist(tmp_path)
    assert saved is not None and producer.record_is_admissible(saved)
    path = producer.producer_diagnostic_path(tmp_path, TASK_ID)
    raw = path.read_text()
    assert "mapping_proof_time_exhausted" in raw
    assert "/private/test" not in raw


def test_spc_premux_snapshot_retains_no_nonce_or_mutable_caller_state():
    raw = producer.encode_premux_failure(ValueError("SYNTHETIC"), operation="encoding", invocation_id="d" * 32)
    fact = producer.transport_read_fact(raw, parsed=True, document=json.loads(raw),
                                       expected_invocation_id="d" * 32, descriptor_bound=True)
    trace = producer.ProducerTrace(task_id=TASK_ID, acquisition_record_id="mar_" + "a" * 32, source_identity=SOURCE)
    trace.observe_transport(fact)
    fact["wrapperFailure"]["operation"] = "guessed"
    snapshot = trace.snapshot()
    assert producer.record_is_admissible(snapshot)
    assert snapshot["observation"]["transport"]["wrapperFailure"]["operation"] == "encoding"
    snapshot["observation"]["transport"]["wrapperFailure"]["operation"] = "guessed"
    assert trace.snapshot()["observation"]["transport"]["wrapperFailure"]["operation"] == "encoding"
    serialized = json.dumps(trace.snapshot())
    assert "invocationId" not in serialized and "d" * 32 not in serialized


def test_spc_premux_real_descriptor_substitution_is_not_bound(premux_channel):
    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import _observation_descriptor_is_bound

    channel = premux_channel()
    before = os.fstat(channel["fd"])
    expected = (before.st_dev, before.st_ino)
    assert _observation_descriptor_is_bound(channel["fd"], expected, before)
    foreign = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
    try:
        os.fchmod(foreign, 0o600)
        os.dup2(foreign, channel["fd"], inheritable=False)
        assert not _observation_descriptor_is_bound(channel["fd"], expected, before)
    finally:
        os.close(foreign)


def test_spc_premux_fallback_does_not_change_legacy_dispatch(premux_channel, monkeypatch):
    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    channel = premux_channel()
    calls = []

    def observe(*args, **kwargs):
        raise ValueError("SYNTHETIC observation refusal")

    def encode(*args, **kwargs):
        raise OSError("SYNTHETIC diagnostic write unavailable")

    monkeypatch.setattr(wrapper, "observe_merge_inputs", observe)
    monkeypatch.setattr(wrapper, "encode_premux_failure", encode)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    arguments = ["-i", "SYNTHETIC"]
    assert wrapper.main(str(channel["path"]), arguments) == 78
    assert calls == [(channel["document"]["executable"], [channel["document"]["executable"], *arguments])]
    assert os.pread(channel["fd"], 1024, 0) == b"INVALID"


def test_spc_premux_first_failure_survives_later_fixup(premux_channel, monkeypatch):
    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper
    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import TimelineProvenanceError

    channel = premux_channel()
    observed, calls = [], []

    def observe(*args, **kwargs):
        observed.append(True)
        raise TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "SYNTHETIC", cause="time_exhausted")

    monkeypatch.setattr(wrapper, "observe_merge_inputs", observe)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append(argv))
    for _ in range(2):
        assert wrapper.main(str(channel["path"]), ["-i", "SYNTHETIC"]) == 78
        raw = os.pread(channel["fd"], 1024, 0)
        if len(calls) == 1:
            first = raw
        else:
            assert raw == first
    assert len(observed) == 1 and len(calls) == 2
    assert json.loads(first)["causeClass"] == "time_exhausted"


@pytest.fixture(scope="module")
def premux_unsupported_media(tmp_path_factory):
    return fixture.build_owned_media(tmp_path_factory.mktemp("premux-unsupported"), unsupported_video=True)


def test_spc_premux_real_legacy_and_current_native_outcomes_match(premux_channel, premux_unsupported_media):
    from display_fixtures import require_ffmpeg
    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    media = premux_unsupported_media
    ffmpeg = require_ffmpeg()
    assert fixture._sha256_file(Path(ffmpeg)) == "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41"
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.observe_container(Path(media["video"]))
    outputs = []
    for current in (False, True):
        root = Path(media["video"]).parent
        channel = premux_channel(current=current, executable=ffmpeg, media_root=root)
        output = root / ("current-copy.mp4" if current else "legacy-copy.mp4")
        arguments = ["-y", "-nostdin", "-loglevel", "error", "-i", media["video"],
                     "-i", media["audio"], "-c", "copy", "-map", "0:v:0", "-map", "1:a:0",
                     "-movflags", "+faststart", str(output)]
        entry = (f"import sys;sys.path.insert(0,{str(TESTS_ROOT.parent)!r});"
                 "from navia_runtime.modules.media_companion.acquisition.remux_observer import main;"
                 "raise SystemExit(main(sys.argv[1],sys.argv[2:]))")
        completed = subprocess.run([sys.executable, "-c", entry, str(channel["path"]), *arguments],
                                   capture_output=True, timeout=30)
        assert completed.returncode == 0, completed.stderr[-400:]
        assert output.is_file() and output.stat().st_size > 0
        outputs.append(fixture._sha256_file(output))
        raw = os.pread(channel["fd"], 1024, 0)
        if current:
            document = json.loads(raw)
            assert producer.premux_failure_is_admissible(
                document, expected_invocation_id=channel["document"]["invocationId"],
                descriptor_bound=True, encoded_size=len(raw),
            )
            # The CURRENT capsule is the EXACT nine-field shape and it
            # carries the ACTUAL inner phase of the refusal: the phase is
            # marked BEFORE the existing call of that boundary.
            assert set(document) == set(producer.PREMUX_FAILURE_KEYS)
            assert document["schemaVersion"] == producer.PREMUX_FAILURE_SCHEMA
            assert document["operation"] == "video_observation"
            assert document["exceptionFamily"] == "timeline"
            # The EXACT owner and the EXACT predicate of the physical
            # refusal: the sealed single-access-unit proof boundary.
            assert document["ownerCode"] == producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED
            assert document["predicateCode"] == "t107"
            assert document["catalogSha256"] == producer.load_refusal_catalog()["sha256"]
        else:
            assert raw == b"INVALID"
    assert outputs[0] == outputs[1], "diagnostic mode changed actual native output bytes"


@pytest.fixture(scope="module")
def premux_unsupported_route():
    """The UNSUPPORTED declaration route of the real chain.

    The authored metadata declares an unsupported codec: the ingress
    refuses it BEFORE any media is fetched, so this route never reaches
    the physical proof at all.
    """

    return _spawn_route_child("native-observed-unsupported")


@pytest.fixture(scope="module")
def premux_dishonest_route():
    """The DISHONEST declaration route of the real chain.

    The authored metadata declares a SUPPORTED codec and the real bytes
    are the unsupported ones: the ingress admits the declaration and the
    PHYSICAL owner still refuses the bytes with the exact t107.  A
    declaration never overrides the physical proof.
    """

    return _spawn_route_child("native-observed-dishonest")


def test_spc_premux_real_wrapper_failure_reaches_parent_without_publication(premux_dishonest_route):
    route = premux_dishonest_route
    diagnostic = route["sourceProducerDiagnostic"]
    assert diagnostic["schemaVersion"] == producer.SCHEMA_VERSION
    observation = diagnostic["observation"]
    assert observation["lastObservationPhase"] == "transport_read"
    assert observation["exceptionFamily"] == "value" and observation["causeClass"] == "untagged"
    transport = observation["transport"]
    assert transport["readState"] == "read" and transport["payloadClass"] == "failure_envelope"
    wrapper = transport["wrapperFailure"]
    assert set(wrapper) == set(producer.PREMUX_FAILURE_FIELDS)
    assert wrapper["operation"] == "video_observation"
    assert wrapper["exceptionFamily"] == "timeline" and wrapper["causeClass"] == "untagged"
    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    assert wrapper["catalogSha256"] == catalog["sha256"]
    # The EXACT owner and the EXACT predicate of the physical refusal: the
    # sealed single-access-unit proof boundary of the codec owner.
    assert wrapper["ownerCode"] == producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED
    assert wrapper["predicateCode"] == "t107"
    row = catalog["rows"].get(wrapper["predicateCode"])
    assert row is not None and row["expectedOwnerCode"] == wrapper["ownerCode"]
    assert not route["sourceDocumentDigests"]
    assert diagnostic["stages"]["pending_proof"]["refusal"] == "pending_proof_observation_absent"
    assert all(row["classification"] == "valid_json" for row in route["nativeObservation"]["transportReads"])
    assert route["nativeObservation"]["observationErrors"] == 0
    assert route["nativeObservation"]["preadRestored"] is True
    assert "invocationId" not in json.dumps(diagnostic)


def test_spc_the_unsupported_declaration_is_refused_before_any_media_is_fetched(
    premux_unsupported_route,
):
    """The UNSUPPORTED declaration never reaches the physical proof.

    The ingress refuses the unsupported declaration BEFORE any media is
    fetched: there is no native observation, no source document and no
    publication.  The SUBTITLE acquisition really succeeded and the FIRST
    VISUAL refusal is the materialize-visual refusal of the production
    ingress: it is never relabelled as a physical proof failure and an
    invented execute refusal is never asserted.
    """

    route = premux_unsupported_route
    outcomes = route.get("ownerOutcomes") or {}
    # The collected facts are PRESENT: a missing observation is never a
    # zero and the outcome classes are the ACTUAL ones.
    assert outcomes, route.get("stages")
    network = outcomes.get("network_media") or {}
    assert "unknown" not in network, (network, outcomes)
    assert network.get("no_media_read", 0) >= 1, (network, outcomes)
    assert not network.get("separate_audio_video"), (network, outcomes)
    # The SUBTITLE acquisition REALLY succeeded: it is never relabelled.
    acquisition = route.get("acquisition") or {}
    assert acquisition.get("outcome") == "input_acquired", acquisition
    # The FIRST VISUAL refusal is the materialize-visual refusal.
    refusal = route.get("materializeRefusal")
    assert isinstance(refusal, dict), route.get("stages")
    status = refusal.get("status")
    assert isinstance(status, int) and not isinstance(status, bool), refusal
    assert status == 502, refusal
    code = refusal.get("code")
    assert isinstance(code, str) and code, refusal
    assert code == "V3_MEDIA_PLATFORM_REJECTED", refusal
    # The refusal status is the ACTUALLY recorded materialize-visual
    # stage of this route.
    recorded = {
        entry.get("stage"): entry.get("status") for entry in route.get("stages") or []
    }
    assert recorded.get("materialize-visual") == status, (recorded, refusal)
    # No video representation was ever fetched: the served rows are
    # EXPLICITLY present and empty.
    assert "servedMediaVariants" in route, route.get("stages")
    served = route.get("servedMediaVariants")
    assert isinstance(served, list) and served == [], served
    assert served == [], served
    native = route.get("nativeObservation") or {}
    assert native.get("childReportPresent") is True, native
    assert native.get("transportReads") == [], native
    assert native.get("observationErrors") == 0, native
    assert native.get("preadRestored") is True, native
    # The source document is EXPLICITLY absent: the observation is
    # present and its value is an explicit empty one.
    assert "sourceDocumentDigests" in route, route.get("stages")
    assert route.get("sourceDocumentDigests") == {}, route.get("sourceDocumentDigests")
    diagnostic = route.get("sourceProducerDiagnostic")
    assert diagnostic is not None, route.get("stages")
    stages = diagnostic["stages"]
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] != producer.OUTCOME_REACHED, stages
    diagnostic_record = route.get("semanticBindingDiagnostic") or {}
    # The OWNER returns no_head BEFORE it checks any source receipt: the
    # five source facts stay not_checked, the absent semantic head is NOT
    # a proved source absence and no head is ever invented here.
    assert diagnostic_record.get("bindingBranch") == "no_head", diagnostic_record
    assert diagnostic_record.get("privateRootOwned") is True, diagnostic_record
    source_facts = diagnostic_record.get("sourceFacts") or {}
    assert source_facts.get("inputAuthority") == "present", source_facts
    for field in (
        "sourceDocument", "sourceMapping", "sourceExtraction",
        "sourceAsrConsumption", "sourceAudioOrigin",
    ):
        assert source_facts.get(field) == "not_checked", (field, source_facts)
    # The workspace observation is EXPLICITLY present and unbound: the
    # display state is unavailable and no generation was ever bound.
    assert "workspace" in route, route.get("stages")
    workspace = route.get("workspace")
    assert isinstance(workspace, dict), workspace
    assert route.get("workspaceStatus") == 200, route.get("stages")
    assert workspace.get("semanticState") == "before_publication", workspace
    assert workspace.get("displayState") == "unavailable", workspace
    assert workspace.get("bindingPresent") is False, workspace
    assert workspace.get("semanticGenerationId") is None, workspace


@pytest.fixture(scope="module")
def mixed_representations_route() -> dict:
    """The MIXED authored representations of the real chain.

    The authored metadata offers a PREFERRED but UNSUPPORTED declaration
    and a supported one.  The real production command, the real pinned
    extractor, the real owned transport, the real remux wrapper and the
    real native observer run: the ingress refuses the preferred
    representation and the supported one is the representation that is
    really served and really proved.
    """

    return _spawn_route_child("mixed-representations")


def test_spc_the_mixed_representations_serve_and_prove_the_supported_variant(
    mixed_representations_route,
):
    """The MIXED representations select the SUPPORTED variant and prove it.

    The served variant is the supported one, the preferred unsupported
    representation is never fetched, the genuine proof of the real owner
    runs on the real bytes and the publication follows the real chain.
    """

    route = mixed_representations_route
    outcomes = route.get("ownerOutcomes") or {}
    assert outcomes, route.get("stages")
    # The IMMUTABLE PRIMARY phase: EXACTLY ONE primary supported fetch,
    # taken after the primary visual acquisition and BEFORE the other
    # real synthetic source.
    primary = route.get("primarySnapshot") or {}
    assert primary, route.get("stages")
    primary_variants = primary.get("servedMediaVariants") or []
    assert [row.get("outcome") for row in primary_variants] == ["32"], primary_variants
    # The PRIMARY phase owns EXACTLY ONE download and EXACTLY ONE served
    # representation.
    assert primary.get("downloadCalls") == 1, primary
    primary_events = primary.get("ownerOutcomes") or {}
    assert (primary_events.get("network_media_variant") or {}) == {"32": 1}, primary_events
    # The PRIMARY counter and the FIRST VISUAL download: 0 -> 1 and the
    # cache absent -> present.  That is NOT a cache hit.
    composition = route.get("cacheComposition") or {}
    assert composition.get("downloadCallsBeforeVisual") == 0, composition
    assert composition.get("downloadCallsAfterVisual") == 1, composition
    assert composition.get("visualUseServedFromCache") is False, composition
    assert (composition.get("before") or {}).get("entryPresent") is False, composition
    assert (composition.get("before") or {}).get("entryGeneration") is None, composition
    assert (composition.get("after") or {}).get("entryPresent") is True, composition
    assert (composition.get("after") or {}).get("entryGeneration") is not None, composition
    # The PRIMARY cache and proof are UNCHANGED by the other real source.
    # The four composition flags compare the cache BEFORE the first
    # visual download with the cache AFTER it, so they are NOT isolation
    # facts: an absent cache cannot keep a nonempty after generation.
    # The ACTUAL isolation evidence is the control cache of the primary
    # after the other source and its own unchanged verdict.
    assert composition.get("controlCacheUnchangedAfterOtherSource") is True, composition
    control_after = composition.get("controlAfterOtherSource")
    primary_after = composition.get("after")
    assert isinstance(control_after, dict), composition
    assert isinstance(primary_after, dict), composition
    for field in ("contentSha256", "entryGeneration", "expiresAt", "proofAcquisitionRecordId"):
        assert control_after.get(field), (field, control_after)
        assert primary_after.get(field), (field, primary_after)
        assert control_after.get(field) == primary_after.get(field), (
            field, control_after, primary_after
        )
    # The INDEPENDENTLY OBSERVED second-source delta: the served rows, the
    # owner event classes and the counter difference AROUND the real call.
    delta = route.get("otherSourceDelta") or {}
    assert delta, route.get("stages")
    delta_rows = delta.get("servedMediaVariants") or []
    assert [row.get("outcome") for row in delta_rows] == ["32"], delta
    assert delta.get("downloadCalls") == 1, delta
    delta_events = delta.get("ownerEventDelta") or {}
    assert (delta_events.get("network_media_variant") or {}) == {"32": 1}, delta_events
    # The GLOBAL served rows are the immutable primary rows PLUS the
    # independently observed second-source delta rows.
    # The GLOBAL totals include the deliberately executed OTHER real
    # synthetic source: they are reconciled to the primary phase and to
    # the second source and the second source's own work is never
    # deleted.
    global_variants = route.get("servedMediaVariants") or []
    assert global_variants == list(primary_variants) + list(delta_rows), global_variants
    global_counts = outcomes.get("network_media_variant") or {}
    assert global_counts == {"32": 2}, global_counts
    # The second source's OWN download calls are the observed delta and
    # the global boundary counter is the primary plus that delta.
    other = route.get("otherSource") or {}
    assert other.get("downloadCallsForOtherSource") is not None, other
    assert other.get("downloadCallsForOtherVisual") is not None, other
    assert (other["downloadCallsForOtherSource"] + other["downloadCallsForOtherVisual"]
            == delta.get("downloadCalls")), (other, delta)
    boundary = route.get("boundaryProbes") or {}
    assert boundary.get("downloadCalls") == (
        primary.get("downloadCalls") + delta.get("downloadCalls")
    ), (boundary, primary, delta)
    # The second source REALLY acquired and materialized and it owns its
    # OWN nonempty cache.
    assert other.get("acquisitionExecuteStatus") == 200, other
    assert other.get("materializeVisualStatus") == 200, other
    other_cache = other.get("cacheAfterVisual") or {}
    assert other_cache.get("contentSha256"), other_cache
    assert other_cache.get("entryGeneration") is not None, other_cache
    # The two authored representations are TWO DIFFERENT media: their
    # actual digests differ and the served variant is bound to the bytes
    # that its own URL really answered.
    digests = route.get("authoredMediaDigests") or {}
    assert digests.get("video"), digests
    assert digests.get("unsupportedVideo"), digests
    assert digests.get("video") != digests.get("unsupportedVideo"), digests
    assert primary_variants[0].get("contentSha256") == digests.get("video"), (
        primary_variants, digests
    )
    # The served digest is the AUTHORED representation of this fixture.
    # The served elementary representation and the remuxed cache file of
    # the other source are DIFFERENT byte domains and they are never
    # equated.
    assert delta_rows[0].get("contentSha256") == digests.get("video"), (delta_rows, digests)
    # The PREFERRED unsupported representation was never fetched.
    assert all(row.get("outcome") != "80" for row in global_variants), global_variants
    network = outcomes.get("network_media") or {}
    assert network.get("separate_audio_video", 0) >= 1, (network, outcomes)
    # The producer milestones: the real chain reached every stage.
    stages = _stage_facts(route)
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_MAPPING_FINALIZATION]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_CALLBACK_DISPATCH]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_QUALIFICATION]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_WRITE_COMPLETION]["outcome"] == producer.OUTCOME_REACHED, stages
    # The source document BYTES of THIS child and its binding to the
    # ACTUAL cache media.
    source_digests = route.get("sourceDocumentDigests") or {}
    assert source_digests, route.get("stages")
    binding = route.get("sourceDocumentBinding") or {}
    assert binding.get("receiptSourceMediaSha256"), binding
    assert binding.get("receiptSourceMediaSha256") == binding.get("cacheContentSha256"), binding
    assert binding.get("receiptCacheEntryGeneration") is not None, binding
    assert binding.get("receiptCacheEntryGeneration") == binding.get("cacheEntryGeneration"), binding
    # The REAL native observation ran on the real bytes.
    native = route.get("nativeObservation") or {}
    assert native.get("childReportPresent") is True, native
    reads = native.get("transportReads") or []
    assert reads, native
    assert all(row.get("classification") == "valid_json" for row in reads), reads
    assert native.get("observationErrors") == 0, native
    assert native.get("overflowCount") == 0, native
    assert native.get("preadRestored") is True, native
    assert native.get("toolPins"), native
    # The INDEPENDENT workspace reader binds the SAME generation and that
    # generation is the ACTUAL catalog generation.
    workspace = route.get("workspace") or {}
    assert workspace.get("bindingPresent") is True, workspace
    catalog = route.get("catalog") or {}
    assert catalog.get("semanticGenerationId"), catalog
    assert workspace.get("semanticGenerationId") == catalog.get("semanticGenerationId"), (
        workspace, catalog
    )
    # The POSITIVE pre-mutation control of the primary generation.
    control = route.get("controlWorkspaceBeforeMutations") or {}
    assert control.get("semanticGenerationId") == catalog.get("semanticGenerationId"), (
        control, catalog
    )


@pytest.fixture(scope="module")
def single_av_explicit_none_route() -> dict:
    """The EXPLICIT audio absence of the same input."""

    return _spawn_route_child("single-av-explicit-none")


@pytest.fixture(scope="module")
def single_av_ambiguous_streams_route() -> dict:
    """The AMBIGUOUS stream count of the same input."""

    return _spawn_route_child("single-av-ambiguous-streams")


@pytest.fixture(scope="module")
def cache_reuse_route() -> dict:
    """The SAME-acquisition cache reuse of the real chain."""

    return _spawn_route_child("cache-reuse")


@pytest.fixture(scope="module")
def descriptor_create_failed_route() -> dict:
    """The REAL composition with the observation descriptor CREATE refused.

    The refusal is the OWNER's own: the private observation descriptor
    could not be created and the observation never started.
    """

    return _spawn_route_child("descriptor-create-failed")


@pytest.fixture(scope="module")
def descriptor_permission_failed_route() -> dict:
    """The REAL composition with the observation descriptor PERMISSION refused.

    The refusal is the OWNER's own and it is a DIFFERENT fact from the
    create refusal.
    """

    return _spawn_route_child("descriptor-permission-failed")


@pytest.fixture(scope="module")
def cache_refusal_route() -> dict:
    """The REAL cache owner's stale/cross-task refusals."""

    return _spawn_route_child("cache-refusal")


def _stage_facts(route: dict) -> dict:
    diagnostic = route.get("sourceProducerDiagnostic")
    assert diagnostic is not None, route
    return diagnostic["stages"]


def test_spc_the_cold_separate_audio_video_route_produces_the_source_document(
    dash_pair_route,
):
    """The separate audio/video downloads reach the REAL source document.

    The input shape is the DOWNLOADER's OWN observation: the video download
    really selected SEPARATE representations and the audio was really a
    second download.  The producer milestones are the real owner's.
    """

    route = dash_pair_route
    # The REAL network shape: the boundary really answered the SEPARATE
    # video and audio representations and the DOWNLOADER's own selection
    # document really lists MORE THAN ONE representation.
    network = route.get("ownerOutcomes", {}).get("network_media", {})
    selected = route.get("ownerOutcomes", {}).get("selected_source", {})
    refusal = route.get("materializeRefusal") or route.get("acquireRefusal") or {}
    assert network.get("separate_audio_video", 0) >= 1, (network, refusal)
    assert selected.get("separate_representations", 0) >= 1, (selected, refusal)
    # The producer milestones: the real chain reached every stage.
    stages = _stage_facts(route)
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_MAPPING_FINALIZATION]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_CALLBACK_DISPATCH]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_QUALIFICATION]["outcome"] == producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_WRITE_COMPLETION]["outcome"] == producer.OUTCOME_REACHED, stages
    # The source document BYTES of THIS child, read from the child's own
    # authority root before any cleanup.  The parent's root is never read.
    digests = route.get("sourceDocumentDigests") or {}
    assert digests, route.get("stages")
    # The source document is bound to the ACTUAL cache media: its own
    # source media digest and the cache entry's content digest are equal.
    binding = route.get("sourceDocumentBinding") or {}
    assert binding.get("receiptSourceMediaSha256"), binding
    assert binding.get("receiptSourceMediaSha256") == binding.get("cacheContentSha256"), binding
    assert binding.get("receiptCacheEntryGeneration") == binding.get("cacheEntryGeneration"), binding
    # The REAL semantic publication: the fresh HTTP synthesis succeeded.
    stage_status = {entry["stage"]: entry["status"] for entry in route.get("stages", [])}
    assert stage_status.get("synthesize") == 200, stage_status
    # The REAL TaskStore semantic head and its generation exist for this task.
    chain = route.get("bindingChain") or {}
    assert chain.get("semanticHeadPresent") is True, chain
    assert chain.get("semanticGenerationPresent") is True, chain
    # The published catalog is bound to that generation and its digest is
    # recomputed from the observed evidence.
    catalog = route.get("catalog") or {}
    assert catalog.get("semanticGenerationId"), catalog
    assert catalog.get("catalogSha256") == catalog.get("recomputedCatalogSha256"), catalog
    # The INDEPENDENT workspace reader binds the SAME generation.
    workspace = route["workspace"]
    assert workspace["bindingPresent"] is True, workspace
    assert workspace["semanticGenerationId"] == catalog.get("semanticGenerationId"), workspace


def test_spc_the_authored_progressive_input_is_an_honest_negative_with_its_first_refusal(
    single_container_route,
):
    """The AUTHORED PROGRESSIVE input is an honest NEGATIVE.

    The pinned extractor declares the authored progressive (durl)
    representation WITHOUT a codec, so the INGRESS refuses it before any
    media is fetched.  This case keeps that REAL refusal under its real
    name: it is NOT the single audio/video-container positive and it is
    never relabelled as one.  The metadata boundary is really entered, the
    media boundary is really NOT entered and the EXISTING acquisition
    refusal owns the outcome: an acquisition refusal is never invented for
    this path and the physical proof is never reached.
    """

    route = single_container_route
    outcomes = route.get("ownerOutcomes") or {}
    assert outcomes, route.get("stages")
    # The METADATA boundary was REALLY entered: the transport child really
    # read the authored portal documents of THIS source.  The case is never
    # satisfied by an absent document after an unrelated earlier failure.
    metadata = outcomes.get("network_metadata") or {}
    assert metadata.get("answered", 0) >= 1, (outcomes, route.get("stages"))
    # The SUBTITLE acquisition REALLY acquired the progressive container:
    # the progressive metadata owns the subtitle and it is never
    # relabelled as a refusal.
    acquisition = route.get("acquisition") or {}
    assert acquisition.get("outcome") == "input_acquired", acquisition
    assert not (acquisition.get("failureCodes") or []), acquisition
    # The KNOWN no-media answer of the boundary: the production ingress
    # refuses the codec-less progressive representation before any media
    # is fetched.  The answer is the boundary's OWN class and it is never
    # a label of the case and never a label of the transport mode.
    network = outcomes.get("network_media") or {}
    assert "unknown" not in network, (network, outcomes)
    assert network.get("no_media_read", 0) >= 1, (network, outcomes)
    assert not network.get("single_audio_container"), (network, outcomes)
    # The FIRST VISUAL refusal is the materialize-visual refusal: the
    # production ingress refuses the codec-less progressive representation
    # and an invented execute refusal is never asserted.  The refusal is a
    # REAL refusal: an integer non-2xx status and a nonempty stable
    # code, bound to the recorded materialize-visual stage.
    refusal = route.get("materializeRefusal")
    assert isinstance(refusal, dict), route.get("stages")
    status = refusal.get("status")
    assert isinstance(status, int) and not isinstance(status, bool), refusal
    assert status == 502, refusal
    code = refusal.get("code")
    assert isinstance(code, str) and code, refusal
    assert code == "V3_MEDIA_PLATFORM_REJECTED", refusal
    recorded = {
        entry.get("stage"): entry.get("status") for entry in route.get("stages") or []
    }
    assert recorded.get("materialize-visual") == status, (recorded, refusal)
    # No video representation was ever fetched by the visual ingress: the
    # served rows are EXPLICITLY present and empty.
    assert "servedMediaVariants" in route, route.get("stages")
    served = route.get("servedMediaVariants")
    assert isinstance(served, list) and served == [], served
    # The PRODUCER's own states of this path: the proof was never
    # established, so no stage of it is a reached one.
    diagnostic = route.get("sourceProducerDiagnostic")
    assert diagnostic is not None, route.get("stages")
    stages = diagnostic["stages"]
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] != producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_CALLBACK_DISPATCH]["outcome"] != producer.OUTCOME_REACHED, stages
    assert stages[producer.STAGE_MAPPING_FINALIZATION]["outcome"] == producer.OUTCOME_UNREACHED, stages
    assert stages[producer.STAGE_QUALIFICATION]["outcome"] == producer.OUTCOME_UNREACHED, stages
    assert stages[producer.STAGE_WRITE_COMPLETION]["outcome"] == producer.OUTCOME_UNREACHED, stages
    # NO source document was produced by the single-container input: the
    # observation is present and its value is an explicit empty one.
    assert "sourceDocumentDigests" in route, route.get("stages")
    assert route.get("sourceDocumentDigests") == {}, route.get("sourceDocumentDigests")
    binding = route.get("sourceDocumentBinding") or {}
    assert not binding.get("receiptSourceMediaSha256"), binding
    # The display owner's OWN diagnostic: the OWNER returns no_head BEFORE
    # it checks any source receipt, so the five source facts stay
    # not_checked and the absent semantic head is NOT a proved source
    # absence.  No head is invented and no source check is forced.
    diagnostic_record = route.get("semanticBindingDiagnostic") or {}
    assert diagnostic_record.get("bindingBranch") == "no_head", diagnostic_record
    assert diagnostic_record.get("privateRootOwned") is True, diagnostic_record
    source_facts = diagnostic_record.get("sourceFacts") or {}
    assert source_facts.get("inputAuthority") == "present", source_facts
    for field in (
        "sourceDocument", "sourceMapping", "sourceExtraction",
        "sourceAsrConsumption", "sourceAudioOrigin",
    ):
        assert source_facts.get(field) == "not_checked", (field, source_facts)
    # The workspace never carried a bound source for this input: the
    # observation is EXPLICITLY present, the display state is unavailable
    # and no generation was ever bound.
    assert "workspace" in route, route.get("stages")
    workspace = route.get("workspace")
    assert isinstance(workspace, dict), workspace
    assert route.get("workspaceStatus") == 200, route.get("stages")
    assert workspace.get("semanticState") == "before_publication", workspace
    assert workspace.get("displayState") == "unavailable", workspace
    assert workspace.get("bindingPresent") is False, workspace
    assert workspace.get("semanticGenerationId") is None, workspace


def test_spc_the_real_readiness_composition_uses_the_real_dependency_owner(
    readiness_route,
):
    """S5: the REAL coordinator/dependency readiness path.

    The ASR availability is NOT authored in this composition: the
    product's own model manager inspects the VERIFIED owned readiness
    assets and the product's own dependency manager decides the current
    generation.  The native model inference stays doubled at its
    established external boundary and it is never presented as a proof of
    real native model readiness.
    """

    route = readiness_route
    # The composition really used the REAL readiness assets.
    readiness = route.get("readiness") or {}
    assert readiness.get("asrAvailabilityAuthored") is False, readiness
    assert readiness.get("asrRoot"), readiness
    # The product's own dependency owner reports the REAL states: they are
    # the states of the inspected assets, never an authored availability.
    states = route.get("dependencyStates") or []
    assert states, route.get("stages")
    assert all(entry.get("state") == "ready" for entry in states), states
    # The REAL coordinator context of THIS acquisition: the task, the
    # once-created acquisition record, the source and the CURRENT verified
    # generation are the product's OWN facts.
    context = route.get("coordinatorContext") or {}
    assert context.get("acquisitionRecordId"), context
    assert isinstance(context.get("dependencyGeneration"), str), context
    assert context.get("dependencyGeneration"), context
    assert context.get("sourceIdentity"), context
    # The real chain reached the durable source under that readiness.
    stages = _stage_facts(route)
    for stage in (
        producer.STAGE_PENDING_PROOF,
        producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_CALLBACK_DISPATCH,
        producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert stages[stage]["outcome"] == producer.OUTCOME_REACHED, (stage, stages)
    assert route.get("sourceDocumentDigests"), route.get("stages")


def test_spc_the_single_audio_video_container_reaches_the_durable_source(
    single_av_route,
):
    """S1: the genuine single audio/video container reaches the source.

    The PRIVATE profile is an explicit, versioned eligibility: the ORIGINAL
    extractor declaration carried NO audio codec and the SAME actual
    selected container identifies both physically proved tracks.  The
    container's own audio is proved by the observer, never declared.
    """

    route = single_av_route
    outcomes = route.get("ownerOutcomes") or {}
    # The owned transport REALLY answered the ONE container.
    network = outcomes.get("network_media") or {}
    assert network.get("single_audio_container", 0) >= 1, (outcomes, route.get("stages"))
    # The pinned downloader REALLY selected ONE representation of it.
    selected = outcomes.get("selected_source") or {}
    assert selected.get("single_representation", 0) >= 1, (outcomes, route.get("stages"))
    # The producer reached EVERY stage: the profile admitted the input, the
    # proof was established and the source was written.
    stages = _stage_facts(route)
    for stage in (
        producer.STAGE_PENDING_PROOF,
        producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_CALLBACK_DISPATCH,
        producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert stages[stage]["outcome"] == producer.OUTCOME_REACHED, (stage, stages)
        assert stages[stage]["refusal"] == producer.REFUSAL_NONE, (stage, stages)
    # The REAL durable source document exists and it is bound to the ACTUAL
    # cached media.
    digests = route.get("sourceDocumentDigests") or {}
    assert digests, route.get("stages")
    binding = route.get("sourceDocumentBinding") or {}
    assert binding.get("receiptSourceMediaSha256"), binding
    assert binding.get("receiptSourceMediaSha256") == binding.get("cacheContentSha256"), binding
    # The semantic generation, the catalog and the INDEPENDENT workspace
    # reader are bound to the SAME source.
    stage_status = {entry["stage"]: entry["status"] for entry in route.get("stages", [])}
    assert stage_status.get("synthesize") == 200, stage_status
    chain = route.get("bindingChain") or {}
    assert chain.get("semanticHeadPresent") is True, chain
    assert chain.get("semanticGenerationPresent") is True, chain
    workspace = route["workspace"]
    assert workspace["bindingPresent"] is True, workspace
    catalog = route.get("catalog") or {}
    assert catalog.get("semanticGenerationId"), catalog
    assert workspace["semanticGenerationId"] == catalog.get("semanticGenerationId"), workspace


def test_spc_the_explicit_audio_absence_is_never_relabelled_unknown(
    single_av_explicit_none_route,
):
    """S1: an EXPLICIT audio absence is refused, never accepted.

    The authored response declares an audio representation whose codec is the
    literal none.  The PRIVATE profile must not accept it and the real proof
    must refuse the conflicting declaration.
    """

    route = single_av_explicit_none_route
    stages = _stage_facts(route)
    # The pending proof itself was established: the refusal is the
    # CONFLICTING declaration and not an absent input.
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] == producer.OUTCOME_REACHED, stages
    # The mapping was refused by the real owner.
    assert stages[producer.STAGE_MAPPING_FINALIZATION]["outcome"] == producer.OUTCOME_REFUSED, stages
    # NO source document was published.
    assert not (route.get("sourceDocumentDigests") or {}), route.get("sourceDocumentDigests")


def test_spc_the_descriptor_refusals_and_an_untagged_observer_failure_are_distinct(
    descriptor_create_failed_route,
    descriptor_permission_failed_route,
    single_av_ambiguous_streams_route,
):
    """The ACTUAL observation facts are read from the REAL composition.

    The private v4 record carries the ACTUAL descriptor state, the ACTUAL
    phase, the OWNED exception family and cause and the two boundary
    counters.  A descriptor CREATE refusal, a descriptor PERMISSION
    refusal and an UNTAGGED observer failure are three different facts:
    the descriptor boundary never started an observation and an observer
    failure never happened in the descriptor boundary.  The facts are read
    from the OWNED record of the real composition and they are never
    constructed by this test.
    """

    create = descriptor_create_failed_route.get("sourceProducerDiagnostic")
    assert create is not None, descriptor_create_failed_route.get("stages")
    create_observation = create["observation"]
    # The DESCRIPTOR boundary refused at its CREATE step: the observation
    # itself never started.
    assert create_observation["descriptorState"] == "create_failed", create_observation
    assert create_observation["lastObservationPhase"] == (
        producer.OBSERVATION_PHASE_NOT_ENTERED
    ), create_observation
    assert create_observation["enteredCount"] == 0, create_observation
    assert create_observation["completedCount"] == 0, create_observation
    assert create_observation["exceptionFamily"] == (
        producer.OBSERVATION_EXCEPTION_NONE
    ), create_observation
    assert create_observation["causeClass"] == producer.OBSERVATION_CAUSE_NONE, create_observation
    # The FIRST refusal of this route is the PRODUCER's own first refusal:
    # the observation was never established, so the selected
    # representations of the download are the missing predicate.
    create_stages = create["stages"]
    assert create_stages[producer.STAGE_PENDING_PROOF]["outcome"] == (
        producer.OUTCOME_REFUSED
    ), create_stages
    assert create_stages[producer.STAGE_PENDING_PROOF]["refusal"] == (
        producer.REFUSAL_PENDING_PROOF_SELECTION
    ), create_stages
    # The LATER stages are UNREACHED: no later stage is asserted as if it
    # had refused.
    for stage in (
        producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert create_stages[stage]["outcome"] == producer.OUTCOME_UNREACHED, (
            stage, create_stages
        )
    # NOTHING was published: the descriptor refusal never creates a source
    # document.
    assert not (descriptor_create_failed_route.get("sourceDocumentDigests") or {}), (
        descriptor_create_failed_route.get("sourceDocumentDigests")
    )

    permission = descriptor_permission_failed_route.get("sourceProducerDiagnostic")
    assert permission is not None, descriptor_permission_failed_route.get("stages")
    permission_observation = permission["observation"]
    # The PERMISSION refusal is a DIFFERENT fact from the create refusal.
    assert permission_observation["descriptorState"] == "permission_failed", permission_observation
    assert permission_observation["descriptorState"] != (
        create_observation["descriptorState"]
    ), (create_observation, permission_observation)
    assert permission_observation["lastObservationPhase"] == (
        producer.OBSERVATION_PHASE_NOT_ENTERED
    ), permission_observation
    # The PERMISSION refusal carries the same zero counts and the same
    # first refusal: only the descriptor state differs.
    assert permission_observation["enteredCount"] == 0, permission_observation
    assert permission_observation["completedCount"] == 0, permission_observation
    assert permission_observation["exceptionFamily"] == (
        producer.OBSERVATION_EXCEPTION_NONE
    ), permission_observation
    assert permission_observation["causeClass"] == (
        producer.OBSERVATION_CAUSE_NONE
    ), permission_observation
    permission_stages = permission["stages"]
    assert permission_stages[producer.STAGE_PENDING_PROOF]["outcome"] == (
        producer.OUTCOME_REFUSED
    ), permission_stages
    assert permission_stages[producer.STAGE_PENDING_PROOF]["refusal"] == (
        producer.REFUSAL_PENDING_PROOF_SELECTION
    ), permission_stages
    assert not (descriptor_permission_failed_route.get("sourceDocumentDigests") or {}), (
        descriptor_permission_failed_route.get("sourceDocumentDigests")
    )

    observer = single_av_ambiguous_streams_route.get("sourceProducerDiagnostic")
    assert observer is not None, single_av_ambiguous_streams_route.get("stages")
    observer_observation = observer["observation"]
    # The UNTAGGED observer failure happened INSIDE the observation: the
    # descriptor boundary was READY, a phase was really entered and an
    # exception was really observed.
    assert observer_observation["descriptorState"] == (
        producer.OBSERVATION_DESCRIPTOR_READY
    ), observer_observation
    # The EXACT phase of the ACTUAL trace: the phase is marked BEFORE the
    # fallible video observation and the failure happened INSIDE it.
    assert observer_observation["lastObservationPhase"] == (
        producer.OBSERVATION_PHASE_VIDEO_OBSERVATION
    ), observer_observation
    # The OWNED family of the refusal and the UNTAGGED cause: the observer
    # raised its own timeline refusal and no tagged cause was proved.
    assert observer_observation["exceptionFamily"] == (
        producer.OBSERVATION_EXCEPTION_TIMELINE
    ), observer_observation
    assert observer_observation["causeClass"] == (
        producer.OBSERVATION_CAUSE_UNTAGGED
    ), observer_observation
    # The counters are boundary counts: the observation was entered once
    # and it never completed.
    assert observer_observation["enteredCount"] == 1, observer_observation
    assert observer_observation["completedCount"] == 0, observer_observation


def test_spc_the_genuine_positives_carry_the_complete_observation_facts(
    dash_pair_route,
    single_av_route,
):
    """The genuine positives carry the COMPLETE v4 observation facts.

    The separate audio/video route and the single audio/video container
    route really established the observation: the descriptor boundary was
    READY, the observation COMPLETED and the counters are the successful
    boundary counts.  The facts are read from the OWNED record of the
    real composition.
    """

    for route in (dash_pair_route, single_av_route):
        diagnostic = route.get("sourceProducerDiagnostic")
        assert diagnostic is not None, route.get("stages")
        observation = diagnostic["observation"]
        assert observation["descriptorState"] == (
            producer.OBSERVATION_DESCRIPTOR_READY
        ), observation
        assert observation["lastObservationPhase"] == (
            producer.OBSERVATION_PHASE_COMPLETE
        ), observation
        assert observation["exceptionFamily"] == (
            producer.OBSERVATION_EXCEPTION_NONE
        ), observation
        assert observation["causeClass"] == producer.OBSERVATION_CAUSE_NONE, observation
        # The SUCCESSFUL counts: the observation was entered once and it
        # completed once.
        assert observation["enteredCount"] == 1, observation
        assert observation["completedCount"] == 1, observation
        # The pending proof really REACHED: the observation was
        # established and the source was written.
        stages = diagnostic["stages"]
        assert stages[producer.STAGE_PENDING_PROOF]["outcome"] == (
            producer.OUTCOME_REACHED
        ), stages
        assert stages[producer.STAGE_MAPPING_FINALIZATION]["outcome"] == (
            producer.OUTCOME_REACHED
        ), stages
        # The SOURCE was really published by the durable writer.
        assert route.get("sourceDocumentDigests"), route.get("stages")


def _assert_qualified_child_guard(guard: dict, environment: dict) -> None:
    guard_root = Path(os.environ["NAVIA_VALIDATION_GUARD_ROOT"]).resolve()
    validation_root = Path(os.environ["NAVIA_VALIDATION_ROOT"]).resolve()
    assert guard["guardLoaded"] is True, guard
    assert guard["guardVersion"] == "codex-operational-v2", guard
    assert Path(guard["guardSourcePath"]).resolve() == guard_root / "sitecustomize.py", guard
    assert guard["guardSourceSha256"] == (
        "25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e"
    ), guard
    assert guard["guardFinderActive"] is True, guard
    for key in ("HOME", "XDG_CONFIG_HOME"):
        owned = Path(environment[key])
        assert owned.is_dir() and not owned.is_symlink(), owned
        assert owned.resolve().is_relative_to(validation_root), owned
        assert owned.name.startswith("disabled-" + key.lower() + "-"), owned


def test_spc_the_selected_download_composition_keeps_the_production_launch_conditions(
    dash_pair_route,
):
    """The REAL selected-download composition keeps the production launch.

    The OWNER layer, the INSTRUMENTATION layer and the ACTUAL guarded
    child are three DIFFERENT facts and they are recorded separately: the
    captured production command and its OWNER values, the physical
    bootstrap command and its DECLARED delta, and the environment and the
    working directory the child really had.  All three layers originate
    from the SAME route child, their cardinalities are equal and non-zero
    and the corresponding invocations are compared one by one.  The guard's
    PYTHONPATH rewrite and its owned HOME and config rewrites are
    compared as the ACTUAL values they are and they are never called the
    unchanged owner environment.
    """

    launches = dash_pair_route.get("downloadLaunch") or []
    owners = dash_pair_route.get("downloadOwner") or []
    instrumentation = dash_pair_route.get("downloadInstrumentation") or []
    # The three layers originate from the SAME route child and they are
    # never zip-truncated: their cardinalities are equal and non-zero.
    assert launches and owners and instrumentation, dash_pair_route.get("stages")
    assert len(launches) == len(owners) == len(instrumentation), (
        len(launches), len(owners), len(instrumentation),
    )
    for launch, owner, delta in zip(launches, owners, instrumentation):
        # The OWNER layer: the CAPTURED production command and the OWNER
        # values of the production launch.
        assert owner["argv"], owner
        assert "--tool" in owner["argv"], owner
        assert owner["environmentKeys"] == [
            "HOME", "PATH", "PYTHONNOUSERSITE", "XDG_CONFIG_HOME",
        ], owner
        assert owner["environment"]["HOME"] == "", owner
        assert owner["environment"]["XDG_CONFIG_HOME"] == "", owner
        assert owner["environment"]["PYTHONNOUSERSITE"] == "1", owner
        assert owner["workingDirectory"] == os.getcwd(), owner
        # The INSTRUMENTATION layer: the physical bootstrap command and
        # the names of the DECLARED delta.
        assert delta["bootstrapArgv"][1] == "-c", delta
        assert delta["bootstrapArgv"][2], delta
        assert "NAVIA_B6_FIXTURE_MODE" in delta["deltaKeys"], delta
        assert "NAVIA_B6_FIXTURE_ENTRY" in delta["deltaKeys"], delta
        # The ACTUAL guarded child carries the OWNER environment and the
        # DECLARED delta.
        for key in owner["environmentKeys"]:
            assert key in launch["environmentKeys"], (key, launch)
        for key in delta["deltaKeys"]:
            assert key in launch["environmentKeys"], (key, launch)
            assert launch["environmentValues"][key] == delta["deltaValues"][key], (key, launch)
        # The PATH and the working directory are INHERITED unchanged and
        # they are the OWNER's own values.
        assert launch["path"] == owner["environment"]["PATH"], launch
        assert launch["workingDirectory"] == owner["workingDirectory"], launch
        assert launch["pythonNoUserSite"] == owner["environment"]["PYTHONNOUSERSITE"], launch
        # The GUARD identity and its OWN disabled roots: the ACTUAL
        # values of the child are compared as they are and they are never
        # the unchanged owner environment and never the host state.
        guard_root = os.environ.get("NAVIA_VALIDATION_GUARD_ROOT")
        if guard_root:
            assert launch["pythonPath"] == guard_root, launch
            assert launch["home"] != owner["environment"]["HOME"], launch
            assert launch["xdgConfigHome"] != owner["environment"]["XDG_CONFIG_HOME"], launch
            assert launch["home"] != os.environ.get("HOME"), launch
        else:
            assert launch["home"] == owner["environment"]["HOME"], launch
            assert launch["xdgConfigHome"] == owner["environment"]["XDG_CONFIG_HOME"], launch
            assert launch["pythonPath"] in (None, ""), launch
        # The DECLARED delta VALUES are the ones the child really carries
        # and the entry is the CAPTURED entry string.
        for key in delta["deltaKeys"]:
            assert key in launch["environmentKeys"], (key, launch)
        assert delta["deltaValues"]["NAVIA_B6_FIXTURE_MODE"] == "selected", delta
        assert delta["deltaValues"]["NAVIA_B6_FIXTURE_ENTRY"] == owner["argv"][2], delta
        # The GUARD identity of the ACTUAL guarded child: the version, the
        # source path, the source digest and the genuine active finder are
        # the facts of the ALREADY-LOADED guard.
        if guard_root:
            _assert_qualified_child_guard(launch["guard"], launch["environmentValues"])
        # The INDEPENDENT expected production source of the selected
        # module: the reviewed literal and the ACTUAL equality.
        assert fixture.EXPECTED_SELECTED_MODULE_SHA256 == (
            "69bb6b4062ea51dbaacd078ac472bb83a69553a4f86c39985372c0ac601e9a3f"
        ), fixture.EXPECTED_SELECTED_MODULE_SHA256
        assert launch["expectedSelectedModuleSha256"] == (
            fixture.EXPECTED_SELECTED_MODULE_SHA256
        ), launch
        assert launch["selectedModuleSha256"] == launch["expectedSelectedModuleSha256"], launch
        assert launch["selectedModuleOrigin"] == launch["expectedSelectedModuleOrigin"], launch
        assert launch["selectedModuleOrigin"].endswith(
            fixture.EXPECTED_SELECTED_MODULE_RELATIVE_PATH
        ), launch
        # The PRE-IMPORTED production module is bound to the INDEPENDENT
        # expected production source and the LOGICAL argv of the child
        # EQUALS the captured tail of the command.
        assert launch["selectedModuleOrigin"], launch
        assert launch["selectedModuleSha256"], launch
        assert launch["logicalArgv"][1:] == owner["argv"][3:], (
            launch["logicalArgv"], owner["argv"],
        )
        # The INNER child reports the trusted-import composition itself:
        # no yt_dlp module existed before the production loader ran, the
        # loader really ran once and the transport was installed only
        # after the archive was verified.  A wrapper-only report is never
        # sufficient.
        assert launch["preloadYtDlpModules"] == [], launch
        assert launch["loaderInvoked"] is True, launch
        assert launch["transportInstalled"] is True, launch
        assert launch["verification"] == "archive_and_origin_verified", launch
        assert launch["archiveSha256"], launch
def test_spc_the_ambiguous_stream_count_is_refused_by_the_observer(
    single_av_ambiguous_streams_route,
):
    """S1: an AMBIGUOUS stream count refuses the single-container profile.

    The container really carries two audio streams.  The strict
    single-container eligibility is proved INSIDE the already open
    container, so the real owner refuses it and no source is published.
    """

    route = single_av_ambiguous_streams_route
    stages = _stage_facts(route)
    # The FIRST refusal is the observation itself: the strict single
    # container eligibility was not established.
    assert stages[producer.STAGE_PENDING_PROOF]["outcome"] == producer.OUTCOME_REFUSED, stages
    assert stages[producer.STAGE_PENDING_PROOF]["refusal"] in {
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
        producer.REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
    }, stages
    # The LATER stages are UNREACHED: no later stage is asserted as if it
    # had refused.
    for stage in (
        producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert stages[stage]["outcome"] == producer.OUTCOME_UNREACHED, (stage, stages)
    # NO source document was published.
    assert not (route.get("sourceDocumentDigests") or {}), route.get("sourceDocumentDigests")


def test_spc_the_real_owner_route_binds_the_tuple_and_the_real_auth_refuses(
    dash_pair_route,
    single_container_route,
):
    """The REAL existing GET is the OWNER of the tuple.

    The route answers the REAL issued session with the EXACT owned origin
    and the REAL authenticator refuses a missing or an invalid
    authentication and a FOREIGN origin.  The tuple stays readable while
    the source document is ABSENT: the expectation never depends on a
    published document.
    """

    positive = dash_pair_route.get("ownerTupleRoute") or {}
    assert positive, dash_pair_route.get("stages")
    assert positive.get("authorizedStatus") == 200, positive
    assert positive.get("ownerTaskIdMatched") is True, positive
    assert positive.get("ownerAcquisitionRecordIdPresent") is True, positive
    assert positive.get("ownerSourceIdentityPresent") is True, positive
    # The REAL authenticator's own refusals.
    assert positive.get("missingAuthStatus") == 401, positive
    assert positive.get("invalidAuthStatus") == 401, positive
    assert positive.get("foreignOriginStatus") == 403, positive
    # The GET's owner tuple IS the producer record's tuple: the identifiers
    # are present AND they are the same ones.
    assert positive.get("producerIdentityMatchedGet") is True, positive
    # The ABSENT source document: the owner tuple is still readable.
    absent = single_container_route.get("ownerTupleRoute") or {}
    assert absent, single_container_route.get("stages")
    assert absent.get("sourceDocumentPresent") is False, absent
    assert absent.get("authorizedStatus") == 200, absent
    assert absent.get("ownerAcquisitionRecordIdPresent") is True, absent
    assert absent.get("ownerSourceIdentityPresent") is True, absent
    assert absent.get("producerIdentityMatchedGet") is True, absent


def test_spc_an_unresolved_owner_never_replaces_a_valid_record(tmp_path):
    """C1: an UNRESOLVED owner never replaces a valid record.

    The persistence owner enforces its OWN invariant BEFORE any file is
    created, written or replaced: an unresolved, an unbound or an invalid
    record is never persisted and the EXACT bytes of an existing valid
    record of the SAME task survive.
    """

    private_root = _owned_private_root(tmp_path)
    valid = producer.ProducerTrace(task_id=TASK_ID)
    valid.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    valid.reach(producer.STAGE_CALLBACK_DISPATCH)
    assert valid.persist(private_root) is not None
    path = producer.producer_diagnostic_path(private_root, TASK_ID)
    original = path.read_bytes()
    # The UNRESOLVED owner: the trace can never be bound.
    unresolved = producer.ProducerTrace(task_id=TASK_ID, owner_resolved=False)
    unresolved.refuse(
        producer.STAGE_PENDING_PROOF, producer.REFUSAL_PENDING_PROOF_MISSING,
    )
    assert unresolved.persist(private_root) is None
    # The ORIGINAL exact bytes survive and the valid record is still the
    # evidence: a later invocation without a resolved owner never replaces
    # stronger actual facts.
    assert path.read_bytes() == original
    stored = producer.read_producer_diagnostic(private_root, TASK_ID)
    assert stored is not None
    assert stored["stages"][producer.STAGE_CALLBACK_DISPATCH]["outcome"] == (
        producer.OUTCOME_REACHED
    )
    # The ABSENT initial record: unknown is not a success.
    absent_root = _owned_private_root(tmp_path / "absent")
    absent = producer.ProducerTrace(task_id=TASK_ID, owner_resolved=False)
    assert absent.persist(absent_root) is None
    assert producer.read_producer_diagnostic(absent_root, TASK_ID) is None
    assert not producer.producer_diagnostic_path(absent_root, TASK_ID).exists()


def test_spc_the_actual_unresolved_owner_path_writes_no_record(tmp_path):
    """C1: the ACTUAL unresolved-owner path of the downloader writes nothing.

    The owner resolver cannot resolve the identity of THIS acquisition: the
    trace is never bound, the unknown owner is never backfilled from the
    callback and the persistence owner refuses the record.
    """

    private_root = _owned_private_root(tmp_path)
    valid = producer.ProducerTrace(task_id=TASK_ID)
    valid.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    valid.reach(producer.STAGE_CALLBACK_DISPATCH)
    assert valid.persist(private_root) is not None
    path = producer.producer_diagnostic_path(private_root, TASK_ID)
    original = path.read_bytes()
    downloader = _real_downloader(
        tmp_path,
        source_producer_root=private_root,
        source_producer_identity_resolver=lambda task_id: None,
    )
    trace = downloader._producer_trace(TASK_ID)
    assert trace is not None
    # The unknown owner is never backfilled from another seam.
    trace.refuse(
        producer.STAGE_PENDING_PROOF, producer.REFUSAL_PENDING_PROOF_MISSING,
    )
    trace.bind_owner_tuple(
        acquisition_record_id="mar_" + "9" * 32, source_identity=SOURCE,
    )
    assert trace.acquisition_record_id is None
    # The persistence owner refuses the unresolved record and the valid
    # record keeps its EXACT bytes.
    assert trace.persist(private_root) is None
    assert path.read_bytes() == original
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is not None


def test_spc_the_python_admission_refuses_cross_stage_and_contradictory_facts(tmp_path):
    """C2: the REAL Python reader applies the OWN admission rules.

    A cross-stage refusal, a reached stage that carries a refusal, a
    refused stage without a refusal and an unbound owner tuple are all
    refused by the reader that the product itself uses.
    """

    private_root = _owned_private_root(tmp_path)
    path = producer.producer_diagnostic_path(private_root, TASK_ID)
    path.parent.mkdir(parents=True, exist_ok=True)

    def _record(**overrides) -> dict:
        record = {
            "schemaVersion": producer.SCHEMA_VERSION,
            "taskId": TASK_ID,
            "acquisitionRecordId": "mar_" + "1" * 32,
            "sourceIdentityDigest": "a" * 64,
            "observation": _producer_observation(),
            "stages": {
                stage: {
                    "outcome": producer.OUTCOME_REACHED,
                    "refusal": producer.REFUSAL_NONE,
                }
                for stage in producer.STAGES
            },
        }
        record.update(overrides)
        return record

    def _write(record: dict) -> None:
        path.write_text(json.dumps(record), encoding="utf-8")

    # The CROSS-STAGE refusal: the pending proof carrying the callback's code.
    cross = _record()
    cross["stages"]["pending_proof"] = {
        "outcome": producer.OUTCOME_REFUSED,
        "refusal": producer.REFUSAL_CALLBACK_NO_PROVENANCE,
    }
    _write(cross)
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The REACHED stage that carries an actual refusal.
    reached = _record()
    reached["stages"]["qualification"] = {
        "outcome": producer.OUTCOME_REACHED,
        "refusal": producer.REFUSAL_QUALIFICATION_AUTHORITY,
    }
    _write(reached)
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The REFUSED stage without a refusal.
    refused = _record()
    refused["stages"]["write_completion"] = {
        "outcome": producer.OUTCOME_REFUSED,
        "refusal": producer.REFUSAL_NONE,
    }
    _write(refused)
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The UNBOUND owner tuple is not evidence.
    _write(_record(acquisitionRecordId=None))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The EXACT record of the same shape is admitted.
    _write(_record())
    stored = producer.read_producer_diagnostic(private_root, TASK_ID)
    assert stored is not None
    assert stored["acquisitionRecordId"] == "mar_" + "1" * 32


def test_spc_the_chain_reader_compares_the_actual_tuple_with_the_real_owner():
    """C2: the chain reader compares the ACTUAL tuple with the owner.

    This is a UNIT fixture of the comparison itself: the REAL chain proves
    the positive in the cold and the absent-document routes and the runner
    proves the same rule against its own live expectation.
    """

    owner = {
        "taskId": TASK_ID,
        "acquisitionRecordId": "mar_" + "1" * 32,
        "sourceIdentityDigest": "a" * 64,
    }
    record = dict(owner)
    assert fixture.producer_identity_matches(record, owner) is True
    for key, value in (
        ("taskId", "media_task_" + "9" * 32),
        ("acquisitionRecordId", "mar_" + "2" * 32),
        ("sourceIdentityDigest", "b" * 64),
    ):
        wrong = dict(record)
        wrong[key] = value
        assert fixture.producer_identity_matches(wrong, owner) is False
    # An UNAVAILABLE expected identity is never a match and it never
    # disables a comparison.
    assert fixture.producer_identity_matches(record, None) is False
    assert fixture.producer_identity_matches(record, {}) is False
    assert fixture.producer_identity_matches(record, {"taskId": TASK_ID}) is False
    assert fixture.producer_identity_matches(None, owner) is False


def test_spc_the_revision_advance_does_not_invalidate_the_stable_binding(
    dash_pair_route,
):
    """The MOVING outline revision does not invalidate the producer binding.

    The real task revision advances with the semantic publication and the
    producer record stays bound to its owner tuple: the stable binding
    carries no revision at all.
    """

    route = dash_pair_route
    before = route.get("taskRevisionAtOutline")
    after = route.get("taskRevisionAfterPublication")
    assert isinstance(before, int), route.get("task")
    assert isinstance(after, int), route.get("taskRevisionAfterPublication")
    assert after > before, (before, after)
    earlier = route.get("sourceProducerDiagnostic")
    later = route.get("sourceProducerDiagnosticAfterPublication")
    assert earlier is not None, route.get("stages")
    assert later is not None, route.get("stages")
    assert later["stages"] == earlier["stages"], (earlier, later)


def _assert_proved_cache_reuse(reuse):
    assert reuse["reused"] is True, reuse
    assert reuse["durationMs"] > 0, reuse
    assert reuse["downloadCallsBefore"] > 0, reuse
    assert reuse["downloadCallsAfter"] == reuse["downloadCallsBefore"], reuse
    assert reuse["credentialRequests"] == 0, reuse
    assert reuse["sourceDocumentDigestsBefore"], reuse
    assert reuse["sourceDocumentDigestsAfter"] == reuse["sourceDocumentDigestsBefore"], reuse


def test_spc_the_same_acquisition_cache_reuse_reaches_no_callback(cache_reuse_route):
    """Reuse does not rerun the producer or overwrite its completed trace."""

    reuse = cache_reuse_route["cacheReuse"]
    _assert_proved_cache_reuse(reuse)
    assert reuse["producerDiagnosticDigestBefore"], reuse
    assert reuse["producerDiagnosticDigestAfter"] == reuse["producerDiagnosticDigestBefore"], reuse
    before = reuse["producerDiagnosticBefore"]
    assert before is not None, reuse
    assert before["stages"] == {
        stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
        for stage in producer.STAGES
    }, before
    assert reuse["producerDiagnosticAfter"] == before, reuse


def test_spc_same_acquisition_cache_reuse_does_not_create_missing_trace(cache_reuse_route):
    reuse = cache_reuse_route["cacheReuseWithoutProducerDiagnostic"]
    _assert_proved_cache_reuse(reuse)
    assert reuse["producerDiagnosticDigestBefore"] is None, reuse
    assert reuse["producerDiagnosticDigestAfter"] is None, reuse
    assert reuse["producerDiagnosticBefore"] is None, reuse
    assert reuse["producerDiagnosticAfter"] is None, reuse


def test_spc_the_real_cache_owner_refuses_a_foreign_task_and_generation(cache_refusal_route):
    """A foreign task or generation inherits NOTHING of the proved proof."""

    refusals = cache_refusal_route["cacheRefusals"]
    assert refusals["foreignTaskRefused"] is True, cache_refusal_route
    assert refusals["foreignGenerationRefused"] is True, cache_refusal_route
    assert refusals["ownProvenancePresent"] is True, cache_refusal_route


# ---------------------------------------------------------------------------
# The focused owner facts: the first refusal, the unreached stage, the atomic
# write failure, the isolation and the malformed or foreign record.
# ---------------------------------------------------------------------------


def test_spc_the_first_refusal_of_a_stage_wins_and_an_unreached_stage_stays_unknown(
    tmp_path,
):
    """A stage records its FIRST refusal and an unreached stage stays unknown."""

    trace = producer.ProducerTrace(task_id=TASK_ID)
    # The OWNER tuple of this execution: a record without it is no
    # evidence.
    trace.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    assert trace.stage_fact(producer.STAGE_QUALIFICATION)["outcome"] == producer.OUTCOME_UNREACHED
    trace.refuse(producer.STAGE_QUALIFICATION, producer.REFUSAL_QUALIFICATION_AUTHORITY)
    trace.refuse(producer.STAGE_QUALIFICATION, producer.REFUSAL_QUALIFICATION_CACHE)
    fact = trace.stage_fact(producer.STAGE_QUALIFICATION)
    assert fact["outcome"] == producer.OUTCOME_REFUSED
    assert fact["refusal"] == producer.REFUSAL_QUALIFICATION_AUTHORITY
    # A stage that was never reached stays unknown: never a success, never a
    # zero and never a refusal.
    other = trace.stage_fact(producer.STAGE_WRITE_COMPLETION)
    assert other["outcome"] == producer.OUTCOME_UNREACHED
    assert other["refusal"] == producer.REFUSAL_NONE
    # The record is written atomically under the OWN private root.
    private_root = _owned_private_root(tmp_path)
    record = trace.persist(private_root)
    assert record is not None
    stored = producer.read_producer_diagnostic(private_root, TASK_ID)
    assert stored is not None
    # The record is the v2 STABLE owner binding: the exact key set and NO
    # outline revision.
    assert set(stored) == set(producer.RECORD_KEYS), sorted(stored)
    assert "taskRevision" not in stored, sorted(stored)
    assert stored["schemaVersion"] == producer.SCHEMA_VERSION
    assert stored["stages"][producer.STAGE_QUALIFICATION]["refusal"] == (
        producer.REFUSAL_QUALIFICATION_AUTHORITY
    )
    assert stored["stages"][producer.STAGE_WRITE_COMPLETION]["outcome"] == (
        producer.OUTCOME_UNREACHED
    )


def test_spc_the_atomic_write_failure_and_the_never_reached_writer_are_distinguishable(
    tmp_path,
):
    """A failed write is NOT a writer that was never reached."""

    private_root = _owned_private_root(tmp_path)
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, SOURCE)
    authority = MediaInputAuthority(
        task_store=store,
        private_root=private_root,
    )
    # The private root is a FILE: the atomic write cannot succeed.
    blocked = tmp_path / "blocked-root"
    blocked.write_text("not a directory\n", encoding="utf-8")
    broken = MediaInputAuthority(task_store=store, private_root=blocked)
    trace = producer.ProducerTrace(task_id=TASK_ID)
    with pytest.raises(Exception):
        broken.record_source_consumption(
            TASK_ID, producer_trace=trace, **_valid_source_document_arguments()
        )
    fact = trace.stage_fact(producer.STAGE_WRITE_COMPLETION)
    assert fact["outcome"] == producer.OUTCOME_REFUSED, fact
    assert fact["refusal"] == producer.REFUSAL_WRITE_FAILED, fact
    # A writer that was never reached stays UNREACHED: it is not a failure.
    untouched = producer.ProducerTrace(task_id="media_task_" + "e" * 32)
    assert untouched.stage_fact(producer.STAGE_WRITE_COMPLETION)["outcome"] == (
        producer.OUTCOME_UNREACHED
    )


def test_spc_two_tasks_never_share_a_producer_record(tmp_path):
    """Two concurrent tasks keep their OWN producer record.

    The two identities are TWO CANONICAL owned task identities: the owner
    grammar is never weakened to make a case pass.
    """

    second_task_id = "media_task_" + "e" * 32
    private_root = _owned_private_root(tmp_path)
    first = producer.ProducerTrace(task_id=TASK_ID)
    second = producer.ProducerTrace(task_id=second_task_id)
    first.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    second.bind_owner_tuple(
        acquisition_record_id="mar_" + "2" * 32, source_identity=SOURCE,
    )
    first.reach(producer.STAGE_CALLBACK_DISPATCH)
    second.refuse(producer.STAGE_CALLBACK_DISPATCH, producer.REFUSAL_CALLBACK_NO_CACHE_ENTRY)
    first.persist(private_root)
    second.persist(private_root)
    stored_first = producer.read_producer_diagnostic(private_root, TASK_ID)
    stored_second = producer.read_producer_diagnostic(private_root, second_task_id)
    assert stored_first["stages"][producer.STAGE_CALLBACK_DISPATCH]["outcome"] == (
        producer.OUTCOME_REACHED
    )
    assert stored_second["stages"][producer.STAGE_CALLBACK_DISPATCH]["outcome"] == (
        producer.OUTCOME_REFUSED
    )
    # A foreign task id never reads the record of another task.
    assert producer.read_producer_diagnostic(private_root, "media_task_" + "9" * 32) is None


def test_spc_a_malformed_or_foreign_producer_record_is_refused(tmp_path):
    """A malformed or foreign record is refused as evidence, never filled in."""

    private_root = _owned_private_root(tmp_path)
    trace = producer.ProducerTrace(task_id=TASK_ID)
    trace.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    trace.reach(producer.STAGE_CALLBACK_DISPATCH)
    trace.persist(private_root)
    target = producer.producer_diagnostic_path(private_root, TASK_ID)
    # The malformed record is refused.
    target.write_text("{not json", encoding="utf-8")
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None


    # The foreign identity is refused: the record carries the EXACT v2 key
    # set and only its OWNER identity is foreign.
    target.write_text(
        json.dumps({
            "schemaVersion": producer.SCHEMA_VERSION,
            "taskId": "media_task_" + "8" * 32,
            "acquisitionRecordId": "mar_" + "1" * 32,
            "sourceIdentityDigest": "a" * 64,
            "observation": _producer_observation(),
            "stages": {
                stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
                for stage in producer.STAGES
            },
        }),
        encoding="utf-8",
    )
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The v1 record is refused: the stable owner binding carries NO outline
    # revision and no fallback exists.
    target.write_text(
        json.dumps({
            "schemaVersion": "navia-media-source-producer-diagnostic/v1",
            "taskId": TASK_ID,
            "taskRevision": None,
            "acquisitionRecordId": "mar_" + "1" * 32,
            "sourceIdentityDigest": "a" * 64,
            "stages": {
                stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
                for stage in producer.STAGES
            },
        }),
        encoding="utf-8",
    )
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None


def test_spc_the_python_admission_admits_the_versioned_predicates_only(tmp_path):
    """S6: the Python admission and the runner agree on the vocabulary.

    The versioned creation and observation predicates are admitted by the
    READER that the product itself uses, an unknown refusal and an unknown
    key are refused, and the previous record version keeps its own meaning.
    """

    private_root = _owned_private_root(tmp_path)
    target = producer.producer_diagnostic_path(private_root, TASK_ID)
    target.parent.mkdir(parents=True, exist_ok=True)

    def _record(**overrides) -> dict:
        record = {
            "schemaVersion": producer.SCHEMA_VERSION,
            "taskId": TASK_ID,
            "acquisitionRecordId": "mar_" + "1" * 32,
            "sourceIdentityDigest": "a" * 64,
            "observation": _producer_observation(),
            "stages": {
                stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
                for stage in producer.STAGES
            },
        }
        record.update(overrides)
        return record

    def _stages(**overrides) -> dict:
        stages = {
            stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
            for stage in producer.STAGES
        }
        stages.update(overrides)
        return stages

    # The versioned creation and observation predicates are admitted.
    for refusal in (
        producer.REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE,
        producer.REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE,
        producer.REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
        producer.REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_INVALID,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED,
        producer.REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED,
    ):
        target.write_text(
            json.dumps(_record(stages=_stages(pending_proof={
                "outcome": producer.OUTCOME_REFUSED,
                "refusal": refusal,
            }))),
            encoding="utf-8",
        )
        stored = producer.read_producer_diagnostic(private_root, TASK_ID)
        assert stored is not None, refusal
        assert stored["stages"]["pending_proof"]["refusal"] == refusal
    # An UNKNOWN key is refused.
    target.write_text(json.dumps({**_record(), "unexpected": True}), encoding="utf-8")
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # The PREVIOUS record version is NOT the current contract: it is
    # refused as current evidence.
    target.write_text(
        json.dumps(_record(schemaVersion="navia-media-source-producer-diagnostic/v2")),
        encoding="utf-8",
    )
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # An UNKNOWN refusal is refused.
    target.write_text(
        json.dumps(_record(stages=_stages(pending_proof={
            "outcome": producer.OUTCOME_REFUSED,
            "refusal": "pending_proof_unknown",
        }))),
        encoding="utf-8",
    )
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None


def test_spc_the_private_observation_object_is_admitted_only_in_its_exact_shape(tmp_path):
    """The v4 observation object is an EXACT private fact.

    The current record carries ONE exact observation object: the closed
    descriptor state, the closed phase, the closed exception family and
    the closed cause class with the two nonnegative boundary counters.  An
    unknown key, an unknown enum, a negative counter and a completed count
    above the entered count are refused, and the HISTORICAL v3 record is
    never read as the current contract.
    """

    private_root = _owned_private_root(tmp_path)
    target = producer.producer_diagnostic_path(private_root, TASK_ID)
    target.parent.mkdir(parents=True, exist_ok=True)

    def _record(**overrides) -> dict:
        record = {
            "schemaVersion": producer.SCHEMA_VERSION,
            "taskId": TASK_ID,
            "acquisitionRecordId": "mar_" + "1" * 32,
            "sourceIdentityDigest": "a" * 64,
            "observation": _producer_observation(),
            "stages": {
                stage: {"outcome": producer.OUTCOME_REACHED, "refusal": producer.REFUSAL_NONE}
                for stage in producer.STAGES
            },
        }
        record.update(overrides)
        return record

    def _write(record: dict) -> None:
        target.write_text(json.dumps(record), encoding="utf-8")

    # The EXACT current record with its observation is admitted.
    _write(_record())
    stored = producer.read_producer_diagnostic(private_root, TASK_ID)
    assert stored is not None
    assert stored["observation"]["descriptorState"] == producer.OBSERVATION_DESCRIPTOR_NOT_CHECKED
    assert stored["observation"]["enteredCount"] == 0
    # An observation with an UNKNOWN key is refused.
    _write(_record(observation={**_producer_observation(), "unexpected": True}))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # An observation with an UNKNOWN enum value is refused.
    _write(_record(observation=_producer_observation(descriptorState="guessed")))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    _write(_record(observation=_producer_observation(lastObservationPhase="guessed")))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    _write(_record(observation=_producer_observation(exceptionFamily="guessed")))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    _write(_record(observation=_producer_observation(causeClass="guessed")))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # A NEGATIVE counter and a completed count above the entered count are
    # refused: the counters are boundary counts and never a guess.
    _write(_record(observation=_producer_observation(enteredCount=-1)))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    _write(_record(observation=_producer_observation(enteredCount=1, completedCount=2)))
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # A MISSING observation object is refused by the current contract.
    incomplete = _record()
    del incomplete["observation"]
    _write(incomplete)
    assert producer.read_producer_diagnostic(private_root, TASK_ID) is None
    # Neither historical version is upgraded to current v6 evidence.
    for version in (producer.HISTORICAL_SCHEMA_VERSION, producer.OLDER_SCHEMA_VERSION,
                    producer.OLDEST_SCHEMA_VERSION):
        historical = _record(schemaVersion=version)
        if version == producer.OLDER_SCHEMA_VERSION:
            # The v4 record carries the observation object without the
            # transport facts.
            historical["observation"].pop("transport")
        elif version == producer.OLDEST_SCHEMA_VERSION:
            # The v3 record carries no observation object at all.
            historical.pop("observation")
        _write(historical)
        assert producer.read_producer_diagnostic(private_root, TASK_ID) is None


def test_spc_the_production_launch_boundary_forwards_the_scrubbed_environment(tmp_path):
    """The ACTUAL production launch boundary is proved, not assumed.

    The REAL production ``_run`` executes a benign owned child and the
    child reports its OWN environment and working directory.  The
    EMPTINESS is the OWNER's environment: the qualified guard may give
    the child its OWN disabled roots and that difference is recorded and
    it is never called the unchanged owner environment.
    """

    owner = _real_downloader(tmp_path)
    observed = fixture.run_production_launch_composition(tmp_path, owner)
    child_env = observed["childReportedEnvironment"]
    owner_env = observed["ownerBoundEnvironment"]
    # The production owner hands a SCRUBBED environment to every child.
    assert owner_env["HOME"] == "", owner_env
    assert owner_env["XDG_CONFIG_HOME"] == "", owner_env
    assert owner_env["PYTHONNOUSERSITE"] == "1", owner_env
    # The PATH is the owner's own PATH and the child did not inherit the
    # test parent's HOME.
    assert child_env.get("PATH") == owner_env["PATH"], child_env
    assert observed["inheritedParentHome"] != child_env.get("HOME") or not observed["inheritedParentHome"]
    # The working directory is the ACTUAL one of the launch.
    assert observed["childReportedWorkingDirectory"] == observed["parentWorkingDirectory"]
    # The difference between the owner-bound environment and the child's
    # ACTUAL report is recorded and never hidden.
    assert isinstance(observed["environmentDifferences"], list)
    guard_root = os.environ.get("NAVIA_VALIDATION_GUARD_ROOT")
    if guard_root:
        # The QUALIFIED GUARD owns the startup of the child and it gives
        # the child its OWN disabled roots: the difference is a fact and
        # it is never the unchanged owner environment.
        assert observed["environmentDifferences"], observed
        assert child_env.get("PYTHONNOUSERSITE") == "1", child_env
        _assert_qualified_child_guard(observed["childReportedGuard"], child_env)
    else:
        # WITHOUT the guard the child carries the OWNER values unchanged.
        assert child_env.get("HOME") == "", child_env
        assert child_env.get("XDG_CONFIG_HOME") == "", child_env
def test_spc_the_versioned_selected_source_parser_refuses_a_duplicate_key():
    """D4: a DUPLICATE key is never a versioned selected source.

    The strict bounded duplicate-rejecting owner parses the document: the
    MATCHING completed projection is admitted and a document with a
    duplicated key is refused by BOTH version parsers.  The document is
    never repaired and never accepted as another version.
    """

    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
        YtDlpMediaDownloader,
    )

    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    formats = [{
        "format_id": "80", "vcodec": "avc1.640028", "acodec": None,
        "width": 64, "height": 48, "protocol": "https",
    }]
    document = {
        "schemaVersion": "navia-selected-source/internal-v2",
        "adapterId": identity.adapter_id, "bvid": identity.media_id,
        "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
        "partIndex": identity.part_index, "selectedFormatIds": ["80"],
        "selectionProfile": "single-container-audio-unknown/v1",
        "selectedDeclaration": {
            "formatId": "80", "videoCodec": "avc1.640028", "audioCodec": None,
            "width": 64, "height": 48, "protocolClass": "direct-http",
        },
    }
    output = "NAVIA_SOURCE_ID:" + json.dumps(document)
    # The MATCHING completed projection is admitted.
    profile = YtDlpMediaDownloader._selected_source_profile(output, identity, formats)
    assert profile is not None, profile
    assert profile["selectionProfile"] == "single-container-audio-unknown/v1"
    assert profile["selectedDeclaration"]["audioCodec"] is None
    assert YtDlpMediaDownloader._selected_source_version(output) == (
        "navia-selected-source/internal-v2"
    )
    # A DUPLICATED key is refused by the strict owner: neither parser
    # repairs it and neither admits it.  The document carries the REAL
    # prefix and is otherwise a VALID matching document, so the refusal
    # proves the duplicate detection and never a missing prefix.
    duplicated = (
        "NAVIA_SOURCE_ID:" + json.dumps(document)[:-1]
        + ', "selectedFormatIds": ["80"]}'
    )
    assert YtDlpMediaDownloader._selected_source_profile(duplicated, identity, formats) is None
    assert YtDlpMediaDownloader._selected_source_version(duplicated) is None


def test_spc_the_formats_and_the_single_projections_are_disjoint_owners():
    """The FORMAT and the SINGLE projections never overlap.

    The EXACT empty FORMATS array is the pinned sentinel of a selection
    without a requested-format list and it consumes ONE independently
    valid SINGLE projection.  A NONEMPTY FORMATS array is AUTHORITATIVE
    and it never falls back to the SINGLE, and a missing, a malformed or
    a wrong-type FORMATS is NEVER that sentinel: no projection byte is
    normalized, substituted or repaired.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
        YtDlpMediaDownloader,
    )

    parse = YtDlpMediaDownloader._selected_format_documents
    single = {
        "format_id": "80", "vcodec": "avc1.640028", "acodec": None,
        "width": 64, "height": 48, "protocol": "https",
    }
    pair = [dict(single), dict(single, format_id="30280")]
    single_line = "NAVIA_SINGLE:" + json.dumps(single)
    # The EXACT empty array consumes ONE independently valid SINGLE.
    assert parse("NAVIA_FORMATS:[]\n" + single_line) == [single]
    # A NONEMPTY array is authoritative: the SINGLE is never consulted.
    assert parse("NAVIA_FORMATS:" + json.dumps(pair) + "\n" + single_line) == pair
    # A MISSING, a MALFORMED and a WRONG-TYPE FORMATS are never the
    # sentinel: the SINGLE is never substituted for them.
    assert parse(single_line) is None
    assert parse("NAVIA_FORMATS:{not json\n" + single_line) is None
    assert parse('NAVIA_FORMATS:{"a": 1}\n' + single_line) is None
    # A REPEATED projection is never a selection.
    assert parse("NAVIA_FORMATS:[]\nNAVIA_FORMATS:[]\n" + single_line) is None
    # The EXACT empty array without an independently valid SINGLE refuses.
    assert parse("NAVIA_FORMATS:[]") is None
    assert parse("NAVIA_FORMATS:[]\nNAVIA_SINGLE:{not json") is None
    # A SINGLE projection that is not an object is never consumed.
    assert parse("NAVIA_FORMATS:[]\nNAVIA_SINGLE:[]") is None


def test_spc_the_selected_id_agreement_is_independent_of_the_profile_eligibility():
    """The ID agreement and the profile eligibility are DIFFERENT facts.

    A versioned document whose source, part and selected ids agree is a
    TRUE agreement even when the profile itself is ineligible: the other
    profile constraints never relabel the ids and an agreement that was
    not evaluated stays unknown.
    """

    _assert_selected_id_agreement()


def _assert_selected_id_agreement() -> None:
    """The ACTUAL agreement and eligibility of ONE versioned selection."""

    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
        YtDlpMediaDownloader,
    )

    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    formats = [{
        "format_id": "80", "vcodec": "avc1.640028", "acodec": None,
        "width": 64, "height": 48, "protocol": "https",
    }]
    document = {
        "schemaVersion": "navia-selected-source/internal-v2",
        "adapterId": identity.adapter_id, "bvid": identity.media_id,
        "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
        "partIndex": identity.part_index, "selectedFormatIds": ["80"],
        "selectionProfile": "single-container-audio-unknown/v1",
        "selectedDeclaration": {
            "formatId": "80", "videoCodec": "avc1.999999", "audioCodec": None,
            "width": 64, "height": 48, "protocolClass": "direct-http",
        },
    }
    output = "NAVIA_SOURCE_ID:" + json.dumps(document)
    # The profile is INELIGIBLE: the declared video codec does not match
    # the completed projection.
    assert YtDlpMediaDownloader._selected_source_profile(output, identity, formats) is None
    # The source, part and selected ids AGREE: the agreement is never a
    # false one because of another profile constraint.
    assert YtDlpMediaDownloader._selected_source_identity_agrees(
        output, identity, formats,
    ) is True
    # A FOREIGN source never agrees.
    other = MediaIdentity("bilibili", "BV11other", "41828944992", "p1", 1, 1, 1.2)
    assert YtDlpMediaDownloader._selected_source_identity_agrees(
        output, other, formats,
    ) is False
    # An ABSENT or a malformed document is not evaluated at all.
    assert YtDlpMediaDownloader._selected_source_identity_agrees(
        "", identity, formats,
    ) is None
    assert YtDlpMediaDownloader._selected_source_identity_agrees(
        "NAVIA_SOURCE_ID:{not json", identity, formats,
    ) is None
    # A DIFFERENT selected id never agrees.
    other_ids = dict(document, selectedFormatIds=["81"])
    assert YtDlpMediaDownloader._selected_source_identity_agrees(
        "NAVIA_SOURCE_ID:" + json.dumps(other_ids), identity, formats,
    ) is False


def _spawn_owned_child(command: list[str]) -> object:
    """Start ONE owned child through the EXISTING production seam.

    The seam records the OWNED group at the successful spawn and the
    accessor stays strict: the ownership metadata is never injected by
    hand and the child is never started through a raw ``Popen``.  The seam
    uses no instance state, so the REAL owner method is called on a bare
    instance of the REAL class.
    """

    owner = object.__new__(YtDlpMediaDownloader)
    return _PRODUCTION_SPAWN_PROCESS(
        owner,
        list(command),
        env={
            "PATH": os.environ.get("PATH", ""), "HOME": "",
            "XDG_CONFIG_HOME": "", "PYTHONNOUSERSITE": "1",
        },
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=False,
    )


def test_spc_the_conservative_owned_group_check_reaches_the_actual_known_group():
    """The custody group check reaches the ACTUAL production owner.

    The NEW conservative helper has its OWN name: the legacy fixture
    helper takes a LIST of pids and treats an unreadable group as an
    absence, so it is never the closure proof of the custody.
    """

    import signal

    process = _spawn_owned_child([sys.executable, "-c", "import time; time.sleep(30)"])
    group = None
    try:
        # The EXACT recorded owned group of the successful production spawn.
        group = YtDlpMediaDownloader._owned_group_of(process)
        assert group == process.pid
        # The NEW helper reaches the ACTUAL production owner with the
        # known group and it never raises.
        assert fixture._conservative_owned_group_alive(group) is True
    finally:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except OSError:
            pass
        process.wait(timeout=5)
    # The known group is gone and the conservative check says so.
    assert fixture._conservative_owned_group_alive(group) is False
    # The LEGACY helper keeps its own list semantics and its unrelated
    # callers are unchanged.
    assert fixture._owned_group_alive([group]) is False


def _prepare_fault_attempt(tmp_path, monkeypatch, *, attempt_id: str):
    """A FRESH exclusive attempt scope, the REAL journal and a REAL birth.

    Every setup uses its OWN exclusive scope id: the journal is created
    exclusively and a reused scope never appends to an existing journal.
    The birth is a REAL owned child of the production spawn seam.
    """

    import signal

    scope = tmp_path / f"scope-{attempt_id}"
    scope.mkdir(mode=0o700)
    monkeypatch.setenv(fixture.CUSTODY_SCOPE_VARIABLE, str(scope))
    monkeypatch.setenv(fixture.CUSTODY_OWNED_ROOT_VARIABLE, str(tmp_path))
    monkeypatch.setenv(fixture.CUSTODY_ATTEMPT_VARIABLE, attempt_id)
    monkeypatch.setenv(fixture.CUSTODY_RUN_VARIABLE, f"s5-run-{attempt_id}")
    monkeypatch.setenv(fixture.CUSTODY_BINDING_VARIABLE, "b" * 64)
    custody = fixture._open_attempt_custody()
    assert custody is not None
    process = _spawn_owned_child([sys.executable, "-c", "import time; time.sleep(30)"])
    try:
        fixture._custody_spawn(process)
        assert custody.births
        os.killpg(process.pid, signal.SIGKILL)
        process.wait(timeout=5)
        fixture._custody_terminal(process)
    finally:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait(timeout=5)
    assert len(custody.terminals) == 1
    assert len(custody.qualified_terminals()) == 1
    work = tmp_path / f"work-{attempt_id}"
    work.mkdir()
    (work / "case-readiness-observations.json").write_text("{}", encoding="utf-8")
    return custody, scope, work


def _settle_control_thread(stop_state: dict) -> bool:
    """The ACTUAL settled prerequisite of the controlled stop thread.

    A REAL thread is started and REALLY joined: the joined flag is the
    real termination of a thread and it is never an assigned intent.
    """

    import threading

    thread = threading.Thread(target=lambda: None, daemon=True)
    thread.start()
    thread.join(timeout=5)
    joined = not thread.is_alive()
    stop_state["threadJoined"] = joined
    return joined


def _run_real_finality(tmp_path, monkeypatch, *, attempt_id: str) -> dict:
    """The REAL finality of ONE fresh attempt.

    The REAL journal, the REAL finalizer, the REAL cleanup boundary and the
    REAL stop state are used, and the settled prerequisite of the control
    thread is established by a REALLY joined thread.
    """

    custody, scope, work = _prepare_fault_attempt(
        tmp_path, monkeypatch, attempt_id=attempt_id,
    )
    observations = {"case": "readiness", "stages": []}
    stop_state = fixture._open_stop_state()
    assert _settle_control_thread(stop_state) is True
    fixture._finalize_attempt(custody, stop_state, observations, work=work, case="readiness")
    journal = (scope / fixture.CUSTODY_FILE_NAME).read_text(encoding="utf-8")
    records = [json.loads(line) for line in journal.splitlines() if line.strip()]
    final_path = scope / fixture.CUSTODY_FINAL_FILE_NAME
    final = json.loads(final_path.read_text(encoding="utf-8")) if final_path.exists() else None
    return {
        "scope": scope, "work": work, "records": records,
        "final": final, "observations": observations,
    }


def test_spc_the_final_journal_fsync_refusal_never_admits_the_closed_custody(
    tmp_path, monkeypatch,
):
    """The FINAL append failure is negative even when its bytes are written.

    The REAL journal, the REAL finalizer and the REAL cleanup boundary are
    invoked and ONLY the journal's fsync boundary is refused: the closed
    scope bytes remain readable and the final admitted qualification still
    cannot pass.
    """

    import os as os_module

    # The NO-FAULT baseline: the REAL owners close the scope and the final
    # qualification is admitted.
    control = _run_real_finality(tmp_path, monkeypatch, attempt_id="control-fsync")
    assert control["final"]["custodyState"] == "closed", control["final"]
    assert control["final"]["custodyReason"] == "none", control["final"]
    assert control["final"]["resultPersisted"] is True, control["final"]
    assert control["final"]["workRootRemoved"] is True, control["final"]
    assert control["final"]["ackWritten"] is True, control["final"]
    assert control["final"]["custodyFailure"] is None, control["final"]
    assert control["records"][-1]["event"] == "scope_closed", control["records"][-1]
    assert control["records"][-1]["cleanupState"] == "closed", control["records"][-1]
    assert control["records"][-1]["reason"] == "none", control["records"][-1]
    assert not control["work"].exists()

    class _RefusingJournalFsync:
        def __getattr__(self, name):
            return getattr(os_module, name)

        def fsync(self, descriptor):
            try:
                target = os_module.readlink(f"/proc/self/fd/{descriptor}")
            except OSError:
                target = ""
            if target.endswith(fixture.CUSTODY_FILE_NAME):
                # ONLY the FINAL scope record is refused: the earlier
                # journal records are fsynced normally.
                try:
                    lines = Path(target).read_text(encoding="utf-8").splitlines()
                    last = json.loads(lines[-1]) if lines else {}
                except (OSError, ValueError):
                    last = {}
                if last.get("event") == "scope_closed":
                    raise OSError("the journal fsync boundary is refused")
            return os_module.fsync(descriptor)

    monkeypatch.setattr(fixture, "os", _RefusingJournalFsync())
    fault = _run_real_finality(tmp_path, monkeypatch, attempt_id="fsync-fault")
    # The RAW final record really is the CLOSED one: its bytes were
    # written BEFORE the fsync refusal.
    final_record = fault["records"][-1]
    assert final_record["event"] == "scope_closed", final_record
    assert final_record["cleanupState"] == "closed", final_record
    assert final_record["reason"] == "none", final_record
    # The final qualification SEPARATELY fails with the exact latch.
    assert fault["final"]["custodyState"] == "failed", fault["final"]
    assert fault["final"]["custodyFailure"] == "custody_append_failed", fault["final"]
    # The ORIGINAL product outcome is preserved: the route observations are
    # untouched by the finality.
    assert fault["observations"]["stages"] == []


def test_spc_the_work_root_cleanup_failure_never_admits_the_closed_custody(
    tmp_path, monkeypatch,
):
    """The EXACT work-root cleanup failure is negative.

    The REAL finalizer and the REAL cleanup boundary are invoked and ONLY
    the remove boundary is refused: the work root stays, the custody is
    failed and the final admitted qualification cannot pass.
    """

    import shutil as shutil_module

    # The NO-FAULT baseline: the REAL owners close the scope and the final
    # qualification is admitted.
    control = _run_real_finality(tmp_path, monkeypatch, attempt_id="control-remove")
    assert control["final"]["custodyState"] == "closed", control["final"]
    assert control["final"]["custodyReason"] == "none", control["final"]
    assert control["final"]["workRootRemoved"] is True, control["final"]
    assert control["final"]["custodyFailure"] is None, control["final"]
    assert not control["work"].exists()

    class _RefusingRemove:
        def __getattr__(self, name):
            return getattr(shutil_module, name)

        def rmtree(self, path, **kwargs):
            raise OSError("the remove boundary is refused")

    monkeypatch.setattr(fixture, "shutil", _RefusingRemove())
    fault = _run_real_finality(tmp_path, monkeypatch, attempt_id="remove-fault")
    # The cleanup-specific rejection: the work root is still there.
    assert fault["work"].exists()
    assert fault["final"]["workRootRemoved"] is False, fault["final"]
    assert fault["final"]["custodyState"] == "failed", fault["final"]
    assert fault["final"]["custodyReason"] == "cleanup_failed", fault["final"]
    # The OTHER prerequisites pass: the journal closed and the result was
    # persisted.
    assert fault["final"]["resultPersisted"] is True, fault["final"]
    assert fault["final"]["ackWritten"] is True, fault["final"]
    assert fault["final"]["custodyFailure"] is None, fault["final"]
    assert fault["records"][-1]["event"] == "scope_closed", fault["records"][-1]
    assert fault["records"][-1]["cleanupState"] == "failed", fault["records"][-1]
    assert fault["records"][-1]["reason"] == "cleanup_failed", fault["records"][-1]
    # The ORIGINAL product outcome is preserved.
    assert fault["observations"]["stages"] == []


# ---------------------------------------------------------------------------
# The focused owner facts of the R2, R3 and R4 corrections.
# ---------------------------------------------------------------------------

def _owned_authority(tmp_path: Path) -> MediaInputAuthority:
    """The REAL authority over an OWNED private root."""

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, SOURCE)
    private_root = tmp_path / "product-evidence"
    private_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    return MediaInputAuthority(task_store=store, private_root=private_root)


def _real_downloader(tmp_path: Path, **overrides) -> object:
    """A REAL downloader with the PINNED tools of an OWNED tool root."""

    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
        YtDlpMediaDownloader,
    )
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import (
        TaskArtifactSandbox,
    )
    from navia_runtime.modules.media_companion.dependencies import catalog

    owned = fixture.prepare_owned_roots(tmp_path / "owned")
    tool_root = Path(owned[fixture.TOOL_ROOT_VARIABLE])
    fixture.materialize_pinned_tool(tool_root)
    tool = (
        tool_root / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )
    arguments = {
        "yt_dlp": tool,
        "yt_dlp_sha256": catalog.YT_DLP_EXPECTED_SHA256,
        "ffmpeg": Path(catalog.FFMPEG_DEFAULT_PATH),
        "ffmpeg_sha256": catalog.FFMPEG_SHA256,
    }
    arguments.update(overrides)
    return YtDlpMediaDownloader(
        TaskArtifactSandbox(tmp_path / "sandbox"), **arguments
    )


def test_spc_a_malformed_context_never_changes_the_legacy_outcome(tmp_path):
    """A malformed acquisition context is nonfatal for the legacy owner.

    The REAL branch is entered: the recorder and the REAL media cache are
    BOTH configured, so the diagnostic bind of the acquisition record id
    really happens inside the original best-effort boundary.  A context
    that carries no acquisition record id can never raise where the legacy
    recorder returned and the recorder is never called.
    """

    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
        YtDlpMediaDownloader,
    )
    from navia_runtime.modules.media_companion.acquisition.task_artifacts import (
        TaskArtifactSandbox,
    )
    from navia_runtime.modules.media_companion.dependencies import catalog
    from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache

    # The PINNED downloader of an OWNED tool root and the PINNED system
    # ffmpeg: the tool binding is never weakened for a case.
    owned = fixture.prepare_owned_roots(tmp_path / "owned")
    tool_root = Path(owned[fixture.TOOL_ROOT_VARIABLE])
    fixture.materialize_pinned_tool(tool_root)
    tool = (
        tool_root / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )
    downloader = YtDlpMediaDownloader(
        TaskArtifactSandbox(tmp_path / "sandbox"),
        yt_dlp=tool,
        yt_dlp_sha256=catalog.YT_DLP_EXPECTED_SHA256,
        ffmpeg=Path(catalog.FFMPEG_DEFAULT_PATH),
        ffmpeg_sha256=catalog.FFMPEG_SHA256,
    )
    # The REAL media cache with a REAL entry of THIS source identity: the
    # refusal under test is caused by the malformed context alone.
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    source_identity = "portal:bilibili:BV11binding:41828944992:p1"
    cache.get_or_create(source_identity, lambda path: path.write_bytes(b"raw media bytes\n"))
    assert cache.lookup_exact(source_identity) is not None
    recorded: list[dict] = []
    downloader._media_cache = cache
    downloader._consumption_recorder = lambda **kwargs: recorded.append(kwargs)
    # The owner returns a MALFORMED context: it carries no acquisition
    # record id.
    downloader._acquisition_context_provider = lambda task_id: {
        "dependencyGeneration": "depgen_" + "b" * 64,
        "consentRevision": 1,
    }
    trace = producer.ProducerTrace(task_id=TASK_ID)
    identity = MediaIdentity("bilibili", "BV11binding", "41828944992", "p1", 1, 1, 1.0)
    # The legacy outcome stands: the call returns and it never raises.
    downloader._record_consumption(
        TASK_ID, identity, tmp_path / "raw", producer_trace=trace,
    )
    fact = trace.stage_fact(producer.STAGE_CALLBACK_DISPATCH)
    assert fact["outcome"] == producer.OUTCOME_REFUSED, fact
    # The refusal is the malformed-context branch itself and NOT the
    # not-configured refusal: the recorder and the cache were configured.
    assert fact["refusal"] == producer.REFUSAL_CALLBACK_UNEXPECTED, fact
    # The legacy recorder was never called: the diagnostic changed no
    # legacy outcome.
    assert recorded == [], recorded


def test_spc_the_mapping_write_failure_is_observed_and_the_document_survives(tmp_path):
    """The SECOND actual write is observed and the FIRST artifact survives."""

    authority = _owned_authority(tmp_path)
    private_root = Path(authority._private_root)
    arguments = _valid_source_document_arguments()
    binding_id = arguments["source_binding_id"]
    # The REAL mapping receipt of the frozen contract: the second actual
    # write really executes.
    receipt = _real_mapping_receipt()
    # The mapping path is a NON-EMPTY DIRECTORY: the second actual write
    # fails with a real filesystem refusal.
    mapping_path = (
        private_root / "source-consumption" / TASK_ID / f"{binding_id}.mapping.json"
    )
    mapping_path.parent.mkdir(parents=True, exist_ok=True)
    mapping_path.mkdir()
    (mapping_path / "occupied").write_text("occupied\n", encoding="utf-8")
    trace = producer.ProducerTrace(task_id=TASK_ID)
    with pytest.raises(OSError):
        authority.record_source_consumption(
            TASK_ID, producer_trace=trace, mapping_receipt=receipt, **arguments,
        )
    fact = trace.stage_fact(producer.STAGE_WRITE_COMPLETION)
    assert fact["outcome"] == producer.OUTCOME_REFUSED, fact
    assert fact["refusal"] == producer.REFUSAL_WRITE_MAPPING_FAILED, fact
    # The source document IS present: the partial outcome is never a default.
    receipt = private_root / "source-consumption" / TASK_ID / f"{binding_id}.json"
    assert receipt.is_file(), receipt


def test_spc_a_linked_ancestor_refuses_the_write_and_changes_nothing(tmp_path):
    """An installed ancestor link can never redirect the diagnostic write.

    The refused record is ADMISSIBLE: it carries the same valid owner tuple
    as the established cold writer positive, so the refusal below is caused
    by the LINK and never by the admission of an unbound record.
    """

    authority = _owned_authority(tmp_path)
    private_root = Path(authority._private_root)
    sentinel = tmp_path / "sentinel.txt"
    sentinel.write_text("external bytes\n", encoding="utf-8")
    outside = tmp_path / "outside"
    outside.mkdir()
    # The producer directory is a LINK to an outside directory.
    (private_root / "source-producer").symlink_to(outside, target_is_directory=True)
    trace = producer.ProducerTrace(task_id=TASK_ID)
    # The SAME valid owner tuple as the established cold writer positive.
    trace.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    # The record IS admissible: the refusal is the PATH boundary and never
    # the admission of an unbound record.
    assert producer.record_is_admissible(trace.snapshot()) is True
    assert trace.persist(private_root) is None
    assert list(outside.iterdir()) == [], list(outside.iterdir())
    # A MALFORMED direct task identity is dropped NONFATAL: the private
    # diagnostic is never written outside the owned root and the bytes
    # outside are unchanged.
    for malformed in (
        "../escape",
        "media_task_../../escape",
        "/absolute/task",
        "",
        "media_task_short",
    ):
        malformed_trace = producer.ProducerTrace(task_id=malformed)
        # The owner identity is PRESENT: the refusal of this input is
        # specifically the canonical task admission and never a missing
        # identity.
        malformed_trace.bind_owner_tuple(
            acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
        )
        assert malformed_trace.acquisition_record_id == "mar_" + "1" * 32
        assert producer.record_is_admissible(malformed_trace.snapshot()) is False
        # The canonical task identity is the ONLY difference: the very same
        # record with a canonical task identity is admitted.
        assert producer.record_is_admissible(
            {**malformed_trace.snapshot(), "taskId": TASK_ID}
        ) is True
        # The refusal is NONFATAL and never a filesystem operation: this
        # intentionally invalid input does not reach the filesystem.
        assert malformed_trace.persist(private_root) is None, malformed
    assert list(outside.iterdir()) == [], list(outside.iterdir())
    assert sentinel.read_text(encoding="utf-8") == "external bytes\n"
    # NO escaped artifact exists anywhere under the owned roots: the
    # malformed identity never produced a file outside the owned root.
    assert [path.name for path in tmp_path.rglob("*escape*")] == [], [
        str(path) for path in tmp_path.rglob("*escape*")
    ]
    # ONLY the test's own link is removed: the SAME original admissible
    # trace then really persists and the production reader really reads it
    # back.  The link is therefore causal for the refusal above.
    (private_root / "source-producer").unlink()
    assert trace.persist(private_root) is not None
    stored = producer.read_producer_diagnostic(private_root, TASK_ID)
    assert stored is not None
    assert stored["acquisitionRecordId"] == "mar_" + "1" * 32
    assert stored["stages"][producer.STAGE_CALLBACK_DISPATCH]["outcome"] == (
        producer.OUTCOME_UNREACHED
    )
    # The EXTERNAL bytes are still unchanged by the whole case.
    assert sentinel.read_text(encoding="utf-8") == "external bytes\n"
    assert list(outside.iterdir()) == [], list(outside.iterdir())


def test_spc_the_cold_creation_of_a_fresh_task_directory_still_works(tmp_path):
    """A cold task directory is created by the OWNER itself.

    The linked-ancestor refusal never drops a normal cold diagnostic: the
    owner creates its own directory and no fixture pre-creates it.
    """

    authority = _owned_authority(tmp_path)
    private_root = Path(authority._private_root)
    cold = producer.ProducerTrace(task_id="media_task_" + "d" * 32)
    cold.bind_owner_tuple(
        acquisition_record_id="mar_" + "1" * 32, source_identity=SOURCE,
    )
    assert cold.persist(private_root) is not None
    stored = producer.read_producer_diagnostic(private_root, "media_task_" + "d" * 32)
    assert stored is not None
    assert stored["taskId"] == "media_task_" + "d" * 32
    assert stored["stages"][producer.STAGE_PENDING_PROOF]["outcome"] == (
        producer.OUTCOME_UNREACHED
    )


def test_spc_premux_the_current_capsule_is_the_exact_nine_field_shape():
    """The CURRENT capsule is the EXACT nine-field shape.

    The CURRENT private failure capsule carries its own schema, its own
    invocation identity, the operation that was really entered, the
    actual exception family, the true owner's cause class, the owner's
    own code, the explicit catalog predicate, the direct wrapped family
    and the digest of the catalog that was really read.  There is never
    an old-or-new key union and it never carries an exception content.
    """

    error = ValueError("SYNTHETIC private /owned/input Cookie SESSDATA Provider response body")
    raw = producer.encode_premux_failure(error, operation="merge_observation", invocation_id="d" * 32)
    document = json.loads(raw)
    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    assert set(document) == set(producer.PREMUX_FAILURE_KEYS)
    assert document["schemaVersion"] == producer.PREMUX_FAILURE_SCHEMA
    assert document["invocationId"] == "d" * 32
    assert document["operation"] == "merge_observation"
    assert document["exceptionFamily"] == "value" and document["causeClass"] == "untagged"
    # A FOREIGN owner code and a FOREIGN predicate stay null: they are
    # never invented and never copied.
    assert document["ownerCode"] is None and document["predicateCode"] is None
    assert document["wrappedExceptionFamily"] is None
    assert document["catalogSha256"] == catalog["sha256"]
    assert len(raw) <= producer.PREMUX_FAILURE_MAXIMUM_BYTES
    assert all(value not in raw.decode() for value in (
        "SYNTHETIC", "/owned/input", "Cookie", "SESSDATA", "Provider"))


def test_spc_premux_the_current_capsule_binds_the_actual_owner_and_predicate():
    """The CURRENT capsule binds the ACTUAL owner and the ACTUAL predicate.

    The owner code of a predicate is the code that its OWN catalog row
    declares and the catalog digest is the digest of the catalog that was
    really read: a foreign owner code and a merely well-formed caller
    digest are refused.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    row = catalog["rows"]["t001"]
    error = timeline.TimelineProvenanceError(
        row["expectedOwnerCode"], "SYNTHETIC", cause="clock_invalid", predicate_code="t001")
    raw = producer.encode_premux_failure(error, operation="merge_observation", invocation_id="d" * 32)
    document = json.loads(raw)
    assert document["ownerCode"] == row["expectedOwnerCode"]
    assert document["predicateCode"] == "t001"
    assert document["exceptionFamily"] == "timeline" and document["causeClass"] == "invalid"
    assert document["catalogSha256"] == catalog["sha256"]
    assert producer.premux_failure_is_admissible(
        document, expected_invocation_id="d" * 32, descriptor_bound=True, encoded_size=len(raw))
    # A predicate with a FOREIGN owner code is refused.
    foreign = dict(document, ownerCode=producer.OWNER_CODE_SOURCE_UNAVAILABLE)
    assert not producer.premux_failure_is_admissible(
        foreign, expected_invocation_id="d" * 32, descriptor_bound=True, encoded_size=len(raw))
    # A merely well-formed caller digest is refused: the digest is the
    # digest of the catalog that was really read.
    rehashed = dict(document, catalogSha256="0" * 64)
    assert not producer.premux_failure_is_admissible(
        rehashed, expected_invocation_id="d" * 32, descriptor_bound=True, encoded_size=len(raw))


def test_spc_premux_a_foreign_owner_attribute_stays_null_and_is_never_copied():
    """A FOREIGN code or a FOREIGN attribute never becomes a private fact.

    The owner code is the code of the refusing owner: an unknown code
    stays null and the unknown attribute of the error is never copied.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    error = timeline.TimelineProvenanceError(
        "SYNTHETIC_FOREIGN_CODE", "SYNTHETIC", cause="clock_invalid")
    error.foreign_attribute = "SYNTHETIC"
    document = json.loads(producer.encode_premux_failure(
        error, operation="merge_observation", invocation_id="d" * 32))
    assert document["ownerCode"] is None and document["predicateCode"] is None
    assert document["exceptionFamily"] == "timeline" and document["causeClass"] == "invalid"
    assert "SYNTHETIC" not in json.dumps(document)


def test_spc_premux_the_wrapped_family_is_the_direct_cause_only():
    """The wrapped family is the DIRECT cause of the refusal.

    An IMPLICIT context is not the fact: it is the exception that the
    interpreter chained, never the direct cause of the refusal.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    error = timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "SYNTHETIC")
    try:
        try:
            raise OSError("SYNTHETIC implicit context")
        except OSError:
            raise error
    except timeline.TimelineProvenanceError as raised:
        implicit = json.loads(producer.encode_premux_failure(
            raised, operation="merge_observation", invocation_id="d" * 32))
    assert implicit["wrappedExceptionFamily"] is None
    direct = timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "SYNTHETIC")
    try:
        try:
            raise OSError("SYNTHETIC direct cause")
        except OSError as cause:
            raise direct from cause
    except timeline.TimelineProvenanceError as raised:
        explicit = json.loads(producer.encode_premux_failure(
            raised, operation="merge_observation", invocation_id="d" * 32))
    assert explicit["wrappedExceptionFamily"] == "os"


def test_spc_premux_a_catalog_fault_keeps_the_legacy_fallback_and_the_native_dispatch(
    premux_channel, monkeypatch, tmp_path,
):
    """A missing, a malformed or a re-signed catalog makes the CURRENT facts unavailable.

    The catalog is a DIAGNOSTIC boundary: a fault in it never changes the
    legacy INVALID fallback and it never changes the native dispatch.  A
    catalog that is mutated and rehashed by its own rows is refused: the
    frozen digest is the authority and a recomputed one never is.
    """

    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    catalog_path = (Path(producer.__file__).resolve().parent / producer.REFUSAL_CATALOG_PACKAGE
                    / producer.REFUSAL_CATALOG_FILENAME)
    original = json.loads(catalog_path.read_text(encoding="utf-8"))
    assert producer.load_refusal_catalog() is not None
    # The MISSING catalog.
    monkeypatch.setattr(producer, "REFUSAL_CATALOG_PACKAGE", str(tmp_path / "absent"))
    assert producer.load_refusal_catalog() is None
    with pytest.raises(ValueError):
        producer.encode_premux_failure(
            ValueError("SYNTHETIC"), operation="merge_observation", invocation_id="d" * 32)
    # The MALFORMED catalog.
    malformed = tmp_path / "malformed"
    malformed.mkdir()
    (malformed / producer.REFUSAL_CATALOG_FILENAME).write_text("{not json", encoding="utf-8")
    monkeypatch.setattr(producer, "REFUSAL_CATALOG_PACKAGE", str(malformed))
    assert producer.load_refusal_catalog() is None
    # The MUTATED and RE-SIGNED catalog: its own rows are rehashed and the
    # frozen digest is still the authority.
    mutated = tmp_path / "mutated"
    mutated.mkdir()
    document = json.loads(json.dumps(original))
    document["predicates"][0]["expectedOwnerCode"] = producer.OWNER_CODE_SOURCE_UNAVAILABLE
    canonical = json.dumps(document, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    (mutated / producer.REFUSAL_CATALOG_FILENAME).write_text(canonical, encoding="utf-8")
    monkeypatch.setattr(producer, "REFUSAL_CATALOG_PACKAGE", str(mutated))
    assert producer.load_refusal_catalog() is None
    # The LEGACY fallback and the NATIVE dispatch are retained: the current
    # facts are unavailable and the refusal is still the legacy one.
    channel = premux_channel()
    calls = []

    def observe(*args, **kwargs):
        raise ValueError("SYNTHETIC observation refusal")

    monkeypatch.setattr(wrapper, "observe_merge_inputs", observe)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    arguments = ["-i", "SYNTHETIC"]
    assert wrapper.main(str(channel["path"]), arguments) == 78
    assert calls == [(channel["document"]["executable"], [channel["document"]["executable"], *arguments])]
    assert os.pread(channel["fd"], 1024, 0) == b"INVALID"


def test_spc_premux_a_deeply_nested_catalog_is_unavailable_and_never_raises(
    premux_channel, monkeypatch, tmp_path,
):
    """A deeply nested catalog is a BOUNDED parser/canonical failure.

    The lazy catalog parsing contains the recursion boundary of the JSON
    parser and of the canonical encoder: the CURRENT facts are
    unavailable, the legacy INVALID fallback and the native dispatch are
    retained and no exception ever escapes the diagnostic boundary.  The
    suppression is EXACT: it is a recursion failure and never a broad
    BaseException catch.  The schema and the catalog authority are
    unchanged.
    """

    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    # The OWNED synthetic input: a document that is nested far beyond the
    # bounded parser and encoder depth.
    owned = tmp_path / "deep-catalog"
    owned.mkdir()
    nested = "0"
    for _ in range(20000):
        nested = "[" + nested + "]"
    (owned / producer.REFUSAL_CATALOG_FILENAME).write_text(nested, encoding="utf-8")
    monkeypatch.setattr(producer, "REFUSAL_CATALOG_PACKAGE", str(owned))
    # The CURRENT facts are unavailable: the loader returns nothing and it
    # never raises.
    assert producer.load_refusal_catalog() is None
    with pytest.raises(ValueError):
        producer.encode_premux_failure(
            ValueError("SYNTHETIC"), operation="merge_observation", invocation_id="d" * 32)
    # The CANONICAL encoder boundary is contained as well: the same owned
    # synthetic depth never escapes the canonical helper.
    deep_value = []
    for _ in range(20000):
        deep_value = [deep_value]
    assert producer._canonical_catalog_bytes(deep_value) is None
    # The SCHEMA and the CATALOG AUTHORITY are unchanged: only the bounded
    # failure is contained.
    assert producer.REFUSAL_CATALOG_SCHEMA == "navia-timeline-refusal-predicates/internal-v1"
    assert producer.REFUSAL_CATALOG_CANONICAL_SHA256 == (
        "73f2c68c93dfbb0efbbcebe3baf54e5ea94202e753becf0bc4821f78c9006f95"
    )
    assert producer.REFUSAL_CATALOG_SOURCE_BEFORE_SHA256 == (
        "c082625ef14c3244f040c46c177315b82514d34b1d82feba4c0aa431f77ae8ef"
    )
    # The LEGACY fallback and the NATIVE dispatch are retained: the
    # current facts are unavailable and the refusal is still the legacy one.
    channel = premux_channel()
    calls = []

    def observe(*args, **kwargs):
        raise ValueError("SYNTHETIC observation refusal")

    monkeypatch.setattr(wrapper, "observe_merge_inputs", observe)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    arguments = ["-i", "SYNTHETIC"]
    assert wrapper.main(str(channel["path"]), arguments) == 78
    assert calls == [(channel["document"]["executable"], [channel["document"]["executable"], *arguments])]
    assert os.pread(channel["fd"], 1024, 0) == b"INVALID"


def test_spc_premux_the_historical_capsule_profile_is_explicit_and_never_current():
    """A raw HISTORICAL v1 capsule never becomes current typed evidence.

    The CURRENT profile requires the CURRENT capsule.  The HISTORICAL v1
    profile is EXPLICIT: it admits the v1 capsule of its own shape and
    nothing else, and it never upgrades a historical capsule.
    """

    invocation = "d" * 32
    historical = {
        "schemaVersion": producer.PREMUX_FAILURE_V1_SCHEMA,
        "invocationId": invocation,
        "operation": "merge_observation",
        "exceptionFamily": "timeline",
        "causeClass": "untagged",
    }
    payload = json.dumps(historical, sort_keys=True, separators=(",", ":")).encode("ascii")
    # The CURRENT profile refuses the raw v1 capsule.
    assert not producer.premux_failure_is_admissible(
        historical, expected_invocation_id=invocation, descriptor_bound=True,
        encoded_size=len(payload))
    # The CURRENT parent transport classifies it as an invalid envelope and
    # it never becomes a current typed failure.
    fact = producer.transport_read_fact(
        payload, parsed=True, document=historical,
        expected_invocation_id=invocation, descriptor_bound=True)
    assert fact["payloadClass"] == "invalid_envelope" and fact["wrapperFailure"] is None
    # The EXPLICIT historical profile admits exactly its own shape.
    assert producer.premux_failure_is_admissible(
        historical, expected_invocation_id=invocation, descriptor_bound=True,
        encoded_size=len(payload), profile=producer.PREMUX_FAILURE_V1_SCHEMA)
    # The historical profile never admits the CURRENT capsule.
    current = json.loads(producer.encode_premux_failure(
        ValueError("SYNTHETIC"), operation="merge_observation", invocation_id=invocation))
    assert not producer.premux_failure_is_admissible(
        current, expected_invocation_id=invocation, descriptor_bound=True,
        encoded_size=len(json.dumps(current)), profile=producer.PREMUX_FAILURE_V1_SCHEMA)


def test_spc_the_shared_catalog_is_a_bijection_of_the_actual_owner_sites():
    """The shared catalog is the EXACT finite map of the ACTUAL owner sites.

    Every row of the catalog is ONE actual refusing site of the owner
    source: the tag is an EXPLICIT keyword at that site, the site is
    otherwise unchanged and the owner code is the code that the site
    really raises.  The inventory explicitly excludes 27 untagged sites
    and admits one verified dynamic forwarding site; there is no phantom
    row and no message, traceback or nearest-line parsing.

    The shared helper FORWARDS the tag of its caller to the owner error:
    that forwarding is asserted with its own exact identity and it is the
    ONLY site that is not a literal owner tag.  A dynamic tag is never
    skipped: every other dynamic site fails this oracle.
    """

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline

    def _callee_name(call) -> str | None:
        """The EXACT callee name of ONE call, or None for an unknown shape.

        An unknown callee shape is NEVER widened into an accepted owner
        site: it is refused by the caller.
        """

        if isinstance(call.func, ast.Name):
            return call.func.id
        if isinstance(call.func, ast.Attribute):
            return call.func.attr
        return None

    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    rows = catalog["rows"]
    assert len(rows) == 203
    tree = ast.parse(Path(timeline.__file__).read_text(encoding="utf-8"))
    sites = {}

    def _collect(node, prefix):
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
                _collect(child, f"{prefix}.{child.name}" if prefix else child.name)
            elif isinstance(child, ast.ClassDef):
                _collect(child, f"{prefix}.{child.name}" if prefix else child.name)
            else:
                if isinstance(child, ast.Call):
                    sites.setdefault((child.lineno, child.col_offset), (child, prefix))
                _collect(child, prefix)

    _collect(tree, "")
    tagged = {}
    forwarding = []
    untagged = []
    for call, prefix in sites.values():
        if _callee_name(call) in ("_unsupported", "TimelineProvenanceError") and not any(
            keyword.arg == "predicate_code" for keyword in call.keywords
        ):
            shape = ast.Call(
                func=call.func, args=call.args,
                keywords=[keyword for keyword in call.keywords if keyword.arg != "predicate_code"],
            )
            untagged.append((prefix, _callee_name(call), hashlib.sha256(ast.dump(shape).encode()).hexdigest()))
        for keyword in call.keywords:
            if keyword.arg != "predicate_code":
                continue
            if isinstance(keyword.value, ast.Constant):
                identifier = keyword.value.value
                assert isinstance(identifier, str)
                assert identifier not in tagged
                tagged[identifier] = (call, prefix)
                continue
            # A DYNAMIC predicate is never a literal owner tag: it is
            # collected here and it is admitted ONLY as the verified
            # forwarding of the shared helper.  Any other dynamic site
            # fails this oracle: it is never skipped.
            forwarding.append((call, prefix, keyword.value))
    # The ONE forwarding site: the shared helper hands the tag of its
    # caller to the owner error.  Its function, its callee and its
    # forwarded argument are asserted exactly.
    assert len(forwarding) == 1
    helper_call, helper_prefix, helper_argument = forwarding[0]
    assert helper_prefix == "_unsupported"
    assert _callee_name(helper_call) == "TimelineProvenanceError"
    assert isinstance(helper_argument, ast.Name) and helper_argument.id == "predicate_code"
    # The bijection: EVERY row is ONE actual site and EVERY site is ONE row.
    assert set(tagged) == set(rows)
    assert len(tagged) == 203
    for identifier, row in rows.items():
        call, prefix = tagged[identifier]
        assert prefix == row["function"]
        assert call.lineno == row["line"]
        assert call.col_offset == row["column"]
        callee = _callee_name(call)
        assert callee == row["callFamily"]
        if callee == "TimelineProvenanceError":
            assert call.args[0].value == row["expectedOwnerCode"]
        else:
            assert row["expectedOwnerCode"] == producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED
        # The site is otherwise UNCHANGED: the call shape without the
        # diagnostic keyword is the recorded shape of the frozen inventory.
        shape = ast.Call(
            func=call.func, args=call.args,
            keywords=[k for k in call.keywords if k.arg != "predicate_code"],
        )
        assert hashlib.sha256(ast.dump(shape).encode()).hexdigest() == row["callAstSha256"]
    # The inventory is 203 selected sites, 27 explicitly excluded untagged
    # sites, and one exact dynamic forwarding site. Refusal behavior is not
    # inferred from messages or tracebacks.
    refusing = [
        call for call, _prefix in sites.values()
        if _callee_name(call) in ("_unsupported", "TimelineProvenanceError")
    ]
    assert len(refusing) == 231
    assert len(untagged) == 27
    untagged_identity_digest = hashlib.sha256(
        "\n".join("|".join(row) for row in sorted(untagged)).encode()
    ).hexdigest()
    assert untagged_identity_digest == "f01485e91abc42764d39ebe7df2448408afa919c07e201ec911cbc64decdf391"


def test_spc_a_missing_or_malformed_transport_report_is_never_a_no_media_zero(tmp_path):
    """A MISSING, a MALFORMED or an UNINSTALLED report is UNKNOWN.

    The observation classes distinguish the three cases: an absent child
    report is never an empty eligible set and it is never a no-media
    read.  A no-media assertion therefore requires the actually loaded,
    structurally valid child report of an installed transport.  The REAL
    report loader is exercised here: the report file, the field types
    and the callback are the ACTUAL ones.
    """

    class _StubProcess:
        """The minimal owned child identity of the loader path."""

        pid = 4242

    def _collect(name, raw):
        facts_path = tmp_path / f"facts-{name}.json"
        if raw is not None:
            facts_path.write_text(raw, encoding="utf-8")
        probes_path = tmp_path / f"probes-{name}.json"
        probes_path.write_text("{}", encoding="utf-8")
        captured: list = []
        handle = fixture._OwnedTransportProcess(
            process=_StubProcess(), probes={}, probes_path=probes_path,
            facts_path=facts_path if facts_path.exists() else None,
            on_collected=captured.append,
        )
        handle._collect()
        assert captured, name
        return captured[0]

    valid = {
        "factsPresent": True, "factsValid": True, "transportInstalled": True,
        "answeredMedia": [], "answeredDocuments": [],
    }
    # The SELF-ASSERTED dictionaries are UNKNOWN controls: they carry no
    # loader evidence at all and they never classify a known answer.
    for answered in ([], ["container"], ["audio", "video"], ["video", "container"]):
        assert fixture.network_media_outcome(
            {**valid, "answeredMedia": answered}) == "unknown", answered
    # The MISSING report, the MALFORMED report and the UNINSTALLED
    # transport are UNKNOWN and never a zero.
    assert fixture.network_media_outcome(
        {"factsPresent": False, "factsValid": False, "transportInstalled": False}
    ) == "unknown"
    assert fixture.network_media_outcome({**valid, "factsValid": False}) == "unknown"
    assert fixture.network_media_outcome({**valid, "transportInstalled": False}) == "unknown"

    # The REAL report loader: the valid empty answer of an installed and
    # verified transport is a known no-media read.
    report = {
        "answeredMedia": [], "answeredDocuments": [],
        "servedMediaVariants": [], "servedMediaVariantDigests": {},
        "transportInstalled": True, "loaderInvoked": True,
        "verification": "archive_and_origin_verified",
        "archiveOrigin": "/owned/yt-dlp", "archiveSha256": "a" * 64,
        "selectedModuleOrigin": "/owned/yt-dlp", "selectedModuleSha256": "b" * 64,
        "expectedSelectedModuleOrigin": "/owned/yt-dlp",
        "expectedSelectedModuleSha256": "b" * 64,
        "preloadYtDlpModules": [], "guard": {}, "logicalArgv": [],
        "environmentKeys": [], "environmentValues": {},
    }
    facts = _collect("valid", json.dumps(report))
    assert facts["factsValid"] is True, facts
    assert fixture.network_media_outcome(facts) == "no_media_read", facts
    # The FOUR known classes of the SAME loader: every one of them is an
    # actually loaded, structurally valid, installed and verified report
    # under its OWN distinct report file.
    for name, answered, expected in (
        ("loaded-empty", [], "no_media_read"),
        ("loaded-container", ["container"], "single_audio_container"),
        ("loaded-separate", ["audio", "video"], "separate_audio_video"),
        ("loaded-mixed", ["video", "container"], "mixed_representations"),
    ):
        loaded = _collect(name, json.dumps({**report, "answeredMedia": answered}))
        assert loaded["factsValid"] is True, (name, loaded)
        assert fixture.network_media_outcome(loaded) == expected, (name, loaded)
    # A MISSING report file, a bad JSON, a wrong field type, a malformed
    # entry, an uninstalled transport, an uninvoked loader and an
    # unverified archive are UNKNOWN and they never raise.
    unknown = [
        ("missing", None),
        ("bad-json", "{not json"),
        ("wrong-type", json.dumps({**report, "answeredMedia": "video"})),
        ("malformed-entry", json.dumps({**report, "answeredMedia": [1]})),
        ("uninstalled", json.dumps({**report, "transportInstalled": False})),
        ("uninvoked", json.dumps({**report, "loaderInvoked": False})),
        ("unverified", json.dumps({**report, "verification": "not_verified"})),
        ("foreign-origin", json.dumps({**report, "selectedModuleOrigin": "/foreign/yt-dlp"})),
    ]
    for name, raw in unknown:
        facts = _collect(name, raw)
        assert facts["factsValid"] is False, (name, facts)
        assert fixture.network_media_outcome(facts) == "unknown", (name, facts)


# ---------------------------------------------------------------------------
# The BOUNDED observation of ONE download invocation.
#
# The observation is a DIAGNOSTIC.  These cases drive the REAL engine over
# a SYNTHETIC mirror of the HELD production: the SAME resolver resolves
# the mirror and the SAME engine reduces it.  A hand written record is
# never a proof of the mechanism.
# ---------------------------------------------------------------------------

#: The EXACT site names that the SYNTHETIC mirror carries.  They are the
#: FIXTURE's own specs: this file never authors a spec, a site, a span or
#: a record of its own.
_OBSERVATION_SYNTHETIC_SITES = (
    "fstat", "pread", "parse", "binding", "schema_condition",
    "observation_invalid", "transform_consistency",
)

#: The EXACT task identity of the observed invocation.
_OBSERVATION_TASK_ID = "media_task_" + "b" * 32

#: The REAL bytes of the good synthetic read: a REAL JSON object.
_OBSERVATION_GOOD_PAYLOAD = (
    b'{"schemaVersion": "navia-premux-observation/internal-v1", '
    b'"inputObservation": null, "inputAudioObservation": null, '
    b'"configuration": {}, "initialBudget": null, "completedBudget": null}'
)

#: The REAL bytes of the REAL read of EVERY synthetic mode.  They are
#: REAL JSON documents: a JSON object, a JSON list, a JSON null and a
#: malformed document are four different reads.
_OBSERVATION_SYNTHETIC_PAYLOADS = {
    "good": _OBSERVATION_GOOD_PAYLOAD,
    "schema": b'["a"]',
    "null": b"null",
    "parse_failure": b"not json",
    "recovered": b"not json",
    "fstat_failure": b"",
    "pread_failure": _OBSERVATION_GOOD_PAYLOAD,
}

#: The EXACT length of the REAL bytes of the good synthetic read.
_OBSERVATION_GOOD_BYTES = len(_OBSERVATION_SYNTHETIC_PAYLOADS["good"])

#: The OBSERVED wrapper of the running synthetic invocation.  The
#: REENTRANT control calls IT so that the SECOND target call really
#: OVERLAPS the first one.
_OBSERVATION_OBSERVED = None


class _ObservationSentinelError(RuntimeError):
    """The OWNED failure of the observed target."""


#: The EXACT exception object that the observed target raises.  The
#: observation never replaces it and it never manufactures a result.
_OBSERVATION_SENTINEL = _ObservationSentinelError("owned sentinel")


def strict_json_loads(payload: bytes):
    """The SYNTHETIC parser of the mirrored production statement.

    It is a REAL JSON parser: it parses the ACTUAL bytes with the
    standard library parser and it returns the ACTUAL value.  A JSON
    null, a JSON list and a JSON object are three different results and
    none of them is fabricated, and a malformed document really refuses
    INSIDE the call so that the raised error belongs to the CALLING
    statement.
    """

    return json.loads(payload.decode("utf-8"))


def _observation_descriptor_is_bound(descriptor, identity, metadata) -> bool:
    """The SYNTHETIC descriptor binding of the mirrored production."""

    return identity is not None and metadata is not None


def _observation_synthetic_download(self, *, task_id=None, observation_descriptor=None,
                                    mode="good", calls=None, census_gate=None, call_facts=None):
    """The SYNTHETIC mirror of the observed production method.

    The structure is the structure of the HELD production: the same
    registered statements, the same owner handler and the same failure
    shapes.  The SAME resolver resolves it and the SAME engine drives it.
    """

    if calls is not None:
        calls.append(task_id)
    if call_facts is not None:
        call_facts.append((self, task_id, observation_descriptor, mode, census_gate))
    if census_gate is not None and not census_gate[0].is_set():
        census_gate[0].set()
        if not census_gate[1].wait(timeout=10):
            raise RuntimeError("owned census barrier timed out")
    if mode == "sentinel":
        raise _OBSERVATION_SENTINEL
    if mode == "census_generator":
        # Actual generator resumes cause foreign CALL callbacks; not a fake record.
        assert sum(value for value in range(16)) == 120
    if mode == "reentrant" and _OBSERVATION_OBSERVED is not None:
        # The SECOND target call really OVERLAPS the first one: it goes
        # through the OWNED wrapper while the first call is still running.
        return _OBSERVATION_OBSERVED(
            self, task_id=task_id, observation_descriptor=observation_descriptor,
            mode="good", calls=calls,
        )
    transport = None
    observation_descriptor_identity = (7, 9)
    observation_failure = None
    try:
        metadata = os.fstat(observation_descriptor)
        metadata_size = metadata.st_size
        if mode == "refusal":
            raise ValueError(
                "the observed transform disagrees with the completed postprocessor chain"
            )
        if metadata_size:
            try:
                payload = os.pread(observation_descriptor, metadata_size, 0)
            except Exception:
                raise
            try:
                transport = strict_json_loads(payload)
            except Exception:
                if mode == "recovered":
                    # The INNER catch RECOVERS: the owner never sees it.
                    return None
                raise
            descriptor_bound = _observation_descriptor_is_bound(
                observation_descriptor, observation_descriptor_identity, metadata,
            )
            if set(transport) != {
                "schemaVersion", "inputObservation", "inputAudioObservation",
                "configuration", "initialBudget", "completedBudget",
            }:
                observation_failure = "pending_proof_observation_invalid"
                raise ValueError("invalid observation")
    except Exception as error:
        observation_refused = True
        observation_failure = observation_failure


def _observation_synthetic_source() -> str:
    """The OWN source text of this file: the mirror is resolved from it."""

    return Path(__file__).read_text(encoding="utf-8")


def _observation_synthetic_resolved(
    function_name: str = "_observation_synthetic_download",
) -> dict:
    """The EXACT resolution of the SYNTHETIC mirror of the production."""

    specs = tuple(
        spec for spec in fixture.OBSERVATION_SITE_SPECS
        if spec["name"] in _OBSERVATION_SYNTHETIC_SITES
    )
    return fixture._observation_resolve(
        _observation_synthetic_source(), function_name, specs,
    )


def _observation_drive(tmp_path, *, mode="good", task_id=_OBSERVATION_TASK_ID,
                       function=None, resolved=None, record=None, **kwargs):
    """Drive the REAL engine over the SYNTHETIC mirror.

    The mirror is driven with a REAL descriptor of a REAL file: the
    observation reads the REAL transitions of the REAL function.  The
    descriptor is the REAL descriptor that makes the declared operation
    really fail: an INVALID descriptor fails the REAL fstat and a WRITE
    ONLY descriptor fails the REAL read.
    """

    global _OBSERVATION_OBSERVED
    if resolved is None:
        resolved = _observation_synthetic_resolved()
    target = _observation_synthetic_download if function is None else function
    if record is None:
        record = fixture._observation_record()
    observed = fixture.install_observation_engine(
        target, resolved, task_id=task_id, record=record, **kwargs,
    )
    payload = tmp_path / "observation-payload.bin"
    # The REAL bytes of the REAL read of THIS mode.
    payload.write_bytes(
        _OBSERVATION_SYNTHETIC_PAYLOADS.get(
            mode, _OBSERVATION_SYNTHETIC_PAYLOADS["good"],
        )
    )
    # The descriptor that THIS helper OWNS and that it may close.  The
    # invalid descriptor of the fstat failure mode is NOT owned: it is
    # never closed and the REAL fstat(-1) failure is retained.
    owned_descriptor = None
    if mode == "fstat_failure":
        # The descriptor is INVALID: the REAL fstat really fails.
        descriptor = -1
    elif mode == "pread_failure":
        # The descriptor is WRITE ONLY: the REAL fstat really succeeds and
        # the REAL read really fails.
        owned_descriptor = os.open(payload, os.O_WRONLY)
        descriptor = owned_descriptor
    else:
        owned_descriptor = os.open(payload, os.O_RDONLY)
        descriptor = owned_descriptor
    calls: list = []
    _OBSERVATION_OBSERVED = observed
    try:
        result = observed(
            object(), task_id=task_id, observation_descriptor=descriptor,
            mode=mode, calls=calls,
        )
    finally:
        _OBSERVATION_OBSERVED = None
        if owned_descriptor is not None:
            os.close(owned_descriptor)
    return record, result, calls, observed


def _observation_schema_errors(record: object) -> list[str]:
    """The EXACT schema errors of ONE bounded observation record.

    The validator owns the exact key set, the exact types, the closed
    enum domains and the INTERNAL consistency of the observation.  A
    missing observation is UNKNOWN and it is never a zero, a false or a
    success.
    """

    errors: list[str] = []
    if not isinstance(record, dict):
        return ["the observation is not an object"]
    if set(record) != set(fixture.OBSERVATION_KEYS):
        return ["the key set is not exact"]
    if record["schemaVersion"] != fixture.OBSERVATION_SCHEMA_VERSION:
        errors.append("the schema version is not exact")
    observer = record["observer"]
    cutoff = record["cutoff"]
    if not isinstance(cutoff, dict) or set(cutoff) != {"state", "events", "failure", "exposure", "claimReleased"}:
        errors.append("the primary cutoff key set is not exact")
    else:
        if cutoff["state"] not in ("not_required", "detached", "failed"):
            errors.append("the primary cutoff state is invalid")
        if (type(cutoff["events"]) is not int or cutoff["events"] < 0
                or not isinstance(observer, dict) or type(observer.get("eventLimit")) is not int
                or cutoff["events"] > observer["eventLimit"] + 1):
            errors.append("the primary cutoff count is invalid")
        if cutoff["failure"] not in ("none", "gettrace_fault", "hook_mismatch", "trace_restore_fault"):
            errors.append("the primary cutoff failure is invalid")
        if cutoff["exposure"] not in ("none", "outer_guard_only") or type(cutoff["claimReleased"]) is not bool:
            errors.append("the primary cutoff finality is invalid")
        if cutoff["state"] == "detached" and (cutoff["failure"] != "none" or cutoff["exposure"] != "none"):
            errors.append("the detached primary cutoff hides a failure")
        if cutoff["state"] == "failed" and not (
            cutoff["failure"] != "none" and cutoff["exposure"] == "outer_guard_only"
            and isinstance(record["cleanup"], dict)
            and record["cleanup"].get("trace") == {"state": "failed", "restored": False}
        ):
            errors.append("the failed primary cutoff hides failed cleanup")
        if cutoff["state"] == "not_required" and (
            cutoff["events"] != 0 or cutoff["failure"] != "none" or cutoff["exposure"] != "none"
            or cutoff["claimReleased"] is not False
        ):
            errors.append("the absent primary cutoff claims work")
    census = record["census"]
    census_keys = {
        "enabled", "state", "limit", "events", "categories", "entryPhases", "lastSite",
        "targetReturnEventSeen", "hookDetached", "hookRestored", "claimReleased",
        "wrapperRestored", "failure", "exposure",
    }
    if not isinstance(census, dict) or set(census) != census_keys:
        errors.append("the census key set is not exact")
    else:
        for key in ("enabled", "targetReturnEventSeen", "hookDetached", "hookRestored",
                    "claimReleased", "wrapperRestored"):
            if type(census[key]) is not bool:
                errors.append(f"the census {key} is not a boolean")
        if census["state"] not in fixture.OBSERVATION_CENSUS_STATES:
            errors.append("the census state is outside its closed domain")
        if type(census["limit"]) is not int or not 1 <= census["limit"] <= fixture.OBSERVATION_CENSUS_LIMIT:
            errors.append("the census limit is invalid")
        if (type(census["events"]) is not int or census["events"] < 0
                or type(census["limit"]) is not int or census["events"] > census["limit"] + 1):
            errors.append("the census events are outside the saturated bound")
        for key, names in (("categories", fixture.OBSERVATION_CENSUS_CATEGORIES),
                           ("entryPhases", fixture.OBSERVATION_PHASES)):
            counts = census[key]
            if (not isinstance(counts, dict) or set(counts) != set(names)
                    or any(type(value) is not int or not 0 <= value <= fixture.OBSERVATION_CENSUS_LIMIT + 1
                           for value in counts.values())):
                errors.append(f"the census {key} is not exact bounded counts")
            elif sum(counts.values()) != census["events"]:
                errors.append(f"the census {key} does not sum to the charged callbacks")
        if type(census["lastSite"]) is not str or census["lastSite"] not in {
            "none", *(site["name"] for site in fixture.OBSERVATION_SITE_SPECS)
        }:
            errors.append("the census site is outside its closed domain")
        if census["failure"] not in fixture.OBSERVATION_CENSUS_FAILURES:
            errors.append("the census failure is outside its closed domain")
        if census["exposure"] not in ("none", "outer_guard_only"):
            errors.append("the census exposure is outside its closed domain")
        if census["state"] == "complete" and not (
            census["enabled"] is True and census["failure"] == "none"
            and census["exposure"] == "none" and type(census["events"]) is int
            and type(census["limit"]) is int and 0 < census["events"] <= census["limit"]
            and all(census[key] is True for key in (
                "targetReturnEventSeen", "hookDetached", "hookRestored", "claimReleased", "wrapperRestored"))
            and record["invocation"] == {"bound": True, "count": 1}
            and type(record["invocation"]["count"]) is int
            and isinstance(record["cleanup"], dict)
            and record["cleanup"].get("trace") == {"state": "restored", "restored": True}
            and isinstance(record["cleanup"].get("wrapper"), dict)
            and record["cleanup"]["wrapper"].get("state") in ("restored", "not_installed")
        ):
            errors.append("the complete census lacks actual finality")
        if census["enabled"] is False and (census["state"] != "not_started" or census["events"] != 0):
            errors.append("the disabled census claims measurement")
        if census["state"] == "fault" and census["failure"] == "none":
            errors.append("the fault census has no failure")
        if census["state"] == "refused" and not (
            census["enabled"] is True and census["failure"] == "prior_trace" and census["events"] == 0
        ):
            errors.append("the refused census has inconsistent facts")
        if census["state"] == "truncated" and not (
            census["enabled"] is True and census["failure"] == "census_limit"
            and type(census["limit"]) is int and census["events"] == census["limit"] + 1
            and census["hookDetached"] is True and census["hookRestored"] is True
        ):
            errors.append("the truncated census has no bounded detached window")
    if not isinstance(observer, dict) or set(observer) != {
        "state", "samples", "sampleLimit", "mismatch", "events", "eventLimit",
        "disableReason", "phase",
    }:
        errors.append("the observer key set is not exact")
    else:
        if observer["state"] not in fixture.OBSERVATION_OBSERVER_STATES:
            errors.append("the observer state is outside its closed domain")
        for key in ("samples", "sampleLimit", "events"):
            value = observer[key]
            if not isinstance(value, int) or isinstance(value, bool) or value < 0:
                errors.append(f"the observer {key} is not a non-negative integer")
        if not isinstance(observer["mismatch"], bool):
            errors.append("the observer mismatch is not a boolean")
        if observer["disableReason"] not in fixture.OBSERVATION_DISABLE_REASONS:
            errors.append("the observer disable reason is outside its closed domain")
        if observer["phase"] not in fixture.OBSERVATION_PHASES:
            errors.append("the observer phase is outside its closed domain")
        eventLimit = observer["eventLimit"]
        if (
            not isinstance(eventLimit, int) or isinstance(eventLimit, bool)
            or eventLimit < 1
        ):
            errors.append("the observer event limit is not a positive integer")
        elif observer["events"] > eventLimit + 1:
            errors.append("the observer events are out of the saturated bound")
        if observer["samples"] > observer["sampleLimit"]:
            errors.append("the observer samples are out of the bound")
        # The attribution and the observer state are CONSISTENT: an
        # observed observer never carries a reason and never a mismatch.
        if observer["state"] == "observed":
            if observer["disableReason"] != "none":
                errors.append("the observed observer carries a disable reason")
            if observer["mismatch"] is not False:
                errors.append("the observed observer carries a mismatch")
        if observer["state"] == "refused" and observer["disableReason"] != "prior_trace":
            errors.append("the refused observer carries another reason")
        if observer["state"] == "failed" and observer["disableReason"] not in (
            "install_fault", "setup_fault",
        ):
            errors.append("the failed observer carries another reason")
    cleanup = record["cleanup"]
    if not isinstance(cleanup, dict) or set(cleanup) != set(
        fixture.OBSERVATION_CLEANUP_KEYS
    ):
        errors.append("the cleanup key set is not exact")
    else:
        if cleanup["state"] not in fixture.OBSERVATION_CLEANUP_STATES:
            errors.append("the cleanup state is outside its closed domain")
        if cleanup["restored"] is not None and not isinstance(cleanup["restored"], bool):
            errors.append("the cleanup verdict is neither a boolean nor unknown")
        facts = []
        for key in ("trace", "wrapper"):
            fact = cleanup[key]
            if not isinstance(fact, dict) or set(fact) != set(
                fixture.OBSERVATION_CLEANUP_FACT_KEYS
            ):
                errors.append(f"the cleanup {key} key set is not exact")
                continue
            if fact["state"] not in fixture.OBSERVATION_CLEANUP_STATES:
                errors.append(f"the cleanup {key} state is outside its closed domain")
            if fact["restored"] is not None and not isinstance(fact["restored"], bool):
                errors.append(f"the cleanup {key} verdict is neither a boolean nor unknown")
            facts.append(fact)
        if len(facts) == 2:
            # The aggregate cleanup is settled from the TWO INDEPENDENT
            # facts: a failed one is never healed by the other.
            failed = any(fact["state"] == "failed" for fact in facts)
            absent = all(fact["state"] == "not_installed" for fact in facts)
            satisfied = all(
                fact["state"] in ("restored", "not_installed") for fact in facts
            )
            if failed:
                if cleanup["state"] != "failed" or cleanup["restored"] is not False:
                    errors.append("the aggregate cleanup hides a failed cleanup")
            elif absent:
                if cleanup["state"] != "not_installed" or cleanup["restored"] is not None:
                    errors.append("the aggregate cleanup hides an absent cleanup")
            elif satisfied:
                if cleanup["state"] != "restored" or cleanup["restored"] is not True:
                    errors.append("the aggregate cleanup hides a restored cleanup")
            elif cleanup["state"] != "unknown" or cleanup["restored"] is not None:
                errors.append("the aggregate cleanup is not unknown")
    invocation = record["invocation"]
    if not isinstance(invocation, dict) or set(invocation) != {"bound", "count"}:
        errors.append("the invocation key set is not exact")
    else:
        if not isinstance(invocation["bound"], bool):
            errors.append("the invocation binding is not a boolean")
        count = invocation["count"]
        if not isinstance(count, int) or isinstance(count, bool) or count < 0:
            errors.append("the invocation count is not a non-negative integer")
    returnCode = record["returnCode"]
    if returnCode is not None and (
        not isinstance(returnCode, int) or isinstance(returnCode, bool)
    ):
        errors.append("the return code is neither an integer nor unknown")
    descriptor = record["descriptor"]
    if not isinstance(descriptor, dict) or set(descriptor) != {
        "state", "regularFile", "size", "identityMatch",
    }:
        errors.append("the descriptor key set is not exact")
    else:
        if descriptor["state"] not in fixture.OBSERVATION_DESCRIPTOR_STATES:
            errors.append("the descriptor state is outside its closed domain")
        for key in ("regularFile", "identityMatch"):
            if descriptor[key] is not None and not isinstance(descriptor[key], bool):
                errors.append(f"the descriptor {key} is neither a boolean nor unknown")
        size = descriptor["size"]
        if size is not None and (
            not isinstance(size, int) or isinstance(size, bool) or size < 0
        ):
            errors.append("the descriptor size is neither a finite size nor unknown")
        # The descriptor state and the identity fact are CONSISTENT: the
        # state is never a bound descriptor with an unknown identity.
        if descriptor["state"] == "bound" and descriptor["identityMatch"] is not True:
            errors.append("the bound descriptor has no positive identity")
        if descriptor["state"] == "unbound" and descriptor["identityMatch"] is not False:
            errors.append("the unbound descriptor has no negative identity")
        if descriptor["state"] in ("not_observed", "failed") and (
            descriptor["identityMatch"] is not None
        ):
            errors.append("the unbound descriptor carries an identity fact")
    selection = record["selection"]
    if not isinstance(selection, dict) or set(selection) != {
        "version", "postprocessorMode",
    }:
        errors.append("the selection key set is not exact")
    else:
        if selection["version"] not in fixture.OBSERVATION_VERSIONS:
            errors.append("the selected version is outside its closed domain")
        if selection["postprocessorMode"] not in fixture.OBSERVATION_MODES:
            errors.append("the postprocessor mode is outside its closed domain")
    transport = record["transport"]
    if not isinstance(transport, dict) or set(transport) != {
        "fstatEntered", "preadEntered", "preadRequested", "preadReturned",
        "preadFailed", "parseEntered", "parsed",
    }:
        errors.append("the transport key set is not exact")
    else:
        for key in ("fstatEntered", "preadEntered", "preadFailed", "parseEntered"):
            if not isinstance(transport[key], bool):
                errors.append(f"the transport {key} is not a boolean")
        for key in ("preadRequested", "preadReturned"):
            value = transport[key]
            if value is not None and (
                not isinstance(value, int) or isinstance(value, bool) or value < 0
            ):
                errors.append(f"the transport {key} is neither a finite count nor unknown")
        if transport["parsed"] is not None and not isinstance(transport["parsed"], bool):
            errors.append("the parse state is neither a boolean nor unknown")
        # The parse state and the parse entry are CONSISTENT: a parse is
        # never reported without the real entry and a failed parse is never
        # reported as a completed one.
        if transport["parsed"] is not None and transport["parseEntered"] is not True:
            errors.append("the parse state has no real parse entry")
        if transport["parsed"] is True and transport["preadFailed"] is True:
            errors.append("a failed read carries a parsed document")
        if transport["preadFailed"] is True and (
            transport["preadEntered"] is not True
            or transport["preadReturned"] is not None
        ):
            errors.append("the failed read is inconsistent with its own entry")
    failure = record["failure"]
    if not isinstance(failure, dict) or set(failure) != {
        "boundary", "family", "ownerRefusal", "entered", "completed",
    }:
        errors.append("the failure key set is not exact")
    else:
        if failure["boundary"] not in fixture.OBSERVATION_BOUNDARIES:
            errors.append("the failure boundary is outside its closed domain")
        if failure["family"] not in fixture.OBSERVATION_FAMILIES:
            errors.append("the failure family is outside its closed domain")
        if failure["ownerRefusal"] not in fixture.OBSERVATION_OWNER_REFUSALS:
            errors.append("the owner refusal is outside its closed domain")
        for key in ("entered", "completed"):
            if not isinstance(failure[key], bool):
                errors.append(f"the failure {key} is not a boolean")
        if failure["completed"] is True and failure["entered"] is not True:
            errors.append("the completed failure has no real entry")
        if failure["entered"] is False and failure["boundary"] != "none":
            errors.append("the unentered failure carries a boundary")
    return errors


def _assert_complete_census(record: dict) -> dict:
    census = record["census"]
    assert _observation_schema_errors(record) == [], record
    assert census["enabled"] is True, census
    assert census["state"] == "complete", census
    assert census["events"] == sum(census["categories"].values()), census
    assert census["events"] == sum(census["entryPhases"].values()), census
    assert census["targetReturnEventSeen"] is True, census
    assert census["hookDetached"] is True, census
    assert census["hookRestored"] is True, census
    assert census["claimReleased"] is True, census
    assert census["wrapperRestored"] is True, census
    assert record["invocation"] == {"bound": True, "count": 1}, record
    assert type(record["invocation"]["count"]) is int
    assert record["cleanup"]["trace"] == {"state": "restored", "restored": True}, record
    assert record["cleanup"]["wrapper"]["state"] in ("restored", "not_installed"), record
    return census


def _assert_genuine_product_route(route: dict) -> None:
    """Mandatory real product proof is independent of auxiliary diagnostic health."""

    assert route.get("sourceDocumentDigests"), route.get("stages")
    binding = route["sourceDocumentBinding"]
    assert binding["receiptSourceMediaSha256"], binding
    assert binding["receiptSourceMediaSha256"] == binding["cacheContentSha256"], binding
    assert binding["receiptCacheEntryGeneration"] == binding["cacheEntryGeneration"], binding
    stages = _stage_facts(route)
    for stage in (
        producer.STAGE_PENDING_PROOF, producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_CALLBACK_DISPATCH, producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert stages[stage]["outcome"] == producer.OUTCOME_REACHED, stages


def _assert_bounded_unknown_primary(record: dict) -> None:
    assert _observation_schema_errors(record) == [], record
    observer = record["observer"]
    assert observer["state"] == "unknown" and observer["mismatch"] is False, observer
    assert observer["eventLimit"] == 65536 and observer["events"] == 65537, observer
    assert observer["sampleLimit"] == 4096 and 0 <= observer["samples"] <= 4096, observer
    assert observer["disableReason"] == "event_limit" and observer["phase"] == "bound", observer
    assert record["invocation"] == {"bound": True, "count": 1}, record
    assert type(record["invocation"]["count"]) is int
    assert record["cutoff"] == {
        "state": "detached", "events": 65537, "failure": "none", "exposure": "none", "claimReleased": True,
    }, record
    assert record["cleanup"]["state"] == "restored", record
    assert record["cleanup"]["trace"] == {"state": "restored", "restored": True}, record
    assert record["cleanup"]["wrapper"] == {"state": "restored", "restored": True}, record
    assert record["census"]["enabled"] is False and record["census"]["state"] == "not_started", record
    assert record["census"]["events"] == 0, record
    # The completed downloader CHILD status was captured before cutoff;
    # it does not prove a normal return of the enclosing observed method.
    assert type(record["returnCode"]) is int and record["returnCode"] == 0, record


def test_spc_the_bounded_observation_schema_is_exact_and_closed():
    """The diagnostic schema of the bounded observation is EXACT and CLOSED.

    A missing key, an extra key, a wrong type and a value outside a
    closed domain are all refused, and a NEW observation starts with
    every fact UNKNOWN: never a zero, a false or a success.
    """

    record = fixture._observation_record()
    assert _observation_schema_errors(record) == []
    assert record["observer"]["state"] == "not_observed"
    assert record["observer"]["mismatch"] is False
    # The BOUNDED attribution starts UNKNOWN and never a reason.
    assert record["observer"]["events"] == 0
    assert record["observer"]["eventLimit"] == fixture.OBSERVATION_EVENT_LIMIT
    assert record["observer"]["disableReason"] == "none"
    assert record["observer"]["phase"] == "before_binding"
    assert record["invocation"]["bound"] is False and record["invocation"]["count"] == 0
    assert record["cleanup"] == {
        "state": "not_installed", "restored": None,
        "trace": {"state": "not_installed", "restored": None},
        "wrapper": {"state": "not_installed", "restored": None},
    }
    assert record["transport"] == {
        "fstatEntered": False, "preadEntered": False, "preadRequested": None,
        "preadReturned": None, "preadFailed": False, "parseEntered": False,
        "parsed": None,
    }
    assert record["failure"] == {
        "boundary": "none", "family": "none", "ownerRefusal": "none",
        "entered": False, "completed": False,
    }
    assert record["returnCode"] is None
    # The key set is EXACT: a missing and an extra key are refused.
    assert _observation_schema_errors({**record, "unexpected": True})
    assert _observation_schema_errors(
        {key: value for key, value in record.items() if key != "transport"})
    # The closed domains and the exact types are enforced.
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "state": "guessed"}})
    assert _observation_schema_errors({
        **record, "cleanup": {**record["cleanup"], "state": "guessed"}})
    assert _observation_schema_errors({
        **record, "cleanup": {**record["cleanup"], "trace": {"state": "guessed"}}})
    assert _observation_schema_errors({
        **record, "selection": {**record["selection"], "version": "guessed"}})
    assert _observation_schema_errors({
        **record, "failure": {**record["failure"], "boundary": "guessed"}})
    assert _observation_schema_errors({
        **record, "failure": {**record["failure"], "family": "guessed"}})
    assert _observation_schema_errors({
        **record, "failure": {**record["failure"], "ownerRefusal": "guessed"}})
    assert _observation_schema_errors({**record, "observed": "yes"})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "samples": True}})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "events": True}})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "eventLimit": 0}})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "eventLimit": True}})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "disableReason": "guessed"}})
    assert _observation_schema_errors({
        **record, "observer": {**record["observer"], "phase": "guessed"}})
    # The counters are refused OUT OF their saturated bounds.
    assert _observation_schema_errors({
        **record,
        "observer": {
            **record["observer"],
            "events": record["observer"]["eventLimit"] + 2,
        }})
    assert _observation_schema_errors({
        **record,
        "observer": {
            **record["observer"],
            "samples": record["observer"]["sampleLimit"] + 1,
        }})
    assert _observation_schema_errors({
        **record, "invocation": {**record["invocation"], "count": -1}})
    assert _observation_schema_errors({
        **record, "returnCode": True})
    assert _observation_schema_errors({
        **record, "transport": {**record["transport"], "preadReturned": "many"}})
    assert _observation_schema_errors({**record, "returnCode": "zero"})
    assert _observation_schema_errors({
        **record, "transport": {**record["transport"], "parsed": "yes"}})
    assert _observation_schema_errors({
        **record, "descriptor": {**record["descriptor"], "regularFile": "yes"}})
    assert _observation_schema_errors({
        **record, "descriptor": {**record["descriptor"], "size": -1}})
    # The CONSISTENCY of the observation is enforced: a bound descriptor
    # has an identity, a failed read has no returned bytes and a parse
    # state always has a real parse entry.
    assert _observation_schema_errors({
        **record, "descriptor": {**record["descriptor"], "state": "bound"}})
    assert _observation_schema_errors({
        **record, "descriptor": {**record["descriptor"], "state": "unbound"}})
    assert _observation_schema_errors({
        **record, "transport": {**record["transport"], "parsed": True}})
    assert _observation_schema_errors({
        **record, "transport": {**record["transport"], "preadFailed": True}})
    assert _observation_schema_errors({
        **record, "failure": {**record["failure"], "completed": True}})
    assert _observation_schema_errors({
        **record, "failure": {**record["failure"], "boundary": "parse"}})
    assert record["census"]["enabled"] is False
    for key, invalid in (
        ("enabled", 1), ("state", "guessed"), ("events", True), ("limit", True),
        ("limit", fixture.OBSERVATION_CENSUS_LIMIT + 1), ("lastSite", ["not a site"]),
        ("failure", "arbitrary error text"), ("exposure", "unbounded claimed safe"),
        ("state", "complete"), ("categories", {}), ("entryPhases", {}),
    ):
        assert _observation_schema_errors({
            **record, "census": {**record["census"], key: invalid}}), key
    assert _observation_schema_errors({
        **record, "census": {**record["census"], "extra": "not allowed"}})
    for key, value in (("state", "complete"), ("events", True), ("failure", "arbitrary text"),
                       ("exposure", "unbounded"), ("claimReleased", 1), ("extra", None)):
        assert _observation_schema_errors({**record, "cutoff": {**record["cutoff"], key: value}})
    assert "bound_frame" not in record["census"]["categories"]


def test_spc_the_observation_sites_are_the_exact_statements_of_the_held_production():
    """The observed sites are the EXACT statements of the HELD production.

    Every registered site is resolved from the production source ITSELF:
    the spans are complete, the multiplicities are exact and the owner's
    outer handler is the unique one whose body owns the observation.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders import (
        yt_dlp as production,
    )

    resolved = fixture._observation_resolve_sites(production)
    sites = resolved["sites"]
    spans = sorted(
        ((site["name"], site["start"], site["end"]) for site in sites),
        key=lambda item: item[1],
    )
    # The EXACT spans of the HELD production.
    assert spans == [
        ("fstat_create", 1794, 1794),
        ("completed", 1862, 1867),
        ("refusal_import", 1871, 1877),
        ("selection_formats", 1888, 1888),
        ("selection_version", 1894, 1894),
        ("selection_profile", 1899, 1901),
        ("postprocessor_mode", 1911, 1911),
        ("timeline_import", 1915, 1918),
        ("contracts_import", 1919, 1919),
        ("fstat", 1927, 1927),
        ("transform_consistency", 1932, 1932),
        ("size_limit", 1935, 1935),
        ("transport_fact_import", 1936, 1936),
        ("pread", 1939, 1939),
        ("parse", 1946, 1946),
        ("binding", 1950, 1952),
        ("transport_fact", 1953, 1956),
        ("observation_refused", 1961, 1961),
        ("schema_condition", 1962, 1964),
        ("observation_invalid", 1964, 1964),
        ("budget_import", 1967, 1967),
        ("budget_encode", 1978, 1978),
        ("progressive_transform", 1986, 1986),
        ("progressive_transform", 1989, 1989),
        ("budget_encode", 2011, 2011),
        ("budget_check", 2012, 2012),
    ], spans
    # EVERY spec resolved EXACTLY as often as its expected multiplicity.
    names = [site["name"] for site in sites]
    for spec in fixture.OBSERVATION_SITE_SPECS:
        assert names.count(spec["name"]) == spec["count"], (spec["name"], names)
    # The closed boundary vocabulary is exactly the registered site names.
    assert set(names) == set(fixture.OBSERVATION_BOUNDARIES) - {"none", "unknown"}
    # The OWNER handler is the unique outer one and the failure is
    # inspected at its FIRST executable body statement, never at the
    # except header that runs before the error binding.
    owner = resolved["owner"]
    production_lines = Path(production.__file__).read_text(encoding="utf-8").split("\n")
    assert owner["clause"] == 2017, owner
    assert owner["entry"] == 2021, owner
    assert owner["exit"] == 2039, owner
    assert production_lines[owner["clause"] - 1].strip() == "except Exception as error:"
    assert production_lines[owner["entry"] - 1].strip() == "observation_refused = True"
    # The multiline statements keep their COMPLETE span.
    by_name = {name: (start, end) for name, start, end in spans}
    assert by_name["binding"] == (1950, 1952), by_name
    assert by_name["timeline_import"] == (1915, 1918), by_name
    assert by_name["refusal_import"] == (1871, 1877), by_name
    assert by_name["completed"] == (1862, 1867), by_name
    assert by_name["schema_condition"] == (1962, 1964), by_name
    assert by_name["observation_invalid"] == (1964, 1964), by_name


def test_spc_the_observation_resolver_refuses_a_missing_or_duplicated_site():
    """The resolver refuses a missing, a duplicated and an ambiguous site.

    An observation setup failure is EXPLICIT: no empty map is ever
    presented as an observed fact.
    """

    source = _observation_synthetic_source()
    specs = tuple(
        spec for spec in fixture.OBSERVATION_SITE_SPECS
        if spec["name"] in _OBSERVATION_SYNTHETIC_SITES
    )
    resolved = fixture._observation_resolve(source, "_observation_synthetic_download", specs)
    assert resolved["sites"], resolved
    assert resolved["owner"]["entry"] > resolved["owner"]["clause"], resolved
    # A MISSING site: the mirror does not carry it and the resolver never
    # binds another statement in its place.
    missing = next(
        spec for spec in fixture.OBSERVATION_SITE_SPECS
        if spec["name"] == "budget_check"
    )
    with pytest.raises(ValueError):
        fixture._observation_resolve(
            source, "_observation_synthetic_download", specs + (missing,),
        )
    # A DUPLICATED site: an expected multiplicity of TWO that resolves
    # once is a setup failure and never a silent single site.
    duplicated = dict(next(
        spec for spec in fixture.OBSERVATION_SITE_SPECS if spec["name"] == "fstat"
    ))
    duplicated["count"] = 2
    with pytest.raises(ValueError):
        fixture._observation_resolve(
            source, "_observation_synthetic_download", (duplicated,),
        )
    # An AMBIGUOUS site: two specs that resolve the SAME statement are
    # refused and they never bind one line twice.
    original_fstat = next(
        spec for spec in fixture.OBSERVATION_SITE_SPECS if spec["name"] == "fstat"
    )
    ambiguous = dict(next(
        spec for spec in fixture.OBSERVATION_SITE_SPECS if spec["name"] == "fstat"
    ))
    ambiguous["name"] = "fstat_alias"
    with pytest.raises(ValueError):
        fixture._observation_resolve(
            source, "_observation_synthetic_download", (original_fstat, ambiguous),
        )


def test_spc_the_observation_records_the_real_transitions_of_one_invocation(tmp_path):
    """The observation records the REAL transitions of ONE invocation.

    The engine really runs over a REAL function and a REAL descriptor:
    the read is really entered and really returned, the parse really
    happened and the descriptor is really bound.
    """

    record, result, calls, observed = _observation_drive(tmp_path)
    assert calls == [_OBSERVATION_TASK_ID], calls
    assert _observation_schema_errors(record) == [], record
    assert record["observer"]["state"] == "observed", record["observer"]
    assert record["observer"]["mismatch"] is False, record["observer"]
    assert record["invocation"]["bound"] is True, record["invocation"]
    assert record["invocation"]["count"] == 1, record["invocation"]
    # The read is really entered and really returned.
    assert record["transport"]["preadEntered"] is True, record["transport"]
    assert record["transport"]["preadRequested"] == _OBSERVATION_GOOD_BYTES, record["transport"]
    assert record["transport"]["preadReturned"] == _OBSERVATION_GOOD_BYTES, record["transport"]
    assert record["transport"]["preadFailed"] is False, record["transport"]
    # The parse really happened and the descriptor is really bound.
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is True, record["transport"]
    assert record["descriptor"]["regularFile"] is True, record["descriptor"]
    assert record["descriptor"]["identityMatch"] is True, record["descriptor"]
    assert record["descriptor"]["state"] == "bound", record["descriptor"]
    assert record["descriptor"]["size"] == _OBSERVATION_GOOD_BYTES, record["descriptor"]
    # The owner caught NOTHING: the invocation completed normally.
    assert record["failure"]["entered"] is False, record["failure"]
    assert record["failure"]["boundary"] == "none", record["failure"]
    assert record["failure"]["completed"] is False, record["failure"]
    # The BOUNDED attribution of the BELOW CAP invocation: the default
    # event bound is recorded, the counted events are the real ones and
    # NO reason was ever latched.
    assert record["observer"]["eventLimit"] == fixture.OBSERVATION_EVENT_LIMIT
    assert record["observer"]["events"] > 0, record["observer"]
    assert record["observer"]["events"] <= record["observer"]["eventLimit"] + 1
    assert record["observer"]["events"] >= record["observer"]["samples"]
    assert record["observer"]["disableReason"] == "none", record["observer"]
    # The PHASE is the trace callback lifecycle only: the exact bound
    # return event was entered and the callback completed after it.  It
    # is NOT derived from the returned status of the product.
    assert record["observer"]["phase"] == "after_return_event", record["observer"]
    assert record["returnCode"] is None, record
    # The prior trace is released and the observation carries no payload,
    # no path, no identifier, no message and no traceback.
    assert sys.gettrace() is None
    serialized = json.dumps(record)
    assert str(tmp_path) not in serialized
    assert "sentinel" not in serialized
    assert "traceback" not in serialized
    # No FRAME reference and no local dump is ever retained.
    assert "frame" not in serialized
    assert "locals" not in serialized


def test_spc_the_observation_never_completes_an_operation_that_did_not_run(tmp_path):
    """The observation NEVER completes an operation that did not run.

    A pre-parse refusal reaches no read and no parse, and a local that
    merely pre-exists never completes an operation.
    """

    record, result, calls, observed = _observation_drive(tmp_path, mode="refusal")
    assert _observation_schema_errors(record) == [], record
    # The refusal happened BEFORE the read and BEFORE the parse.
    assert record["transport"]["preadEntered"] is False, record["transport"]
    assert record["transport"]["preadRequested"] is None, record["transport"]
    assert record["transport"]["preadReturned"] is None, record["transport"]
    assert record["transport"]["parseEntered"] is False, record["transport"]
    assert record["transport"]["parsed"] is None, record["transport"]
    # The exact refusal of the owner is the recorded boundary.
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "transform_consistency", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]
    # The descriptor facts come from the REAL fstat and never from the
    # descriptor alone.
    assert record["descriptor"]["size"] == _OBSERVATION_GOOD_BYTES, record["descriptor"]
    assert record["descriptor"]["identityMatch"] is None, record["descriptor"]
    assert record["descriptor"]["state"] == "not_observed", record["descriptor"]


def test_spc_the_observation_reports_the_actual_failure_of_an_entered_operation(tmp_path):
    """An entered operation that really fails reports the ACTUAL failure.

    The parse really raised: the parse is FALSE and never a completed
    one, and the read that really completed is still reported.
    """

    record, result, calls, observed = _observation_drive(tmp_path, mode="parse_failure")
    assert _observation_schema_errors(record) == [], record
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is False, record["transport"]
    assert record["transport"]["preadEntered"] is True, record["transport"]
    # The read that really returned carried the REAL bytes of THIS mode.
    assert record["transport"]["preadReturned"] == len(
        _OBSERVATION_SYNTHETIC_PAYLOADS["parse_failure"]
    ), record["transport"]
    assert record["transport"]["preadFailed"] is False, record["transport"]
    # The OWNER caught the failure at ITS outer handler and the exact
    # location is the parse itself.
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "parse", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_distinguishes_a_parsed_document_from_a_schema_refusal(tmp_path):
    """A PARSED document and a LATER schema refusal are DISTINCT facts.

    The parse of a JSON document that the schema then refuses is a
    completed parse: the later refusal never undoes it.
    """

    record, result, calls, observed = _observation_drive(tmp_path, mode="schema")
    assert _observation_schema_errors(record) == [], record
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is True, record["transport"]
    # The schema refusal is a SEPARATE and later fact.
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "observation_invalid", record["failure"]
    assert record["failure"]["ownerRefusal"] == "pending_proof_observation_invalid", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_selects_the_outer_owner_error_and_ignores_a_recovered_inner_catch(tmp_path):
    """The owner error is selected and a RECOVERED inner catch is ignored.

    A recovered inner catch is never the owner's failure and it never
    becomes the recorded boundary.
    """

    record, result, calls, observed = _observation_drive(tmp_path, mode="recovered")
    assert _observation_schema_errors(record) == [], record
    # The recovered inner catch is NOT the owner's failure.
    assert record["failure"]["entered"] is False, record["failure"]
    assert record["failure"]["boundary"] == "none", record["failure"]
    assert record["failure"]["completed"] is False, record["failure"]
    # The parse really failed and it never became a completed parse.
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is False, record["transport"]
    # The read that really completed is still reported.
    # It carried the REAL bytes of THIS mode.
    assert record["transport"]["preadReturned"] == len(
        _OBSERVATION_SYNTHETIC_PAYLOADS["recovered"]
    ), record["transport"]


def test_spc_the_observation_preserves_the_product_result_and_the_raised_exception(tmp_path):
    """The observation NEVER replaces the product's result or its error.

    The precreated exception object is the SAME object and the product
    is delegated EXACTLY once.
    """

    raised = fixture._observation_record()
    with pytest.raises(_ObservationSentinelError) as caught:
        _observation_drive(tmp_path, mode="sentinel", record=raised, census_enabled=True)
    assert caught.value is _OBSERVATION_SENTINEL, caught.value
    assert str(caught.value) == "owned sentinel"
    # The raised exception is the PRODUCT's own and the observation
    # latched NO reason: the unwind is not an observation fault.
    assert raised["observer"]["disableReason"] == "none", raised["observer"]
    assert raised["observer"]["mismatch"] is False, raised["observer"]
    assert raised["observer"]["phase"] == "after_return_event", raised["observer"]
    assert raised["observer"]["events"] > 0, raised["observer"]
    _assert_complete_census(raised)
    assert raised["invocation"]["count"] == 1, raised["invocation"]
    # The prior trace is released even when the product raises.
    assert sys.gettrace() is None
    # The OWNED claim is released and a FRESH same-task observer succeeds.
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
    fresh = _observation_drive(tmp_path)
    assert fresh[2] == [_OBSERVATION_TASK_ID], fresh[2]
    assert fresh[0]["observer"]["state"] == "observed", fresh[0]["observer"]
    assert fresh[0]["invocation"]["bound"] is True, fresh[0]["invocation"]
    # The FRESH observation has its own attribution: the refusal of the
    # earlier one is never inherited.
    assert fresh[0]["observer"]["disableReason"] == "none", fresh[0]["observer"]
    assert fresh[0]["observer"]["phase"] == "after_return_event", fresh[0]["observer"]


def test_spc_the_observation_binds_the_first_actual_invocation_thread(tmp_path):
    """The observation binds the FIRST ACTUAL invocation thread.

    The route installs the observation on one thread and the real
    download runs on another one: the observation binds the ACTUAL
    invoking thread, it stays healthy and the result of the product is
    unchanged.
    """

    resolved = _observation_synthetic_resolved()
    record = fixture._observation_record()
    observed = fixture.install_observation_engine(
        _observation_synthetic_download, resolved,
        task_id=_OBSERVATION_TASK_ID, record=record,
    )
    payload = tmp_path / "observation-payload.bin"
    payload.write_bytes(_OBSERVATION_SYNTHETIC_PAYLOADS["good"])
    descriptor = os.open(payload, os.O_RDONLY)
    calls: list = []
    results: list = []
    failures: list = []

    def _invoke() -> None:
        try:
            results.append(observed(
                object(), task_id=_OBSERVATION_TASK_ID,
                observation_descriptor=descriptor, mode="good", calls=calls,
            ))
        except BaseException as error:  # noqa: BLE001 - the fact is the refusal
            failures.append(error)

    worker = threading.Thread(target=_invoke)
    worker.start()
    worker.join(timeout=30)
    os.close(descriptor)
    assert not failures, failures
    # The result of the product is UNCHANGED.
    assert results == [None], results
    assert calls == [_OBSERVATION_TASK_ID], calls
    # The observation is HEALTHY: it is the FIRST ACTUAL invocation.
    assert record["observer"]["state"] == "observed", record["observer"]
    assert record["observer"]["mismatch"] is False, record["observer"]
    assert record["invocation"]["bound"] is True, record["invocation"]
    assert record["invocation"]["count"] == 1, record["invocation"]
    assert record["cleanup"]["state"] == "restored", record["cleanup"]
    assert record["transport"]["preadEntered"] is True, record["transport"]
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is True, record["transport"]
    assert record["failure"]["entered"] is False, record["failure"]
    # The BOUNDED attribution of the bound invocation: no reason and the
    # callback reached its return event.
    assert record["observer"]["disableReason"] == "none", record["observer"]
    assert record["observer"]["phase"] == "after_return_event", record["observer"]
    assert record["observer"]["events"] > 0, record["observer"]
    assert record["observer"]["eventLimit"] == fixture.OBSERVATION_EVENT_LIMIT
    # The OWNED claim is released and the prior trace is restored.
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
    assert sys.gettrace() is None


def test_spc_the_observation_refuses_an_overlapping_second_target_call(tmp_path, monkeypatch):
    """An OVERLAPPING SECOND target call keeps the observation UNUSABLE.

    The second call really overlaps the first one: it goes through the
    OWNED wrapper while the first call is still running.
    """

    record, result, calls, observed = _observation_drive(tmp_path, mode="reentrant")
    assert calls == [_OBSERVATION_TASK_ID, _OBSERVATION_TASK_ID], calls
    assert record["invocation"]["count"] == 2, record["invocation"]
    assert record["observer"]["state"] == "unknown", record["observer"]
    assert record["observer"]["mismatch"] is True, record["observer"]
    # The SECOND call is its own reason and the callback never reached
    # the bound return event again.
    assert record["observer"]["disableReason"] == "invocation_mismatch", record["observer"]
    assert record["observer"]["phase"] == "bound", record["observer"]
    assert _observation_schema_errors(record) == [], record
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS

    # The owner thread has ALREADY overflowed the primary before the other
    # thread makes its same-instance/task call. Both product calls stay real.
    for census_enabled in (False, True):
        entered, release = threading.Event(), threading.Event()
        gate = (entered, release)
        payload = tmp_path / "observation-overlap-payload.bin"
        payload.write_bytes(_OBSERVATION_GOOD_PAYLOAD)
        descriptor = os.open(payload, os.O_RDONLY)
        cross = fixture._observation_record()
        observed = fixture.install_observation_engine(
            _observation_synthetic_download, _observation_synthetic_resolved(),
            task_id=_OBSERVATION_TASK_ID, record=cross, event_limit=4, census_enabled=census_enabled,
        )
        instance, calls, facts, results, errors, trace_writes = object(), [], [], [], [], []
        arguments = dict(task_id=_OBSERVATION_TASK_ID, observation_descriptor=descriptor,
                         mode="good", calls=calls, census_gate=gate, call_facts=facts)
        real_settrace, real_gettrace = sys.settrace, sys.gettrace

        def record_trace_write(function):
            trace_writes.append(threading.get_ident())
            return real_settrace(function)

        def owner_call():
            try:
                results.append((observed(instance, **arguments), real_gettrace()))
            except BaseException as error:
                errors.append(error)

        owner = threading.Thread(target=owner_call)
        try:
            with monkeypatch.context() as patch:
                patch.setattr(sys, "settrace", record_trace_write)
                owner.start()
                try:
                    assert entered.wait(timeout=10), "the actual owner did not reach its barrier"
                    assert owner.is_alive()
                    assert cross["observer"]["events"] == 5
                    assert cross["observer"]["disableReason"] == "event_limit"
                    assert cross["observer"]["state"] == "unknown"
                    assert cross["observer"]["samples"] == 0
                    second_result = observed(instance, **arguments)
                    assert second_result is None
                finally:
                    release.set()
                    owner.join(timeout=10)
                assert not owner.is_alive()
            assert not errors, errors
            assert results == [(None, None)], results
            assert calls == [_OBSERVATION_TASK_ID, _OBSERVATION_TASK_ID]
            expected_args = (instance, _OBSERVATION_TASK_ID, descriptor, "good", gate)
            assert facts == [expected_args, expected_args]
            assert trace_writes and set(trace_writes) == {owner.ident}, trace_writes
            assert cross["invocation"] == {"bound": True, "count": 2}
            if census_enabled:
                assert cross["census"]["state"] == "fault"
                assert cross["census"]["failure"] == "invocation_mismatch"
                assert cross["census"]["hookDetached"] is True
                assert cross["census"]["claimReleased"] is True
            else:
                assert cross["census"]["enabled"] is False and cross["census"]["events"] == 0
                assert cross["cutoff"]["state"] == "detached"
                assert cross["cutoff"]["claimReleased"] is True
            assert cross["observer"]["mismatch"] is True
            assert cross["observer"]["events"] == 5
            assert cross["observer"]["samples"] == 0
            assert cross["observer"]["state"] == "unknown"
            assert cross["observer"]["disableReason"] == "event_limit"
            assert cross["cleanup"]["trace"] == {"state": "restored", "restored": True}
            assert _observation_schema_errors(cross) == [], cross
            assert fixture._OBSERVATION_CLAIMS == {}
            assert real_gettrace() is None
        finally:
            release.set()
            if owner.ident is not None:
                owner.join(timeout=10)
            os.close(descriptor)

    # A real complete measurement cannot be forged into a complete count2.
    complete, _, _, _ = _observation_drive(tmp_path, census_enabled=True)
    _assert_complete_census(complete)
    for invocation in ({"bound": True, "count": 2}, {"bound": False, "count": 1}):
        forged = {**complete, "invocation": invocation}
        assert _observation_schema_errors(forged)
        with pytest.raises(AssertionError):
            _assert_complete_census(forged)


def test_spc_the_observation_keeps_a_successful_null_parse_and_the_later_refusal(tmp_path):
    """A successful JSON null parse is a parse and the later refusal is exact."""

    record, result, calls, observed = _observation_drive(tmp_path, mode="null")
    assert _observation_schema_errors(record) == [], record
    # The PARSE really succeeded: a JSON null is a parse.
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is True, record["transport"]
    # The LATER owner error is exact: the schema condition refused the
    # non-object.  The SYNTHETIC classifier starts UNSET and the
    # refusal raises BEFORE its assignment, so the handler preserves the
    # unset classifier and the owner refusal is NONE.
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "schema_condition", record["failure"]
    assert record["failure"]["ownerRefusal"] == "none", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_keeps_a_successful_list_parse_and_the_later_refusal(tmp_path):
    """A successful JSON list parse is a parse and the later refusal is exact."""

    record, result, calls, observed = _observation_drive(tmp_path, mode="schema")
    assert _observation_schema_errors(record) == [], record
    assert record["transport"]["parseEntered"] is True, record["transport"]
    assert record["transport"]["parsed"] is True, record["transport"]
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "observation_invalid", record["failure"]
    assert record["failure"]["ownerRefusal"] == (
        "pending_proof_observation_invalid"
    ), record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_reports_an_entered_fstat_failure(tmp_path):
    """An entered fstat that really fails is a FAILURE and never a completion."""

    record, result, calls, observed = _observation_drive(tmp_path, mode="fstat_failure")
    assert _observation_schema_errors(record) == [], record
    assert record["transport"]["fstatEntered"] is True, record["transport"]
    assert record["transport"]["preadEntered"] is False, record["transport"]
    assert record["transport"]["parseEntered"] is False, record["transport"]
    assert record["transport"]["parsed"] is None, record["transport"]
    # The descriptor FAILED and it never carries a later completion.
    assert record["descriptor"]["state"] == "failed", record["descriptor"]
    assert record["descriptor"]["size"] is None, record["descriptor"]
    assert record["descriptor"]["regularFile"] is None, record["descriptor"]
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "fstat", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_reports_an_entered_pread_failure(tmp_path):
    """An entered read that really fails is a FAILURE and never a completion."""

    record, result, calls, observed = _observation_drive(tmp_path, mode="pread_failure")
    assert _observation_schema_errors(record) == [], record
    assert record["transport"]["fstatEntered"] is True, record["transport"]
    assert record["transport"]["preadEntered"] is True, record["transport"]
    assert record["transport"]["preadRequested"] == _OBSERVATION_GOOD_BYTES, record["transport"]
    assert record["transport"]["preadReturned"] is None, record["transport"]
    assert record["transport"]["preadFailed"] is True, record["transport"]
    assert record["transport"]["parseEntered"] is False, record["transport"]
    assert record["transport"]["parsed"] is None, record["transport"]
    assert record["failure"]["entered"] is True, record["failure"]
    assert record["failure"]["boundary"] == "pread", record["failure"]
    assert record["failure"]["completed"] is True, record["failure"]


def test_spc_the_observation_binds_one_target_and_invalidates_a_second_call(tmp_path):
    """The observation binds ONE target and it invalidates the others.

    An unrelated task is delegated unchanged and it never contaminates
    the target record.  A second, a reentrant or a concurrent target
    call irreversibly invalidates the shared diagnostic evidence.
    """

    resolved = _observation_synthetic_resolved()
    payload = tmp_path / "observation-payload.bin"
    payload.write_bytes(_OBSERVATION_SYNTHETIC_PAYLOADS["good"])
    descriptor = os.open(payload, os.O_RDONLY)
    try:
        # An UNRELATED task is delegated unchanged.
        record = fixture._observation_record()
        observed = fixture.install_observation_engine(
            _observation_synthetic_download, resolved,
            task_id=_OBSERVATION_TASK_ID, record=record,
        )
        calls: list = []
        observed(
            object(), task_id="media_task_" + "c" * 32,
            observation_descriptor=descriptor, mode="good", calls=calls,
        )
        assert calls == ["media_task_" + "c" * 32], calls
        assert record["invocation"]["count"] == 0, record["invocation"]
        assert record["observer"]["state"] == "not_observed", record["observer"]
        assert record["observer"]["mismatch"] is False, record["observer"]

        # A SECOND target call invalidates the shared evidence.
        record = fixture._observation_record()
        observed = fixture.install_observation_engine(
            _observation_synthetic_download, resolved,
            task_id=_OBSERVATION_TASK_ID, record=record,
        )
        calls = []
        observed(
            object(), task_id=_OBSERVATION_TASK_ID,
            observation_descriptor=descriptor, mode="good", calls=calls,
        )
        observed(
            object(), task_id=_OBSERVATION_TASK_ID,
            observation_descriptor=descriptor, mode="good", calls=calls,
        )
        assert calls == [_OBSERVATION_TASK_ID, _OBSERVATION_TASK_ID], calls
        assert record["invocation"]["count"] == 2, record["invocation"]
        assert record["observer"]["state"] == "unknown", record["observer"]
        assert record["observer"]["mismatch"] is True, record["observer"]
        assert _observation_schema_errors(record) == [], record
    finally:
        os.close(descriptor)
    assert sys.gettrace() is None
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS


def test_spc_the_observation_work_is_bounded_and_an_overflow_disables_it(tmp_path, monkeypatch):
    """The observation work is BOUNDED and an overflow disables it.

    The bound counts EVERY event that the observer handles, not only the
    registered lines, and the overflow disables the reductions
    permanently.
    """

    original_trace_factory = fixture._observation_trace
    callbacks: list = []
    cutoff_counts: list = []

    def count_actual_callbacks(state):
        original_trace = original_trace_factory(state)

        def counted(frame, event, arg):
            callbacks.append(event)
            value = original_trace(frame, event, arg)
            if state["record"]["cutoff"]["state"] == "detached":
                assert sys.gettrace() is None
                cutoff_counts.append(len(callbacks))
            return counted if value is original_trace else value

        return counted

    with monkeypatch.context() as patch:
        patch.setattr(fixture, "_observation_trace", count_actual_callbacks)
        record, result, calls, observed = _observation_drive(tmp_path, event_limit=4)
    assert len(callbacks) == 5 and cutoff_counts == [5]
    assert record["cutoff"] == {
        "state": "detached", "events": 5, "failure": "none", "exposure": "none", "claimReleased": True,
    }
    assert calls == [_OBSERVATION_TASK_ID], calls
    assert record["observer"]["state"] == "unknown", record["observer"]
    assert record["observer"]["mismatch"] is False, record["observer"]
    # The ACTUAL applied event bound is RECORDED and it is never
    # presented as the default bound.
    assert record["observer"]["eventLimit"] == 4, record["observer"]
    assert record["observer"]["eventLimit"] != fixture.OBSERVATION_EVENT_LIMIT
    # The counted events SATURATE at the bound plus one and they never
    # grow again after the disable.
    assert record["observer"]["events"] == 5, record["observer"]
    # The FIRST absorbing reason is the event bound itself.
    assert record["observer"]["disableReason"] == "event_limit", record["observer"]
    # The reductions are DISABLED: no fact is ever reduced after the
    # overflow and a missing observation is never a success.
    assert record["transport"]["parseEntered"] is False, record["transport"]
    assert record["transport"]["parsed"] is None, record["transport"]
    assert record["failure"]["entered"] is False, record["failure"]
    # The reduced transitions are bound too.
    callbacks.clear()
    cutoff_counts.clear()
    with monkeypatch.context() as patch:
        patch.setattr(fixture, "_observation_trace", count_actual_callbacks)
        record, result, calls, observed = _observation_drive(tmp_path, sample_limit=1)
    assert cutoff_counts == [len(callbacks)]
    assert record["cutoff"]["state"] == "detached"
    assert record["cutoff"]["events"] == record["observer"]["events"] == len(callbacks)
    assert record["observer"]["state"] == "unknown", record["observer"]
    assert record["observer"]["samples"] == 1, record["observer"]
    # The ACTUAL applied sample bound is recorded and the reason is the
    # sample bound itself: it is never the event bound.
    assert record["observer"]["sampleLimit"] == 1, record["observer"]
    assert record["observer"]["disableReason"] == "sample_limit", record["observer"]
    assert record["observer"]["disableReason"] != "event_limit"
    assert record["transport"]["parsed"] is None, record["transport"]
    assert sys.gettrace() is None
    sentinel_record = fixture._observation_record()
    with pytest.raises(_ObservationSentinelError) as error:
        _observation_drive(tmp_path, mode="sentinel", event_limit=4, record=sentinel_record)
    assert error.value is _OBSERVATION_SENTINEL
    assert sentinel_record["observer"]["disableReason"] == "event_limit"
    assert sentinel_record["cutoff"]["state"] == "detached"
    assert sentinel_record["cutoff"]["claimReleased"] is True

    # Primary overflow does not truncate the independent census or resume reductions.
    original_line = fixture._observation_line
    reductions: list = []

    def counted_line(state, frame):
        assert state["disabled"] is False
        reductions.append(state["record"]["observer"]["events"])
        return original_line(state, frame)

    with monkeypatch.context() as patch:
        patch.setattr(fixture, "_observation_line", counted_line)
        continued, result, calls, _ = _observation_drive(
            tmp_path, mode="census_generator", event_limit=4, census_enabled=True,
        )
    census = _assert_complete_census(continued)
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert continued["observer"]["events"] == 5
    assert continued["observer"]["disableReason"] == "event_limit"
    assert continued["observer"]["state"] == "unknown"
    assert continued["observer"]["samples"] == 0
    assert continued["transport"]["parsed"] is None
    assert reductions and max(reductions) <= 4
    assert census["events"] > continued["observer"]["events"]
    assert census["categories"]["foreign_call"] >= 17, census
    assert census["entryPhases"]["return_event"] == 1, census
    assert census["entryPhases"]["after_return_event"] > 0, census
    reentrant, result, calls, _ = _observation_drive(
        tmp_path, mode="reentrant", event_limit=4, census_enabled=True,
    )
    assert calls == [_OBSERVATION_TASK_ID, _OBSERVATION_TASK_ID]
    assert reentrant["observer"]["disableReason"] == "event_limit"
    assert reentrant["census"]["state"] == "fault"
    assert reentrant["census"]["failure"] == "invocation_mismatch"
    assert reentrant["census"]["hookDetached"] is True
    assert _observation_schema_errors(reentrant) == [], reentrant

    # An independently smaller census cap really detaches the installed trace.
    captured: list = []
    original_detach = fixture._observation_census_detach

    def observed_detach(state):
        detached = original_detach(state)
        captured.append((detached, sys.gettrace(), state["record"]["census"]["events"]))
        return detached

    with monkeypatch.context() as patch:
        patch.setattr(fixture, "_observation_census_detach", observed_detach)
        truncated, result, calls, _ = _observation_drive(
            tmp_path, census_enabled=True, census_limit=4,
        )
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert truncated["census"]["state"] == "truncated"
    assert truncated["census"]["events"] == 5
    assert truncated["census"]["failure"] == "census_limit"
    assert truncated["observer"]["disableReason"] == "census_limit"
    assert captured and all(ok and hook is None and count == 5 for ok, hook, count in captured)
    assert truncated["census"]["hookDetached"] is True
    assert truncated["census"]["events"] == sum(truncated["census"]["categories"].values())
    assert _observation_schema_errors(truncated) == [], truncated
    assert sys.gettrace() is None
    assert fixture._OBSERVATION_CLAIMS == {}


def test_spc_the_observation_survives_a_hook_failure_and_delegates_unchanged(tmp_path, monkeypatch):
    """A hook failure NEVER blocks the product and it latches the record.

    The query of the prior trace, the installation of the trace and the
    callback of the observer are all defended: the product runs exactly
    once and the diagnostic is unusable.
    """

    def _finality() -> None:
        """The OWNED claim is absent and a FRESH observer succeeds."""

        assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
        fresh = _observation_drive(tmp_path)
        assert fresh[2] == [_OBSERVATION_TASK_ID], fresh[2]
        assert fresh[0]["observer"]["state"] == "observed", fresh[0]["observer"]
        assert fresh[0]["observer"]["mismatch"] is False, fresh[0]["observer"]
        assert fresh[0]["invocation"]["bound"] is True, fresh[0]["invocation"]
        assert fresh[0]["invocation"]["count"] == 1, fresh[0]["invocation"]

    def _failing_gettrace():
        raise RuntimeError("the trace query failed")

    monkeypatch.setattr(sys, "gettrace", _failing_gettrace)
    record, result, calls, observed = _observation_drive(tmp_path, census_enabled=True)
    monkeypatch.undo()
    assert calls == [_OBSERVATION_TASK_ID], calls
    assert record["observer"]["state"] == "unknown", record["observer"]
    assert record["transport"]["parsed"] is None, record["transport"]
    # The QUERY fault is its own reason and it is never the callback
    # fault and never the event bound.
    assert record["observer"]["disableReason"] == "gettrace_fault", record["observer"]
    assert record["observer"]["disableReason"] != "callback_fault"
    assert record["observer"]["disableReason"] != "event_limit"
    assert record["census"]["state"] == "fault"
    assert record["census"]["failure"] == "gettrace_fault"
    _finality()

    def _failing_settrace(function=None):
        raise RuntimeError("the trace installation failed")

    monkeypatch.setattr(sys, "settrace", _failing_settrace)
    record, result, calls, observed = _observation_drive(tmp_path, census_enabled=True)
    monkeypatch.undo()
    assert calls == [_OBSERVATION_TASK_ID], calls
    assert record["observer"]["state"] == "failed", record["observer"]
    assert record["cleanup"]["trace"]["state"] == "failed", record["cleanup"]
    assert record["cleanup"]["trace"]["restored"] is False, record["cleanup"]
    # The INSTALL fault is its own reason.
    assert record["observer"]["disableReason"] == "install_fault", record["observer"]
    assert record["observer"]["disableReason"] != "callback_fault"
    assert record["census"]["state"] == "fault"
    assert record["census"]["failure"] == "install_fault"
    _finality()

    def _failing_complete(state, site, scope):
        raise RuntimeError("the observer callback failed")

    monkeypatch.setattr(fixture, "_observation_complete", _failing_complete)
    record, result, calls, observed = _observation_drive(tmp_path, census_enabled=True)
    monkeypatch.undo()
    assert calls == [_OBSERVATION_TASK_ID], calls
    # The result of the product is UNCHANGED by the callback fault.
    assert result is None, result
    assert record["observer"]["state"] == "unknown", record["observer"]
    # The CALLBACK fault is caught by the real trace callback and it is
    # its own reason: it is never the query, the install or the
    # restoration fault.
    assert record["observer"]["disableReason"] == "callback_fault", record["observer"]
    assert record["census"]["state"] == "fault"
    assert record["census"]["failure"] == "callback_fault"
    assert record["census"]["hookDetached"] is True
    assert record["observer"]["disableReason"] != "gettrace_fault"
    assert record["observer"]["disableReason"] != "install_fault"
    assert record["observer"]["disableReason"] != "trace_restore_fault"
    # The FIRST reason survives the HEALTHY independent cleanup that
    # follows it: it is never overwritten.
    assert record["cleanup"]["trace"]["state"] == "restored", record["cleanup"]
    assert record["observer"]["disableReason"] == "callback_fault", record["observer"]
    _finality()
    assert sys.gettrace() is None

    # A query fault DURING detachment differs from an initial query fault.
    real_gettrace, real_settrace = sys.gettrace, sys.settrace
    query_calls: list = []

    def failing_detach_query():
        query_calls.append(True)
        if len(query_calls) == 2:
            raise RuntimeError("owned synthetic detach query failure")
        return real_gettrace()

    with monkeypatch.context() as patch:
        patch.setattr(sys, "gettrace", failing_detach_query)
        try:
            queried, result, calls, _ = _observation_drive(tmp_path, census_enabled=True)
        finally:
            real_settrace(None)
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert queried["census"]["state"] == "fault"
    assert queried["census"]["failure"] == "gettrace_fault"
    assert queried["census"]["exposure"] == "outer_guard_only"
    assert queried["census"]["hookDetached"] is False
    assert _observation_schema_errors(queried) == [], queried
    _finality()


def test_spc_the_observation_refuses_a_prior_trace_and_never_disables_it(tmp_path):
    """A PRIOR tracing policy is REFUSED and it is never disabled.

    The observation refuses itself, the prior policy stays installed and
    the product runs unchanged.
    """

    def _prior(frame, event, arg):
        return None

    sys.settrace(_prior)
    try:
        record, result, calls, observed = _observation_drive(tmp_path, census_enabled=True)
        assert sys.gettrace() is _prior
    finally:
        sys.settrace(None)
    assert calls == [_OBSERVATION_TASK_ID], calls
    assert record["observer"]["state"] == "refused", record["observer"]
    assert record["observer"]["mismatch"] is False, record["observer"]
    assert record["transport"]["parsed"] is None, record["transport"]
    assert record["failure"]["entered"] is False, record["failure"]
    assert record["cleanup"]["trace"]["state"] == "not_installed", record["cleanup"]
    # The REFUSAL is its own reason and the phase never left its
    # initial value: the callback never bound anything.
    assert record["observer"]["disableReason"] == "prior_trace", record["observer"]
    assert record["observer"]["phase"] == "before_binding", record["observer"]
    assert record["census"]["state"] == "refused"
    assert record["census"]["failure"] == "prior_trace"
    assert record["census"]["events"] == 0
    sys.settrace(_prior)
    try:
        primary_only, result, calls, _ = _observation_drive(tmp_path)
        assert sys.gettrace() is _prior
    finally:
        sys.settrace(None)
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert primary_only["observer"]["state"] == "refused"
    assert primary_only["cutoff"]["state"] == "not_required"
    assert _observation_schema_errors(primary_only) == [], primary_only
    # The OWNED claim is released and a FRESH same-task observer succeeds.
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
    fresh = _observation_drive(tmp_path)
    assert fresh[2] == [_OBSERVATION_TASK_ID], fresh[2]
    assert fresh[0]["observer"]["state"] == "observed", fresh[0]["observer"]
    assert fresh[0]["invocation"]["bound"] is True, fresh[0]["invocation"]


def test_spc_the_observation_cleanup_is_independent_and_absorbs_a_failure(tmp_path, monkeypatch):
    """The cleanup facts are INDEPENDENT and a failure is ABSORBED.

    The prior trace and the prior method are exactly restored, a foreign
    hook is never replaced and a failed trace restoration is never
    healed by a healthy wrapper restoration.
    """

    # A FAILED trace restoration is never healed by the wrapper fact.
    record = fixture._observation_record()
    record["cleanup"]["trace"]["state"] = "failed"
    record["cleanup"]["trace"]["restored"] = False
    record["cleanup"]["wrapper"]["state"] = "restored"
    record["cleanup"]["wrapper"]["restored"] = True
    fixture._observation_cleanup_settle(record)
    assert record["cleanup"]["state"] == "failed", record["cleanup"]
    assert record["cleanup"]["restored"] is False, record["cleanup"]
    assert _observation_schema_errors(record) == [], record["cleanup"]

    # The OWNED wrapper is restored and the FOREIGN one is not.
    class _Downloader:
        def _download_video_file(self):
            return "product"

    holder = type("_Holder", (), {})
    holder.YtDlpMediaDownloader = _Downloader
    original = holder.YtDlpMediaDownloader._download_video_file
    owned = _Downloader._download_video_file
    holder.YtDlpMediaDownloader._download_video_file = owned
    restored = fixture._observation_record()
    handle = {
        "downloader": holder, "original": original, "record": restored,
        "installedMethod": owned, "installed": True,
    }
    restored["cleanup"]["wrapper"]["state"] = "installed"
    fixture._observation_restore_wrapper(handle)
    assert holder.YtDlpMediaDownloader._download_video_file is original
    assert restored["cleanup"]["wrapper"]["state"] == "restored", restored["cleanup"]
    assert restored["cleanup"]["state"] == "restored", restored["cleanup"]

    def _foreign(self):
        return "foreign"

    holder.YtDlpMediaDownloader._download_video_file = _foreign
    mismatched = fixture._observation_record()
    handle = {
        "downloader": holder, "original": original, "record": mismatched,
        "installedMethod": owned, "installed": True,
    }
    mismatched["cleanup"]["wrapper"]["state"] = "installed"
    fixture._observation_restore_wrapper(handle)
    # The FOREIGN hook is NOT replaced and the observation is unusable.
    assert holder.YtDlpMediaDownloader._download_video_file is _foreign
    assert mismatched["cleanup"]["wrapper"]["state"] == "failed", mismatched["cleanup"]
    assert mismatched["observer"]["state"] == "unknown", mismatched["observer"]
    assert mismatched["observer"]["mismatch"] is True, mismatched["observer"]
    # The WRAPPER mismatch is its own reason.
    assert mismatched["observer"]["disableReason"] == "wrapper_mismatch", mismatched["observer"]
    assert mismatched["observer"]["disableReason"] != "trace_restore_fault"

    # The prior trace is exactly restored and a FAILED restoration is
    # explicit and it is never a healthy cleanup.
    previous = sys.gettrace()
    installed: list = []
    real_settrace = sys.settrace

    def _failing_settrace(function=None):
        installed.append(function)
        if len(installed) == 2:
            raise RuntimeError("the trace restoration failed")
        return real_settrace(function)

    monkeypatch.setattr(sys, "settrace", _failing_settrace)
    try:
        record, result, calls, observed = _observation_drive(tmp_path)
    finally:
        monkeypatch.undo()
        sys.settrace(previous)
    assert record["cleanup"]["trace"]["state"] == "failed", record["cleanup"]
    assert record["cleanup"]["trace"]["restored"] is False, record["cleanup"]
    assert record["cleanup"]["state"] == "failed", record["cleanup"]
    # The RESTORATION fault is its own reason and it is never the
    # callback fault.
    assert record["observer"]["disableReason"] == "trace_restore_fault", record["observer"]
    assert record["observer"]["disableReason"] != "callback_fault"
    # The FIRST reason survives a HEALTHY independent cleanup: it is
    # never overwritten by a later healthy step.
    record["cleanup"]["wrapper"]["state"] = "restored"
    record["cleanup"]["wrapper"]["restored"] = True
    fixture._observation_cleanup_settle(record)
    assert record["observer"]["disableReason"] == "trace_restore_fault", record["observer"]
    # The OWNED claim is released and a FRESH same-task observer succeeds.
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
    fresh = _observation_drive(tmp_path)
    assert fresh[2] == [_OBSERVATION_TASK_ID], fresh[2]
    assert fresh[0]["observer"]["state"] == "observed", fresh[0]["observer"]
    assert fresh[0]["invocation"]["bound"] is True, fresh[0]["invocation"]

    # Early primary removal fails, but finally later succeeds: the failed
    # cutoff/cleanup must remain absorbing, not be silently healed.
    failed_removal: list = []

    def fail_first_primary_removal(function):
        if function is None and not failed_removal:
            failed_removal.append(True)
            raise RuntimeError("owned primary cutoff failure")
        return real_settrace(function)

    with monkeypatch.context() as patch:
        patch.setattr(sys, "settrace", fail_first_primary_removal)
        try:
            primary_failed, result, calls, _ = _observation_drive(tmp_path, event_limit=4)
            actually_closed = sys.gettrace() is previous
        finally:
            real_settrace(previous)
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert actually_closed is True
    assert primary_failed["observer"]["events"] == 5
    assert primary_failed["observer"]["disableReason"] == "event_limit"
    assert primary_failed["cutoff"]["state"] == "failed"
    assert primary_failed["cutoff"]["failure"] == "trace_restore_fault"
    assert primary_failed["cutoff"]["exposure"] == "outer_guard_only"
    assert primary_failed["cutoff"]["claimReleased"] is True
    assert primary_failed["cleanup"]["trace"] == {"state": "failed", "restored": False}
    assert primary_failed["cleanup"]["state"] == "failed"
    assert _observation_schema_errors(primary_failed) == [], primary_failed

    # Failed census detachment is not a claimed hard callback bound or complete
    # measurement. The unit restores its own residual hook in an outer finally.
    def refuse_census_restore(function=None):
        if function is None:
            raise RuntimeError("owned synthetic detach failure")
        return real_settrace(function)

    with monkeypatch.context() as patch:
        patch.setattr(sys, "settrace", refuse_census_restore)
        try:
            failed, result, calls, _ = _observation_drive(
                tmp_path, event_limit=4, census_enabled=True,
            )
            hook_was_live = sys.gettrace() is not previous
        finally:
            real_settrace(previous)
    assert calls == [_OBSERVATION_TASK_ID] and result is None
    assert hook_was_live is True
    assert failed["observer"]["disableReason"] == "event_limit"
    assert failed["census"]["state"] == "fault"
    assert failed["census"]["failure"] == "trace_restore_fault"
    assert failed["census"]["hookDetached"] is False
    assert failed["census"]["exposure"] == "outer_guard_only"
    assert failed["cleanup"]["state"] == "failed"
    assert failed["census"]["claimReleased"] is True
    assert _observation_schema_errors(failed) == [], failed
    assert fixture._OBSERVATION_CLAIMS == {}
    assert sys.gettrace() is previous

    # A foreign hook installed during the invocation must never be replaced.
    original_complete = fixture._observation_complete
    foreign_installed: list = []

    def foreign_hook(frame, event, arg):
        return None

    def install_foreign_after_transition(state, site, scope):
        value = original_complete(state, site, scope)
        if not foreign_installed:
            foreign_installed.append(True)
            real_settrace(foreign_hook)
        return value

    for census_enabled in (False, True):
        foreign_installed.clear()
        with monkeypatch.context() as patch:
            patch.setattr(fixture, "_observation_complete", install_foreign_after_transition)
            try:
                foreign, result, calls, _ = _observation_drive(tmp_path, census_enabled=census_enabled)
                foreign_survived = sys.gettrace() is foreign_hook
            finally:
                real_settrace(previous)
        assert calls == [_OBSERVATION_TASK_ID] and result is None
        assert foreign_survived is True
        if census_enabled:
            assert foreign["census"]["state"] == "fault"
            assert foreign["census"]["failure"] == "hook_mismatch"
            assert foreign["census"]["hookDetached"] is False
        else:
            assert foreign["cutoff"]["state"] == "failed"
            assert foreign["cutoff"]["failure"] == "hook_mismatch"
            assert foreign["cutoff"]["exposure"] == "outer_guard_only"
        assert foreign["cleanup"]["trace"]["state"] == "failed"
        assert _observation_schema_errors(foreign) == [], foreign
        assert fixture._OBSERVATION_CLAIMS == {}


def test_spc_the_observation_of_the_real_cache_refusal_route_is_exact(cache_refusal_route):
    """Internal-v6: genuine cache proof with an honest bounded UNKNOWN diagnostic."""

    route = cache_refusal_route
    _assert_genuine_product_route(route)
    refusals = route["cacheRefusals"]
    assert refusals["foreignTaskRefused"] is True, route
    assert refusals["foreignGenerationRefused"] is True, route
    assert refusals["ownProvenancePresent"] is True, route
    observation = route["downloadObservation"]
    _assert_bounded_unknown_primary(observation)
    for section, key in (("transport", "preadRequested"), ("transport", "preadReturned"),
                         ("transport", "parsed")):
        value = observation[section][key]
        assert value is None or isinstance(value, (int, bool)), (section, key, value)


def test_spc_the_bounded_observation_of_the_genuine_native_dash_positive_is_exact(native_dash_route):
    """Internal-v6: real native positive; primary tracing stops honestly at its bound."""

    route = native_dash_route
    _assert_genuine_product_route(route)
    _assert_native_observed_positive(route)
    observation = route["downloadObservation"]
    _assert_bounded_unknown_primary(observation)
    # These are actual PRE-cutoff facts, never inferred from product success.
    assert observation["transport"]["preadEntered"] is True, observation
    assert observation["transport"]["preadRequested"] > 0, observation
    assert observation["transport"]["preadReturned"] == observation["transport"]["preadRequested"], observation
    assert observation["transport"]["preadFailed"] is False, observation
    assert observation["transport"]["parseEntered"] is True, observation
    assert observation["transport"]["parsed"] is True, observation
    assert observation["descriptor"]["regularFile"] is True, observation
    assert observation["descriptor"]["identityMatch"] is True, observation
    assert observation["descriptor"]["state"] == "bound", observation
    assert observation["failure"]["entered"] is False, observation
    assert observation["failure"]["boundary"] == "none", observation


def test_spc_the_dishonest_exact_t107_refusal_is_exact(premux_dishonest_route):
    """The observation of the DISHONEST byte refusal.

    The owner caught the failure at its OWN outer handler: the exact
    boundary and the exact family are observed and the owner's own
    refusal stays a SEPARATE bounded fact.  The honest NEGATIVE
    behaviour of the product is preserved.
    """

    route = premux_dishonest_route
    observation = route.get("downloadObservation")
    assert observation is not None, route.get("stages")
    _assert_complete_census(observation)
    assert not route["sourceDocumentDigests"]
    diagnostic = route["sourceProducerDiagnostic"]
    assert diagnostic["stages"]["pending_proof"]["refusal"] == "pending_proof_observation_absent"
    native = route["nativeObservation"]
    assert native["observationErrors"] == 0 and native["preadRestored"] is True
    reads = native["transportReads"]
    assert reads, native
    assert all(row["classification"] == "valid_json" for row in reads), reads
    transport = diagnostic["observation"]["transport"]
    assert transport["readState"] == "read", transport
    assert transport["payloadClass"] == "failure_envelope", transport
    wrapper = transport["wrapperFailure"]
    assert set(wrapper) == set(producer.PREMUX_FAILURE_FIELDS), wrapper
    assert wrapper["operation"] == "video_observation", wrapper
    assert wrapper["ownerCode"] == producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED, wrapper
    assert wrapper["predicateCode"] == "t107", wrapper
    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    assert catalog["rows"]["t107"]["expectedOwnerCode"] == wrapper["ownerCode"]
    assert _observation_schema_errors(observation) == [], observation
    assert observation["observer"]["state"] == "observed", observation
    assert observation["observer"]["mismatch"] is False, observation
    assert observation["invocation"]["count"] == 1, observation
    assert observation["cleanup"]["state"] == "restored", observation
    assert observation["failure"]["entered"] is True, observation
    assert observation["failure"]["completed"] is True, observation
    # The BOUNDED attribution of the HEALTHY observation: the owner
    # caught the refusal and the observation latched NO reason.
    assert observation["observer"]["disableReason"] == "none", observation
    assert observation["observer"]["phase"] == "after_return_event", observation
    assert observation["observer"]["events"] > 0, observation
    # The EXACT observed boundary and family: never an arbitrary
    # "none" and never an arbitrary "unknown".
    assert observation["failure"]["boundary"] == "observation_refused", observation
    assert observation["failure"]["family"] == "value", observation
    assert observation["failure"]["ownerRefusal"] == (
        "pending_proof_observation_absent"
    ), observation
    # The honest NEGATIVE product behaviour is preserved: the real t107
    # proof still refuses and no source document is published.
    diagnostic = route["sourceProducerDiagnostic"]
    assert diagnostic["stages"]["pending_proof"]["refusal"] == (
        "pending_proof_observation_absent"
    ), diagnostic
    assert not route["sourceDocumentDigests"]
    # The parent's absence code alone is NOT the predicate proof: the
    # EXACT wrapper t107 evidence of the REAL bytes is the proof.
    native = route["nativeObservation"]
    assert native["observationErrors"] == 0, native
    assert native["preadRestored"] is True, native
    reads = native["transportReads"]
    assert reads, native
    assert all(row["classification"] == "valid_json" for row in reads), reads
    transport = diagnostic["observation"]["transport"]
    assert transport["readState"] == "read", transport
    assert transport["payloadClass"] == "failure_envelope", transport
    wrapper = transport["wrapperFailure"]
    assert set(wrapper) == set(producer.PREMUX_FAILURE_FIELDS), wrapper
    assert wrapper["operation"] == "video_observation", wrapper
    assert wrapper["ownerCode"] == producer.OWNER_CODE_TIME_MAPPING_UNSUPPORTED, wrapper
    assert wrapper["predicateCode"] == "t107", wrapper
    catalog = producer.load_refusal_catalog()
    assert catalog is not None
    row = catalog["rows"].get(wrapper["predicateCode"])
    assert row is not None, catalog
    assert row["expectedOwnerCode"] == wrapper["ownerCode"], row


def test_spc_the_default_route_keeps_its_stop_cleanup_without_an_observation(dash_pair_route):
    """The DEFAULT route is UNCHANGED and it never observes.

    The observation is enabled ONLY for the declared causal cases: the
    default route installs nothing, it leaves no trace behind and the
    real chain is unaffected.
    """

    route = dash_pair_route
    assert "downloadObservation" not in route, sorted(route)
    assert sys.gettrace() is None
    assert fixture._OBSERVATION_CLAIMS == {}, fixture._OBSERVATION_CLAIMS
    stages = _stage_facts(route)
    for stage in (
        producer.STAGE_PENDING_PROOF, producer.STAGE_MAPPING_FINALIZATION,
        producer.STAGE_CALLBACK_DISPATCH, producer.STAGE_QUALIFICATION,
        producer.STAGE_WRITE_COMPLETION,
    ):
        assert stages[stage]["outcome"] == producer.OUTCOME_REACHED, stages


def test_spc_the_inner_phase_observer_is_per_call_and_absent_by_default():
    """The inner phase observer is PER CALL and it is ABSENT by default.

    The observer is never a global callback that is retained between
    invocations: a call without an observer never marks a phase and the
    module keeps no observer state at all.
    """

    import inspect

    from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper

    signature = inspect.signature(wrapper.observe_merge_inputs)
    assert signature.parameters["_phase_observer"].default is None
    assert signature.parameters["_phase_observer"].kind is inspect.Parameter.KEYWORD_ONLY
    assert not any(name.startswith("_OBSERVATION_PHASE") for name in vars(wrapper))
