"""The DURABLE OUTBOUND PROVIDER ATTEMPT JOURNAL — the exact task authority.

GC-B6Q-R: the journal is an AUTHORITY, not a count.

The ACTUAL number of outbound Provider HTTP attempts must survive a Provider
timeout, a Provider rejection, a malformed response, a bounded retry, a LOST
Runtime synthesize HTTP response and the termination of the Runtime process
AFTER an outbound send.

The reader returns an EXPLICIT result that distinguishes three states:

* ``absent``  - no journal exists: nothing proves that no attempt happened;
* ``valid``   - the journal is an exact, contiguous, task-bound sequence: the
  count is EXACT (a valid EMPTY journal is exactly ZERO);
* ``invalid`` - a journal EXISTS and failed an integrity rule. It is
  TERMINAL: it is never treated as absent and it is never replaced by the
  Runtime response diagnostic.

Every record must satisfy ALL of these rules:

* the exact key set and the exact schema version;
* the record ``taskId`` is EXACTLY the task whose journal is being read;
* the integer ``sequence`` is EXACTLY the next value of one canonical
  sequence that starts at 1 and continues without a duplicate, a regression
  or a gap;
* the total number of records never exceeds the frozen cap of EIGHT;
* no malformed or truncated JSON and no unsupported record;
* a bounded file size and a bounded line size, so a corrupted private file
  can never cause an unbounded parse.

The append is ATOMIC and MONOTONIC: a task-scoped lock serializes the
competing appenders, the existing journal is validated under that lock, the
next sequence and the cap are enforced, exactly ONE record is appended,
flushed and fsynced, and the committed sequence is returned. A failed
validation, lock, append, flush or fsync is an internal accounting-integrity
failure and the caller MUST NOT send.

The journal is CONTENT-FREE: a schema version, a task id and a sequence.
"""

from __future__ import annotations

import errno
import fcntl
import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any, Callable


PROVIDER_ATTEMPT_JOURNAL_SCHEMA = "v3-media-provider-attempt-journal/v1"
PROVIDER_ATTEMPT_JOURNAL_FILENAME = "provider-attempt-journal.jsonl"
PROVIDER_ATTEMPT_JOURNAL_LOCK_FILENAME = "provider-attempt-journal.lock"

#: The versioned continuity marker of ONE task ledger.  It is a PRIVATE
#: marker of the existing ledger owner and it is NEVER a second attempt
#: ledger: the sequence file stays the count authority.
PROVIDER_ATTEMPT_CONTINUITY_SCHEMA = "navia-provider-attempt-continuity/v1"
PROVIDER_ATTEMPT_CONTINUITY_FILENAME = "provider-attempt-continuity.json"

#: The phases of the continuity marker.
CONTINUITY_PHASE_INITIALIZING = "initializing"
CONTINUITY_PHASE_READY = "ready"
CONTINUITY_PHASE_PENDING = "pending"
CONTINUITY_PHASE_BLOCKED = "blocked"
PROVIDER_ATTEMPT_JOURNAL_KEYS = ("schemaVersion", "taskId", "sequence")

# The FROZEN cap of the task-wide outbound attempts.
PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS = 8

# The BOUNDED parse: a corrupted private file can never cause an unbounded
# read.
PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES = 65536
PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES = 512

# The lock acquisition is bounded: a stuck lock is a failure, never a hang.
PROVIDER_ATTEMPT_JOURNAL_LOCK_TIMEOUT_SECONDS = 10.0
PROVIDER_ATTEMPT_JOURNAL_LOCK_POLL_SECONDS = 0.05

# The EXPLICIT states of the journal.
JOURNAL_STATE_ABSENT = "absent"
JOURNAL_STATE_VALID = "valid"
JOURNAL_STATE_INVALID = "invalid"

