"""GC-B6B: the offline semantic binding diagnostic.

The five accepted child10 rows lost their workspace binding after five
successful synthesis HTTP responses.  Nothing in the current records tells
whether the binding was missing BEFORE the publication or whether the source
provenance was never qualified.  That stays UNKNOWN: this packet only makes
the decision OBSERVABLE.

The cases drive the REAL owners:

* the real ``MediaInputAuthority`` over OWNED roots, with its ORIGINAL
  results and its ORIGINAL call order;
* the real ``DisplayRepresentationService`` over a real task store, a real
  storage accountant and the real private root;
* the real owned-media composition of the subtitle and the primary ASR
  route, with only the named external boundaries doubled.

The diagnostic is a RECORD and never an oracle: it never decides a product
result, it never relaxes a validator and it never turns a missing binding
into a positive.
"""

from __future__ import annotations

import contextvars
import json
import os
import secrets
import subprocess
import sys
from pathlib import Path

import pytest

import binding_acquisition_fixture as fixture
from navia_runtime.modules.media_companion.display_representation.service import (
    BINDING_BRANCHES,
    BINDING_BRANCH_BOUND,
    BINDING_BRANCH_MISSING_SEMANTIC_RECORD,
    BINDING_BRANCH_NO_HEAD,
    BINDING_BRANCH_SOURCE_UNQUALIFIED,
    SEMANTIC_BINDING_DIAGNOSTIC_FILENAME,
    SEMANTIC_BINDING_DIAGNOSTIC_SCHEMA,
    SOURCE_FACT_KEYS,
    SOURCE_FACT_VALUES,
    DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
)
from navia_runtime.modules.media_companion import input_authority as input_authority_module
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.task_store import MediaTaskStore

TESTS_ROOT = Path(__file__).resolve().parent

TASK_ID = "media_task_" + "d" * 32
SOURCE = "portal:bilibili:BV11binding:41828944992:1"

#: The EXACT keys a diagnostic record may carry.  Every other key is a
#: foreign field and it never enters the projection.
DIAGNOSTIC_RECORD_KEYS = {"schemaVersion", "taskId", "bindingBranch", "sourceFacts"}


# ---------------------------------------------------------------------------
# The owned helpers.
# ---------------------------------------------------------------------------


def _owned_service(tmp_path: Path, *, private_root: Path | None = None):
    """The REAL display service over OWNED roots."""

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    accountant = DisplayStorageAccountant(tmp_path / "tool-root")
    authority = MediaInputAuthority(
        private_root=tmp_path / "input-authority",
        task_store=store,
    )
    service = DisplayRepresentationService(
        store=store,
        accountant=accountant,
        private_root=private_root or (tmp_path / "product-evidence"),
        cache=None,
        input_authority=authority,
    )
    return store, authority, service


def _diagnostic(private_root: Path, task_id: str = TASK_ID) -> dict | None:
    """Read the PRIVATE diagnostic of ONE task."""

    target = private_root / "diagnostics" / task_id / SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _spawn_route_child(case: str) -> dict:
    """Run ONE real route in a FRESH, fully isolated owned process."""

    parent = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]).parent
    root = parent / f"bd-child-{case}-{secrets.token_hex(8)}"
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
    """The real subtitle-first composition."""

    return _spawn_route_child("subtitle")


@pytest.fixture(scope="module")
def asr_route() -> dict:
    """The real primary ASR composition."""

    return _spawn_route_child("asr")


@pytest.fixture(scope="module")
def subtitle_sink_route() -> dict:
    """The SAME real composition with the private diagnostic sink BLOCKED."""

    return _spawn_route_child("subtitle-sink")


# ---------------------------------------------------------------------------
# S1: the original observable results and the original call order.
# ---------------------------------------------------------------------------


