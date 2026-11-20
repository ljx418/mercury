"""Durable private metadata of a successfully consumed and cleaned ASR WAV.

This owner retains no audio, transcript content, input path, or permission.
The input authority must still compare every field with its own source,
acquisition, extraction, and mapping authorities before enabling display.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import stat
from dataclasses import asdict, dataclass
from pathlib import Path

__all__ = ["AudioConsumptionStore", "TranscriptAudioConsumption"]

_SCHEMA = "navia-asr-audio-consumption/private-v1"
_MAX_METADATA_BYTES = 4096
_FACT_KEYS = {"task_id", "source_identity", "acquisition_record_id", "source_sha256", "staged_sha256", "byte_length"}


@dataclass(frozen=True)
class TranscriptAudioConsumption:
    task_id: str
    source_identity: str
    acquisition_record_id: str
    source_sha256: str
    staged_sha256: str
    byte_length: int


def _canonical(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


def _validate(fact: TranscriptAudioConsumption) -> None:
    if (
        not isinstance(fact.task_id, str) or re.fullmatch(r"media_task_[0-9a-f]{32}", fact.task_id) is None
        or not isinstance(fact.source_identity, str)
        or re.fullmatch(r"portal:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+", fact.source_identity) is None
        or not isinstance(fact.acquisition_record_id, str)
        or re.fullmatch(r"mar_[0-9a-f]{32}", fact.acquisition_record_id) is None
        or not isinstance(fact.source_sha256, str) or re.fullmatch(r"[0-9a-f]{64}", fact.source_sha256) is None
        or fact.source_sha256 != fact.staged_sha256
        or type(fact.byte_length) is not int or fact.byte_length <= 0
    ):
        raise ValueError("The private ASR consumption binding is invalid")


class AudioConsumptionStore:
    """Immutable facts in a bounded metadata namespace of the existing ASR root."""

    def __init__(self, asr_root: Path) -> None:
        self._asr_root = Path(asr_root).absolute()
        self._directory = self._asr_root / ".audio-consumption"

    def _open_directory(self, *, create: bool) -> int:
        if any(path.is_symlink() for path in (self._asr_root, *self._asr_root.parents)):
            raise OSError("The private ASR metadata root is a symbolic link")
        root = os.open(self._asr_root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            facts = os.fstat(root)
            if facts.st_mode & 0o077:
                raise OSError("The ASR metadata root is not private")
            if create:
                try:
                    os.mkdir(".audio-consumption", mode=0o700, dir_fd=root)
                except FileExistsError:
                    pass
                os.fsync(root)
            directory = os.open(".audio-consumption", os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=root)
            if os.fstat(directory).st_mode & 0o077:
                os.close(directory)
                raise OSError("The ASR consumption directory is not private")
            return directory
        finally:
            os.close(root)

    @staticmethod
    def _read(directory: int, task_id: str) -> TranscriptAudioConsumption:
        descriptor = os.open(task_id + ".json", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        try:
            before = os.fstat(descriptor)
            if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_mode & 0o077
                    or not 0 < before.st_size <= _MAX_METADATA_BYTES):
                raise OSError("The ASR consumption receipt has an unsafe type, mode, or size")
            with os.fdopen(descriptor, "rb", closefd=False) as stream:
                payload = stream.read(_MAX_METADATA_BYTES + 1)
            after = os.fstat(descriptor)
            if (len(payload) != before.st_size or len(payload) > _MAX_METADATA_BYTES
                    or (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns)
                    != (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns)):
                raise OSError("The ASR consumption receipt changed during its read")
        finally:
            os.close(descriptor)
        record = json.loads(payload.decode("utf-8"))
        if (not isinstance(record, dict) or set(record) != {"schemaVersion", "fact", "factSha256"}
                or record["schemaVersion"] != _SCHEMA or not isinstance(record["fact"], dict)
                or set(record["fact"]) != _FACT_KEYS or _canonical(record) != payload
                or hashlib.sha256(_canonical(record["fact"])).hexdigest() != record["factSha256"]):
            raise ValueError("The ASR consumption receipt integrity is invalid")
        fact = TranscriptAudioConsumption(**record["fact"])
        _validate(fact)
        if fact.task_id != task_id:
            raise ValueError("The ASR consumption receipt belongs to another task")
        return fact

    def load(self, task_id: str) -> TranscriptAudioConsumption | None:
        if not isinstance(task_id, str) or re.fullmatch(r"media_task_[0-9a-f]{32}", task_id) is None:
            return None
        directory = None
        try:
            directory = self._open_directory(create=False)
            return self._read(directory, task_id)
        except (OSError, ValueError, TypeError, RecursionError):
            return None
        finally:
            if directory is not None:
                os.close(directory)

    def publish(self, fact: TranscriptAudioConsumption) -> None:
        _validate(fact)
        document = asdict(fact)
        payload = _canonical({"schemaVersion": _SCHEMA, "fact": document, "factSha256": hashlib.sha256(_canonical(document)).hexdigest()})
        if len(payload) > _MAX_METADATA_BYTES:
            raise ValueError("The ASR consumption receipt exceeds its private metadata budget")
        directory = self._open_directory(create=True)
        temporary = ".pending-" + secrets.token_hex(16)
        installed = False
        written_identity = None
        try:
            try:
                existing = self._read(directory, fact.task_id)
            except FileNotFoundError:
                existing = None
            if existing is not None:
                if existing != fact:
                    raise ValueError("The ASR consumption task already owns different facts")
                return
            descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600, dir_fd=directory)
            with os.fdopen(descriptor, "wb") as stream:
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
                written = os.fstat(stream.fileno())
                written_identity = (written.st_dev, written.st_ino)
            try:
                # Atomic exclusive installation of metadata only, never an
                # audio hardlink. The temporary link is removed before reads.
                os.link(temporary, fact.task_id + ".json", src_dir_fd=directory, dst_dir_fd=directory, follow_symlinks=False)
                installed = True
            except FileExistsError:
                if self._read(directory, fact.task_id) != fact:
                    raise ValueError("The ASR consumption task already owns different facts")
            os.unlink(temporary, dir_fd=directory)
            os.fsync(directory)
        except Exception:
            if installed:
                # Do not leave an optional failed publication looking like a
                # durable success. Never remove an older or substituted fact.
                try:
                    current = os.stat(fact.task_id + ".json", dir_fd=directory, follow_symlinks=False)
                    if (current.st_dev, current.st_ino) == written_identity:
                        os.unlink(fact.task_id + ".json", dir_fd=directory)
                        os.fsync(directory)
                except OSError:
                    pass
            raise
        finally:
            try:
                try:
                    os.unlink(temporary, dir_fd=directory)
                except FileNotFoundError:
                    pass
            finally:
                os.close(directory)