# The REASONS of an invalid journal. They are a closed enum: they never carry
# a path, a byte, an exception text or a value.
JOURNAL_REASON_TASK_MISMATCH = "task_mismatch"
JOURNAL_REASON_SEQUENCE_INVALID = "sequence_invalid"
JOURNAL_REASON_RECORD_INVALID = "record_invalid"
JOURNAL_REASON_CAP_EXCEEDED = "cap_exceeded"
JOURNAL_REASON_TOO_LARGE = "too_large"
JOURNAL_REASON_UNREADABLE = "unreadable"

JOURNAL_REASONS = (
    JOURNAL_REASON_TASK_MISMATCH,
    JOURNAL_REASON_SEQUENCE_INVALID,
    JOURNAL_REASON_RECORD_INVALID,
    JOURNAL_REASON_CAP_EXCEEDED,
    JOURNAL_REASON_TOO_LARGE,
    JOURNAL_REASON_UNREADABLE,
)


class ProviderAttemptJournalError(RuntimeError):
    """The INTERNAL accounting-integrity failure of the durable journal.

    It is raised BEFORE the outbound send: the caller must not continue.
    """

    def __init__(self, reason: str, detail: str = "") -> None:
        super().__init__(detail or reason)
        self.reason = reason


class ProviderAttemptState:
    """The EXPLICIT state of a task journal."""

    __slots__ = ("state", "count", "reason")

    def __init__(self, state: str, count: int | None = None, reason: str | None = None) -> None:
        self.state = state
        self.count = count
        self.reason = reason

    @property
    def is_valid(self) -> bool:
        return self.state == JOURNAL_STATE_VALID

    @property
    def is_absent(self) -> bool:
        return self.state == JOURNAL_STATE_ABSENT

    @property
    def is_invalid(self) -> bool:
        return self.state == JOURNAL_STATE_INVALID

    def as_dict(self) -> dict[str, Any]:
        return {"state": self.state, "count": self.count, "reason": self.reason}

    def __repr__(self) -> str:  # pragma: no cover - the diagnostics only
        return f"ProviderAttemptState(state={self.state!r}, count={self.count!r}, reason={self.reason!r})"


def _invalid(reason: str) -> ProviderAttemptState:
    return ProviderAttemptState(JOURNAL_STATE_INVALID, None, reason)


def read_provider_attempt_state(path: Path | str, task_id: str) -> ProviderAttemptState:
    """Read the EXPLICIT state of ONE journal file.

    The decision is deterministic and it is the SAME matrix the Node reader
    applies: the shared parity vectors prove it.
    """
    target = Path(path)
    # GC-B6Q-R: the ABSENT and the INVALID states are never confused. Only a
    # genuinely missing file is absent; an unreadable parent, a directory or
    # any other I/O failure is INVALID and never collapses into absent.
    try:
        os.lstat(target)
    except FileNotFoundError:
        return ProviderAttemptState(JOURNAL_STATE_ABSENT, None, None)
    except OSError:
        return _invalid(JOURNAL_REASON_UNREADABLE)
    if not target.is_file():
        return _invalid(JOURNAL_REASON_UNREADABLE)
    try:
        size = target.stat().st_size
    except OSError:
        return _invalid(JOURNAL_REASON_UNREADABLE)
    if size > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES:
        return _invalid(JOURNAL_REASON_TOO_LARGE)
    try:
        raw = target.read_bytes()
    except OSError:
        return _invalid(JOURNAL_REASON_UNREADABLE)
    if len(raw) > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES:
        return _invalid(JOURNAL_REASON_TOO_LARGE)
    return parse_provider_attempt_state(raw, task_id)