def test_s1_a_task_without_a_record_is_refused_by_the_original_reader(tmp_path):
    """The ORIGINAL observable is the record on the owned private root.

    The comparison never uses a method that delegates to the decision: the
    observable is the OWNED private root itself and it holds no record.
    """

    store, authority, _service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    # The ORIGINAL observable: there is NO record on the owned root.
    directory = tmp_path / "input-authority" / "source-consumption" / TASK_ID
    assert not directory.exists()
    decided, facts = authority.source_consumption_decision(TASK_ID)
    assert decided is None
    # The facts are the EXACT closed vocabulary.
    assert set(facts) == set(SOURCE_FACT_KEYS)
    for key, value in facts.items():
        assert value in SOURCE_FACT_VALUES, (key, value)
    # A task with NO source document is ABSENT and the dependencies the
    # validation did not reach are NOT_CHECKED, never a proved zero.
    assert facts["sourceDocument"] == "absent"
    assert facts["sourceMapping"] == "not_checked"
    assert facts["sourceExtraction"] == "not_checked"
    assert facts["sourceAsrConsumption"] == "not_checked"
    assert facts["sourceAudioOrigin"] == "not_checked"
    assert facts["inputAuthority"] == "present"


def test_s1_an_invalid_input_keeps_the_original_refusal(tmp_path):
    """An invalid task keeps the ORIGINAL None result and never raises."""

    store, authority, _service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    for invalid in ([], "", None, 0, {"taskId": TASK_ID}, 7):
        decided, facts = authority.source_consumption_decision(invalid)
        assert decided is None, invalid
        assert facts["sourceDocument"] == "unavailable", (invalid, facts)


def test_s1_two_sequential_decisions_return_independent_snapshots(tmp_path):
    """A later call never mutates an earlier snapshot."""

    store, authority, _service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    _first, first_facts = authority.source_consumption_decision(TASK_ID)
    _second, second_facts = authority.source_consumption_decision(TASK_ID)
    assert first_facts == second_facts
    # The snapshot is a COPY: changing it cannot change the next result.
    first_facts["sourceDocument"] = "invalid"
    _third, third_facts = authority.source_consumption_decision(TASK_ID)
    assert third_facts["sourceDocument"] == "absent", third_facts
    assert third_facts == second_facts, third_facts


def test_s1_two_independent_contexts_never_share_an_observation(tmp_path):
    """The collector is invocation-scoped and it is never a task cache."""

    store, authority, _service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    context = contextvars.copy_context()
    _decided, inner_facts = context.run(authority.source_consumption_decision, TASK_ID)
    assert inner_facts["sourceDocument"] == "absent", inner_facts
    # The OUTER context never received the inner observation.
    assert input_authority_module._SOURCE_FACT_COLLECTOR.get() is None
    # The authority owns NO task cache of the observations.
    assert not hasattr(authority, "_source_facts")


def test_s1_the_decision_returns_the_record_that_is_on_disk(subtitle_route):
    """The decision returns the ORIGINAL record of the private root.

    The observable is the record on the child's OWN private root, read
    directly and never through the owner: the decision never returns a
    second, friendlier value.
    """

    decided = subtitle_route.get("sourceDecisionReceiptSha256")
    on_disk = subtitle_route.get("sourceReceiptFileSha256")
    assert decided is not None, subtitle_route.get("stages")
    assert on_disk is not None, subtitle_route
    assert decided == on_disk, (decided, on_disk)


def test_s1_the_real_validation_calls_its_validators_in_the_original_order(subtitle_route):
    """The REAL chain calls its validators in the ORIGINAL order."""

    calls = subtitle_route.get("sourceValidationCalls")
    assert isinstance(calls, list) and calls, subtitle_route
    # The decision comes FIRST, then the mapping, then the audio origin: the
    # original order of the production validation.
    assert calls[0] == "source_consumption_decision", calls
    assert calls.index("load_mapping_receipt") < calls.index("audio_origin_milliseconds"), calls


def test_s1_a_missing_owner_is_explicit_and_never_guessed(tmp_path):
    """Without the input authority owner the facts say UNAVAILABLE."""

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, SOURCE)
    accountant = DisplayStorageAccountant(tmp_path / "tool-root")
    service = DisplayRepresentationService(
        store=store,
        accountant=accountant,
        private_root=tmp_path / "product-evidence",
        cache=None,
        input_authority=None,
    )
    binding, branch, facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch in BINDING_BRANCHES
    assert facts["inputAuthority"] == "unavailable"


# ---------------------------------------------------------------------------
# S2: the actual branches are distinguishable.
# ---------------------------------------------------------------------------


