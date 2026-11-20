"""Private write-ahead ownership of display capacity before slot admission.

No product bytes may be written between prepare() and slot commit. An intent
is not an operation, a restored slot, or authority to decode anything.
"""

from __future__ import annotations

import fcntl
import hashlib
import json
import os
import re
import stat
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from ..task_store import process_start_token

__all__ = ["DisplayAdmissionIntents"]

_INTENT_MAX_BYTES = 4096
_SCHEMA = "navia-display-admission-intent/private-v1"
_KEYS = {
    "schemaVersion", "taskId", "operationId", "requestSha256", "reservationId",
    "ownerPid", "ownerStart", "rootIdentity", "storeIdentity", "accountingIdentity",
}


def _canonical(value: dict[str, Any]) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


def _uuid(value: str) -> bool:
    return isinstance(value, str) and re.fullmatch(
        r"[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", value
    ) is not None


def _identity(path: Path, *, directory: bool) -> dict[str, str]:
    path = path.absolute()
    if any(part.is_symlink() for part in (path, *path.parents)):
        raise OSError("An admission authority path is a symbolic link")
    facts = path.stat()
    if not (stat.S_ISDIR(facts.st_mode) if directory else stat.S_ISREG(facts.st_mode)):
        raise OSError("An admission authority has the wrong filesystem type")
    return {
        "pathSha256": hashlib.sha256(os.fsencode(path.resolve())).hexdigest(),
        "device": str(facts.st_dev), "inode": str(facts.st_ino),
    }


def _sync_directory(descriptor: int) -> None:
    os.fsync(descriptor)


