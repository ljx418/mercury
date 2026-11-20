"""The DURABLE display journal of one display operation.

The acceptance ledger projects the display events from THIS journal and
never from an HTTP request count, a GET call or a recomputed sequence.

The journal is:

* **durable** -- an append only file under the private root, fsynced on
  every append;
* **per operation** -- the sequence is positive and monotonic inside one
  operation and never restarts;
* **complete** -- the accepted operation is recorded BEFORE the decode
  starts, so an operation that fails later still carries its reservation;
* **private** -- it lives under the private evidence root and it never
  carries a path, a text or a Provider identity.

The events are the three frozen ones:

``displayOperation``
    one event at the durable accepted slot reservation, count one;

``decodeAttempt``
    one event per charged decoder attempt, count one;

``pngPublished``
    one event at the committed generation publication, count the number of
    published frames.
"""

from __future__ import annotations

import json
import os
import time
import secrets
from pathlib import Path
from typing import Any, Dict, List, Optional

__all__ = [
    "DISPLAY_JOURNAL_EVENTS",
    "DISPLAY_JOURNAL_STAGES",
    "EVENT_STAGE",
    "display_journal_directory",
    "write_display_event_projection",
    "synchronize_display_event_projection",
    "read_display_journal",
    "journal_has_gap",
]

#: The three frozen display events.
DISPLAY_JOURNAL_EVENTS = ("displayOperation", "decodeAttempt", "pngPublished")

#: The three frozen display stages.
DISPLAY_JOURNAL_STAGES = (
    "display_operation_reserved",
    "display_decode_attempted",
    "display_png_published",
)

#: The stage that belongs to each event.
EVENT_STAGE = {
    "displayOperation": "display_operation_reserved",
    "decodeAttempt": "display_decode_attempted",
    "pngPublished": "display_png_published",
}


def display_journal_directory(private_root: Path, task_id: str) -> Path:
    """Return the private directory of the display journal of a task."""

    return Path(private_root) / "display-journal" / str(task_id)


def _journal_path(private_root: Path, task_id: str, operation_id: str) -> Path:
    return display_journal_directory(private_root, task_id) / f"{operation_id}.jsonl"


def _utc_now() -> str:
    from datetime import UTC, datetime

    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def write_display_event_projection(
    private_root: Path,
    task_id: str,
    operation_id: str,
    row: Dict[str, Any],
) -> Dict[str, Any]:
    """Write the PRIVATE PROJECTION of one durable display event.

    The SEQUENCE belongs to the task store: this module never invents one.
    It appends the row the store committed, so the file is the readable
    projection of the transactional truth.
    """

    if not isinstance(row, dict) or type(row.get("sequence")) is not int:
        raise ValueError("the durable event row carries no sequence")
    path = _journal_path(Path(private_root), task_id, operation_id)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    descriptor = os.open(path, os.O_CREAT | os.O_APPEND | os.O_WRONLY, 0o600)
    try:
        os.write(descriptor, (json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8"))
        os.fsync(descriptor)
    finally:
        os.close(descriptor)
    return row


def synchronize_display_event_projection(private_root: Path, task_id: str,
                                         operation_id: str, rows: List[Dict[str, Any]]) -> None:
    """Rebuild only an exact prefix projection of immutable transaction events."""
    if not rows or journal_has_gap(rows):
        raise ValueError("the transactional display journal is incomplete")
    path = _journal_path(private_root, task_id, operation_id)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    existing = path.read_bytes() if path.exists() else b""
    complete_lines = existing.splitlines(keepends=True)
    for index, line in enumerate(complete_lines):
        try:
            record = json.loads(line)
        except (ValueError, UnicodeError):
            if index == len(complete_lines) - 1 and not line.endswith(b"\n"):
                if index < len(rows):
                    expected = (json.dumps(rows[index], ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8")
                    if expected.startswith(line):
                        break
            raise ValueError("the display projection has a corrupt committed row")
        if index >= len(rows) or record != rows[index]:
            raise ValueError("the display projection conflicts with the transaction journal")
    payload = b"".join((json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8") for row in rows)
    if payload == existing:
        return
    temporary = path.with_name(path.name + "." + secrets.token_hex(12) + ".tmp")
    try:
        descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        try:
            remaining = memoryview(payload)
            while remaining:
                written = os.write(descriptor, remaining)
                if written <= 0:
                    raise OSError("the display projection write made no progress")
                remaining = remaining[written:]
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
        os.replace(temporary, path)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        temporary.unlink(missing_ok=True)


def read_display_journal(
    private_root: Path,
    task_id: str,
    operation_id: str,
) -> Dict[str, Any]:
    """Read the private projection of the durable display journal.

    The result is an EXPLICIT state:

    ``absent``
        the operation never wrote a journal: the facts are UNKNOWN, never
        a proved zero;
    ``valid``
        every row is well formed and the sequence is contiguous;
    ``invalid``
        a row is malformed, out of order or the sequence has a gap.

    A malformed row is never silently dropped and the rows are never
    sorted: a reordered journal is an invalid journal.
    """

    path = _journal_path(Path(private_root), task_id, operation_id)
    if not path.is_file():
        return {"state": "absent", "rows": [], "reason": "the display journal is absent"}
    rows: List[Dict[str, Any]] = []
    expected = 1
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except ValueError:
            return {"state": "invalid", "rows": [], "reason": "a journal row is not JSON"}
        if not isinstance(row, dict):
            return {"state": "invalid", "rows": [], "reason": "a journal row is not an object"}
        if row.get("event") not in DISPLAY_JOURNAL_EVENTS:
            return {"state": "invalid", "rows": [], "reason": "a journal row carries an unknown event"}
        if type(row.get("sequence")) is not int or row["sequence"] < 1:
            return {"state": "invalid", "rows": [], "reason": "a journal row carries no sequence"}
        if type(row.get("count")) is not int or row["count"] < 1:
            return {"state": "invalid", "rows": [], "reason": "a journal row carries no count"}
        if row["sequence"] != expected:
            return {"state": "invalid", "rows": [], "reason": "the journal sequence has a gap"}
        expected += 1
        rows.append(row)
    return {"state": "valid", "rows": rows, "reason": None}


def journal_has_gap(rows: List[Dict[str, Any]]) -> bool:
    """Return whether the journal has a gap in its sequence."""

    expected = 1
    for row in rows:
        if int(row["sequence"]) != expected:
            return True
        expected += 1
    return False


def wait_for_journal(private_root: Path, task_id: str, operation_id: str, timeout_ms: int = 5000) -> List[Dict[str, Any]]:
    """Wait until the journal of an operation carries at least one row."""

    deadline = time.monotonic() + (timeout_ms / 1000.0)
    while time.monotonic() < deadline:
        rows = read_display_journal(private_root, task_id, operation_id)
        if rows:
            return rows
        time.sleep(0.01)
    return read_display_journal(private_root, task_id, operation_id)