def test_s2_a_task_without_a_head_is_no_head(tmp_path):
    """A task with NO semantic head is the NO_HEAD branch."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    binding, branch, _facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch == BINDING_BRANCH_NO_HEAD
    record = _diagnostic(tmp_path / "product-evidence")
    assert record is not None, "the private diagnostic must exist"
    assert record["schemaVersion"] == SEMANTIC_BINDING_DIAGNOSTIC_SCHEMA
    assert record["bindingBranch"] == BINDING_BRANCH_NO_HEAD
    assert record["taskId"] == TASK_ID


def test_s2_a_missing_semantic_record_is_distinguishable(tmp_path):
    """A head that names a MISSING record is its OWN branch."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    store.publish_semantic_generation(
        TASK_ID,
        generation_id="sem_" + "1" * 32,
        task_revision=1,
        evidence_catalog_sha256="2" * 64,
        derivative_sha256="3" * 64,
        provider_receipt_sha256="4" * 64,
        relative_path="derivatives/semantic.json",
        byte_length=16,
    )
    # The immutable record is REMOVED and the head still names it: the
    # corruption the MISSING_SEMANTIC_RECORD branch exists for.
    with store._lock:
        store._conn.execute(
            "DELETE FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
            (TASK_ID, "sem_" + "1" * 32),
        )
        store._conn.commit()
    binding, branch, _facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch == BINDING_BRANCH_MISSING_SEMANTIC_RECORD
    assert branch != BINDING_BRANCH_NO_HEAD
    record = _diagnostic(tmp_path / "product-evidence")
    assert record["bindingBranch"] == BINDING_BRANCH_MISSING_SEMANTIC_RECORD


