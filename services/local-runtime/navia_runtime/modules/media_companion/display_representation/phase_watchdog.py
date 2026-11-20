"""Private bounded progress for the owned decoder, not a product protocol.

One atomic snapshot carries immutable completed intervals and current starts.
The parent derives deadlines, never a child-provided renewed allowance.
"""

from __future__ import annotations

import json
import os
import re
import stat
import time
from pathlib import Path

FILENAME = "display-phase.json"
SCHEMA = "navia-display-phase/internal-v1"
METADATA_BYTES = 16777216
COUNTERS = ("sourceBorrowAttempts", "decodeAttempts", "decodedFrames", "inputBytesRead", "pngCount", "pngBytes")
_KEYS = {"schemaVersion", "token", "sequence", "updatedNs", "probeSpans", "activeProbeNs",
         "chapterSpans", "activeChapterNs", "counters", "finished"}


class PhaseError(RuntimeError):
    pass


class PhaseTimeout(PhaseError):
    pass


def _integer(value):
    if type(value) is not int or not 0 <= value < 2**63:
        raise PhaseError("invalid private phase integer")
    return value


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise PhaseError("duplicate private phase key")
        result[key] = value
    return result


def validate(document, token, chapters, now_ns):
    if not isinstance(document, dict) or set(document) != _KEYS:
        raise PhaseError("invalid private phase shape")
    if document["schemaVersion"] != SCHEMA or document["token"] != token:
        raise PhaseError("private phase identity mismatch")
    _integer(document["sequence"])
    updated = _integer(document["updatedNs"])
    if document["sequence"] < 1 or updated > now_ns or type(document["finished"]) is not bool:
        raise PhaseError("invalid private phase clock or state")
    counters = document["counters"]
    if not isinstance(counters, dict) or set(counters) != set(COUNTERS):
        raise PhaseError("invalid private phase counters")
    for value in counters.values():
        _integer(value)
    for spans_key, active_key, maximum in (
        ("probeSpans", "activeProbeNs", 2 * chapters + 1),
        ("chapterSpans", "activeChapterNs", chapters),
    ):
        spans = document[spans_key]
        if not isinstance(spans, list) or len(spans) > maximum:
            raise PhaseError("unbounded private phase history")
        previous = 0
        for span in spans:
            if not isinstance(span, list) or len(span) != 2:
                raise PhaseError("invalid private phase interval")
            start, end = map(_integer, span)
            if not previous <= start <= end <= updated:
                raise PhaseError("invalid private phase interval order")
            previous = end
        active = document[active_key]
        if active is not None and not previous <= _integer(active) <= updated:
            raise PhaseError("invalid private phase start")
        if document["finished"] and active is not None:
            raise PhaseError("finished worker still has an active phase")
    return document