def _mkdir_durable(path: Path) -> None:
    missing = []
    parent = path
    while not parent.exists():
        missing.append(parent)
        parent = parent.parent
    for directory in reversed(missing):
        directory.mkdir(mode=0o700)
        descriptor = os.open(directory.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            _sync_directory(descriptor)
        finally:
            os.close(descriptor)


class DisplayAdmissionIntents:
    """One tool-root owner; all methods coordinate through the same flock.

    prepare(task_id, operation_id, request_sha256) -> reservation_id
    confirm(operation_id, store) clears only a proved, exact committed slot.
    recover(store, accountant) handles dead owners only, without product I/O.
    """

    def __init__(self, private_root: Path, *, store_path: Path, accounting_root: Path) -> None:
        self._root = Path(private_root).absolute()
        if any(part.is_symlink() for part in (self._root, *self._root.parents)):
            raise OSError("The admission private root is a symbolic link")
        _mkdir_durable(self._root)
        self._store_path = Path(store_path).absolute()
        self._accounting_root = Path(accounting_root).absolute()
        self._root_identity = _identity(self._root, directory=True)
        self._store_identity = _identity(self._store_path, directory=False)
        self._accounting_identity = _identity(self._accounting_root, directory=True)
        self._directory = self._root / "display-admission-intents"
        if self._directory.is_symlink():
            raise OSError("The admission intent directory is a symbolic link")
        self._directory.mkdir(exist_ok=True, mode=0o700)
        descriptor = os.open(self._root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            _sync_directory(descriptor)
        finally:
            os.close(descriptor)
        self._directory_identity = _identity(self._directory, directory=True)

    def _check_authorities(self) -> None:
        if (
            _identity(self._root, directory=True) != self._root_identity
            or _identity(self._directory, directory=True) != self._directory_identity
            or _identity(self._store_path, directory=False) != self._store_identity
            or _identity(self._accounting_root, directory=True) != self._accounting_identity
        ):
            raise OSError("The admission authority identity changed")

    @contextmanager
    def _locked(self):
        self._check_authorities()
        directory = os.open(self._directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        lock = None
        try:
            lock = os.open("lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600, dir_fd=directory)
            deadline = time.monotonic() + 10
            while True:
                try:
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    if time.monotonic() >= deadline:
                        raise OSError("The admission intent owner is busy")
                    time.sleep(0.05)
            self._check_authorities()
            yield directory
        finally:
            if lock is not None:
                os.close(lock)
            os.close(directory)

    def _read(self, directory: int, name: str) -> dict[str, Any]:
        descriptor = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        try:
            facts = os.fstat(descriptor)
            if not stat.S_ISREG(facts.st_mode) or facts.st_size > _INTENT_MAX_BYTES:
                raise OSError("The admission intent exceeds its private metadata budget")
            with os.fdopen(descriptor, "rb", closefd=False) as stream:
                payload = stream.read(_INTENT_MAX_BYTES + 1)
            if len(payload) > _INTENT_MAX_BYTES:
                raise OSError("The admission intent grew beyond its private metadata budget")
        finally:
            os.close(descriptor)
        record = json.loads(payload.decode("utf-8"))
        if not isinstance(record, dict) or set(record) != _KEYS or _canonical(record) != payload:
            raise OSError("The admission intent is not an exact canonical record")
        if (
            record["schemaVersion"] != _SCHEMA
            or not isinstance(record["taskId"], str)
            or re.fullmatch(r"media_task_[0-9a-f]{32}", record["taskId"]) is None
            or not _uuid(record["operationId"])
            or name != record["operationId"] + ".json"
            or not isinstance(record["requestSha256"], str)
            or re.fullmatch(r"[0-9a-f]{64}", record["requestSha256"]) is None
            or not isinstance(record["reservationId"], str)
            or re.fullmatch(r"res_[0-9a-f]{32}", record["reservationId"]) is None
            or type(record["ownerPid"]) is not int or not 0 < record["ownerPid"] <= 2147483647
            or not isinstance(record["ownerStart"], str)
            or re.fullmatch(r"[0-9]{1,32}", record["ownerStart"]) is None
            or record["rootIdentity"] != self._root_identity
            or record["storeIdentity"] != self._store_identity
            or record["accountingIdentity"] != self._accounting_identity
        ):
            raise OSError("The admission intent binding is invalid")
        return record

    def prepare(self, task_id: str, operation_id: str, request_sha256: str) -> str:
        if (
            not isinstance(task_id, str) or re.fullmatch(r"media_task_[0-9a-f]{32}", task_id) is None
            or not _uuid(operation_id) or not isinstance(request_sha256, str)
            or re.fullmatch(r"[0-9a-f]{64}", request_sha256) is None
        ):
            raise ValueError("The admission request identity is invalid")
        pid = os.getpid()
        start = process_start_token(pid)
        if not isinstance(start, str) or re.fullmatch(r"[0-9]{1,32}", start) is None:
            raise OSError("The admission process identity cannot be proved")
        name = operation_id + ".json"
        with self._locked() as directory:
            try:
                existing = self._read(directory, name)
            except FileNotFoundError:
                existing = None
            if existing is not None:
                if (existing["taskId"], existing["requestSha256"], existing["ownerPid"], existing["ownerStart"]) != (
                    task_id, request_sha256, pid, start,
                ):
                    raise OSError("The admission intent already belongs to another request")
                return existing["reservationId"]
            record = {
                "schemaVersion": _SCHEMA, "taskId": task_id, "operationId": operation_id,
                "requestSha256": request_sha256, "reservationId": "res_" + uuid.uuid4().hex,
                "ownerPid": pid, "ownerStart": start, "rootIdentity": self._root_identity,
                "storeIdentity": self._store_identity, "accountingIdentity": self._accounting_identity,
            }
            payload = _canonical(record)
            if len(payload) > _INTENT_MAX_BYTES:
                raise OSError("The admission intent exceeds its private metadata budget")
            temporary = "." + operation_id + "." + uuid.uuid4().hex + ".pending"
            descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory)
            try:
                with os.fdopen(descriptor, "wb") as stream:
                    stream.write(payload)
                    stream.flush()
                    os.fsync(stream.fileno())
                os.replace(temporary, name, src_dir_fd=directory, dst_dir_fd=directory)
                _sync_directory(directory)
            finally:
                try:
                    os.unlink(temporary, dir_fd=directory)
                except FileNotFoundError:
                    pass
            return record["reservationId"]

    def _check_store(self, store: Any) -> None:
        if _identity(Path(store.db_path), directory=False) != self._store_identity:
            raise OSError("Admission recovery received a different task store")

    def _check_accountant(self, accountant: Any) -> None:
        if _identity(Path(accountant._tool_root), directory=True) != self._accounting_identity:
            raise OSError("Admission recovery received a different capacity owner")

    def confirm(self, operation_id: str, store: Any) -> None:
        """Clear after querying the exact durable slot, never from a caller receipt."""
        if not _uuid(operation_id):
            raise ValueError("The admission operation identity is invalid")
        with self._locked() as directory:
            self._check_store(store)
            try:
                record = self._read(directory, operation_id + ".json")
            except FileNotFoundError:
                return
            operation = store.display_operation(operation_id)
            expected = (operation_id, record["taskId"], record["requestSha256"], record["reservationId"])
            if operation is None or tuple(operation.get(key) for key in (
                "operationId", "taskId", "requestSha256", "storageReservationId",
            )) != expected or store.has_display_reservation(record["reservationId"]) is not True:
                raise OSError("The admission slot commit has not been proved")
            self._check_authorities()
            os.unlink(operation_id + ".json", dir_fd=directory)
            _sync_directory(directory)

    def abandon(self, operation_id: str, store: Any, accountant: Any) -> str:
        """Close a rejected admission only for its exact current process owner.

        A lost SQL answer may already own a slot: linkage always dominates
        the apparent refusal and forbids a capacity release.
        """
        if not _uuid(operation_id):
            raise ValueError("The admission operation identity is invalid")
        with self._locked() as directory:
            self._check_store(store)
            self._check_accountant(accountant)
            name = operation_id + ".json"
            try:
                record = self._read(directory, name)
            except FileNotFoundError:
                return "absent"
            if (record["ownerPid"], record["ownerStart"]) != (os.getpid(), process_start_token(os.getpid())):
                raise OSError("The rejected admission belongs to another process owner")
            return self._resolve(directory, name, record, store, accountant)

    def _resolve(self, directory: int, name: str, record: dict[str, Any], store: Any, accountant: Any) -> str:
        linked = store.has_display_reservation(record["reservationId"])
        if type(linked) is not bool:
            raise OSError("The admission linkage query was inconclusive")
        if not linked:
            if store.display_operation(record["operationId"]) is not None:
                raise OSError("The admission operation has a different capacity binding")
            self._check_authorities()
            accountant.release_admission(record["reservationId"], task_id=record["taskId"])
        self._check_authorities()
        os.unlink(name, dir_fd=directory)
        _sync_directory(directory)
        return "linked" if linked else "released"

    @staticmethod
    def _owner_state(record: dict[str, Any]) -> str:
        observed = process_start_token(record["ownerPid"])
        if observed is not None:
            return "live" if observed == record["ownerStart"] else "dead"
        try:
            os.kill(record["ownerPid"], 0)
        except ProcessLookupError:
            return "dead"
        except OSError:
            return "unknown"
        return "unknown"

    def recover(self, store: Any, accountant: Any) -> list[dict[str, str]]:
        """Keep uncertainty visible; only dead, unlinked admissions can be released."""
        results = []
        with self._locked() as directory:
            self._check_store(store)
            self._check_accountant(accountant)
            for name in sorted(os.listdir(directory)):
                if not name.endswith(".json"):
                    continue
                result = {"operationId": name[:-5]}
                try:
                    record = self._read(directory, name)
                    owner = self._owner_state(record)
                    if owner != "dead":
                        results.append({**result, "state": "live" if owner == "live" else "blocked", "reason": "owner_" + owner})
                        continue
                    state = self._resolve(directory, name, record, store, accountant)
                    results.append({**result, "state": state})
                except Exception as error:  # retain the record and capacity on any uncertain boundary
                    results.append({**result, "state": "blocked", "reason": type(error).__name__})
        return results