def test_s2_an_unqualified_source_is_its_own_branch(tmp_path):
    """A published generation without a proved consumption is SOURCE_UNQUALIFIED."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    store.publish_semantic_generation(
        TASK_ID,
        generation_id="sem_" + "2" * 32,
        task_revision=1,
        evidence_catalog_sha256="5" * 64,
        derivative_sha256="6" * 64,
        provider_receipt_sha256="7" * 64,
        relative_path="derivatives/semantic.json",
        byte_length=16,
    )
    binding, branch, facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch == BINDING_BRANCH_SOURCE_UNQUALIFIED
    assert facts["sourceDocument"] == "absent"
    assert facts["sourceMapping"] == "not_checked"
    record = _diagnostic(tmp_path / "product-evidence")
    assert record["bindingBranch"] == BINDING_BRANCH_SOURCE_UNQUALIFIED


# ---------------------------------------------------------------------------
# S3: the exact facts of an ACTUAL refusal.
# ---------------------------------------------------------------------------


def test_s3_the_actual_refusals_produce_precise_facts(subtitle_route):
    """The REAL refusals of the REAL composition are precise facts."""

    refusals = subtitle_route["provenanceMutations"]["refusals"]
    # The REAL owners refused the wrong acquisition, the missing acquisition
    # and the wrong source.
    assert refusals["wrongAcquisitionRefused"] is True, subtitle_route
    assert refusals["missingAcquisitionRefused"] is True, subtitle_route
    assert refusals["wrongSourceRefused"] is True, subtitle_route
    # The POSITIVE diagnostic of the real positive workspace is the BOUND
    # branch and its facts are the fixed enums.
    positive = subtitle_route["semanticBindingDiagnostic"]
    assert positive is not None, subtitle_route
    assert positive["bindingBranch"] == BINDING_BRANCH_BOUND, positive
    for key, value in positive["sourceFacts"].items():
        assert key in SOURCE_FACT_KEYS, (key, positive)
        assert value in SOURCE_FACT_VALUES, (key, value)
    # The LATER negative observation is SEPARATE: the corrupted consumption
    # is not a bound workspace any more.
    negative = subtitle_route["semanticBindingDiagnosticAfterMutation"]
    assert negative is not None, subtitle_route
    assert negative["bindingBranch"] == BINDING_BRANCH_SOURCE_UNQUALIFIED, negative
    assert negative["sourceFacts"] != positive["sourceFacts"], negative


def test_s3_the_real_refusal_reports_the_exact_reached_facts(subtitle_route):
    """The REAL refusals report the EXACT facts of the reached predicates.

    The positive decision reached every predicate and the corrupted
    consumption reached the mapping, the extraction and the consumption: the
    facts describe exactly those predicates and nothing else.
    """

    positive = subtitle_route["semanticBindingDiagnostic"]
    assert positive is not None, subtitle_route
    assert positive["bindingBranch"] == BINDING_BRANCH_BOUND, positive
    assert positive["sourceFacts"] == {
        "sourceDocument": "present",
        "sourceMapping": "present",
        "sourceExtraction": "present",
        "sourceAsrConsumption": "present",
        "sourceAudioOrigin": "present",
        "inputAuthority": "present",
    }, positive
    # The LATER negative observation is SEPARATE: the corrupted consumption
    # is not a bound workspace any more and the facts describe the reached
    # predicates of THAT decision.
    negative = subtitle_route["semanticBindingDiagnosticAfterMutation"]
    assert negative is not None, subtitle_route
    assert negative["bindingBranch"] == BINDING_BRANCH_SOURCE_UNQUALIFIED, negative
    assert negative["sourceFacts"] == {
        "sourceDocument": "present",
        "sourceMapping": "present",
        "sourceExtraction": "present",
        "sourceAsrConsumption": "absent",
        "sourceAudioOrigin": "invalid",
        "inputAuthority": "present",
    }, negative


def test_s3_the_extraction_of_another_generation_is_invalid_not_the_consumption(
    subtitle_route,
):
    """A legitimate extraction of ANOTHER generation is EXTRACTION-INVALID.

    The REAL mutation changes ONE field of the REAL extraction record: its
    own source media digest no longer matches the source receipt.  The
    record is a legitimate record of another generation, so the EXTRACTION
    is invalid and the ASR consumption, which is a valid consumption of
    this acquisition, is NOT invalidated by it.
    """

    mutation = subtitle_route["extractionMutation"]
    assert mutation["mutated"] is True, subtitle_route
    assert mutation["bindingPresent"] is False, subtitle_route
    assert mutation["semanticState"] == "legacy_readonly", subtitle_route
    diagnostic = subtitle_route["semanticBindingDiagnosticAfterExtractionMutation"]
    assert diagnostic is not None, subtitle_route
    assert diagnostic["bindingBranch"] == BINDING_BRANCH_SOURCE_UNQUALIFIED, diagnostic
    assert diagnostic["sourceFacts"]["sourceExtraction"] == "invalid", diagnostic
    assert diagnostic["sourceFacts"]["sourceAsrConsumption"] == "present", diagnostic


def test_s3_the_producer_facts_agree_with_the_source_facts(subtitle_route):
    """The producer milestones and the source facts are ONE execution.

    A source document that was really written has a reached write stage and
    a present source document: the two never disagree.
    """

    producer = subtitle_route.get("sourceProducerDiagnostic")
    assert producer is not None, subtitle_route
    stages = producer["stages"]
    assert stages["write_completion"]["outcome"] == "reached", stages
    assert stages["qualification"]["outcome"] == "reached", stages
    assert stages["callback_dispatch"]["outcome"] == "reached", stages
    diagnostic = subtitle_route["semanticBindingDiagnostic"]
    assert diagnostic is not None, subtitle_route
    assert diagnostic["sourceFacts"]["sourceDocument"] == "present", diagnostic
    assert diagnostic["bindingBranch"] == "bound", diagnostic


def test_s3_the_source_facts_are_fixed_enums_only(tmp_path):
    """Every fact of the diagnostic is one of the EXACT enum values."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    _binding, _branch, facts = service._binding_decision(TASK_ID)
    record = _diagnostic(tmp_path / "product-evidence")
    assert set(record["sourceFacts"]) == set(SOURCE_FACT_KEYS)
    for key, value in record["sourceFacts"].items():
        assert value in SOURCE_FACT_VALUES, (key, value)
        assert facts[key] == value


def test_s3_a_skipped_dependency_is_never_false_and_never_a_proved_zero(tmp_path):
    """A dependency that was never checked is NOT_CHECKED and not ABSENT."""

    store, authority, _service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    _receipt, facts = authority.source_consumption_decision(TASK_ID)
    assert facts["sourceDocument"] == "absent"
    # The mapping, the extraction, the ASR consumption and the audio origin
    # were never reached by this validation.
    assert facts["sourceMapping"] == "not_checked"
    assert facts["sourceExtraction"] == "not_checked"
    assert facts["sourceAsrConsumption"] == "not_checked"
    assert facts["sourceAudioOrigin"] == "not_checked"