class PhaseWriter:
    def __init__(self, root, token, chapters, counters):
        if not isinstance(token, str) or re.fullmatch(r"[0-9a-f]{32}", token) is None:
            raise PhaseError("missing private phase identity")
        self.root, self.token, self.chapters, self.counters = Path(root), token, chapters, counters
        self.probes, self.chapters_done = [], []
        self.probe_start = self.chapter_start = None
        self.sequence = 0
        self.finished = False
        self.checkpoint()

    def checkpoint(self):
        self.sequence += 1
        document = {
            "schemaVersion": SCHEMA, "token": self.token, "sequence": self.sequence,
            "updatedNs": time.monotonic_ns(), "probeSpans": self.probes,
            "activeProbeNs": self.probe_start, "chapterSpans": self.chapters_done,
            "activeChapterNs": self.chapter_start, "counters": dict(self.counters), "finished": self.finished,
        }
        validate(document, self.token, self.chapters, document["updatedNs"])
        payload = json.dumps(document, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("ascii")
        if len(payload) > METADATA_BYTES:
            raise PhaseError("private phase metadata exceeded policy")
        target = self.root / FILENAME
        temporary = target.with_suffix(".json.tmp")
        descriptor = None
        identity = None
        try:
            try:
                current = target.lstat()
            except FileNotFoundError:
                pass
            else:
                if (not stat.S_ISREG(current.st_mode) or current.st_nlink != 1
                    or current.st_mode & 0o077 or current.st_uid != os.geteuid()):
                    raise PhaseError("private phase target is not owned")
            descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
            metadata = os.fstat(descriptor)
            identity = metadata.st_dev, metadata.st_ino
            remaining = memoryview(payload)
            while remaining:
                written = os.write(descriptor, remaining)
                if written <= 0:
                    raise PhaseError("private phase write made no progress")
                remaining = remaining[written:]
            os.close(descriptor)
            descriptor = None
            os.replace(temporary, target)
        except OSError as error:
            raise PhaseError("private phase publication failed") from error
        finally:
            if descriptor is not None:
                os.close(descriptor)
            if identity is not None:
                try:
                    current = temporary.lstat()
                    if (current.st_dev, current.st_ino) == identity:
                        temporary.unlink()
                except FileNotFoundError:
                    pass

    def begin_probe(self, start):
        if self.probe_start is not None or self.finished:
            raise PhaseError("unexpected probe entry")
        self.probe_start = start
        self.checkpoint()  # Must complete before the native call can be entered.

    def end_probe(self, end):
        if self.probe_start is None:
            raise PhaseError("unexpected probe exit")
        self.probes.append([self.probe_start, end])
        self.probe_start = None
        self.checkpoint()

    def begin_chapter(self, start):
        if self.chapter_start is not None or self.finished:
            raise PhaseError("unexpected chapter entry")
        self.chapter_start = start
        self.checkpoint()

    def end_chapter(self, end):
        if self.chapter_start is None:
            raise PhaseError("unexpected chapter exit")
        self.chapters_done.append([self.chapter_start, end])
        self.chapter_start = None
        self.checkpoint()

    def close_active(self):
        now = time.monotonic_ns()
        if self.probe_start is not None:
            self.end_probe(now)
        if self.chapter_start is not None:
            self.end_chapter(now)

    def finish(self):
        self.close_active()
        self.finished = True
        self.checkpoint()


class PhaseReader:
    def __init__(self, root, token, chapters, *, probe_ns, chapter_ns):
        self.path, self.token, self.chapters = Path(root) / FILENAME, token, chapters
        self.probe_ns, self.chapter_ns = probe_ns, chapter_ns
        self.last = None

    @property
    def counters(self):
        return {} if self.last is None else dict(self.last["counters"])

    def refresh(self, now_ns):
        # Atomic replacement can unlink an already-open old inode. Retry only
        # the metadata read; never retry media or grant another time allowance.
        for _ in range(2):
            descriptor = None
            try:
                descriptor = os.open(self.path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
                metadata = os.fstat(descriptor)
                if metadata.st_nlink == 0:
                    continue
                if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1
                    or metadata.st_mode & 0o077 or metadata.st_uid != os.geteuid()
                    or metadata.st_size > METADATA_BYTES):
                    raise PhaseError("private phase artifact is unsafe or oversized")
                with os.fdopen(descriptor, "rb") as handle:
                    descriptor = None
                    payload = handle.read(METADATA_BYTES + 1)
                if len(payload) > METADATA_BYTES:
                    raise PhaseError("private phase artifact is oversized")
                try:
                    document = json.loads(payload.decode("ascii", "strict"), object_pairs_hook=_unique,
                                          parse_constant=lambda value: (_ for _ in ()).throw(PhaseError("nonfinite private phase")))
                except (ValueError, UnicodeError, RecursionError) as error:
                    raise PhaseError("private phase JSON is invalid") from error
                self.accept(document, max(now_ns, time.monotonic_ns()))
                return
            except FileNotFoundError:
                if self.last is None:
                    return  # Bootstrap has not entered media work yet.
                raise PhaseError("private phase artifact disappeared")
            except OSError as error:
                raise PhaseError("private phase artifact is unavailable") from error
            finally:
                if descriptor is not None:
                    os.close(descriptor)
        raise PhaseError("private phase artifact changed during read")

    def accept(self, document, now_ns):
        validate(document, self.token, self.chapters, now_ns)
        previous = self.last
        if previous is not None:
            if document["sequence"] < previous["sequence"] or document["updatedNs"] < previous["updatedNs"]:
                raise PhaseError("private phase state regressed")
            if document["sequence"] == previous["sequence"] and document != previous:
                raise PhaseError("private phase sequence was substituted")
            if previous["finished"] and document != previous:
                raise PhaseError("private phase advanced after completion")
            if any(document["counters"][key] < previous["counters"][key] for key in COUNTERS):
                raise PhaseError("private phase counters regressed")
            for spans_key, active_key in (("probeSpans", "activeProbeNs"), ("chapterSpans", "activeChapterNs")):
                old, new = previous[spans_key], document[spans_key]
                if new[:len(old)] != old:
                    raise PhaseError("private completed intervals changed")
                if previous[active_key] is not None:
                    if len(new) == len(old):
                        if document[active_key] != previous[active_key]:
                            raise PhaseError("private active deadline was reset")
                    elif new[len(old)][0] != previous[active_key]:
                        raise PhaseError("private active interval was replaced")
        self.last = {**document, "probeSpans": [list(span) for span in document["probeSpans"]],
                     "chapterSpans": [list(span) for span in document["chapterSpans"]],
                     "counters": dict(document["counters"])}
        self.check(now_ns)

    def deadline_ns(self):
        if self.last is None:
            return None
        deadlines = []
        if self.last["activeProbeNs"] is not None:
            used = sum(end - start for start, end in self.last["probeSpans"])
            deadlines.append(self.last["activeProbeNs"] + self.probe_ns - used)
        if self.last["activeChapterNs"] is not None:
            deadlines.append(self.last["activeChapterNs"] + self.chapter_ns)
        return min(deadlines) if deadlines else None

    def check(self, now_ns):
        if self.last is None:
            return
        if sum(end - start for start, end in self.last["probeSpans"]) > self.probe_ns:
            raise PhaseTimeout("cumulative media probe budget exceeded")
        if any(end - start > self.chapter_ns for start, end in self.last["chapterSpans"]):
            raise PhaseTimeout("chapter budget exceeded")
        deadline = self.deadline_ns()
        if deadline is not None and now_ns >= deadline:
            raise PhaseTimeout("active media phase exceeded its deadline")

    def finalize(self, counters, *, success, now_ns):
        self.refresh(now_ns)
        if self.last is None or not self.last["finished"] or self.last["counters"] != counters:
            raise PhaseError("worker result has no matching final private phase")
        if success and (not self.last["probeSpans"] or len(self.last["chapterSpans"]) != self.chapters):
            raise PhaseError("worker omitted a media work phase")