def parse_provider_attempt_state(raw: bytes, task_id: str) -> ProviderAttemptState:
    """Parse the EXPLICIT state of ONE journal from its EXACT bytes.

    The parser is the SAME matrix for the path reader and for the pinned
    descriptor reader, so a journal is never judged by two different rules.
    """

    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return _invalid(JOURNAL_REASON_RECORD_INVALID)
    segments = text.split("\n")
    # The trailing newline of the last record is not a record.
    if segments and segments[-1] == "":
        segments = segments[:-1]
    count = 0
    for segment in segments:
        if len(segment.encode("utf-8")) > PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES:
            return _invalid(JOURNAL_REASON_TOO_LARGE)
        stripped = segment.strip()
        if not stripped:
            # An extra blank record is an integrity failure.
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        try:
            payload = json.loads(stripped)
        except ValueError:
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        if not isinstance(payload, dict):
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        if tuple(sorted(payload.keys())) != tuple(sorted(PROVIDER_ATTEMPT_JOURNAL_KEYS)):
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        if payload.get("schemaVersion") != PROVIDER_ATTEMPT_JOURNAL_SCHEMA:
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        if payload.get("taskId") != task_id:
            return _invalid(JOURNAL_REASON_TASK_MISMATCH)
        sequence = payload.get("sequence")
        if not isinstance(sequence, int) or isinstance(sequence, bool):
            return _invalid(JOURNAL_REASON_RECORD_INVALID)
        if sequence != count + 1:
            return _invalid(JOURNAL_REASON_SEQUENCE_INVALID)
        count += 1
        if count > PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS:
            return _invalid(JOURNAL_REASON_CAP_EXCEEDED)
    return ProviderAttemptState(JOURNAL_STATE_VALID, count, None)


