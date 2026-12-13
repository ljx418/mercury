"""The durable capacity accounting owner for the display generations.

The task store is the only writer of the *transactional* state.  This module
owns the *capacity* state, which has to be shared by every Runtime that uses
the same product tool root: the quota is a property of the tool root, not of
one process.

The accounting is therefore durable and cross-process:

* every reservation and every settled charge is appended to a journal under
  the tool root;
* the journal is mutated under an exclusive advisory file lock, so two
  Runtimes cannot both believe that the last byte is free;
* a charge is only released after the deletion of the owned object has been
  *verified*, never on the intent to delete.
"""

from __future__ import annotations

import errno
import fcntl
import json
import os
import re
import secrets
import shutil
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional

__all__ = [
    "StorageQuotaError",
    "StorageLimits",
    "DisplayStorageAccountant",
]

_JOURNAL_FILENAME = "display-storage-accountant.jsonl"
_LOCK_FILENAME = "display-storage-accountant.lock"

#: How long a waiter may hold the advisory lock before it gives up.
_LOCK_TIMEOUT_SECONDS = 10.0
_LOCK_POLL_SECONDS = 0.05


class StorageQuotaError(RuntimeError):
    """Raised when a reservation would exceed the persistent quota."""

    def __init__(self, message: str, *, scope: str = "", task_id: str = ""):
        super().__init__(message)
        self.code = "DISPLAY_STORAGE_QUOTA_EXCEEDED"
        self.scope = scope
        self.task_id = task_id


@dataclass(frozen=True)
class StorageLimits:
    """The persistent capacity limits of the ``chapter-display-local-v1`` policy."""

    persistent_tool_root_bytes: int = 1073741824
    persistent_task_bytes: int = 268435456
    semantic_reservation_bytes: int = 16777216
    display_reservation_bytes: int = 117440512

    def reservation_for(self, scope: str) -> int:
        if scope == "semantic":
            return self.semantic_reservation_bytes
        if scope == "display":
            return self.display_reservation_bytes
        raise ValueError(f"unknown reservation scope: {scope}")