# ---------------------------------------------------------------------------
# S4, S5, S6, S7: the real compositions.
# ---------------------------------------------------------------------------


def test_s4_the_real_subtitle_composition_reaches_a_bound_workspace(subtitle_route):
    """The real subtitle-first composition binds and stays current."""

    diagnostic = subtitle_route["semanticBindingDiagnostic"]
    assert diagnostic is not None, subtitle_route
    assert diagnostic["bindingBranch"] == BINDING_BRANCH_BOUND, diagnostic
    # The SAME task: the record's own identity is the identity of the task
    # of the payload.  It is never compared with itself.
    assert diagnostic["taskId"] == subtitle_route["task"]["taskId"], (
        diagnostic["taskId"], subtitle_route["task"]["taskId"]
    )
    # The REAL owners did their work.
    assert subtitle_route["workspace"]["bindingPresent"] is True, subtitle_route
    assert subtitle_route["workspace"]["semanticState"] == "current", subtitle_route
    assert subtitle_route["sourceProof"]["audioConsumptionPresent"] is True, subtitle_route


def test_s4_the_real_asr_composition_reaches_a_bound_workspace(asr_route):
    """The real primary ASR composition binds and stays current."""

    diagnostic = asr_route["semanticBindingDiagnostic"]
    assert diagnostic is not None, asr_route
    assert diagnostic["bindingBranch"] == BINDING_BRANCH_BOUND, diagnostic
    assert asr_route["workspace"]["bindingPresent"] is True, asr_route
    assert asr_route["workspace"]["semanticState"] == "current", asr_route


def test_s5_the_diagnostic_belongs_to_the_task_of_the_payload(subtitle_route):
    """The diagnostic is the record of THIS task and of the CHILD's own root."""

    diagnostic = subtitle_route["semanticBindingDiagnostic"]
    assert diagnostic is not None, subtitle_route
    # The record was read from the CHILD's own private root: the ownership
    # was PROVED inside the child and the observation is a STRUCTURAL FACT
    # and never a parent environment path.
    assert diagnostic["privateRootOwned"] is True, subtitle_route
    # The identity of the record is the identity of the payload's task.
    assert diagnostic["taskId"] == subtitle_route["task"]["taskId"], diagnostic
    assert "path" not in json.dumps(diagnostic, ensure_ascii=False).lower()


def test_s6_the_original_real_owners_remain_real(subtitle_route):
    """The real download, remux, observer, WAV and staging owners stay real."""

    assert subtitle_route["boundaryProbes"]["downloadCalls"] >= 1, subtitle_route
    assert subtitle_route["ownerOutcomes"], subtitle_route
    assert subtitle_route["sourceProof"]["audioConsumptionPresent"] is True, subtitle_route


# ---------------------------------------------------------------------------
# S8: the private sink never changes the product result and never follows a
# link.
# ---------------------------------------------------------------------------


def test_s8_a_linked_diagnostic_target_is_refused_and_keeps_its_bytes(tmp_path):
    """A planted link is never followed and its target keeps its bytes."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    private_root = tmp_path / "product-evidence"
    diagnostics_root = private_root / "diagnostics"
    directory = diagnostics_root / TASK_ID
    directory.mkdir(parents=True, exist_ok=True)
    # An authority receipt the diagnostic must NEVER touch.
    authority_file = tmp_path / "authority-receipt.txt"
    authority_file.write_bytes(b"the authority receipt bytes\n")
    target = directory / SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
    target.symlink_to(authority_file)
    before = authority_file.read_bytes()
    binding, branch, _facts = service._binding_decision(TASK_ID)
    # The RESULT is unchanged and the link was not followed.
    assert binding is None
    assert branch == BINDING_BRANCH_NO_HEAD
    assert authority_file.read_bytes() == before
    assert target.is_symlink()


def test_s8_a_linked_parent_is_refused_and_keeps_its_bytes(tmp_path):
    """A linked diagnostics root is refused and changes nothing."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    private_root = tmp_path / "product-evidence"
    private_root.mkdir(parents=True, exist_ok=True)
    owned = tmp_path / "owned-diagnostics"
    owned.mkdir(parents=True, exist_ok=True)
    (private_root / "diagnostics").symlink_to(owned, target_is_directory=True)
    before = sorted(path.name for path in owned.iterdir())
    binding, branch, _facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch == BINDING_BRANCH_NO_HEAD
    # NOTHING was written through the link.
    assert sorted(path.name for path in owned.iterdir()) == before


