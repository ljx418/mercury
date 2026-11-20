"""GC-B6Q — the DURABLE outbound Provider attempt accounting.

The ACTUAL number of outbound Provider HTTP attempts is owned by the LOWEST
outbound send boundary of the production adapters and it is DURABLE: it
survives a Provider timeout, a Provider rejection, a lost Runtime response
and the termination of the Runtime process AFTER a send.

Every case here drives the PRODUCTION owners. There is NO network, no
Provider, no media, no BVID and no authorization: the HTTP boundary is the
only doubled boundary and it is doubled with an in-process transport.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
    JOURNAL_STATE_ABSENT,
    JOURNAL_STATE_INVALID,
    JOURNAL_STATE_VALID,
    PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
    ProviderAttemptJournal,
)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    DeepSeekStrictGroundedSynthesisProvider,
    MiniMaxGroundedSynthesisProvider,
)

PROVIDER: dict[str, Any] = {
    "id": "test-provider",
    "model": "test-model",
    "baseUrl": "https://provider.invalid",
    "apiKey": "not-a-real-key",
}

TASK = "media_task_" + "6" * 32


def _journal(tmp_path: Path, task_id: str = TASK) -> ProviderAttemptJournal:
    return ProviderAttemptJournal(tmp_path, task_id)


def _ok_response() -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "choices": [
                {"message": {"content": json.dumps({"summary": "x", "chapters": []})}, "finish_reason": "stop"}
            ],
            "usage": {"prompt_tokens": 1, "completion_tokens": 1},
        },
    )


# ---------------------------------------------------------------------------
# Q2-3 — the attempt is persisted BEFORE the send.
# ---------------------------------------------------------------------------

def test_the_attempt_is_persisted_before_a_timeout(tmp_path: Path) -> None:
    """A Provider timeout still leaves the attempt counted."""
    journal = _journal(tmp_path)
    journal.ensure()

    def handler(request: httpx.Request) -> httpx.Response:
        # The attempt is ALREADY recorded when the send reaches the wire.
        assert journal.state().state == JOURNAL_STATE_VALID
        assert journal.state().count == 1
        raise httpx.ReadTimeout("the provider did not answer", request=request)

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)

    with pytest.raises(Exception):
        provider._complete_once({"task": "produce_grounded_comprehension_v2", "evidence": []})

    assert journal.state().state == JOURNAL_STATE_VALID
    assert journal.state().count == 1
    assert provider.provider_outbound_http_attempts == 1


def test_the_attempt_is_persisted_before_a_rejection(tmp_path: Path) -> None:
    """A Provider rejection still leaves the attempt counted."""
    journal = _journal(tmp_path)
    journal.ensure()

    def handler(request: httpx.Request) -> httpx.Response:
        assert journal.state().state == JOURNAL_STATE_VALID
        assert journal.state().count == 1
        return httpx.Response(429, json={"error": "slow down"})

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)

    with pytest.raises(Exception):
        provider._complete_once({"task": "produce_grounded_comprehension_v2", "evidence": []})

    assert journal.state().state == JOURNAL_STATE_VALID
    assert journal.state().count == 1


def test_the_durable_record_is_content_free(tmp_path: Path) -> None:
    """The journal carries a schema version, a task id and a sequence."""
    journal = _journal(tmp_path)
    journal.ensure()
    journal.record_attempt()
    journal.record_attempt()
    lines = [line for line in journal.path.read_text(encoding="utf-8").split("\n") if line.strip()]
    assert len(lines) == 2
    for line in lines:
        payload = json.loads(line)
        assert sorted(payload.keys()) == ["schemaVersion", "sequence", "taskId"]
        assert payload["schemaVersion"] == PROVIDER_ATTEMPT_JOURNAL_SCHEMA
        assert payload["taskId"] == TASK
    text = journal.path.read_text(encoding="utf-8")
    for forbidden in ("prompt", "chapter", "evidence", "http", "key", "/"):
        assert forbidden not in text.lower() or forbidden == "/"


# ---------------------------------------------------------------------------
# Q2-5 — the Runtime dies BEFORE any send: the durable ZERO.
# ---------------------------------------------------------------------------

def test_the_durable_zero_is_proved_when_nothing_was_sent(tmp_path: Path) -> None:
    """An existing but EMPTY journal proves ZERO attempts."""
    journal = _journal(tmp_path)
    assert journal.state().state == JOURNAL_STATE_ABSENT  # UNKNOWN before the journal exists
    journal.ensure()
    assert journal.state().state == JOURNAL_STATE_VALID
    assert journal.state().count == 0  # the exact ZERO


def test_an_absent_journal_is_unknown(tmp_path: Path) -> None:
    """An absent journal is UNKNOWN, never a zero."""
    journal = _journal(tmp_path)
    assert journal.state().state == JOURNAL_STATE_ABSENT


def test_a_malformed_journal_is_invalid(tmp_path: Path) -> None:
    """GC-B6Q-R: a journal that cannot be read is INVALID, never a guess."""
    journal = _journal(tmp_path)
    journal.ensure()
    journal.path.write_text("{not json}\n", encoding="utf-8")
    assert journal.state().state == JOURNAL_STATE_INVALID
    assert journal.state().count is None


# ---------------------------------------------------------------------------
# Q2-9 — the MiniMax and the strict adapter share ONE lowest boundary owner.
# ---------------------------------------------------------------------------

def test_both_adapters_share_the_lowest_boundary_owner_and_the_cap(tmp_path: Path) -> None:
    """The two adapters record at the SAME boundary and share the cap."""
    journal = _journal(tmp_path)
    journal.ensure()

    sent: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        return _ok_response()

    minimax = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    strict = DeepSeekStrictGroundedSynthesisProvider(
        dict(PROVIDER, adapterKind="deepseek_strict"),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    minimax.bind_attempt_observer(journal.observer(), journal.state().count or 0)

    # The strict adapter resolves its schema BEFORE the budget guard and the
    # send, so its payload carries a task it knows.
    strict_payload = {
        "task": "produce_grounded_comprehension_v2",
        "evidenceIndex": [{"evidenceId": "mtr_" + "0" * 32}],
    }
    try:
        minimax._complete_once({"task": "produce_grounded_comprehension_v2"})
    except Exception:
        pass
    # The SECOND adapter instance of the SAME task continues the task total.
    strict.bind_attempt_observer(journal.observer(), journal.state().count or 0)
    try:
        strict._complete_once(strict_payload)
    except Exception:
        pass

    assert len(sent) == 2, "both adapters sent through their own boundary"
    assert journal.state().count == 2, "both adapters share the ONE durable count"
    assert minimax.provider_outbound_http_attempts == 1
    assert strict.provider_outbound_http_attempts == 2


def test_the_hard_cap_of_eight_is_unchanged(tmp_path: Path) -> None:
    """The adapter-instance cap is still eight and it is shared."""
    journal = _journal(tmp_path)
    journal.ensure()

    def handler(request: httpx.Request) -> httpx.Response:
        return _ok_response()

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)
    assert provider.request_bound == 8
    for _ in range(8):
        try:
            provider._complete_once({"task": "produce_grounded_comprehension_v2"})
        except Exception:
            pass
    assert journal.state().count == 8
    # The NINTH send is refused by the budget guard and it is NOT recorded:
    # a refused attempt never reached the wire.
    before = journal.state().count
    with pytest.raises(Exception):
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    assert journal.state().count == before


def test_the_task_baseline_is_the_task_total(tmp_path: Path) -> None:
    """A second adapter instance of the SAME task continues the count."""
    journal = _journal(tmp_path)
    journal.ensure()
    journal.record_attempt()
    journal.record_attempt()

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(lambda request: _ok_response())),
    )
    provider.bind_attempt_observer(journal.observer(), journal.state().count or 0)
    assert provider.provider_outbound_http_attempts == 2
    try:
        provider._complete_once({"task": "produce_grounded_comprehension_v2"})
    except Exception:
        pass
    assert journal.state().count == 3
    assert provider.provider_outbound_http_attempts == 3