def _now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class DisplayStorageAccountant:
    """The durable, cross-process capacity ledger of one product tool root."""

    def __init__(self, tool_root: Path, limits: Optional[StorageLimits] = None) -> None:
        self._tool_root = Path(tool_root)
        self._tool_root.mkdir(parents=True, exist_ok=True)
        self._limits = limits or StorageLimits()
        self._journal = self._tool_root / _JOURNAL_FILENAME
        self._lock_path = self._tool_root / _LOCK_FILENAME

    # ------------------------------------------------------------------
    # public API
    # ------------------------------------------------------------------
    def reserve(self, *, scope: str, task_id: str, byte_count: Optional[int] = None,
                reservation_id: Optional[str] = None) -> str:
        """Reserve capacity for a new object and return its reservation id.

        The reservation is durable *before* the object is written, so a crash
        cannot leave an unaccounted object behind.
        """

        amount = int(byte_count) if byte_count is not None else self._limits.reservation_for(scope)
        if amount <= 0:
            raise ValueError("a reservation must be positive")
        supplied = reservation_id is not None
        if supplied and (not isinstance(reservation_id, str) or re.fullmatch(r"res_[0-9a-f]{32}", reservation_id) is None):
            raise ValueError("a caller-bound reservation identity is invalid")
        reservation_id = reservation_id or "res_" + secrets.token_hex(16)
        with self._locked():
            entries = self._read_entries()
            if supplied:
                previous = next((entry for entry in entries if entry["reservationId"] == reservation_id), None)
                if previous is not None:
                    if (previous["scope"] == scope and previous["taskId"] == task_id
                            and previous["originalReservedBytes"] == amount):
                        return reservation_id
                    raise StorageQuotaError("the capacity binding changed", scope=scope, task_id=task_id)
                if self._journal.exists() and any(
                    json.loads(line).get("reservationId") == reservation_id
                    for line in self._journal.read_text(encoding="utf-8").splitlines() if line.strip()
                ):
                    raise StorageQuotaError("the capacity reservation was already released", scope=scope, task_id=task_id)
            tool_usage = sum(entry["chargedBytes"] + entry["reservedBytes"] for entry in entries)
            task_usage = sum(
                entry["chargedBytes"] + entry["reservedBytes"]
                for entry in entries
                if entry["taskId"] == task_id
            )
            if tool_usage + amount > self._limits.persistent_tool_root_bytes:
                raise StorageQuotaError(
                    "the tool root capacity is exhausted", scope=scope, task_id=task_id
                )
            if task_usage + amount > self._limits.persistent_task_bytes:
                raise StorageQuotaError(
                    "the task capacity is exhausted", scope=scope, task_id=task_id
                )
            self._append(
                {
                    "event": "reserved",
                    "reservationId": reservation_id,
                    "scope": scope,
                    "taskId": task_id,
                    "reservedBytes": amount,
                    "chargedBytes": 0,
                    "at": _now(),
                }
            )
        return reservation_id

    def can_reserve(self, *, scope: str, task_id: str, byte_count: Optional[int] = None) -> bool:
        """Return whether a reservation would fit, without reserving it.

        The admission check uses this: a refused admission must not leave a
        reservation behind.
        """

        amount = int(byte_count) if byte_count is not None else self._limits.reservation_for(scope)
        with self._locked():
            entries = self._read_entries()
            tool_usage = sum(entry["chargedBytes"] + entry["reservedBytes"] for entry in entries)
            task_usage = sum(
                entry["chargedBytes"] + entry["reservedBytes"]
                for entry in entries
                if entry["taskId"] == task_id
            )
        if tool_usage + amount > self._limits.persistent_tool_root_bytes:
            return False
        return task_usage + amount <= self._limits.persistent_task_bytes

    def settle(self, reservation_id: str, *, actual_bytes: int) -> None:
        """Replace a reservation with the physical size of the installed object.

        The charge is the *physical* size, never the reserved size: an
        object that is larger than its reservation is charged in full, and
        an overage that does not fit the persistent limits is refused
        instead of being silently under-charged.
        """

        amount = int(actual_bytes)
        if amount < 0:
            raise ValueError("a settled charge must not be negative")
        with self._locked():
            entries = self._read_entries()
            current = None
            for entry in entries:
                if entry["reservationId"] == reservation_id:
                    current = entry
                    break
            if current is None:
                # A reservation that was already released is not settled
                # again: the capacity it held is free.
                return
            tool_usage = sum(entry["chargedBytes"] + entry["reservedBytes"] for entry in entries)
            task_usage = sum(
                entry["chargedBytes"] + entry["reservedBytes"]
                for entry in entries
                if entry["taskId"] == current["taskId"]
            )
            # The reservation itself is replaced by the charge, so only the
            # difference counts against the limits.
            if int(current["reservedBytes"]) == 0 and int(current["chargedBytes"]) == amount:
                return
            delta = amount - int(current["reservedBytes"]) - int(current["chargedBytes"])
            if delta > 0:
                if tool_usage + delta > self._limits.persistent_tool_root_bytes:
                    raise StorageQuotaError(
                        "the tool root capacity is exhausted", scope=current["scope"], task_id=current["taskId"]
                    )
                if task_usage + delta > self._limits.persistent_task_bytes:
                    raise StorageQuotaError(
                        "the task capacity is exhausted", scope=current["scope"], task_id=current["taskId"]
                    )
            self._append(
                {
                    "event": "settled",
                    "reservationId": reservation_id,
                    "scope": current["scope"],
                    "taskId": current["taskId"],
                    "chargedBytes": amount,
                    "at": _now(),
                }
            )

    def charge(self, *, scope: str, task_id: str, byte_count: int) -> str:
        """Charge bytes that physically exist without a pending reservation.

        An orphan, a retired generation and a staging directory that could
        not be deleted all keep their capacity occupied: they are charged
        like any other object.
        """

        amount = int(byte_count)
        if amount < 0:
            raise ValueError("a charge must not be negative")
        charge_id = "chg_" + secrets.token_hex(16)
        with self._locked():
            entries = self._read_entries()
            tool_usage = sum(entry["chargedBytes"] + entry["reservedBytes"] for entry in entries)
            task_usage = sum(
                entry["chargedBytes"] + entry["reservedBytes"]
                for entry in entries
                if entry["taskId"] == task_id
            )
            if tool_usage + amount > self._limits.persistent_tool_root_bytes:
                raise StorageQuotaError(
                    "the tool root capacity is exhausted", scope=scope, task_id=task_id
                )
            if task_usage + amount > self._limits.persistent_task_bytes:
                raise StorageQuotaError(
                    "the task capacity is exhausted", scope=scope, task_id=task_id
                )
            self._append(
                {
                    "event": "reserved",
                    "reservationId": charge_id,
                    "scope": scope,
                    "taskId": task_id,
                    "reservedBytes": 0,
                    "chargedBytes": amount,
                    "at": _now(),
                }
            )
        return charge_id

    def release(self, reservation_id: str, *, verified_deleted: bool = False) -> None:
        """Release a reservation or a charge after a *verified* deletion.

        The capacity of an object whose bytes could not be removed stays
        occupied: a release without the verification is refused.
        """

        if not verified_deleted:
            raise StorageQuotaError(
                "a capacity release requires a verified deletion",
                scope="",
                task_id="",
            )
        with self._locked():
            self._append(
                {
                    "event": "released",
                    "reservationId": reservation_id,
                    "at": _now(),
                }
            )

    def release_unused(self, reservation_id: str) -> None:
        """Release a reservation whose object was never written.

        Nothing was created, so nothing has to be deleted: the capacity is
        simply free again.  This is the only release that does not need a
        deletion proof.
        """

        with self._locked():
            self._append(
                {
                    "event": "released",
                    "reservationId": reservation_id,
                    "at": _now(),
                }
            )

    def release_admission(self, reservation_id: str, *, task_id: str) -> None:
        """Release only an exact unused display admission, never a settled object."""
        with self._locked():
            current = next((entry for entry in self._read_entries()
                            if entry["reservationId"] == reservation_id), None)
            if current is None:
                return
            if (current["scope"] != "display" or current["taskId"] != task_id
                    or current["chargedBytes"] != 0
                    or current["reservedBytes"] != self._limits.display_reservation_bytes
                    or current["originalReservedBytes"] != self._limits.display_reservation_bytes):
                raise StorageQuotaError("the admission reservation is not unused and exact",
                                        scope="display", task_id=task_id)
            self._append({"event": "released", "reservationId": reservation_id, "at": _now()})

    def inspect_reservation(self, reservation_id: str) -> Dict[str, Any] | None:
        """The durable entry of ONE reservation, when it exists.

        It is an inspection and it never reserves, settles or releases
        anything.
        """

        with self._locked():
            for entry in self._read_entries():
                if entry["reservationId"] == reservation_id:
                    return dict(entry)
        return None

    def was_released(self, reservation_id: str) -> bool:
        """Whether ONE reservation was RELEASED in the durable history.

        The release of a charge is a durable event of the journal: a
        repeated cleanup recognises its OWN release and never releases
        the same charge twice.
        """

        with self._locked():
            if not self._journal.is_file():
                return False
            try:
                lines = self._journal.read_text(encoding="utf-8").splitlines()
            except (OSError, UnicodeError):
                return False
            for line in lines:
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except ValueError:
                    return False
                if not isinstance(record, dict):
                    return False
                if (
                    str(record.get("reservationId") or "") == str(reservation_id)
                    and str(record.get("event") or "") == "released"
                ):
                    return True
            return False

    def settle_owned(
        self, reservation_id: str, *, task_id: str, scope: str, actual_bytes: int
    ) -> None:
        """Settle ONE reservation that THIS owner holds.

        The task, the scope and the identity of the durable entry must
        match under the existing lock.  A missing or an already released
        reservation is NOT a settle success: the owner has to reconcile
        it instead of pretending that the capacity is free.
        """

        amount = int(actual_bytes)
        if amount < 0:
            raise ValueError("a settled charge must not be negative")
        with self._locked():
            entries = self._read_entries()
            current = next(
                (entry for entry in entries if entry["reservationId"] == reservation_id), None
            )
            if current is None:
                raise StorageQuotaError(
                    "the owned reservation is missing", scope=scope, task_id=task_id
                )
            if current["scope"] != scope or current["taskId"] != task_id:
                raise StorageQuotaError(
                    "the owned reservation belongs to another owner",
                    scope=scope,
                    task_id=task_id,
                )
            if int(current["reservedBytes"]) == 0 and int(current["chargedBytes"]) == amount:
                return
            delta = amount - int(current["reservedBytes"]) - int(current["chargedBytes"])
            if delta > 0:
                tool_usage = sum(entry["chargedBytes"] + entry["reservedBytes"] for entry in entries)
                task_usage = sum(
                    entry["chargedBytes"] + entry["reservedBytes"]
                    for entry in entries
                    if entry["taskId"] == task_id
                )
                if tool_usage + delta > self._limits.persistent_tool_root_bytes:
                    raise StorageQuotaError(
                        "the tool root capacity is exhausted", scope=scope, task_id=task_id
                    )
                if task_usage + delta > self._limits.persistent_task_bytes:
                    raise StorageQuotaError(
                        "the task capacity is exhausted", scope=scope, task_id=task_id
                    )
            self._append(
                {
                    "event": "settled",
                    "reservationId": reservation_id,
                    "scope": scope,
                    "taskId": task_id,
                    "chargedBytes": amount,
                    "at": _now(),
                }
            )

    def release_owned(
        self, reservation_id: str, *, task_id: str, scope: str, verified_deleted: bool = False
    ) -> None:
        """Release ONE reservation that THIS owner holds.

        The task, the scope and the identity of the durable entry must
        match.  A missing reservation is NOT a release success and a
        release without a deletion proof is refused.
        """

        if not verified_deleted:
            raise StorageQuotaError(
                "a capacity release requires a verified deletion",
                scope=scope,
                task_id=task_id,
            )
        with self._locked():
            entries = self._read_entries()
            current = next(
                (entry for entry in entries if entry["reservationId"] == reservation_id), None
            )
            if current is None:
                raise StorageQuotaError(
                    "the owned reservation is missing", scope=scope, task_id=task_id
                )
            if current["scope"] != scope or current["taskId"] != task_id:
                raise StorageQuotaError(
                    "the owned reservation belongs to another owner",
                    scope=scope,
                    task_id=task_id,
                )
            self._append(
                {
                    "event": "released",
                    "reservationId": reservation_id,
                    "scope": scope,
                    "taskId": task_id,
                    "at": _now(),
                }
            )

    def release_reservations(self, reservation_ids: Iterable[str]) -> int:
        """Release several charges after their deletions were verified."""

        released = 0
        for reservation_id in reservation_ids:
            self.release(reservation_id, verified_deleted=True)
            released += 1
        return released

    def usage(self) -> Dict[str, Any]:
        """Return the current usage of the tool root and of every task."""

        with self._locked():
            entries = self._read_entries()
        tool_charged = sum(entry["chargedBytes"] for entry in entries)
        tool_reserved = sum(entry["reservedBytes"] for entry in entries)
        tasks: Dict[str, int] = {}
        for entry in entries:
            tasks[entry["taskId"]] = tasks.get(entry["taskId"], 0) + (
                entry["chargedBytes"] + entry["reservedBytes"]
            )
        return {
            "toolRootChargedBytes": tool_charged,
            "toolRootReservedBytes": tool_reserved,
            "toolRootBytes": tool_charged + tool_reserved,
            "toolRootLimitBytes": self._limits.persistent_tool_root_bytes,
            "taskBytes": tasks,
            "taskLimitBytes": self._limits.persistent_task_bytes,
        }

    def task_usage(self, task_id: str) -> int:
        return int(self.usage()["taskBytes"].get(task_id, 0))

    def holds_reservation(self, reservation_id: str) -> bool:
        """Whether ONE reservation is STILL held by the accountant.

        A reservation that was already released is NOT held: the owner
        never releases a charge twice and never reports an already
        released charge as a failure.
        """

        with self._locked():
            entries = self._read_entries()
        return any(
            str(entry["reservationId"]) == str(reservation_id) for entry in entries
        )

    def reclaim(self, paths: Iterable[Path]) -> Dict[str, Any]:
        """Delete retired or orphaned objects.

        The charge is only released for an object whose absence has been
        verified; a failed deletion keeps the capacity occupied.  The caller
        releases the matching charges with ``release_reservations`` once the
        returned ``deleted`` list proves the bytes are gone.
        """

        deleted: List[str] = []
        failed: List[str] = []
        for path in paths:
            path = Path(path)
            try:
                if path.is_symlink():
                    failed.append(path.name)
                    continue
                if path.is_dir():
                    shutil.rmtree(path)
                elif path.exists():
                    path.unlink()
                if path.exists():
                    failed.append(path.name)
                    continue
                deleted.append(path.name)
            except OSError:
                failed.append(path.name)
        return {"deleted": deleted, "failed": failed}

    # ------------------------------------------------------------------
    # internals
    # ------------------------------------------------------------------
    def _read_entries(self) -> List[Dict[str, Any]]:
        """Fold the append only journal into the current reservations.

        An unreadable record makes capacity unknown and blocks new writes.
        Ignoring a torn reservation could admit bytes without their charge.
        """

        reservations: Dict[str, Dict[str, Any]] = {}
        seen: set[str] = set()
        if not self._journal.is_file():
            return []
        try:
            lines = self._journal.read_text(encoding="utf-8").splitlines()
        except (OSError, UnicodeError) as error:
            raise StorageQuotaError("the capacity journal is unreadable", scope="", task_id="") from error
        for line in lines:
            line = line.strip()
            if not line:
                continue
            try:
                record = json.loads(line)
            except ValueError as error:
                raise StorageQuotaError("the capacity journal is torn", scope="", task_id="") from error
            if not isinstance(record, dict):
                raise StorageQuotaError("the capacity journal record is invalid", scope="", task_id="")
            reservation_id = record.get("reservationId")
            if not isinstance(reservation_id, str) or not reservation_id:
                raise StorageQuotaError("the capacity identity is invalid", scope="", task_id="")
            event = record.get("event")
            if event not in {"reserved", "settled", "released"}:
                raise StorageQuotaError("the capacity event is invalid", scope="", task_id="")
            for key in ("reservedBytes", "chargedBytes"):
                if key in record and (type(record[key]) is not int or record[key] < 0):
                    raise StorageQuotaError("the capacity amount is invalid", scope="", task_id="")
            if event != "released":
                if not isinstance(record.get("scope"), str) or not isinstance(record.get("taskId"), str):
                    raise StorageQuotaError("the capacity owner is invalid", scope="", task_id="")
            if event == "reserved":
                if reservation_id in seen or not {"reservedBytes", "chargedBytes"} <= record.keys():
                    raise StorageQuotaError("the capacity reservation is incomplete or repeated", scope="", task_id="")
                seen.add(reservation_id)
                reservations[reservation_id] = {
                    "reservationId": reservation_id,
                    "scope": record.get("scope"),
                    "taskId": record.get("taskId"),
                    "reservedBytes": int(record.get("reservedBytes", 0)),
                    "originalReservedBytes": int(record.get("reservedBytes", 0)),
                    "chargedBytes": int(record.get("chargedBytes", 0)),
                }
            elif event == "settled":
                if reservation_id not in reservations or "chargedBytes" not in record:
                    raise StorageQuotaError("the settled capacity has no reservation", scope="", task_id="")
                if any(reservations[reservation_id][key] != record[key] for key in ("scope", "taskId")):
                    raise StorageQuotaError("the settled capacity owner changed", scope="", task_id="")
                entry = reservations.setdefault(
                    reservation_id,
                    {
                        "reservationId": reservation_id,
                        "scope": record.get("scope"),
                        "taskId": record.get("taskId"),
                        "reservedBytes": 0,
                        "originalReservedBytes": 0,
                        "chargedBytes": 0,
                    },
                )
                entry["reservedBytes"] = 0
                entry["chargedBytes"] = int(record.get("chargedBytes", 0))
            elif event == "released":
                reservations.pop(reservation_id, None)
        return list(reservations.values())

    def _append(self, record: Dict[str, Any]) -> None:
        self._read_entries()
        separator = ""
        if self._journal.exists() and self._journal.stat().st_size:
            with self._journal.open("rb") as source:
                source.seek(-1, os.SEEK_END)
                if source.read(1) != b"\n":
                    separator = "\n"
        payload = (separator + json.dumps(record, ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8")
        descriptor = os.open(self._journal, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        try:
            remaining = memoryview(payload)
            while remaining:
                written = os.write(descriptor, remaining)
                if written <= 0:
                    raise OSError("the capacity journal write made no progress")
                remaining = remaining[written:]
            os.fsync(descriptor)
        finally:
            os.close(descriptor)

    def _locked(self):
        return _AdvisoryLock(self._lock_path)


class _AdvisoryLock:
    """An exclusive advisory lock shared by every Runtime on this host."""

    def __init__(self, path: Path) -> None:
        self._path = Path(path)
        self._descriptor: Optional[int] = None

    def __enter__(self):
        self._descriptor = os.open(self._path, os.O_RDWR | os.O_CREAT, 0o600)
        deadline = time.monotonic() + _LOCK_TIMEOUT_SECONDS
        while True:
            try:
                fcntl.flock(self._descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return self
            except OSError as error:
                if error.errno not in (errno.EACCES, errno.EAGAIN):
                    raise
                if time.monotonic() >= deadline:
                    os.close(self._descriptor)
                    self._descriptor = None
                    raise StorageQuotaError("the storage ledger is busy")
                time.sleep(_LOCK_POLL_SECONDS)

    def __exit__(self, exc_type, exc_value, traceback):
        if self._descriptor is not None:
            try:
                fcntl.flock(self._descriptor, fcntl.LOCK_UN)
            finally:
                os.close(self._descriptor)
                self._descriptor = None
        return False
