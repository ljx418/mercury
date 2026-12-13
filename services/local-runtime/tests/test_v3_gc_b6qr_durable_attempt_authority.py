"""GC-B6Q-R — the durable Provider attempt journal as an EXACT task authority.

GC-B6Q-R closes the three Codex Majors of GC-B6Q:

1. the journal does not bind its records to the task or to a monotonic
   sequence;
2. a present-but-corrupt journal is collapsed into the same value as an
   absent one and may be overridden by the Runtime response diagnostic;
3. the global cap and the pre-send durability are fail-open.

Every case here drives the PRODUCTION owners. The HTTP boundary is the only
doubled boundary and it is doubled with an in-process transport. There is NO
network, NO Provider, NO media, NO BVID and NO authorization.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import httpx
import pytest

from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
    JOURNAL_REASON_CAP_EXCEEDED,
    JOURNAL_REASON_RECORD_INVALID,
    JOURNAL_REASON_SEQUENCE_INVALID,
    JOURNAL_REASON_TASK_MISMATCH,
    JOURNAL_STATE_ABSENT,
    JOURNAL_STATE_INVALID,
    JOURNAL_STATE_VALID,
    PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS,
    PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
    ProviderAttemptJournal,
    ProviderAttemptJournalError,
    read_provider_attempt_state,
)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    MiniMaxGroundedSynthesisProvider,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
VECTORS_PATH = REPO_ROOT / "scripts" / "stage_b_b5_3" / "test" / "_fixtures" / "provider_attempt_journal_vectors.json"

PROVIDER: dict[str, Any] = {
    "id": "test-provider",
    "model": "test-model",
    "baseUrl": "https://provider.invalid",
    "apiKey": "not-a-real-key",
}

TASK = "media_task_" + "6" * 32


def _vectors() -> dict[str, Any]:
    return json.loads(VECTORS_PATH.read_text(encoding="utf-8"))


def _write_journal(directory: Path, task_id: str, lines: list[Any]) -> Path:
    """Write the journal at the REAL task-scoped path of the owner."""
    directory = directory / "diagnostics" / task_id
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = directory / "provider-attempt-journal.jsonl"
    rendered = []
    for line in lines:
        rendered.append(line if isinstance(line, str) else json.dumps(line, sort_keys=True, separators=(",", ":")))
    target.write_text("".join(f"{line}\n" for line in rendered), encoding="utf-8")
    return target


# ---------------------------------------------------------------------------
# R1 — the parity over the SHARED vectors
# ---------------------------------------------------------------------------

def test_the_python_reader_matches_every_shared_parity_vector(tmp_path: Path) -> None:
    """The Python reader applies the SAME matrix the Node reader applies."""
    vectors = _vectors()
    task_id = vectors["taskId"]
    for vector in vectors["vectors"]:
        directory = tmp_path / vector["id"]
        if vector.get("kind") == "unreadable-parent":
            # The PARENT of the journal is not a directory: the read can not
            # succeed and it must NEVER read as absent.
            parent = directory / "diagnostics" / task_id
            parent.parent.mkdir(parents=True, exist_ok=True)
            parent.write_text("not a directory\n", encoding="utf-8")
            state = read_provider_attempt_state(parent / "provider-attempt-journal.jsonl", task_id)
        elif vector["lines"] is None:
            state = read_provider_attempt_state(directory / "provider-attempt-journal.jsonl", task_id)
        else:
            target = _write_journal(directory, task_id, vector["lines"])
            state = read_provider_attempt_state(target, task_id)
        expected = vector["expected"]
        assert state.state == expected["state"], f"{vector['id']}: {state}"
        assert state.count == expected["count"], f"{vector['id']}: {state}"
        assert state.reason == expected["reason"], f"{vector['id']}: {state}"


def test_a_foreign_task_id_is_an_integrity_failure(tmp_path: Path) -> None:
    """A record of another task is TERMINAL."""
    vectors = _vectors()
    target = _write_journal(
        tmp_path / "foreign",
        vectors["taskId"],
        [{"schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA, "taskId": vectors["foreignTaskId"], "sequence": 1}],
    )
    state = read_provider_attempt_state(target, vectors["taskId"])
    assert state.state == JOURNAL_STATE_INVALID
    assert state.reason == JOURNAL_REASON_TASK_MISMATCH
    assert state.count is None


def test_a_duplicate_a_regressed_and_a_gapped_sequence_are_integrity_failures(tmp_path: Path) -> None:
    """The sequence is ONE canonical sequence."""
    vectors = _vectors()
    task_id = vectors["taskId"]
    base = {"schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA, "taskId": task_id}
    cases = {
        "duplicate": [{**base, "sequence": 1}, {**base, "sequence": 1}],
        "regressed": [{**base, "sequence": 2}, {**base, "sequence": 1}],
        "gapped": [{**base, "sequence": 1}, {**base, "sequence": 3}],
        "first-not-one": [{**base, "sequence": 2}],
    }
    for label, lines in cases.items():
        target = _write_journal(tmp_path / label, task_id, lines)
        state = read_provider_attempt_state(target, task_id)
        assert state.state == JOURNAL_STATE_INVALID, label
        assert state.reason == JOURNAL_REASON_SEQUENCE_INVALID, label


def test_a_malformed_and_a_truncated_record_are_integrity_failures(tmp_path: Path) -> None:
    """A corrupt record is TERMINAL."""
    vectors = _vectors()
    task_id = vectors["taskId"]
    for label, lines in {
        "malformed": ["{not json}"],
        "truncated": ['{"schemaVersion": "v3-media-provider-attempt-journal/v1", "taskId"'],
        "blank": ["   "],
    }.items():
        target = _write_journal(tmp_path / label, task_id, lines)
        state = read_provider_attempt_state(target, task_id)
        assert state.state == JOURNAL_STATE_INVALID, label
        assert state.reason == JOURNAL_REASON_RECORD_INVALID, label


def test_a_ninth_record_exceeds_the_frozen_cap(tmp_path: Path) -> None:
    """The task-wide cap is EIGHT and a ninth record is TERMINAL."""
    vectors = _vectors()
    task_id = vectors["taskId"]
    lines = [
        {"schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA, "taskId": task_id, "sequence": index}
        for index in range(1, PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS + 2)
    ]
    target = _write_journal(tmp_path / "nine", task_id, lines)
    state = read_provider_attempt_state(target, task_id)
    assert state.state == JOURNAL_STATE_INVALID
    assert state.reason == JOURNAL_REASON_CAP_EXCEEDED
    assert state.count is None


def test_an_absent_journal_is_absent_and_a_valid_empty_journal_is_zero(tmp_path: Path) -> None:
    """The two states are never confused."""
    journal = ProviderAttemptJournal(tmp_path, TASK)
    assert journal.state().state == JOURNAL_STATE_ABSENT
    assert journal.state().count is None
    journal.ensure()
    assert journal.state().state == JOURNAL_STATE_VALID
    assert journal.state().count == 0


# ---------------------------------------------------------------------------
# R2 — the atomic, monotonic, fail-closed append
# ---------------------------------------------------------------------------

def test_the_baseline_eight_refuses_before_the_journal_and_before_the_send(tmp_path: Path) -> None:
    """A task that already consumed the cap may never send again."""
    journal = ProviderAttemptJournal(tmp_path, TASK)
    journal.ensure()
    for sequence in range(1, PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS + 1):
        assert journal.record_attempt() == sequence
    assert journal.state().count == PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS

    sent: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}, "finish_reason": "stop"}]})

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)
    with pytest.raises(Exception):
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    assert sent == [], "the cap must refuse BEFORE the HTTP send"
    assert journal.state().count == PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS, "no record was appended"


def test_the_baseline_seven_permits_exactly_one_final_send(tmp_path: Path) -> None:
    """A baseline of seven permits exactly one final send."""
    journal = ProviderAttemptJournal(tmp_path, TASK)
    journal.ensure()
    for sequence in range(1, 8):
        assert journal.record_attempt() == sequence
    assert journal.state().count == 7

    sent: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}, "finish_reason": "stop"}]})

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)
    try:
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    except Exception:
        pass
    assert len(sent) == 1, "the eighth send is permitted"
    assert journal.state().count == 8
    # The NEXT send is refused before the journal and before the wire.
    with pytest.raises(Exception):
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    assert len(sent) == 1, "no ninth send"
    assert journal.state().count == 8, "no ninth record"


def test_a_failed_append_prevents_the_send(tmp_path: Path) -> None:
    """A failed durable commit is a stable failure and NO send happens."""
    journal = ProviderAttemptJournal(tmp_path, TASK)
    journal.ensure()
    sent: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}, "finish_reason": "stop"}]})

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )

    def failing_observer(request_sha256: str) -> None:
        assert len(request_sha256) == 64
        int(request_sha256, 16)
        raise ProviderAttemptJournalError(JOURNAL_REASON_RECORD_INVALID, "the commit failed")

    provider.bind_attempt_observer(failing_observer, 0)
    with pytest.raises(ProviderAttemptJournalError):
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    assert sent == [], "a failed commit must prevent the HTTP send"


def test_an_invalid_existing_journal_is_terminal_for_the_append(tmp_path: Path) -> None:
    """An invalid journal may never be appended to."""
    vectors = _vectors()
    task_id = vectors["taskId"]
    target = _write_journal(
        tmp_path / "invalid",
        task_id,
        [{"schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA, "taskId": vectors["foreignTaskId"], "sequence": 1}],
    )
    journal = ProviderAttemptJournal(tmp_path / "invalid", task_id)
    with pytest.raises(ProviderAttemptJournalError):
        journal.record_attempt()
    assert journal.state().state == JOURNAL_STATE_INVALID


def test_two_competing_appenders_never_duplicate_a_sequence(tmp_path: Path) -> None:
    """The task-scoped lock serializes the competing appenders."""
    import threading

    journal = ProviderAttemptJournal(tmp_path, TASK)
    journal.ensure()
    sequences: list[int] = []
    errors: list[BaseException] = []

    def appender() -> None:
        try:
            for _ in range(4):
                sequences.append(journal.record_attempt())
        except BaseException as error:  # pragma: no cover - the failure is asserted
            errors.append(error)

    threads = [threading.Thread(target=appender) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == [], "no appender may fail"
    assert sorted(sequences) == list(range(1, 9)), "the sequences are unique and contiguous"
    assert journal.state().count == 8


def test_a_short_write_fails_closed_and_never_sends(tmp_path: Path) -> None:
    """GC-B6Q-R: a partial write is a failed commit and it must not send."""
    import os

    journal = ProviderAttemptJournal(tmp_path, TASK)
    journal.ensure()

    sent: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}, "finish_reason": "stop"}]})

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), 0)

    real_write = os.write

    def short_write(descriptor: int, payload: bytes) -> int:
        # The OS boundary returns fewer bytes than requested: the commit is
        # incomplete and it must fail closed.
        return real_write(descriptor, payload[: max(1, len(payload) // 2)])

    os.write = short_write
    try:
        with pytest.raises(ProviderAttemptJournalError):
            provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    finally:
        os.write = real_write

    assert sent == [], "a short write must prevent the HTTP send"
