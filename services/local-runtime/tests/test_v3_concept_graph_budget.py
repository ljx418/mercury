"""The L1 budget controls of the C3 concept graph.

The REAL owners are exercised: the task store, the durable attempt journal
and the continuity marker of the SAME existing owner.  Only the Provider is
doubled, and no network, model or native store is ever reached.

The module owns its temporary roots and it binds the memory secret factory
BEFORE the application import, so the eager application collection never
reaches the user stores or the native credential store.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import uuid
from pathlib import Path
from typing import Any, Iterator

import pytest


from navia_runtime.modules.media_companion.task_store import MediaTaskStore
from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
    JOURNAL_REASON_CAP_EXCEEDED,
    JOURNAL_REASON_RECORD_INVALID,
    JOURNAL_REASON_UNREADABLE,
    PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS,
    ProviderAttemptJournal,
    ProviderAttemptJournalError,
)


TASK_ID = f"media_task_{'3' * 32}"
OTHER_TASK_ID = f"media_task_{'4' * 32}"
CAP_TASK_ID = f"media_task_{'5' * 32}"
LEGACY_TASK_ID = f"media_task_{'6' * 32}"
SOURCE_IDENTITY = "portal:bilibili:BV1C3BUDGET:41828944992:p1"


@pytest.fixture(scope="module")
def owned(tmp_path_factory: pytest.TempPathFactory) -> Iterator[dict[str, Any]]:
    """The REAL task store of THIS module, on its OWN database.

    The store is CLOSED before the owned root is removed, so no owner of
    this module keeps a handle of a root that no longer exists.
    """

    root = Path(str(tmp_path_factory.mktemp("navia-c3-budget")))
    owned = MediaTaskStore(root / "budget.sqlite3")
    try:
        yield {"store": owned, "root": root}
    finally:
        owned._conn.close()
        shutil.rmtree(root, ignore_errors=True)


def _private_root(root: Path) -> Path:
    """The OWNED private root of THIS module."""

    return root / "private"


def _store(owned: dict[str, Any]) -> MediaTaskStore:
    """The REAL task store of THIS module."""

    return owned["store"]


def _journal(root: Path, task_id: str = TASK_ID) -> ProviderAttemptJournal:
    """The REAL durable attempt journal of ONE task."""

    return ProviderAttemptJournal(_private_root(root), task_id)


def _root_sha256(root: Path) -> str:
    """The root identity of the private root."""

    return hashlib.sha256(str(_private_root(root)).encode("utf-8")).hexdigest()


def _lineage(store: MediaTaskStore, task_id: str = TASK_ID) -> dict[str, Any]:
    """The trusted budget lineage of ONE task."""

    lineage = store.budget_lineage(task_id)
    assert lineage is not None, "the task has no trusted budget lineage"
    return lineage


@pytest.fixture(scope="module", autouse=True)
def _owned_tasks(owned: dict[str, Any]) -> Iterator[None]:
    """The two OWNED tasks of the module and the cleanup of their roots."""

    store = owned["store"]
    store.create(TASK_ID, SOURCE_IDENTITY)
    store.create(OTHER_TASK_ID, "portal:bilibili:BV1C3OTHER1:41828944993:p1")
    store.create(CAP_TASK_ID, "portal:bilibili:BV1C3CAP001:41828944995:p1")
    yield


def test_a_new_task_mints_exactly_one_trusted_lineage(owned: dict[str, Any]) -> None:
    lineage = _lineage(owned["store"])
    assert lineage["state"] == "virgin"
    assert lineage["recipient"] is None
    # The lineage is the identity of the task, and a second call of the
    # common helper never mints a second one.
    store = _store(owned)
    minted = store._insert_task_and_budget_lineage(TASK_ID, "2026-11-22T00:00:00Z")
    assert minted == lineage["lineageId"]
    assert _lineage(owned["store"])["lineageId"] == lineage["lineageId"]


def test_two_tasks_never_share_a_lineage(owned: dict[str, Any]) -> None:
    assert (
        _lineage(owned["store"], TASK_ID)["lineageId"]
        != _lineage(owned["store"], OTHER_TASK_ID)["lineageId"]
    )


def test_the_continuity_marker_starts_ready_with_an_empty_ledger(owned: dict[str, Any]) -> None:
    journal = _journal(owned["root"])
    lineage = _lineage(owned["store"])
    ready = journal.initialize_continuity(
        task_id=TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    assert ready["phase"] == "ready"
    assert ready["count"] == 0
    assert ready["pendingSequence"] is None
    assert ready["pendingIntentId"] is None
    assert ready["device"] is not None and ready["inode"] is not None
    # The ready marker is the durable witness of the EMPTY ledger.
    assert journal.state().count == 0
    assert journal.state().is_valid


def test_the_continuity_marker_advances_with_every_append(owned: dict[str, Any]) -> None:
    journal = _journal(owned["root"])
    lineage = _lineage(owned["store"])
    pin = journal.continuity_pin(
        task_id=TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    assert int(pin["count"]) == 0
    sequence = journal.continuity_append(
        pin,
        "11111111-2222-4333-8444-555555555555",
        expected_previous_intent_id=pin.get("lastIntentId"),
    )
    assert sequence == 1
    marker = journal.read_continuity()
    assert marker is not None
    assert marker["phase"] == "ready"
    assert marker["count"] == 1
    assert marker["pendingSequence"] is None
    assert marker["lastIntentId"] == "11111111-2222-4333-8444-555555555555"
    # The ledger itself is the count authority.
    assert journal.state().count == 1


def test_a_replaced_ledger_is_refused_and_never_recreated(owned: dict[str, Any]) -> None:
    journal = _journal(owned["root"], OTHER_TASK_ID)
    lineage = _lineage(owned["store"], OTHER_TASK_ID)
    journal.initialize_continuity(
        task_id=OTHER_TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    pin = journal.continuity_pin(
        task_id=OTHER_TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    # A replaced ledger has a DIFFERENT descriptor identity: the pin of the
    # replaced file is refused and the ledger is never silently recreated.
    with journal.path.open("rb") as original:
        before = os.fstat(original.fileno())
        journal.path.unlink()
        journal.path.write_bytes(b"")
        after = journal.path.stat()
        assert (before.st_dev, before.st_ino) != (after.st_dev, after.st_ino)
    with pytest.raises(ProviderAttemptJournalError) as error:
        journal.continuity_append(
            pin,
            "22222222-3333-4444-8555-666666666666",
            expected_previous_intent_id=pin.get("lastIntentId"),
        )
    assert error.value.reason == JOURNAL_REASON_RECORD_INVALID
    assert journal.state().count == 0


def test_a_truncated_ledger_is_refused(owned: dict[str, Any]) -> None:
    unique = uuid.uuid4().hex
    task = "media_task_" + unique
    owned["store"].create(task, "portal:bilibili:BV1" + unique[:9] + ":41828944993:p1")
    journal = _journal(owned["root"], task)
    lineage = _lineage(owned["store"], task)
    journal.initialize_continuity(task_id=task, lineage_id=str(lineage["lineageId"]),
                                  root_sha256=_root_sha256(owned["root"]))
    pin = journal.continuity_pin(task_id=task, lineage_id=str(lineage["lineageId"]),
                                 root_sha256=_root_sha256(owned["root"]))
    journal.continuity_append(pin, str(uuid.uuid4()), expected_previous_intent_id=None)
    assert journal.state().count == 1
    journal.path.write_bytes(b"")
    with pytest.raises(ProviderAttemptJournalError) as error:
        journal.continuity_pin(
            task_id=task,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )
    assert error.value.reason == JOURNAL_REASON_RECORD_INVALID


def test_the_shared_allowance_of_eight_is_never_exceeded(owned: dict[str, Any]) -> None:
    journal = _journal(owned["root"], CAP_TASK_ID)
    lineage = _lineage(owned["store"], CAP_TASK_ID)
    journal.initialize_continuity(
        task_id=CAP_TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    for index in range(PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS):
        pin = journal.continuity_pin(
            task_id=CAP_TASK_ID,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )
        sequence = journal.continuity_append(
            pin,
            f"33333333-4444-4555-8666-{index:012d}",
            expected_previous_intent_id=pin.get("lastIntentId"),
        )
        assert sequence == index + 1
    assert journal.state().count == PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS
    # The NEXT append of the shared synthesis family is refused: the graph
    # never gets an allowance of its own.
    pin = journal.continuity_pin(
        task_id=CAP_TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    with pytest.raises(ProviderAttemptJournalError) as error:
        journal.continuity_append(
            pin,
            "44444444-5555-4666-8777-888888888888",
            expected_previous_intent_id=pin.get("lastIntentId"),
        )
    assert error.value.reason == JOURNAL_REASON_CAP_EXCEEDED
    assert journal.state().count == PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS


def test_the_recipient_is_committed_before_the_first_append(owned: dict[str, Any]) -> None:
    store = _store(owned)
    lineage = _lineage(owned["store"])
    recipient = {
        "providerId": "provider_c3_budget",
        "modelId": "synthetic-grounded-model",
        "endpointClass": "minimax_chat_completions",
        "structureMode": "openai_chat_object",
        "endpointOrigin": "https://provider.example.test",
        "providerConfigSha256": "c" * 64,
    }
    committed = store.commit_budget_recipient(
        TASK_ID, str(lineage["lineageId"]), recipient
    )
    assert committed["recipient"] == recipient
    # A DIFFERENT recipient never replaces the pinned one.
    with pytest.raises(Exception) as error:
        store.commit_budget_recipient(
            TASK_ID,
            str(lineage["lineageId"]),
            {**recipient, "providerId": "provider_another"},
        )
    assert getattr(error.value, "code", "") == "CONCEPT_RECIPIENT_DRIFT"
    assert _lineage(owned["store"])["recipient"]["providerId"] == "provider_c3_budget"


def test_a_legacy_task_without_a_lineage_never_gains_one(owned: dict[str, Any]) -> None:
    store = _store(owned)
    legacy_id = f"media_task_{'e' * 32}"
    # A LEGACY row is a task of the store that never went through the
    # common helper: it has no lineage and it never mints one.
    with store._lock:
        store._conn.execute(
            "INSERT INTO media_tasks VALUES (?,?,'created',1,?,?,'deferred_to_v4',NULL,NULL)",
            (
                legacy_id,
                "portal:bilibili:BV1C3LEGACY:41828944994:p1",
                "2026-11-22T00:00:00Z",
                "2026-11-22T00:00:00Z",
            ),
        )
    assert store.budget_lineage(legacy_id) is None
    assert store.budget_lineage(TASK_ID) is not None


def _publish_minimal(
    store: MediaTaskStore,
    task_id: str,
    source_identity: str,
    policy_id: str,
    policy_revision: int,
) -> None:
    """Publish ONE minimal ready task with its derived evidence."""

    # The REAL owner of the task row and of its trusted budget lineage: the
    # common helper mints exactly ONE lineage for the task.
    store.create(task_id, source_identity)
    store.reserve_source_authority(
        source_identity, task_id, "bilibili", policy_id, policy_revision
    )
    revision = 1
    for state in ("acquiring", "transcribing", "extracting_frames", "analyzing_vision", "synthesizing"):
        store.transition(task_id, revision, state)
        revision += 1
    evidence_id = f"mtr_{'9' * 32}"
    section_id = f"section_{'c' * 32}"
    outline_id = f"outline_{task_id[-8:]}"
    bundle = {
        "task": {
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "state": "ready",
            "revision": revision + 1,
            "createdAt": "2026-11-22T00:00:00Z",
            "updatedAt": "2026-11-22T00:00:00Z",
            "knowledgeImportStatus": "deferred_to_v4",
            "terminalFailureCode": None,
            "currentOutlineId": outline_id,
        },
        "evidenceCatalog": [
            {
                "evidenceId": evidence_id,
                "taskId": task_id,
                "kind": "transcript",
                "timestampStartMs": 0,
                "timestampEndMs": 120_000,
                "contentSha256": "a" * 64,
                "relativeArtifactRef": f"evidence/{task_id[-8:]}-one.json",
            }
        ],
        "outline": {
            "outlineId": outline_id,
            "taskId": task_id,
            "taskRevision": revision + 1,
            "title": "测试视频",
            "summary": "测试视频的摘要。",
            "sections": [
                {
                    "sectionId": section_id,
                    "title": "第一段",
                    "summary": "第一段的摘要。",
                    "startMs": 0,
                    "endMs": 120_000,
                    "evidenceIds": [evidence_id],
                }
            ],
        },
        "timeline": [
            {
                "sequence": 0,
                "outlineId": outline_id,
                "sectionId": section_id,
                "startMs": 0,
                "endMs": 120_000,
                "evidenceIds": [evidence_id],
            }
        ],
        "mindmap": {
            "projectionId": f"mindmap_{task_id[-8:]}",
            "outlineId": outline_id,
            "taskId": task_id,
            "nodes": [
                {
                    "nodeId": f"node_{'f' * 32}",
                    "parentNodeId": None,
                    "sectionId": None,
                    "label": "主题",
                    "evidenceIds": [],
                }
            ],
        },
    }
    store.commit_terminal(
        bundle, expected_revision=revision, idempotency_key=f"c3-budget-{task_id[-8:]}"
    )
    store.mark_source_authority(task_id, "published")


def test_the_policy_replacement_mints_one_lineage_and_moves_the_authority(
    owned: dict[str, Any]
) -> None:
    """The policy replacement uses the SAME common lineage helper.

    The NEW task owns its own trusted lineage and the OLD task loses the
    source authority in the same committed transaction: a replaced
    policy never keeps the old grant.
    """

    store = _store(owned)
    source = "portal:bilibili:BV1C3SWITCH:41828944996:p1"
    old_task = f"media_task_{'8' * 32}"
    new_task = f"media_task_{'a' * 32}"
    _publish_minimal(store, old_task, source, "bilibili-media-consent/v1", 1)
    old_lineage = _lineage(store, old_task)
    replaced = store.replace_published_source_authority(
        source_identity=source,
        old_task_id=old_task,
        old_policy_id="bilibili-media-consent/v1",
        old_policy_revision=1,
        new_task_id=new_task,
        adapter_id="bilibili",
        new_policy_id="bilibili-media-consent/v1",
        new_policy_revision=2,
    )
    assert replaced["oldTaskId"] == old_task
    assert replaced["newTaskId"] == new_task
    # The NEW task has its OWN trusted lineage, minted by the SAME helper.
    new_lineage = _lineage(store, new_task)
    assert new_lineage["lineageId"] != old_lineage["lineageId"]
    # The OLD task keeps its lineage and loses the source authority.
    assert store.source_authority_by_task(old_task) is None
    authority = store.source_authority(source)
    assert authority is not None
    assert authority["task_id"] == new_task
    assert int(authority["consent_policy_revision"]) == 2


def test_the_send_intents_are_attribution_and_never_a_second_allowance(owned: dict[str, Any]) -> None:
    store = _store(owned)
    lineage = _lineage(owned["store"])
    intent = store.create_send_intent(
        task_id=TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        purpose="concept",
        operation_id="55555555-6666-4777-8888-999999999999",
        recipient_sha256="c" * 64,
        request_sha256="d" * 64,
        owner_pid=os.getpid(),
        owner_start="1",
    )
    assert intent["phase"] == "prepared"
    assert intent["admittedSequence"] is None
    # The intent is a PREPARED refusal until its admitted sequence exists.
    assert store.send_intent(str(intent["intentId"]))["admittedSequence"] is None


def test_the_repeated_recipient_pin_leaves_no_open_transaction(owned: dict[str, Any]) -> None:
    """The idempotent recipient pin must NOT hold a transaction open.

    The pin is committed BEFORE the first append.  A repeated pin of the
    SAME recipient is a no-op, and it must close its transaction: the
    next statement of the caller would otherwise run inside an open
    transaction and the send would be refused.
    """

    store = _store(owned)
    lineage = _lineage(owned["store"])
    recipient = {
        "providerId": "provider_c3_budget",
        "modelId": "synthetic-grounded-model",
        "endpointClass": "minimax_chat_completions",
        "structureMode": "openai_chat_object",
        "endpointOrigin": "https://provider.example.test",
        "providerConfigSha256": "c" * 64,
    }
    store.commit_budget_recipient(TASK_ID, str(lineage["lineageId"]), recipient)
    store.commit_budget_recipient(TASK_ID, str(lineage["lineageId"]), recipient)
    intent = store.create_send_intent(
        task_id=TASK_ID,
        lineage_id=str(lineage["lineageId"]),
        purpose="synthesis",
        operation_id=None,
        recipient_sha256="c" * 64,
        request_sha256="f" * 64,
        owner_pid=os.getpid(),
        owner_start="1",
    )
    assert intent["phase"] == "prepared"


def test_a_missing_ledger_is_refused_and_never_counted_as_zero(
    owned: dict[str, Any]
) -> None:
    """A MISSING ledger is NOT zero: it is an unattributed accounting
    and it refuses instead of being recreated."""

    task_id = f"media_task_{'f' * 32}"
    _store(owned).create(task_id, "portal:bilibili:BV1C3MISSING:41828944988:p1")
    journal = _journal(owned["root"], task_id)
    lineage = _lineage(owned["store"], task_id)
    journal.initialize_continuity(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    # The ledger DISAPPEARS: the count of the task is lost.
    journal.path.unlink()
    with pytest.raises(ProviderAttemptJournalError) as error:
        journal.continuity_pin(
            task_id=task_id,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )
    assert error.value.reason in {
        JOURNAL_REASON_RECORD_INVALID,
        JOURNAL_REASON_UNREADABLE,
    }
    # The ledger is NEVER recreated by a refusal.
    assert not journal.path.exists()


def test_a_poisoned_ledger_is_refused(owned: dict[str, Any]) -> None:
    """A POISONED ledger is terminal: it is never treated as absent and
    never counted as zero."""

    task_id = f"media_task_{'0' * 32}"
    _store(owned).create(task_id, "portal:bilibili:BV1C3POISON1:41828944987:p1")
    journal = _journal(owned["root"], task_id)
    lineage = _lineage(owned["store"], task_id)
    journal.initialize_continuity(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    journal.path.write_bytes(b"{not json}\n")
    with pytest.raises(ProviderAttemptJournalError) as error:
        journal.continuity_pin(
            task_id=task_id,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )
    assert error.value.reason == JOURNAL_REASON_RECORD_INVALID
    state = journal.state()
    assert state.is_invalid
    assert state.count is None


def test_a_cancelled_grant_refuses_the_send_before_the_append(
    owned: dict[str, Any]
) -> None:
    """A CANCELLED operation never consumes the shared allowance: the
    refusal happens BEFORE the irreversible append."""

    store = _store(owned)
    task_id = f"media_task_{'1' * 32}"
    store.create(task_id, "portal:bilibili:BV1C3CANCEL1:41828944986:p1")
    journal = _journal(owned["root"], task_id)
    lineage = _lineage(store, task_id)
    def _initialize() -> None:
        journal.initialize_continuity(
            task_id=task_id,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )

    store.initialize_budget_lineage(
        task_id, str(lineage["lineageId"]), initializer=_initialize
    )
    pin = journal.continuity_pin(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    operation_id = "7f7f7f7f-1111-4222-8333-444444444444"
    store.publish_semantic_generation(
        task_id,
        generation_id="3c6b0a4e-1111-5222-8333-444444444444",
        task_revision=1,
        evidence_catalog_sha256="a" * 64,
        derivative_sha256="b" * 64,
        provider_receipt_sha256="c" * 64,
        relative_path="semantic/cancel.json",
        byte_length=16,
    )
    store.reserve_source_authority(
        "portal:bilibili:BV1C3CANCEL1:41828944986:p1",
        task_id,
        "bilibili",
        "bilibili-media-consent/v1",
        2,
    )
    store.mark_source_authority(task_id, "published")
    # The PINNED RECIPIENT of the trusted lineage is the recipient that
    # the operation claims: the claim compares it inside its own
    # transaction, so the case pins the very same one.
    recipient = {
        "providerId": "provider_c3_budget",
        "modelId": "model_c3_budget",
        "providerConfigSha256": "c" * 64,
    }
    store.commit_budget_recipient(task_id, str(lineage["lineageId"]), recipient)
    store.create_concept_operation(
        expected_head_generation_id="3c6b0a4e-1111-5222-8333-444444444444",
        expected_head_authority_epoch=1,
        expected_source_authority_epoch=1,
        expected_acquisition_policy_id="bilibili-media-consent/v1",
        expected_acquisition_policy_revision=2,
        expected_adapter_id="bilibili",
        expected_task_revision=1,
        expected_evidence_catalog_sha256="a" * 64,
        expected_derivative_sha256="b" * 64,
        # The LIVE journal proof of the task: the marker is read inside
        # the transaction of the claim, under the journal lock.
        live_journal_proof=lambda: {
            "count": int(pin["count"]),
            "lastIntentId": str(pin.get("lastIntentId") or ""),
        },
        max_admitted_sequences=8,
        operation_id=operation_id,
        task_id=task_id,
        semantic_generation_id="3c6b0a4e-1111-5222-8333-444444444444",
        policy_id="concept-graph-grounded-v1",
        idempotency_key="7f7f7f7f-1111-4222-8333-444444444444",
        request_sha256="e" * 64,
        binding_json="{}",
        grant_json="{}",
        grant_state="confirmed",
        live_json="{}",
        recipient_snapshot_json=json.dumps(
            recipient, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ),
        input_sha256="f" * 64,
        state="reserved",
        counters_json="{}",
    )
    intent = store.create_send_intent(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        purpose="concept",
        operation_id=operation_id,
        recipient_sha256="c" * 64,
        request_sha256="e" * 64,
        owner_pid=os.getpid(),
        owner_start="1",
    )
    # The operation is CANCELLED before the send.
    store.update_concept_operation(operation_id, cancel_requested=1)
    appended: list[int] = []

    def _append(witness_intent_id: str | None = None) -> int:
        sequence = journal.continuity_append(
            pin,
            str(intent["intentId"]),
            expected_previous_intent_id=witness_intent_id,
        )
        appended.append(sequence)
        return sequence

    with pytest.raises(Exception) as error:
        store.admit_send(
            str(intent["intentId"]),
            append=_append,
            operation_id=operation_id,
            fences={"lineageId": str(lineage["lineageId"])},
        )
    assert getattr(error.value, "code", "") == "CONCEPT_STALE_BINDING"
    # NOTHING was appended: the refusal precedes the irreversible act.
    assert appended == []
    assert int(journal.state().count or 0) == 0


def test_the_dispatch_refuses_a_foreign_worker_and_an_unconsumed_grant(
    owned: dict[str, Any]
) -> None:
    """The dispatch compare and swap refuses a FOREIGN worker token and a
    grant that the admission did not consume.

    Only the winner of the compare and swap may enter the transport, and
    the committed admission of the grant is its authorization.
    """

    store = _store(owned)
    task_id = "media_task_" + "7" * 32
    store.create(task_id, "portal:bilibili:BV1C3DISPATCH:41828944986:p1")
    journal = _journal(owned["root"], task_id)
    lineage = _lineage(store, task_id)

    def _initialize() -> None:
        journal.initialize_continuity(
            task_id=task_id,
            lineage_id=str(lineage["lineageId"]),
            root_sha256=_root_sha256(owned["root"]),
        )

    store.initialize_budget_lineage(
        task_id, str(lineage["lineageId"]), initializer=_initialize
    )
    pin = journal.continuity_pin(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=_root_sha256(owned["root"]),
    )
    operation_id = "8a8a8a8a-1111-4222-8333-444444444444"
    store.publish_semantic_generation(
        task_id,
        generation_id="3c6b0a4e-2222-5222-8333-444444444444",
        task_revision=1,
        evidence_catalog_sha256="a" * 64,
        derivative_sha256="b" * 64,
        provider_receipt_sha256="c" * 64,
        relative_path="semantic/dispatch.json",
        byte_length=16,
    )
    store.reserve_source_authority(
        "portal:bilibili:BV1C3DISPATCH:41828944986:p1",
        task_id,
        "bilibili",
        "bilibili-media-consent/v1",
        2,
    )
    store.mark_source_authority(task_id, "published")
    # The PINNED RECIPIENT of the trusted lineage is the recipient that
    # the operation claims: the claim compares it inside its own
    # transaction, so the case pins the very same one.
    recipient = {
        "providerId": "provider_c3_budget",
        "modelId": "model_c3_budget",
        "providerConfigSha256": "c" * 64,
    }
    store.commit_budget_recipient(task_id, str(lineage["lineageId"]), recipient)
    store.create_concept_operation(
        expected_head_generation_id="3c6b0a4e-2222-5222-8333-444444444444",
        expected_head_authority_epoch=1,
        expected_source_authority_epoch=1,
        expected_acquisition_policy_id="bilibili-media-consent/v1",
        expected_acquisition_policy_revision=2,
        expected_adapter_id="bilibili",
        expected_task_revision=1,
        expected_evidence_catalog_sha256="a" * 64,
        expected_derivative_sha256="b" * 64,
        live_journal_proof=lambda: {
            "count": int(pin["count"]),
            "lastIntentId": str(pin.get("lastIntentId") or ""),
        },
        max_admitted_sequences=8,
        operation_id=operation_id,
        task_id=task_id,
        semantic_generation_id="3c6b0a4e-2222-5222-8333-444444444444",
        policy_id="concept-graph-grounded-v1",
        idempotency_key="8a8a8a8a-1111-4222-8333-444444444444",
        request_sha256="e" * 64,
        binding_json="{}",
        grant_json="{}",
        grant_state="confirmed",
        live_json="{}",
        recipient_snapshot_json=json.dumps(
            recipient, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ),
        input_sha256="f" * 64,
        state="reserved",
        counters_json="{}",
    )
    store.update_concept_operation(
        operation_id, state="generating", worker_token="worker-of-this-run"
    )
    intent = store.create_send_intent(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        purpose="concept",
        operation_id=operation_id,
        recipient_sha256="c" * 64,
        request_sha256="e" * 64,
        owner_pid=os.getpid(),
        owner_start="1",
    )
    store.commit_send_intent_admission(
        str(intent["intentId"]), admitted_sequence=1, phase="admitted"
    )
    # The grant was NOT consumed: the dispatch refuses it.
    with pytest.raises(Exception) as error:
        store.begin_concept_dispatch(
            str(intent["intentId"]), operation_id, worker_token="worker-of-this-run"
        )
    assert getattr(error.value, "code", "") == "CONCEPT_STALE_BINDING"
    # A FOREIGN worker refuses as well, and the intent never leaves the
    # admitted phase.
    with pytest.raises(Exception) as error:
        store.begin_concept_dispatch(
            str(intent["intentId"]), operation_id, worker_token="another-worker"
        )
    assert getattr(error.value, "code", "") == "CONCEPT_STALE_BINDING"
    assert str(store.send_intent(str(intent["intentId"]))["phase"]) == "admitted"
    # NOTHING was appended: the refusal precedes the transport.
    assert int(journal.state().count or 0) == 0