class ProviderAttemptJournal:
    """The append-only, task-scoped journal of the outbound attempts."""

    def __init__(self, private_root: Path | str, task_id: str) -> None:
        self._root = Path(private_root).resolve()
        self._task_id = str(task_id)

    @property
    def task_id(self) -> str:
        return self._task_id

    @property
    def directory(self) -> Path:
        """The private task diagnostic directory of THIS task."""
        return self._root / "diagnostics" / self._task_id

    @property
    def path(self) -> Path:
        """The journal file of THIS task."""
        return self.directory / PROVIDER_ATTEMPT_JOURNAL_FILENAME

    @property
    def lock_path(self) -> Path:
        """The task-scoped lock of the journal."""
        return self.directory / PROVIDER_ATTEMPT_JOURNAL_LOCK_FILENAME

    def ensure(self) -> bool:
        """Create the EMPTY journal.

        An empty journal PROVES that no outbound attempt happened. It is
        created before the first send, so a Runtime that dies before any send
        still proves ZERO.
        """
        try:
            self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
            if not self.path.exists():
                with open(self.path, "a", encoding="utf-8"):
                    pass
                try:
                    self.path.chmod(0o600)
                except OSError:
                    pass
        except OSError:
            return False
        return True

    def state(self) -> ProviderAttemptState:
        """The EXPLICIT state of THIS task journal."""
        return read_provider_attempt_state(self.path, self._task_id)

    def _acquire_lock(self) -> int:
        """Acquire the task-scoped lock.

        The acquisition is BOUNDED: a stuck lock is an accounting-integrity
        failure, never a hang.
        """
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        descriptor = os.open(self.lock_path, os.O_RDWR | os.O_CREAT, 0o600)
        deadline = time.monotonic() + PROVIDER_ATTEMPT_JOURNAL_LOCK_TIMEOUT_SECONDS
        while True:
            try:
                fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return descriptor
            except OSError as error:
                if error.errno not in (errno.EACCES, errno.EAGAIN):
                    os.close(descriptor)
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_UNREADABLE,
                        "the durable attempt lock could not be acquired",
                    )
                if time.monotonic() >= deadline:
                    os.close(descriptor)
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_UNREADABLE,
                        "the durable attempt lock is busy",
                    )
                time.sleep(PROVIDER_ATTEMPT_JOURNAL_LOCK_POLL_SECONDS)

    @staticmethod
    def _release_lock(descriptor: int) -> None:
        try:
            fcntl.flock(descriptor, fcntl.LOCK_UN)
        except OSError:
            pass
        try:
            os.close(descriptor)
        except OSError:
            pass

    def record_attempt(self) -> int:
        """Commit EXACTLY ONE outbound attempt record and return its sequence.

        The order is: acquire the task-scoped lock, VALIDATE the existing
        journal, enforce the next sequence and the cap, append ONE record,
        flush and fsync, release the lock. A failure at ANY step raises the
        internal accounting-integrity failure and the caller MUST NOT send.
        """
        descriptor = self._acquire_lock()
        # The descriptor is bound BEFORE any refusal: the finally block
        # never masks the intended refusal with an unbound name.
        handle: int | None = None
        try:
            state = read_provider_attempt_state(self.path, self._task_id)
            if state.state == JOURNAL_STATE_INVALID:
                raise ProviderAttemptJournalError(
                    state.reason or JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal is invalid",
                )
            baseline = state.count if state.count is not None else 0
            if baseline >= PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_CAP_EXCEEDED,
                    "the durable attempt journal reached the frozen cap",
                )
            sequence = baseline + 1
            payload = {
                "schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
                "taskId": self._task_id,
                "sequence": sequence,
            }
            line = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            if len(line.encode("utf-8")) > PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_TOO_LARGE,
                    "the durable attempt record is too large",
                )
            try:
                # The ledger is NEVER recreated here: a journal that
                # disappeared lost its count and its evidence, and it is
                # an integrity failure rather than a fresh start.
                if not self.path.exists():
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_UNREADABLE,
                        "the durable attempt journal disappeared",
                    )
                handle = os.open(self.path, os.O_WRONLY | os.O_APPEND | os.O_NOFOLLOW, 0o600)
                try:
                    payload = (line + "\n").encode("utf-8")
                    written = os.write(handle, payload)
                    if written != len(payload):
                        # A SHORT write is a failed commit: it must fail
                        # closed and it must never permit an outbound send.
                        raise ProviderAttemptJournalError(
                            JOURNAL_REASON_UNREADABLE,
                            "the durable attempt record was not written completely",
                        )
                    os.fsync(handle)
                finally:
                    os.close(handle)
            except ProviderAttemptJournalError:
                raise
            except OSError as error:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE,
                    "the durable attempt record could not be committed",
                ) from error
            return sequence
        finally:
            self._release_lock(descriptor)

    def observer(self) -> Callable[[], None]:
        """The observer that the outbound send boundary calls."""

        def _observe(request_sha256: str | None = None) -> None:
            self.record_attempt()

        return _observe

    # ------------------------------------------------------------------
    # GC-C3: the durable continuity of the task ledger.
    #
    # The marker is a PRIVATE witness of the EXISTING ledger owner.  It
    # pins the descriptor identity, the validated prefix and the count
    # floor of the sequence file, so a disappeared, truncated or replaced
    # ledger is refused instead of being silently recreated.  The sequence
    # file stays the COUNT authority: the marker never grants a slot and it
    # never resets an allowance.
    # ------------------------------------------------------------------

    @property
    def continuity_path(self) -> Path:
        """The path of the continuity marker of THIS task."""

        return self.directory / PROVIDER_ATTEMPT_CONTINUITY_FILENAME

    def read_continuity(self) -> dict[str, Any] | None:
        """The continuity marker of THIS task, when it exists."""

        try:
            raw = self.continuity_path.read_bytes()
        except OSError:
            return None
        try:
            value = json.loads(raw.decode("utf-8"))
        except (OSError, ValueError):
            return None
        return value if isinstance(value, dict) else None

    def _write_continuity(self, marker: dict[str, Any]) -> None:
        """Write the continuity marker ATOMICALLY and durably."""

        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        payload = json.dumps(
            marker, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        temporary = self.directory / (PROVIDER_ATTEMPT_CONTINUITY_FILENAME + ".tmp")
        descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            written = os.write(descriptor, payload)
            if written != len(payload):
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE,
                    "the continuity marker was not written completely",
                )
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
        os.replace(temporary, self.continuity_path)
        directory = os.open(self.directory, os.O_RDONLY)
        try:
            os.fsync(directory)
        except OSError:
            pass
        finally:
            os.close(directory)

    @staticmethod
    def _descriptor_identity(descriptor: int) -> tuple[str, str]:
        stat_result = os.fstat(descriptor)
        return (str(stat_result.st_dev), str(stat_result.st_ino))

    def _open_pinned_ledger(self) -> tuple[int, dict[str, Any]]:
        """Open the EXISTING ledger WITHOUT a create and validate it.

        The descriptor identity, the validated prefix and the count come
        from the SAME opened descriptor, so a replaced file is detected.
        """

        try:
            descriptor = os.open(self.path, os.O_RDWR | os.O_APPEND | os.O_NOFOLLOW)
        except FileNotFoundError:
            raise ProviderAttemptJournalError(
                JOURNAL_REASON_UNREADABLE, "the durable attempt journal is missing"
            )
        except OSError:
            raise ProviderAttemptJournalError(
                JOURNAL_REASON_UNREADABLE,
                "the durable attempt journal could not be opened",
            )
        try:
            device, inode = self._descriptor_identity(descriptor)
            length = os.fstat(descriptor).st_size
            if length > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_TOO_LARGE, "the durable attempt journal is too large"
                )
            data = os.pread(descriptor, length, 0) if length else b""
            state = parse_provider_attempt_state(data, self._task_id)
            if state.state != JOURNAL_STATE_VALID:
                raise ProviderAttemptJournalError(
                    state.reason or JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal is invalid",
                )
            return descriptor, {
                "device": device,
                "inode": inode,
                "byteLength": length,
                "prefixSha256": hashlib.sha256(data).hexdigest(),
                "count": int(state.count or 0),
            }
        except BaseException:
            os.close(descriptor)
            raise

    def initialize_continuity(
        self, *, task_id: str, lineage_id: str, root_sha256: str
    ) -> dict[str, Any]:
        """Initialize the ledger of a VIRGIN trusted lineage.

        It is only legal when BOTH the marker and the ledger are absent.
        The initializing marker is written and fsynced FIRST, then the
        exclusive empty ledger, then the ready marker.  An interrupted
        initialization blocks and it is never silently recreated.
        """

        descriptor = self._acquire_lock()
        try:
            if self.read_continuity() is not None or self.path.exists():
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the ledger of the task is already initialized",
                )
            marker = {
                "schemaVersion": PROVIDER_ATTEMPT_CONTINUITY_SCHEMA,
                "taskId": task_id,
                "lineageId": lineage_id,
                "rootSha256": root_sha256,
                "phase": CONTINUITY_PHASE_INITIALIZING,
                "device": None,
                "inode": None,
                "byteLength": 0,
                "prefixSha256": hashlib.sha256(b"").hexdigest(),
                "count": 0,
                "pendingSequence": None,
                "lastIntentId": None,
                "pendingIntentId": None,
            }
            self._write_continuity(marker)
            handle = os.open(self.path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            try:
                os.fsync(handle)
            finally:
                os.close(handle)
            stat_result = os.stat(self.path)
            ready = dict(marker)
            ready["phase"] = CONTINUITY_PHASE_READY
            ready["device"] = str(stat_result.st_dev)
            ready["inode"] = str(stat_result.st_ino)
            self._write_continuity(ready)
            return ready
        finally:
            self._release_lock(descriptor)

    def continuity_pin(
        self, *, task_id: str, lineage_id: str, root_sha256: str
    ) -> dict[str, Any]:
        """PIN the current validated state of the ledger of ONE task.

        The marker and the ledger are validated TOGETHER under the same
        lock.  A missing, replaced or truncated ledger is a refusal and it
        is never silently recreated.
        """

        descriptor = self._acquire_lock()
        # The descriptor is bound BEFORE any refusal: the finally block
        # never masks the intended refusal with an unbound name.
        handle: int | None = None
        try:
            marker = self.read_continuity()
            if marker is None:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE, "the continuity marker is missing"
                )
            if marker.get("schemaVersion") != PROVIDER_ATTEMPT_CONTINUITY_SCHEMA:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID, "the continuity marker schema is unknown"
                )
            if marker.get("taskId") != task_id or marker.get("lineageId") != lineage_id:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_TASK_MISMATCH,
                    "the continuity marker belongs to another task",
                )
            if marker.get("rootSha256") != root_sha256:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the continuity marker belongs to another root",
                )
            if marker.get("phase") != CONTINUITY_PHASE_READY:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the continuity marker is not ready",
                )
            handle, current = self._open_pinned_ledger()
            try:
                if marker.get("device") != current["device"] or marker.get("inode") != current["inode"]:
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_RECORD_INVALID,
                        "the durable attempt journal was replaced",
                    )
                if (
                    int(marker.get("byteLength") or 0) != current["byteLength"]
                    or marker.get("prefixSha256") != current["prefixSha256"]
                ):
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_RECORD_INVALID,
                        "the durable attempt journal was truncated or replaced",
                    )
                if current["count"] < int(marker.get("count") or 0):
                    raise ProviderAttemptJournalError(
                        JOURNAL_REASON_SEQUENCE_INVALID,
                        "the durable attempt journal was reset",
                    )
                # The pin carries the FACTS of the ledger, never an open
                # descriptor: every append opens and closes its OWN
                # descriptor under the same lock, so a long lived service
                # never keeps a file handle of a ledger it no longer uses.
                current["descriptor"] = None
                # The LAST ADMITTED intent of the ledger: it is the witness
                # that the journal owner and the store must agree on
                # before the next append.
                current["lastIntentId"] = marker.get("lastIntentId")
                current["pendingIntentId"] = marker.get("pendingIntentId")
                return current
            finally:
                try:
                    os.close(handle)
                except OSError:
                    pass
        finally:
            self._release_lock(descriptor)

    def continuity_append(
        self,
        pin: dict[str, Any],
        intent_id: str,
        *,
        expected_previous_intent_id: str | None = None,
        expected_sequence: int | None = None,
    ) -> int:
        """Append ONE attempt through the PINNED descriptor.

        The pending marker is durable BEFORE the append, the append never
        creates the file and the ready checkpoint advances the validated
        prefix and the count afterwards.  A legitimate concurrent append
        of a cooperative writer advances the count and is allowed; a
        vanished, truncated or replaced ledger is a refusal.

        The append is BOUND to the intent that owns it: the last admitted
        intent of the marker must be the intent that the owner committed
        before this one, so a ledger that moved without its committed
        witness is a refusal and never an unattributed append.
        """

        descriptor = self._acquire_lock()
        # The descriptor is bound BEFORE any refusal: the finally block
        # never masks the intended refusal with an unbound name.
        handle: int | None = None
        try:
            marker = self.read_continuity()
            if marker is None or marker.get("phase") != CONTINUITY_PHASE_READY:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID, "the continuity marker is not ready"
                )
            if str(marker.get("lastIntentId") or "") != str(expected_previous_intent_id or ""):
                # The marker and the committed witness disagree about the
                # LAST admitted intent: the append is refused instead of
                # becoming an unattributed record.
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the continuity marker and the committed witness disagree",
                )
            # The append opens and closes its OWN descriptor: the pin
            # carries the validated FACTS of the ledger, never an open
            # file handle.
            try:
                handle = os.open(self.path, os.O_RDWR | os.O_APPEND | os.O_NOFOLLOW)
            except OSError as error:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE,
                    "the durable attempt journal could not be opened",
                ) from error
            try:
                path_stat = os.stat(self.path)
            except OSError:
                os.close(handle)
                handle = None
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE, "the durable attempt journal is missing"
                )
            device, inode = self._descriptor_identity(handle)
            if (str(path_stat.st_dev), str(path_stat.st_ino)) != (device, inode):
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal was replaced",
                )
            if str(pin.get("device")) != device or str(pin.get("inode")) != inode:
                # The ledger was replaced AFTER the pin: the append is
                # refused instead of writing into another file.
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal was replaced",
                )
            length = os.fstat(handle).st_size
            if length > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_TOO_LARGE,
                    "the durable attempt journal is too large",
                )
            data = os.pread(handle, length, 0) if length else b""
            pinned_length = int(pin["byteLength"])
            if hashlib.sha256(data[:pinned_length]).hexdigest() != pin["prefixSha256"]:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal was truncated or replaced",
                )
            state = parse_provider_attempt_state(data, self._task_id)
            if state.state != JOURNAL_STATE_VALID:
                raise ProviderAttemptJournalError(
                    state.reason or JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal is invalid",
                )
            count = int(state.count or 0)
            if count < int(pin["count"]):
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_SEQUENCE_INVALID,
                    "the durable attempt journal was reset",
                )
            if count != int(marker.get("count") or 0):
                # The ledger moved BEYOND its committed checkpoint: an
                # extra record without its DB witness is never adopted.
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_SEQUENCE_INVALID,
                    "the durable attempt journal moved beyond its committed checkpoint",
                )
            if length != int(marker.get("byteLength") or 0) or hashlib.sha256(data).hexdigest() != str(
                marker.get("prefixSha256") or ""
            ):
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_RECORD_INVALID,
                    "the durable attempt journal does not match its committed checkpoint",
                )
            if count >= PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_CAP_EXCEEDED,
                    "the durable attempt journal reached the frozen cap",
                )
            next_sequence = count + 1
            if expected_sequence is not None and next_sequence != int(expected_sequence):
                # The ledger does NOT carry the sequence that the
                # COMMITTED witness expects: the append is refused
                # BEFORE the record is written, so the irreversible act
                # never happens against a witness that disagrees.
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_SEQUENCE_INVALID,
                    "the durable attempt journal does not carry the expected sequence",
                )
            pending = dict(marker)
            pending["phase"] = CONTINUITY_PHASE_PENDING
            pending["pendingSequence"] = next_sequence
            pending["pendingIntentId"] = intent_id
            pending["count"] = count
            pending["byteLength"] = length
            pending["prefixSha256"] = hashlib.sha256(data).hexdigest()
            pending["device"] = device
            pending["inode"] = inode
            self._write_continuity(pending)
            payload = {
                "schemaVersion": PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
                "taskId": self._task_id,
                "sequence": next_sequence,
            }
            line = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            encoded = (line + "\n").encode("utf-8")
            if len(encoded) > PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES:
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_TOO_LARGE, "the durable attempt record is too large"
                )
            written = os.write(handle, encoded)
            if written != len(encoded):
                raise ProviderAttemptJournalError(
                    JOURNAL_REASON_UNREADABLE,
                    "the durable attempt record was not written completely",
                )
            os.fsync(handle)
            ready = dict(pending)
            ready["phase"] = CONTINUITY_PHASE_READY
            ready["pendingSequence"] = None
            ready["pendingIntentId"] = None
            ready["count"] = next_sequence
            ready["byteLength"] = length + len(encoded)
            ready["prefixSha256"] = hashlib.sha256(data + encoded).hexdigest()
            ready["lastIntentId"] = intent_id
            self._write_continuity(ready)
            return next_sequence
        finally:
            if handle is not None:
                try:
                    os.close(handle)
                except OSError:
                    pass
            self._release_lock(descriptor)

def bind_attempt_observer(
    provider: Any,
    observer: Callable[[], None] | None,
    baseline: int = 0,
) -> bool:
    """Bind the durable observer to ONE adapter instance.

    The binding is EXPLICIT and it is optional: an adapter that does not
    accept an observer keeps its own in-memory count. The baseline is the
    number of attempts the task-scoped journal already carried. It returns
    whether the binding happened.
    """
    binder = getattr(provider, "bind_attempt_observer", None)
    if not callable(binder):
        return False
    binder(observer, baseline)
    return True