def test_s8_a_failed_diagnostic_sink_changes_no_result(
    subtitle_route, subtitle_sink_route
):
    """A failed diagnostic write leaves the REAL bound result unchanged.

    The record is a record: the sink is blocked from the FIRST decision and
    the product result, the authority's own bytes and the raw cleanup are
    exactly the ones of the same composition with a working sink.
    """

    # The composition MUST have reached the workspace before the sink
    # result is inspected: an early refusal is never disguised by a
    # missing-key error.
    assert subtitle_sink_route.get("workspaceReached") is True, subtitle_sink_route
    assert "diagnosticSink" in subtitle_sink_route, subtitle_sink_route
    sink = subtitle_sink_route["diagnosticSink"]
    # The REAL bound return under the failed sink.
    assert sink["bindingPresent"] is True, subtitle_sink_route
    assert sink["semanticState"] == "current", subtitle_sink_route
    # The record was NEVER written: the sink refused every write.
    assert sink["recordPresent"] is False, subtitle_sink_route
    assert subtitle_sink_route["semanticBindingDiagnostic"] is None, subtitle_sink_route
    # The authority's own target bytes are unchanged.
    assert sink["sourceReceiptBytesUnchanged"] is True, subtitle_sink_route
    # The ORIGINAL refusal of an unknown task is unchanged and nothing was
    # raised by the failed write.
    assert sink["unknownTaskRefused"] is True, subtitle_sink_route
    assert sink["unknownTaskRaised"] is False, subtitle_sink_route
    # The RAW cleanup is unchanged: the failed diagnostic write postponed
    # nothing and deleted nothing.
    assert (
        subtitle_sink_route["rawCleanup"]["stagingResidualCount"]
        == subtitle_route["rawCleanup"]["stagingResidualCount"]
    ), (subtitle_sink_route["rawCleanup"], subtitle_route["rawCleanup"])


def test_s8_an_unwritable_diagnostic_sink_leaves_the_result_unchanged(tmp_path):
    """A failed diagnostic write changes NOTHING the caller sees."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    # ONLY the display owner's OWN record path is blocked: it is an ordinary
    # DIRECTORY, so the atomic publication of the record cannot succeed.
    # The private root and the shared diagnostics parent stay untouched.
    blocked = (
        tmp_path / "product-evidence" / "diagnostics" / TASK_ID
        / SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
    )
    blocked.parent.mkdir(parents=True, exist_ok=True)
    blocked.mkdir(exist_ok=False)
    binding, branch, _facts = service._binding_decision(TASK_ID)
    assert binding is None
    assert branch == BINDING_BRANCH_NO_HEAD
    # The ordinary reader still answers and refuses in the same way.
    assert service.current_binding(TASK_ID) is None
    # The failed publication left NO temporary behind: the owned task
    # directory holds the blocked record path and nothing else.
    assert sorted(path.name for path in blocked.parent.iterdir()) == [
        SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
    ], sorted(path.name for path in blocked.parent.iterdir())


# ---------------------------------------------------------------------------
# S11: the diagnostic carries no secret, path, Provider, text or media.
# ---------------------------------------------------------------------------


def test_s11_the_diagnostic_carries_only_the_fixed_facts(tmp_path):
    """The record carries the fixed keys and nothing else."""

    store, _authority, service = _owned_service(tmp_path)
    store.create(TASK_ID, SOURCE)
    service._binding_decision(TASK_ID)
    record = _diagnostic(tmp_path / "product-evidence")
    assert record is not None
    assert set(record) == DIAGNOSTIC_RECORD_KEYS, record
    serialized = json.dumps(record, ensure_ascii=False)
    for forbidden in (
        "navia.sqlite3", str(tmp_path), "/mnt/", "http://", "https://",
        "SESSDATA", "sk-", "Bearer ", "Provider", "minimax", ".mp4", ".wav",
    ):
        assert forbidden not in serialized, (forbidden, serialized)
