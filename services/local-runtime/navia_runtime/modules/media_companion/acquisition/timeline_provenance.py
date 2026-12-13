"""The one producer of the container timeline mapping receipts.

The mapping receipt is written during a *normal initial acquisition*, while
the downloader still holds the complete part it selected.  The display
service never re-derives it, never searches for it and never infers it from
a duration: a source without a proved mapping is simply not usable by the
new display operation.

Two transformations are supported by this version:

``identity``
    the container is self contained and its movie presentation timeline is
    the player timeline of the complete part;

``affine_remux``
    the selected track was remuxed, and the input and the output provably
    carry the same samples in the same order on the SAME canonical movie
    timeline.

Everything else -- a section, an unknown edit list, a re-encode, a speed
change, a sample insertion or removal, a discontinuous timeline -- is
refused.  The observer is bounded: it never rewrites the raw media, never
copies it and never keeps it longer than the acquisition already does.

The digests follow the frozen adjudication exactly:

``H(label,x) = B(UTF8("navia/gc-b6ae/mapping/" + label) || NUL || C(x))``
"""

from __future__ import annotations

import hashlib
import os
import json
import re
import secrets
import stat
import struct
import time
from dataclasses import dataclass, field, replace
from fractions import Fraction
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

__all__ = [
    "TimelineProvenanceError",
    "MappingObservation",
    "AcquisitionObservations",
    "OBSERVER_LIMITS",
    "ADAPTER_MODE",
    "MAPPING_DOMAIN",
    "mapping_hash",
    "canonical_bytes",
    "rational_object",
    "observe_container",
    "compare_affine_remux",
    "build_mapping_receipt",
    "timeline_mapping_from_receipt",
    "implementation_identity",
    "observer_identity",
    "page_identity_hash",
    "selected_representation_hash",
    "input_track_hash",
    "remux_identity_hash",
    "serialize_mapping_observation",
    "deserialize_mapping_observation",
    "compare_observations",
    "AudioMappingObservation",
    "observe_audio_container",
    "serialize_audio_observation",
    "deserialize_audio_observation",
    "compare_audio_observations",
    "start_observation_budget",
    "export_observation_budget",
    "import_observation_budget",
    "merge_observation_budget",
    "import_completed_observation_budget",
    "hash_observed_file",
]

#: The only source adapter mode this version supports.
ADAPTER_MODE = "bilibili-full-part-presentation/v1"

#: The domain separator of the frozen mapping digests.
MAPPING_DOMAIN = "navia/gc-b6ae/mapping/"

#: The FFmpeg time base of ``container.duration``: it is expressed in
#: microseconds, never in seconds and never in stream ticks.
_AV_TIME_BASE = 1000000


class TimelineProvenanceError(RuntimeError):
    """Raised when a mapping cannot be proved."""

    def __init__(self, code: str, message: str, *, cause: str | None = None,
                 predicate_code: str | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        # The PRIVATE cause of a refusal.  It is a fixed value, it never
        # enters the public code, the public detail or a public receipt, and
        # it is recorded by the OWNER that actually refused: a catch site
        # can never classify an exhaustion after the fact.
        self.cause = cause
        # The PRIVATE predicate of the refusing condition.  It is the
        # EXPLICIT tag of the refusing site of THIS owner: it is never a
        # message, a traceback, a nearest line or a guess, and it never
        # enters the public code, the public detail or a public receipt.
        self.predicate_code = predicate_code


@dataclass(frozen=True)
class ObserverLimits:
    """The bounded cost of one mapping observation."""

    input_bytes: int = 2147483648
    video_samples: int = 65536
    input_bytes_read: int = 4294967296
    wall_clock_milliseconds: int = 15000
    metadata_bytes: int = 16777216

    def __post_init__(self):
        for name, definition in self.__dataclass_fields__.items():
            value = getattr(self, name)
            if type(value) is not int or value < 0 or value > definition.default:
                raise ValueError("observer limits cannot exceed the frozen policy")


OBSERVER_LIMITS = ObserverLimits()


@dataclass
class MappingObservation:
    """The observed facts of one container timeline."""

    transform_class: str
    stream_index: int
    input_time_base: Fraction
    output_time_base: Fraction
    input_origin: Fraction
    output_origin: Fraction
    section_offset: Fraction
    movie_duration: Fraction
    packet_count: int
    input_presentation_sequence_sha256: str
    output_presentation_sequence_sha256: str
    sample_payload_sequence_sha256: str
    audio_stream_index: Optional[int] = None
    audio_time_base: Optional[Fraction] = None
    audio_origin: Optional[Fraction] = None
    audio_output_origin: Optional[Fraction] = None
    audio_output_sha256: Optional[str] = None
    codec: str = ""
    codec_extradata_sha256: str = ""
    width: int = 0
    height: int = 0
    extra: Dict[str, Any] = field(default_factory=dict)


@dataclass
class AudioMappingObservation:
    """Ephemeral selected encoded-audio and actually decoded PCM facts."""

    stream_index: int
    codec: str
    codec_extradata_sha256: str
    time_base: Fraction
    origin: Fraction
    sample_rate: int
    channels: int
    packets: List[Dict[str, Any]]
    decoded_frames: List[Dict[str, Any]]
    first_decoded_time: Fraction
    decoded_samples: int
    pcm_sha256: str
    encoded_sha256: str
    pcm_format: str
    channel_layout_sha256: str
    timing_profile: str = "exact-v1"
    access_unit_samples: int | None = None


def _unsupported(detail, *, cause: str | None = None, predicate_code: str | None = None):
    raise TimelineProvenanceError(
        "DISPLAY_TIME_MAPPING_UNSUPPORTED", detail, cause=cause,
        predicate_code=predicate_code,
    )


#: The PRIVATE causes of an observation budget refusal.  They are fixed
#: values and they never leave the owner.
OBSERVATION_CAUSE_TIME_EXHAUSTED = "time_exhausted"
OBSERVATION_CAUSE_SIZE_EXHAUSTED = "size_exhausted"
OBSERVATION_CAUSE_CLOCK_INVALID = "clock_invalid"
OBSERVATION_CAUSE_METADATA_MALFORMED = "metadata_malformed"
OBSERVATION_CAUSE_STATE_MALFORMED = "state_malformed"
OBSERVATION_CAUSE_STATE_FOREIGN = "state_foreign"
OBSERVATION_CAUSE_STATE_ROLLBACK = "state_rollback"


class _ObservationBudget:
    def __init__(self, limits, deadline, *, started_ns=None, proof_id=None, clock_domain=None, sequence=0):
        self.limits = limits
        self.deadline = deadline
        self.bytes_read = 0
        self.started_ns = started_ns
        self.proof_id = proof_id
        self.clock_domain = clock_domain
        self.sequence = sequence
        self.consumed_ns = 0
        self.issued_consumed_ns = 0

    def check(self):
        if self.started_ns is not None:
            elapsed = time.monotonic_ns() - self.started_ns
            if elapsed < self.consumed_ns:
                # The carried clock went BACKWARDS: it is an invalid clock
                # and never a proved exhaustion.
                _unsupported(
                    "the carried mapping wall budget is exhausted or invalid",
                    cause=OBSERVATION_CAUSE_CLOCK_INVALID,

                    predicate_code="t001",                )
            if elapsed > self.limits.wall_clock_milliseconds * 1000000:
                _unsupported(
                    "the carried mapping wall budget is exhausted or invalid",
                    cause=OBSERVATION_CAUSE_TIME_EXHAUSTED,

                    predicate_code="t002",                )
            self.consumed_ns = elapsed
        if time.monotonic() > self.deadline:
            _unsupported(
                "the mapping observation ran out of time",
                cause=OBSERVATION_CAUSE_TIME_EXHAUSTED,

                predicate_code="t003",            )

    def encode(self, value):
        # Inputs are invocation-owned observation documents, not shared mutable
        # application state. Bound their exact JSON size before C encoding.
        self.check()
        remaining = self.limits.metadata_bytes
        encoded_size = 0
        nodes = 0

        def guard(item, depth=0):
            nonlocal remaining, encoded_size, nodes
            nodes += 1
            # Keys and values share one counter across the entire walk.
            # Poll each container and at most every 256 scalar/key nodes;
            # validation remains per-node, with no late successful return.
            if isinstance(item, (dict, list)) or nodes % 256 == 0:
                self.check()
            if depth > 8:
                _unsupported(
                    "the observation metadata is too deeply nested",
                    cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                    predicate_code="t004",                )
            if isinstance(item, str):
                if len(item) > 128:
                    _unsupported(
                        "an observation metadata string is unbounded",
                        cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                        predicate_code="t005",                    )
                try:
                    if type(item) is str and item.isascii() and item.isprintable() and '"' not in item and "\\" not in item:
                        encoded_size += len(item) + 2
                    else:
                        encoded_size += len(json.encoder.encode_basestring(item).encode("utf-8"))
                except UnicodeEncodeError:
                    _unsupported("an observation metadata string is unbounded",
                                 cause=OBSERVATION_CAUSE_METADATA_MALFORMED, predicate_code="t195")
                remaining -= len(item) + 2
            elif isinstance(item, dict):
                if len(item) > 32:
                    _unsupported(
                        "an observation metadata object is unbounded",
                        cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                        predicate_code="t006",                    )
                remaining -= 2
                encoded_size += 2 + len(item) + max(0, len(item) - 1)
                for key, child in item.items():
                    if not isinstance(key, str):
                        _unsupported(
                            "an observation metadata key is invalid",
                            cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                            predicate_code="t007",                        )
                    guard(key, depth + 1)
                    guard(child, depth + 1)
            elif isinstance(item, list):
                if len(item) > self.limits.video_samples:
                    _unsupported(
                        "an observation metadata array is unbounded",
                        cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                        predicate_code="t008",                    )
                remaining -= 2
                encoded_size += 2 + max(0, len(item) - 1)
                for child in item:
                    guard(child, depth + 1)
            elif type(item) is int:
                if abs(item) > 9007199254740991:
                    _unsupported(
                        "an observation metadata integer is unsafe",
                        cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                        predicate_code="t009",                    )
                remaining -= 1
                encoded_size += len(str(item))
            elif item is None or type(item) is bool:
                remaining -= 1
                encoded_size += 4 if item is None or item is True else 5
            else:
                _unsupported(
                    "an observation metadata scalar is invalid",
                    cause=OBSERVATION_CAUSE_METADATA_MALFORMED,

                    predicate_code="t010",                )
            if remaining < 0:
                # The metadata SIZE limit was proved: a real exhaustion.
                _unsupported(
                    "the mapping metadata exceeded its limit",
                    cause=OBSERVATION_CAUSE_SIZE_EXHAUSTED,

                    predicate_code="t011",                )

        guard(value)
        self.check()
        if encoded_size > self.limits.metadata_bytes:
            _unsupported("the mapping metadata exceeded its limit",
                         cause=OBSERVATION_CAUSE_SIZE_EXHAUSTED, predicate_code="t012")
        self.check()
        # At most 16MiB UTF-8 plus a bounded Unicode buffer (<=4x that size),
        # rather than millions of Python iterator fragments and clock calls.
        encoded = json.JSONEncoder(sort_keys=True, ensure_ascii=False, separators=(",", ":"),
                                   allow_nan=False).encode(value).encode("utf-8")
        self.check()
        if len(encoded) != encoded_size or len(encoded) > self.limits.metadata_bytes:
            _unsupported("the mapping metadata changed while encoding",
                         cause=OBSERVATION_CAUSE_METADATA_MALFORMED, predicate_code="t196")
        return encoded

    def digest(self, label, value):
        payload = self.encode(value)
        result = hashlib.sha256(MAPPING_DOMAIN.encode("ascii") + label.encode("ascii") + b"\x00" + payload).hexdigest()
        self.check()
        return result


def _observation_clock_domain():
    # Linux/WSL subprocesses share this monotonic clock only within one boot.
    try:
        boot = Path("/proc/sys/kernel/random/boot_id").read_bytes()
    except OSError as error:
        raise TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the observation clock domain is unavailable", predicate_code="t013") from error
    return hashlib.sha256(boot).hexdigest()


def start_observation_budget(*, limits=OBSERVER_LIMITS):
    """Call exactly once, immediately before the first pre-mux observation."""
    started = time.monotonic_ns()
    return _ObservationBudget(limits, started / 1000000000 + limits.wall_clock_milliseconds / 1000,
                              started_ns=started, proof_id=secrets.token_hex(16), clock_domain=_observation_clock_domain())


_BUDGET_STATE_KEYS = {"schemaVersion", "proofId", "clockDomainSha256", "startedNanoseconds",
                      "consumedNanoseconds", "readBytes", "sequence", "limits"}


def export_observation_budget(budget):
    """Transfer one live budget; no vectors, media, paths, or credentials."""
    if not isinstance(budget, _ObservationBudget) or budget.started_ns is None:
        _unsupported("an untracked observation budget cannot be transported", predicate_code="t014")
    budget.check()
    budget.sequence += 1
    state = {"schemaVersion": "navia-observation-budget/internal-v1", "proofId": budget.proof_id,
             "clockDomainSha256": budget.clock_domain, "startedNanoseconds": str(budget.started_ns),
             "consumedNanoseconds": budget.consumed_ns, "readBytes": budget.bytes_read,
             "sequence": budget.sequence,
             "limits": {name: getattr(budget.limits, name) for name in budget.limits.__dataclass_fields__}}
    budget.encode(state)
    budget.check()
    state["consumedNanoseconds"] = budget.consumed_ns
    budget.issued_consumed_ns = budget.consumed_ns
    return state


def _validated_budget_state(state):
    if not isinstance(state, dict) or set(state) != _BUDGET_STATE_KEYS or state["schemaVersion"] != "navia-observation-budget/internal-v1":
        _unsupported(
            "the observation budget transport has an unexpected shape",
            cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        )
    if not isinstance(state["proofId"], str) or re.fullmatch(r"[0-9a-f]{32}", state["proofId"]) is None:
        _unsupported(
            "the observation budget identity is invalid",
            cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        )
    if state["clockDomainSha256"] != _observation_clock_domain():
        _unsupported(
            "the observation budget belongs to another clock domain",
            cause=OBSERVATION_CAUSE_STATE_FOREIGN,
        )
    start = state["startedNanoseconds"]
    if not isinstance(start, str) or re.fullmatch(r"[1-9][0-9]{0,24}", start) is None:
        _unsupported(
            "the observation budget start is invalid",
            cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        )
    limits = state["limits"]
    if not isinstance(limits, dict) or set(limits) != set(ObserverLimits.__dataclass_fields__):
        _unsupported(
            "the observation budget limits are invalid",
            cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        )
    try:
        policy = ObserverLimits(**limits)
    except (TypeError, ValueError) as error:
        # The KNOWN invalid limits of THIS transport: the cause is tagged
        # HERE, at the decision branch, and the public code and the public
        # detail stay exactly as they were.
        raise TimelineProvenanceError(
            "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the observation budget limits exceed policy",
            cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        ) from error
    try:
        _strict_integer(state["consumedNanoseconds"], 0, policy.wall_clock_milliseconds * 1000000)
        _strict_integer(state["readBytes"], 0, policy.input_bytes_read)
        _strict_integer(state["sequence"], 1)
    except TimelineProvenanceError as error:
        # The KNOWN invalid integer state of THIS transport: it is a
        # malformed budget fact and never a proved exhaustion.  The public
        # code and the public detail are unchanged.
        raise TimelineProvenanceError(
            error.code, error.message, cause=OBSERVATION_CAUSE_STATE_MALFORMED,
        ) from error
    if time.monotonic_ns() - int(start) < state["consumedNanoseconds"]:
        _unsupported(
            "the observation budget elapsed time is inconsistent",
            cause=OBSERVATION_CAUSE_CLOCK_INVALID,
        )
    return policy, int(start)


def import_observation_budget(state, *, expected_state):
    """Child import of the parent's issued state, not a fresh allowance.

    State is private trusted-wrapper transport, not self-authenticating input.
    Keep the issuing parent object alive and use merge on its returned state.
    """
    policy, started = _validated_budget_state(state)
    _validated_budget_state(expected_state)
    if state != expected_state:
        _unsupported(
            "the delegated observation budget does not match its issued state",
            cause=OBSERVATION_CAUSE_STATE_FOREIGN,
        )
    budget = _ObservationBudget(policy, started / 1000000000 + policy.wall_clock_milliseconds / 1000,
                                started_ns=started, proof_id=state["proofId"], clock_domain=state["clockDomainSha256"],
                                sequence=state["sequence"])
    budget.bytes_read, budget.consumed_ns = state["readBytes"], state["consumedNanoseconds"]
    budget.check()
    return budget


def merge_observation_budget(budget, state):
    """Parent resumes exactly the next child reply; reject replay/rollback."""
    policy, started = _validated_budget_state(state)
    if (not isinstance(budget, _ObservationBudget) or budget.started_ns is None
        or state["proofId"] != budget.proof_id or started != budget.started_ns
        or state["clockDomainSha256"] != budget.clock_domain or policy != budget.limits
        or state["sequence"] != budget.sequence + 1 or state["readBytes"] < budget.bytes_read
        or state["consumedNanoseconds"] < budget.issued_consumed_ns):
        _unsupported(
            "the returned observation budget was substituted, replayed or rolled back",
            cause=OBSERVATION_CAUSE_STATE_ROLLBACK,
        )
    budget.bytes_read = state["readBytes"]
    budget.consumed_ns = max(budget.consumed_ns, state["consumedNanoseconds"])
    budget.sequence = state["sequence"]
    budget.check()
    return budget


def import_completed_observation_budget(initial, completed):
    """Parent receives the sealed wrapper's initial/completed state pair."""
    budget = import_observation_budget(initial, expected_state=initial)
    return merge_observation_budget(budget, completed)


class _ObservedReader:
    """One owned descriptor; every actual read and seek shares the deadline."""

    def __init__(self, path, budget):
        self.budget = budget
        self.budget.check()
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
        try:
            facts = os.fstat(fd)
            if not stat.S_ISREG(facts.st_mode) or facts.st_size > budget.limits.input_bytes:
                _unsupported("the observed source is not a bounded regular file", predicate_code="t015")
            self.size = facts.st_size
            self.handle = os.fdopen(fd, "rb", buffering=0)
        except BaseException:
            os.close(fd)
            raise

    def read(self, size=-1):
        self.budget.check()
        remaining = self.budget.limits.input_bytes_read - self.budget.bytes_read
        if remaining <= 0 and self.tell() < self.size:
            _unsupported("the mapping observation read too much", predicate_code="t016")
        if size is None or size < 0:
            size = min(self.size - self.tell(), 1024 * 1024)
        data = self.handle.read(min(size, max(remaining, 0)))
        self.budget.bytes_read += len(data)
        self.budget.check()
        return data

    def seek(self, offset, whence=os.SEEK_SET):
        self.budget.check()
        result = self.handle.seek(offset, whence)
        if result < 0 or result > self.size:
            _unsupported("the container seek is outside the observed source", predicate_code="t017")
        self.budget.check()
        return result

    def tell(self):
        return self.handle.tell()

    def close(self):
        self.handle.close()

    def at(self, position, length):
        if length < 0 or length > self.budget.limits.metadata_bytes or position < 0 or position + length > self.size:
            _unsupported("the container structure is outside its bound", predicate_code="t018")
        self.seek(position)
        chunks = []
        remaining = length
        while remaining:
            part = self.read(remaining)
            if not part:
                _unsupported("the container structure is truncated", predicate_code="t019")
            chunks.append(part)
            remaining -= len(part)
        return b"".join(chunks)


def hash_observed_file(path, budget):
    """Hash an actual output/WAV through the same counted read-only budget."""
    budget.check()
    reader = _ObservedReader(Path(path), budget)
    try:
        before = os.fstat(reader.handle.fileno())
        identity = lambda value: (value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns, value.st_ctime_ns)
        digest = hashlib.sha256()
        while True:
            chunk = reader.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
            budget.check()
        if identity(before) != identity(os.fstat(reader.handle.fileno())):
            _unsupported("the observed file changed during hashing")
        result = digest.hexdigest()
    finally:
        reader.close()
    budget.check()
    return result


def _mp4_boxes(reader, start, end):
    count = 0
    while start < end:
        reader.budget.check()
        count += 1
        if count > reader.budget.limits.video_samples or end - start < 8:
            _unsupported("the MP4 box structure is unsupported", predicate_code="t020")
        header = reader.at(start, 8)
        size, kind = struct.unpack(">I4s", header)
        offset = 8
        if size == 1:
            size = int.from_bytes(reader.at(start + 8, 8), "big")
            offset = 16
        elif size == 0:
            size = end - start
        if size < offset or start + size > end:
            _unsupported("the MP4 box size is invalid", predicate_code="t021")
        yield kind, start + offset, start + size
        start += size


def _one_box(reader, boxes, kind, required=True):
    matches = [(start, end) for key, start, end in boxes if key == kind]
    if len(matches) != 1:
        if not required and not matches:
            return None
        _unsupported("the MP4 structural authority is ambiguous", predicate_code="t022")
    start, end = matches[0]
    return reader.at(start, end - start)


def _full_table(data, stride, limit):
    if data is None or len(data) < 8:
        _unsupported("the MP4 sample table is missing", predicate_code="t023")
    count = int.from_bytes(data[4:8], "big")
    if count > limit or len(data) != 8 + stride * count:
        _unsupported("the MP4 sample table is unbounded or malformed", predicate_code="t024")
    return [data[i:i + stride] for i in range(8, len(data), stride)]


def _mp4_flat_samples(reader, tables):
    stsz = _one_box(reader, tables, b"stsz")
    if len(stsz) < 12:
        _unsupported("the MP4 sample sizes are truncated", predicate_code="t025")
    size, count = struct.unpack(">II", stsz[4:12])
    if not 0 < count <= reader.budget.limits.video_samples or len(stsz) != (12 if size else 12 + count * 4):
        _unsupported("the MP4 sample sizes are unsupported", predicate_code="t026")
    sizes = [size] * count if size else [int.from_bytes(stsz[i:i + 4], "big") for i in range(12, len(stsz), 4)]
    durations = []
    for row in _full_table(_one_box(reader, tables, b"stts"), 8, count):
        n, delta = struct.unpack(">II", row)
        if not n or not delta or len(durations) + n > count:
            _unsupported("the MP4 decode timing is invalid", predicate_code="t027")
        durations.extend([delta] * n)
    if len(durations) != count:
        _unsupported("the MP4 decode timing count is invalid", predicate_code="t028")
    offsets = [0] * count
    ctts = _one_box(reader, tables, b"ctts", required=False)
    if ctts is not None:
        if ctts[0] not in (0, 1):
            _unsupported("the MP4 composition timing version is unsupported", predicate_code="t029")
        offsets = []
        for row in _full_table(ctts, 8, count):
            n = int.from_bytes(row[:4], "big")
            offset = int.from_bytes(row[4:], "big", signed=ctts[0] == 1)
            if not n or len(offsets) + n > count:
                _unsupported("the MP4 composition timing count is invalid", predicate_code="t030")
            offsets.extend([offset] * n)
        if len(offsets) != count:
            _unsupported("the MP4 composition timing count is invalid", predicate_code="t031")
    pts, dts = [], 0
    for duration, offset in zip(durations, offsets):
        pts.append(dts + offset)
        dts += duration
    return pts, durations, sizes, [None] * count


def _mp4_fragment_samples(reader, top, movie, track_id):
    extensions = [(s, e) for k, s, e in movie if k == b"mvex"]
    if len(extensions) != 1:
        _unsupported("the MP4 fragment defaults are absent", predicate_code="t032")
    defaults = []
    for key, start, end in _mp4_boxes(reader, *extensions[0]):
        if key == b"trex":
            data = reader.at(start, end - start)
            if len(data) != 24 or data[:4] != b"\x00" * 4:
                _unsupported("the MP4 fragment defaults are malformed", predicate_code="t033")
            if int.from_bytes(data[4:8], "big") == track_id:
                defaults.append(struct.unpack(">IIII", data[8:24]))
    if len(defaults) != 1 or defaults[0][0] != 1:
        _unsupported("the MP4 fragment sample description is ambiguous", predicate_code="t034")
    _, default_duration, default_size, _ = defaults[0]
    media_ranges = [(s, e) for k, s, e in top if k == b"mdat"]
    pts, durations, sizes, positions = [], [], [], []
    expected_dts = None
    for key, start, end in top:
        if key != b"moof":
            continue
        if reader.at(start - 4, 4) != b"moof":
            _unsupported("extended MP4 fragment headers need an explicit mapping", predicate_code="t035")
        moof_start = start - 8
        trafs = [(s, e) for k, s, e in _mp4_boxes(reader, start, end) if k == b"traf"]
        for traf_index, (a, b) in enumerate(trafs):
            children = list(_mp4_boxes(reader, a, b))
            tfhd = _one_box(reader, children, b"tfhd")
            if len(tfhd) < 8 or tfhd[0] != 0:
                _unsupported("the MP4 fragment track header is unsupported", predicate_code="t036")
            if int.from_bytes(tfhd[4:8], "big") != track_id:
                continue
            flags = int.from_bytes(tfhd[1:4], "big")
            if flags & ~0x03003B or flags & 0x010000:
                _unsupported("unknown or empty MP4 fragment mapping is unsupported", predicate_code="t037")
            cursor = 8

            def field(width):
                nonlocal cursor
                if cursor + width > len(tfhd):
                    _unsupported("the MP4 fragment track header is truncated", predicate_code="t038")
                value = int.from_bytes(tfhd[cursor:cursor + width], "big")
                cursor += width
                return value

            if flags & 1:
                base = field(8)
            elif flags & 0x020000 or traf_index == 0:
                base = moof_start
            else:
                _unsupported("implicit cross-track fragment offsets are unsupported", predicate_code="t039")
            if flags & 2 and field(4) != 1:
                _unsupported("the MP4 fragment changes sample description", predicate_code="t040")
            duration = field(4) if flags & 8 else default_duration
            size = field(4) if flags & 16 else default_size
            if flags & 32:
                field(4)
            if cursor != len(tfhd):
                _unsupported("the MP4 fragment track header has unknown fields", predicate_code="t041")
            tfdt = _one_box(reader, children, b"tfdt")
            if not tfdt or tfdt[0] not in (0, 1) or len(tfdt) != (12 if tfdt[0] else 8):
                _unsupported("the MP4 fragment decode origin is unavailable", predicate_code="t042")
            dts = int.from_bytes(tfdt[4:], "big")
            if expected_dts is not None and dts != expected_dts:
                _unsupported("discontinuous MP4 fragment timing is unsupported", predicate_code="t043")
            data_position = None
            runs = [(s, e) for k, s, e in children if k == b"trun"]
            if not runs:
                _unsupported("the MP4 fragment has no sample run", predicate_code="t044")
            for x, y in runs:
                data = reader.at(x, y - x)
                if len(data) < 8 or data[0] not in (0, 1):
                    _unsupported("the MP4 fragment sample run is unsupported", predicate_code="t045")
                run_flags = int.from_bytes(data[1:4], "big")
                count = int.from_bytes(data[4:8], "big")
                if run_flags & ~0xF05 or not count or len(pts) + count > reader.budget.limits.video_samples:
                    _unsupported("the MP4 fragment sample count or flags are unsupported", predicate_code="t046")
                p = 8

                def sample_field(signed=False):
                    nonlocal p
                    if p + 4 > len(data):
                        _unsupported("the MP4 fragment sample run is truncated", predicate_code="t047")
                    value = int.from_bytes(data[p:p + 4], "big", signed=signed)
                    p += 4
                    return value

                if run_flags & 1:
                    data_position = base + sample_field(signed=True)
                if run_flags & 4:
                    sample_field()
                if data_position is None:
                    _unsupported("the MP4 fragment data position is unavailable", predicate_code="t048")
                for _ in range(count):
                    reader.budget.check()
                    delta = sample_field() if run_flags & 0x100 else duration
                    length = sample_field() if run_flags & 0x200 else size
                    if run_flags & 0x400:
                        sample_field()
                    offset = sample_field(signed=data[0] == 1) if run_flags & 0x800 else 0
                    if not delta or not length or not any(a <= data_position and data_position + length <= b for a, b in media_ranges):
                        _unsupported("the MP4 fragment sample timing, size or position is unavailable", predicate_code="t049")
                    pts.append(dts + offset)
                    durations.append(delta)
                    sizes.append(length)
                    positions.append(data_position)
                    data_position += length
                    dts += delta
                if p != len(data):
                    _unsupported("the MP4 fragment sample run has unknown fields", predicate_code="t050")
            expected_dts = dts
    if not pts:
        _unsupported("the MP4 fragments have no selected samples", predicate_code="t051")
    return pts, durations, sizes, positions


def _mp4_structure(reader, stream_index, track_id=None, *, audio=False):
    top = list(_mp4_boxes(reader, 0, reader.size))
    fragmented = any(kind == b"moof" for kind, _, _ in top)
    moovs = [(s, e) for k, s, e in top if k == b"moov"]
    if len(moovs) != 1:
        _unsupported("the MP4 movie authority is absent", predicate_code="t052")
    movie = list(_mp4_boxes(reader, *moovs[0]))
    mvhd = _one_box(reader, movie, b"mvhd")
    if not mvhd or mvhd[0] not in (0, 1):
        _unsupported("the MP4 movie header version is unsupported", predicate_code="t053")
    version = mvhd[0]
    movie_scale = int.from_bytes(mvhd[20:24] if version == 1 else mvhd[12:16], "big")
    tracks = [(s, e) for k, s, e in movie if k == b"trak"]
    if track_id is not None:
        selected = []
        for start, end in tracks:
            children = list(_mp4_boxes(reader, start, end))
            header = _one_box(reader, children, b"tkhd")
            if not header or header[0] not in (0, 1):
                _unsupported("the MP4 track header version is unsupported", predicate_code="t054")
            offset = 20 if header[0] else 12
            if int.from_bytes(header[offset:offset + 4], "big") == track_id:
                selected.append((start, end))
        if len(selected) != 1:
            _unsupported("the MP4 selected track identity is ambiguous", predicate_code="t055")
        tracks, stream_index = selected, 0
    if stream_index >= len(tracks) or movie_scale <= 0:
        _unsupported("the MP4 selected track is absent", predicate_code="t056")
    # Bind to native track id when available, never an inferred first track.
    track = list(_mp4_boxes(reader, *tracks[stream_index]))
    mdia = [(s, e) for k, s, e in track if k == b"mdia"]
    if len(mdia) != 1:
        _unsupported("the MP4 media authority is absent", predicate_code="t057")
    media = list(_mp4_boxes(reader, *mdia[0]))
    mdhd = _one_box(reader, media, b"mdhd")
    if mdhd[0] not in (0, 1):
        _unsupported("the MP4 media header version is unsupported", predicate_code="t058")
    scale = int.from_bytes(mdhd[20:24] if mdhd[0] == 1 else mdhd[12:16], "big")
    minfs = [(s, e) for k, s, e in media if k == b"minf"]
    if len(minfs) != 1 or scale <= 0:
        _unsupported("the MP4 media timescale is invalid", predicate_code="t059")
    minf = list(_mp4_boxes(reader, *minfs[0]))
    dinfs = [(s, e) for k, s, e in minf if k == b"dinf"]
    if len(dinfs) != 1:
        _unsupported("the MP4 data reference is absent", predicate_code="t060")
    dref = _one_box(reader, list(_mp4_boxes(reader, *dinfs[0])), b"dref")
    # Only the ordinary single self-contained url entry; never external media.
    if len(dref) != 20 or dref[4:8] != b"\x00\x00\x00\x01" or dref[8:12] != b"\x00\x00\x00\x0c" or dref[12:16] != b"url " or dref[16:20] != b"\x00\x00\x00\x01":
        _unsupported("the MP4 data reference is not self contained", predicate_code="t061")
    stbls = [(s, e) for k, s, e in minf if k == b"stbl"]
    if len(stbls) != 1:
        _unsupported("the MP4 sample authority is absent", predicate_code="t062")
    tables = list(_mp4_boxes(reader, *stbls[0]))
    stsd = _one_box(reader, tables, b"stsd")
    if len(stsd) < 24 or stsd[:4] != b"\x00" * 4 or stsd[4:8] != b"\x00\x00\x00\x01":
        _unsupported("multiple or unknown MP4 sample descriptions are unsupported", predicate_code="t063")
    if int.from_bytes(stsd[8:12], "big") != len(stsd) - 8 or stsd[22:24] != b"\x00\x01":
        _unsupported("the MP4 sample description is not self contained", predicate_code="t064")
    stsc = _one_box(reader, tables, b"stsc")
    previous_chunk = 0
    for row in _full_table(stsc, 12, reader.budget.limits.video_samples):
        chunk, samples_per_chunk, description = struct.unpack(">III", row)
        if (not previous_chunk and chunk != 1) or chunk <= previous_chunk or not samples_per_chunk or description != 1:
            _unsupported("the MP4 chunk sample mapping is unsupported", predicate_code="t065")
        previous_chunk = chunk
    if fragmented:
        if track_id is None:
            header = _one_box(reader, track, b"tkhd")
            offset = 20 if header[0] else 12
            track_id = int.from_bytes(header[offset:offset + 4], "big")
        stsz = _one_box(reader, tables, b"stsz")
        if len(stsz) != 12 or stsz[4:] != b"\x00" * 8:
            _unsupported("mixed flat and fragmented MP4 samples are unsupported", predicate_code="t066")
        pts, durations, sizes, positions = _mp4_fragment_samples(reader, top, movie, track_id)
    else:
        pts, durations, sizes, positions = _mp4_flat_samples(reader, tables)
    edit_shift = Fraction(0)
    leading_edit = Fraction(0)
    edts = [(s, e) for k, s, e in track if k == b"edts"]
    if edts:
        if len(edts) != 1:
            _unsupported("the MP4 edit authority is ambiguous", predicate_code="t067")
        elst = _one_box(reader, list(_mp4_boxes(reader, *edts[0])), b"elst")
        if elst[0] not in (0, 1):
            _unsupported("the MP4 edit version is unsupported", predicate_code="t068")
        entries = _full_table(elst, 20 if elst[0] else 12, 2)
        edits = []
        for row in entries:
            length = 8 if elst[0] else 4
            segment = int.from_bytes(row[:length], "big")
            media_time = int.from_bytes(row[length:2 * length], "big", signed=True)
            if row[2 * length:] != b"\x00\x01\x00\x00":
                _unsupported("non-affine MP4 edit rate is unsupported", predicate_code="t069")
            edits.append((segment, media_time))
        delay = 0
        if len(edits) == 2 and edits[0][1] == -1:
            delay = edits.pop(0)[0]
        if len(edits) != 1 or (edits[0][1] < min(pts) if audio else edits[0][1] != min(pts)):
            _unsupported("the MP4 edit trims or rearranges presentation samples", predicate_code="t070")
        leading_edit = Fraction(edits[0][1] - min(pts), scale)
        expected_duration = Fraction(max(p + d for p, d in zip(pts, durations)) - edits[0][1], scale)
        if not (fragmented and edits[0][0] == 0) and abs(Fraction(edits[0][0], movie_scale) - expected_duration) > Fraction(1, movie_scale):
            _unsupported("the MP4 edit does not cover the complete track", predicate_code="t071")
        edit_shift = Fraction(delay, movie_scale) - Fraction(edits[0][1], scale)
    return {"kind": "mp4", "audioLeadingEdit": leading_edit, "samples": [
        (Fraction(p, scale) + edit_shift, Fraction(d, scale), size, position)
        for p, d, size, position in zip(pts, durations, sizes, positions)
    ]}


def _ebml_vint(reader, position, *, identifier=False):
    first = reader.at(position, 1)[0]
    mask, length = 128, 1
    while mask and not first & mask:
        mask >>= 1
        length += 1
    if not mask or length > (4 if identifier else 8):
        _unsupported("the EBML variable integer is malformed", predicate_code="t072")
    raw = reader.at(position, length)
    value = int.from_bytes(raw, "big")
    if not identifier:
        value &= (1 << (7 * length)) - 1
        if value == (1 << (7 * length)) - 1:
            value = None
    return value, length


def _ebml_elements(reader, start, end):
    count = 0
    while start < end:
        reader.budget.check()
        count += 1
        if count > 4 * reader.budget.limits.video_samples:
            _unsupported("the EBML element count is unbounded", predicate_code="t073")
        key, n = _ebml_vint(reader, start, identifier=True)
        size, m = _ebml_vint(reader, start + n)
        payload = start + n + m
        if size is None:
            if key != 0x18538067:
                _unsupported("an unknown-size EBML child is unsupported", predicate_code="t074")
            size = end - payload
        if payload + size > end:
            _unsupported("the EBML element is truncated", predicate_code="t075")
        yield key, payload, payload + size
        start = payload + size


def _matroska_structure(reader, stream_index, *, audio=False):
    roots = list(_ebml_elements(reader, 0, reader.size))
    segments = [(s, e) for k, s, e in roots if k == 0x18538067]
    if len(segments) != 1:
        _unsupported("the Matroska segment authority is absent", predicate_code="t076")
    segment = list(_ebml_elements(reader, *segments[0]))
    if any(k in {0x1043A770, 0x3CB923, 0x3EB923} for k, _, _ in segment):
        _unsupported("ordered or linked Matroska presentation is unsupported", predicate_code="t077")
    tracks = []
    scale = 1000000  # Matroska's specified default, not inferred frame timing.
    for key, start, end in segment:
        if key == 0x1549A966:
            for k, s, e in _ebml_elements(reader, start, end):
                if k == 0x2AD7B1:
                    scale = int.from_bytes(reader.at(s, e - s), "big")
                if k in {0x3CB923, 0x3EB923}:
                    _unsupported("linked Matroska segments are unsupported", predicate_code="t078")
        if key == 0x1654AE6B:
            for k, s, e in _ebml_elements(reader, start, end):
                if k == 0xAE:
                    fields = {}
                    for field, a, b in _ebml_elements(reader, s, e):
                        if field in {0x6D80, 0xE2}:
                            _unsupported("encoded or joined Matroska tracks are unsupported", predicate_code="t079")
                        if field in {0xD7, 0x83, 0x23E383, 0x56AA, 0x56BB, 0x537F}:
                            if field in fields:
                                _unsupported("the Matroska track facts are ambiguous", predicate_code="t080")
                            fields[field] = int.from_bytes(reader.at(a, b - a), "big")
                        if field == 0x23314F:
                            value = reader.at(a, b - a)
                            if len(value) not in (4, 8) or struct.unpack(">f" if len(value) == 4 else ">d", value)[0] != 1:
                                _unsupported("non-unit Matroska track timing is unsupported", predicate_code="t081")
                    tracks.append(fields)
    numbers = [track.get(0xD7) for track in tracks]
    if any(number is None or number <= 0 for number in numbers) or len(set(numbers)) != len(numbers):
        _unsupported("the Matroska track numbers are ambiguous", predicate_code="t082")
    if stream_index >= len(tracks) or scale <= 0:
        _unsupported("the Matroska selected track is absent", predicate_code="t083")
    track = tracks[stream_index]
    if track.get(0x83) != (2 if audio else 1) or any(track.get(k, 0) for k in (0x56AA, 0x56BB, 0x537F)):
        _unsupported("the Matroska selected track has unsupported timing", predicate_code="t084")
    samples = []
    for key, start, end in segment:
        if key != 0x1F43B675:
            continue
        elements = list(_ebml_elements(reader, start, end))
        timestamps = [(a, b) for k, a, b in elements if k == 0xE7]
        if len(timestamps) != 1:
            _unsupported("the Matroska cluster timestamp is absent", predicate_code="t085")
        timestamp = int.from_bytes(reader.at(timestamps[0][0], timestamps[0][1] - timestamps[0][0]), "big")
        for k, a, b in elements:
            duration = None
            if k == 0xA0:
                children = list(_ebml_elements(reader, a, b))
                if any(t in {0xA4, 0x75A1} for t, _, _ in children):
                    _unsupported("state-changing or additional Matroska block payloads are unsupported", predicate_code="t086")
                blocks = [(x, y) for t, x, y in children if t == 0xA1]
                if len(blocks) != 1:
                    _unsupported("the Matroska block group is ambiguous", predicate_code="t087")
                if sum(t == 0x9B for t, _, _ in children) > 1:
                    _unsupported("the Matroska block duration is ambiguous", predicate_code="t088")
                for t, x, y in children:
                    if t == 0x9B:
                        duration = Fraction(int.from_bytes(reader.at(x, y - x), "big") * scale, 1000000000)
                a, b = blocks[0]
            elif k != 0xA3:
                continue
            number, n = _ebml_vint(reader, a)
            if number != track.get(0xD7):
                continue
            header = reader.at(a + n, 3)
            if header[2] & 6:
                _unsupported("laced Matroska multi-access-unit blocks are unsupported", predicate_code="t089")
            if duration is None and track.get(0x23E383):
                duration = Fraction(track[0x23E383], 1000000000)
            samples.append((Fraction((timestamp + int.from_bytes(header[:2], "big", signed=True)) * scale, 1000000000), duration, b - a - n - 3))
            if len(samples) > reader.budget.limits.video_samples:
                _unsupported("the Matroska sample count is unbounded", predicate_code="t090")
    return {"kind": "matroska", "samples": samples}


def _container_structure(reader, stream_index, track_id=None, *, audio=False):
    signature = reader.at(0, min(12, reader.size))
    if signature.startswith(b"\x1a\x45\xdf\xa3"):
        return _matroska_structure(reader, stream_index, audio=audio)
    if len(signature) >= 8 and signature[4:8] in {b"ftyp", b"moov", b"wide", b"free"}:
        return _mp4_structure(reader, stream_index, track_id, audio=audio)
    _unsupported("the container has no supported structural timeline proof", predicate_code="t091")


def _nal_configuration(codec, extra):
    """Normalize only AVC/HEVC length framing for the installed AU parser."""
    if not extra or extra[0] != 1:
        return None, extra
    sets = []
    if codec == "h264":
        if len(extra) < 7:
            _unsupported("the AVC configuration is truncated", predicate_code="t092")
        length_size, pos = (extra[4] & 3) + 1, 6
        counts = [extra[5] & 31]
        for group in range(2):
            if group:
                if pos >= len(extra):
                    _unsupported("the AVC parameter sets are truncated", predicate_code="t093")
                counts.append(extra[pos])
                pos += 1
            for _ in range(counts[group]):
                if pos + 2 > len(extra):
                    _unsupported("the AVC parameter set length is truncated", predicate_code="t094")
                size = int.from_bytes(extra[pos:pos + 2], "big")
                pos += 2
                if not size or pos + size > len(extra):
                    _unsupported("the AVC parameter set is truncated", predicate_code="t095")
                sets.append(b"\x00\x00\x00\x01" + extra[pos:pos + size])
                pos += size
    else:
        if len(extra) < 23:
            _unsupported("the HEVC configuration is truncated", predicate_code="t096")
        length_size, pos = (extra[21] & 3) + 1, 23
        for _ in range(extra[22]):
            if pos + 3 > len(extra):
                _unsupported("the HEVC parameter sets are truncated", predicate_code="t097")
            count = int.from_bytes(extra[pos + 1:pos + 3], "big")
            pos += 3
            for _ in range(count):
                size = int.from_bytes(extra[pos:pos + 2], "big")
                pos += 2
                if not size or pos + size > len(extra):
                    _unsupported("the HEVC parameter set is truncated", predicate_code="t098")
                sets.append(b"\x00\x00\x00\x01" + extra[pos:pos + size])
                pos += size
    return length_size, b"".join(sets)


def _annexb_payload(payload, length_size, budget=None):
    if length_size is None:
        return payload
    chunks, pos = [], 0
    while pos < len(payload):
        if budget is not None:
            budget.check()
        if pos + length_size > len(payload):
            _unsupported("the sample NAL length is truncated", predicate_code="t099")
        size = int.from_bytes(payload[pos:pos + length_size], "big")
        pos += length_size
        if not size or pos + size > len(payload):
            _unsupported("the sample NAL payload is truncated", predicate_code="t100")
        chunks.append(b"\x00\x00\x00\x01" + payload[pos:pos + size])
        pos += size
    return b"".join(chunks)


# ----------------------------------------------------------------------
# The frozen digest owners
# ----------------------------------------------------------------------


def canonical_bytes(value: Any) -> bytes:
    """Return the canonical UTF-8 JSON bytes ``C(x)``."""

    return json.dumps(
        value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def mapping_hash(label: str, value: Any) -> str:
    """Return ``H(label,x)`` of the frozen mapping domain.

    The label is the exact ASCII literal of the adjudication, the domain
    separator is the frozen prefix and the NUL is ONE byte.
    """

    if not isinstance(label, str) or not label:
        raise TimelineProvenanceError(
            "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the mapping label is invalid"
        )
    digest = hashlib.sha256()
    digest.update(MAPPING_DOMAIN.encode("utf-8"))
    digest.update(label.encode("utf-8"))
    digest.update(b"\x00")
    digest.update(canonical_bytes(value))
    return digest.hexdigest()


def rational_object(value: Fraction) -> Dict[str, str]:
    """Return the canonical reduced rational object of an exact time."""

    if value.denominator < 0:
        value = -value
    if value == 0:
        return {"numerator": "0", "denominator": "1"}
    return {"numerator": str(value.numerator), "denominator": str(value.denominator)}


def page_identity_hash(
    *, source_identity: str, bvid: str, playback_unit: str, part: str
) -> str:
    """Return the ``page/v1`` digest of the selected page."""

    return mapping_hash(
        "page/v1",
        {
            "sourceIdentity": source_identity,
            "bvid": bvid,
            "playbackUnit": playback_unit,
            "part": part,
        },
    )


def selected_representation_hash(
    *,
    page_identity_sha256: str,
    video_representation_id: str,
    audio_representation_id: Optional[str],
    video_codec: str,
    audio_codec: Optional[str],
    width: int,
    height: int,
) -> str:
    """Return the ``representation/v1`` digest of the selected representation."""

    return mapping_hash(
        "representation/v1",
        {
            "pageIdentitySha256": page_identity_sha256,
            "videoRepresentationId": video_representation_id,
            "audioRepresentationId": audio_representation_id,
            "videoCodec": video_codec,
            "audioCodec": audio_codec,
            "width": int(width),
            "height": int(height),
        },
    )


def input_track_hash(
    *,
    codec: str,
    codec_extradata_sha256: str,
    time_base: Dict[str, str],
    stream_index: int,
    sample_payload_sequence_sha256: str,
) -> str:
    """Return the ``track/v1`` digest of the observed input track."""

    return mapping_hash(
        "track/v1",
        {
            "codec": codec,
            "codecExtradataSha256": codec_extradata_sha256,
            "timeBase": time_base,
            "streamIndex": int(stream_index),
            "samplePayloadSequenceSha256": sample_payload_sequence_sha256,
        },
    )


def remux_identity_hash(
    *, transform_class: str, executable_sha256: str, configuration: Dict[str, Any]
) -> str:
    """Return the ``remux/v1`` digest of the remux configuration.

    The identity transform uses the observer executable identity and an
    EXPLICIT no-remux configuration; a zero placeholder is never used.
    """

    return mapping_hash(
        "remux/v1",
        {
            "transformClass": transform_class,
            "executableSha256": executable_sha256,
            "configurationSha256": mapping_hash("configuration/v1", configuration),
        },
    )


@dataclass(frozen=True)
class AcquisitionObservations:
    """The facts ONE acquisition really observed.

    Every field is an OBSERVATION of the selected download, the selected
    metadata and the produced output.  A missing observation is never
    replaced by a zero identifier, a repeated digest or a default.
    """

    acquisition_record_id: str
    source_identity: str
    bvid: str
    playback_unit: str
    part: str
    video_representation_id: str
    audio_representation_id: Optional[str]
    video_codec: str
    audio_codec: Optional[str]
    width: int
    height: int
    output_video_sha256: str
    dependency_generation: str
    consent_revision: int
    probe_identity_sha256: str
    remux_executable_sha256: str
    remux_configuration: Dict[str, Any]
    stream_index: int = 0
    audio_output_sha256: Optional[str] = None
    audio_output_origin: Optional[Fraction] = None
    codec_extradata_sha256: str = ""
    input_observation: Optional[MappingObservation] = None
    observed_transform_class: Optional[str] = None
    input_audio_observation: Optional[AudioMappingObservation] = None

    def missing(self) -> List[str]:
        """Return the names of the observations that were NOT made."""

        missing: List[str] = []
        for name in (
            "acquisition_record_id",
            "source_identity",
            "bvid",
            "playback_unit",
            "part",
            "video_representation_id",
            "video_codec",
            "output_video_sha256",
            "dependency_generation",
            "probe_identity_sha256",
            "remux_executable_sha256",
        ):
            value = getattr(self, name)
            if not isinstance(value, str) or not value.strip():
                missing.append(name)
        if not isinstance(self.width, int) or self.width <= 0:
            missing.append("width")
        if not isinstance(self.height, int) or self.height <= 0:
            missing.append("height")
        if not isinstance(self.consent_revision, int) or self.consent_revision < 0:
            missing.append("consent_revision")
        if not isinstance(self.remux_configuration, dict) or not self.remux_configuration:
            missing.append("remux_configuration")
        if not isinstance(self.input_observation, MappingObservation):
            missing.append("input_observation")
        if not isinstance(self.observed_transform_class, str) or self.observed_transform_class not in {"identity", "affine_remux"}:
            missing.append("observed_transform_class")
        return missing

    def page_identity_sha256(self) -> str:
        return page_identity_hash(
            source_identity=self.source_identity,
            bvid=self.bvid,
            playback_unit=self.playback_unit,
            part=self.part,
        )

    def selected_representation_sha256(self) -> str:
        return selected_representation_hash(
            page_identity_sha256=self.page_identity_sha256(),
            video_representation_id=self.video_representation_id,
            audio_representation_id=self.audio_representation_id,
            video_codec=self.video_codec,
            audio_codec=self.audio_codec,
            width=self.width,
            height=self.height,
        )


def probe_identity() -> str:
    """Return the ``observer/v1`` digest of the sealed observer of THIS host.

    The digest covers the observer source, the interpreter environment and
    the sealed decoder library set, so a replaced library changes it.
    """

    from ..display_representation.capability import decoder_identity

    identity = decoder_identity()
    libraries = {
        "decoder": identity["libraryContent"]["contentSha256"],
        "transform": identity["transformContent"]["contentSha256"],
    }
    return observer_identity(
        source_closure_sha256=implementation_identity(),
        interpreter_environment_sha256=mapping_hash(
            "environment/v1",
            {
                "pythonVersion": identity["pythonVersion"],
                "versions": identity["versions"],
            },
        ),
        decoder_library_set_sha256=mapping_hash("libraries/v1", libraries),
    )


def implementation_identity() -> str:
    """Return the content identity of this mapping producer."""
    try:
        payload = Path(__file__).read_bytes()
    except OSError:  # pragma: no cover - defensive
        payload = b"navia-timeline-provenance"
    return hashlib.sha256(payload).hexdigest()


def observer_identity(
    *, source_closure_sha256: str, interpreter_environment_sha256: str, decoder_library_set_sha256: str
) -> str:
    """Return the ``observer/v1`` digest of the sealed observer."""

    return mapping_hash(
        "observer/v1",
        {
            "sourceClosureSha256": source_closure_sha256,
            "interpreterEnvironmentSha256": interpreter_environment_sha256,
            "decoderLibrarySetSha256": decoder_library_set_sha256,
        },
    )


# ----------------------------------------------------------------------
# The observation
# ----------------------------------------------------------------------


def _fraction(value: Any, label: str) -> Fraction:
    if value is None:
        raise TimelineProvenanceError(
            "DISPLAY_TIME_MAPPING_UNSUPPORTED", f"the container has no {label}"
        )
    if isinstance(value, Fraction):
        return value
    try:
        return Fraction(value)
    except (TypeError, ValueError) as error:
        raise TimelineProvenanceError(
            "DISPLAY_TIME_MAPPING_UNSUPPORTED", f"the container has an unusable {label}"
        ) from error


def _read_stream_sequence(
    path: Path,
    *,
    stream_index: int,
    limits: ObserverLimits,
    deadline: float,
    budget=None,
    require_single_av: bool = False,
) -> Dict[str, Any]:
    """Read the bounded presentation and payload sequence of one stream.

    The times are returned in SECONDS: the stream ticks are multiplied by
    the stream time base and the container duration is converted from the
    FFmpeg microsecond time base.
    """

    import av

    budget = budget or _ObservationBudget(limits, deadline)
    presentation: List[Dict[str, Any]] = []
    payloads: List[Dict[str, Any]] = []
    try:
        reader = _ObservedReader(path, budget)
    except OSError as error:
        raise TimelineProvenanceError("DISPLAY_SOURCE_UNAVAILABLE", "the bounded source cannot be opened", predicate_code="t101") from error
    try:
        container = av.open(reader, options={"enable_drefs": "0", "protocol_whitelist": "file"})
        budget.check()
        streams = list(container.streams.video)
        if require_single_av:
            # The STRICT single-container eligibility: the real stream
            # counts are proved INSIDE the already open container, BEFORE
            # any stream is selected or iterated.  No extra read, no new
            # probe and no separate budget: the same reader and the same
            # budget own it.
            audio_streams = list(container.streams.audio)
            if len(streams) != 1 or len(audio_streams) != 1:
                _unsupported(
                    "the single container does not carry exactly one video and one audio stream",

                    predicate_code="t102",                )
        if not streams or stream_index < 0 or stream_index >= len(streams):
            _unsupported("the mapped video stream is absent", predicate_code="t103")
        stream = streams[stream_index]
        # Structural reads use the same descriptor and restore the demuxer's
        # exact underlying byte position before it continues reading.
        position = reader.tell()
        structure = _container_structure(reader, stream.index, stream.id)
        reader.seek(position)
        time_base = Fraction(stream.time_base.numerator, stream.time_base.denominator)
        if time_base <= 0:
            _unsupported("the video stream has an unusable time base", predicate_code="t104")
        if stream.start_time is None:
            _unsupported("the video stream has no observed origin", predicate_code="t105")
        origin = Fraction(int(stream.start_time)) * time_base
        ordinal = 0
        audio_first_movie_time = None
        audio_time_base = None
        audio_origin = None
        audio_index = None
        audio_streams = list(container.streams.audio)
        if audio_streams:
            audio_stream = audio_streams[0]
            audio_index = audio_stream.index
            if audio_stream.time_base is not None:
                audio_time_base = Fraction(audio_stream.time_base)
            if audio_stream.start_time is not None and audio_time_base is not None:
                audio_origin = Fraction(audio_stream.start_time) * audio_time_base
        codec_context = stream.codec_context
        codec = str(codec_context.name or "")
        extradata = bytes(codec_context.extradata or b"")
        if len(extradata) > limits.input_bytes:
            _unsupported("the codec configuration exceeds the source bound", predicate_code="t106")
        parser = None
        length_size = None
        parser_expected, parser_actual = [], []
        if codec in {"h264", "hevc"}:
            length_size, parameter_sets = _nal_configuration(codec, extradata)
            parser = av.CodecContext.create(codec, "r")
            parser.extradata = parameter_sets
        elif codec != "ffv1" or structure["kind"] != "matroska":
            _unsupported("the codec has no sealed single-access-unit proof", predicate_code="t107")
        actual_samples = []
        metadata_size = 4
        for packet in container.demux():
            budget.check()  # including every audio, data, other-video and flush branch
            stream_index_of_packet = getattr(packet, "stream", None)
            packet_stream_index = (
                getattr(stream_index_of_packet, "index", None)
                if stream_index_of_packet is not None
                else None
            )
            if packet_stream_index != stream.index:
                # The audio is observed in the SAME pass: a second demux of
                # the same container would find nothing left.
                if packet_stream_index == audio_index and audio_first_movie_time is None and packet.pts is not None:
                    if audio_time_base is None:
                        _unsupported("the selected audio time base is unavailable", predicate_code="t108")
                    audio_first_movie_time = (
                        Fraction(int(packet.pts)) * audio_time_base - origin
                    )
                continue
            if packet.pts is None and not packet.size:
                # The demuxer flush packet carries no sample: it is not part
                # of the presentation sequence.
                continue
            if packet.pts is None:
                raise TimelineProvenanceError(
                    "DISPLAY_TIME_MAPPING_UNSUPPORTED", "a sample has no presentation timestamp",

                    predicate_code="t109",                )
            if packet.duration is None or packet.duration <= 0:
                raise TimelineProvenanceError(
                    "DISPLAY_TIME_MAPPING_UNSUPPORTED", "a sample has no duration",

                    predicate_code="t110",                )
            if len(presentation) >= limits.video_samples:
                raise TimelineProvenanceError(
                    "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the mapping observation saw too many samples",

                    predicate_code="t111",                )
            if not 0 < int(packet.size or 0) <= limits.input_bytes:
                _unsupported("the encoded sample exceeds the source bound", predicate_code="t112")
            pts = Fraction(int(packet.pts)) * time_base
            duration = Fraction(int(packet.duration)) * time_base
            record = {
                    "ordinal": ordinal,
                    "movieTime": rational_object(pts - origin),
                    "duration": rational_object(duration),
                }
            raw = bytes(packet)
            payload = {
                    "ordinal": ordinal,
                    "byteLength": int(packet.size or 0),
                    "sha256": hashlib.sha256(raw).hexdigest(),
                }
            metadata_size += len(canonical_bytes(record)) + len(canonical_bytes(payload)) + (2 if ordinal else 0)
            if metadata_size > limits.metadata_bytes:
                _unsupported("the mapping metadata exceeded its limit", predicate_code="t113")
            budget.check()
            presentation.append(record)
            payloads.append(payload)
            actual_samples.append((pts, duration, len(raw), packet.pos))
            if parser is not None:
                normalized = _annexb_payload(raw, length_size, budget)
                parser_expected.append((len(normalized), hashlib.sha256(normalized).hexdigest()))
                for access_unit in parser.parse(normalized):
                    data = bytes(access_unit)
                    parser_actual.append((len(data), hashlib.sha256(data).hexdigest()))
                budget.check()
            ordinal += 1
        budget.check()
        if not presentation:
            raise TimelineProvenanceError(
                "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the video stream carries no sample",

                predicate_code="t114",            )
        if parser is not None:
            for access_unit in parser.parse(None):
                data = bytes(access_unit)
                parser_actual.append((len(data), hashlib.sha256(data).hexdigest()))
                budget.check()
            if parser_actual != parser_expected:
                _unsupported("container packets do not map one-to-one to encoded access units", predicate_code="t115")
        structural_samples = structure["samples"]
        if len(structural_samples) != len(actual_samples):
            _unsupported("the structural and demuxed sample counts disagree", predicate_code="t116")
        for structural, (pts, duration, size, position) in zip(structural_samples, actual_samples):
            budget.check()
            expected_pts, expected_duration, expected_size = structural[:3]
            if expected_pts != pts or expected_duration is None or expected_duration != duration or expected_size != size:
                _unsupported("the structural and demuxed sample timing or size disagree", predicate_code="t117")
            if len(structural) == 4 and structural[3] is not None and structural[3] != position:
                _unsupported("the structural and demuxed fragment data positions disagree", predicate_code="t118")
        if container.duration is None:
            _unsupported("the container has no observed movie duration", predicate_code="t119")
        # The container duration is expressed in MICROSECONDS.
        movie_duration = Fraction(int(container.duration), _AV_TIME_BASE)
        if movie_duration <= 0:
            raise TimelineProvenanceError(
                "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the container has no movie duration",

                predicate_code="t120",            )
        metadata = {"presentation": presentation, "payloads": payloads}
        budget.encode(metadata)
        return {
            "timeBase": time_base,
            "origin": origin,
            "movieDuration": movie_duration,
            "presentation": presentation,
            "payloads": payloads,
            "audioStreamIndex": audio_index,
            "audioTimeBase": audio_time_base,
            "audioOrigin": audio_origin,
            "audioFirstMovieTime": audio_first_movie_time,
            "codec": codec,
            "codecExtradataSha256": hashlib.sha256(extradata).hexdigest(),
            "width": int(getattr(codec_context, "width", 0) or 0),
            "height": int(getattr(codec_context, "height", 0) or 0),
        }
    except TimelineProvenanceError:
        raise
    except Exception as error:
        raise TimelineProvenanceError(
            "DISPLAY_TIME_MAPPING_UNSUPPORTED", "the bounded container observation failed",

            predicate_code="t121",        ) from error
    finally:
        try:
            if "container" in locals():
                container.close()
        finally:
            reader.close()


def observe_container(
    path: Path,
    *,
    stream_index: int = 0,
    limits: ObserverLimits = OBSERVER_LIMITS,
    audio_output_sha256: Optional[str] = None,
    audio_output_origin: Optional[Fraction] = None,
    require_single_av: bool = False,
    _return_serialized: bool = False,
    _on_serialize=None,
    _budget=None,
) -> MappingObservation:
    """Observe the timeline of a self contained container (identity mode)."""

    path = Path(path)
    if not path.is_file() or path.is_symlink():
        raise TimelineProvenanceError(
            "DISPLAY_SOURCE_UNAVAILABLE", "the observed input is not a regular file",

            predicate_code="t122",        )
    deadline = time.monotonic() + (limits.wall_clock_milliseconds / 1000.0)
    budget = _budget or _ObservationBudget(limits, deadline)
    deadline = budget.deadline
    observed = _read_stream_sequence(
        path, stream_index=stream_index, limits=limits, deadline=deadline, budget=budget,
        require_single_av=require_single_av,
    )
    presentation_hash = budget.digest("presentation/v1", observed["presentation"])
    payload_hash = budget.digest("payload/v1", observed["payloads"])
    observation = MappingObservation(
        transform_class="identity",
        stream_index=stream_index,
        input_time_base=observed["timeBase"],
        output_time_base=observed["timeBase"],
        input_origin=observed["origin"],
        output_origin=observed["origin"],
        section_offset=Fraction(0),
        movie_duration=observed["movieDuration"],
        packet_count=len(observed["presentation"]),
        input_presentation_sequence_sha256=presentation_hash,
        output_presentation_sequence_sha256=presentation_hash,
        sample_payload_sequence_sha256=payload_hash,
        audio_stream_index=observed["audioStreamIndex"],
        audio_time_base=observed["audioTimeBase"],
        audio_origin=observed["audioOrigin"],
        audio_output_origin=audio_output_origin,
        audio_output_sha256=audio_output_sha256,
        codec=observed["codec"],
        codec_extradata_sha256=observed["codecExtradataSha256"],
        width=observed["width"],
        height=observed["height"],
        extra={"payloads": observed["payloads"], "presentation": observed["presentation"],
               "audioFirstMovieTime": rational_object(observed["audioFirstMovieTime"]) if observed["audioFirstMovieTime"] is not None else None},
    )
    if _on_serialize is not None:
        _on_serialize()
    document = serialize_mapping_observation(observation, _budget=budget)
    budget.check()
    return (observation, document) if _return_serialized else observation


def compare_affine_remux(
    input_path: Path,
    output_path: Path,
    *,
    stream_index: int = 0,
    limits: ObserverLimits = OBSERVER_LIMITS,
    audio_output_sha256: Optional[str] = None,
    audio_output_origin: Optional[Fraction] = None,
) -> MappingObservation:
    """Prove that a remux preserved the samples and the movie timeline.

    The proof is structural and complete: the payload sequence must be
    identical sample by sample, the sample count must be equal, the
    MOVIE TIMES must be equal (the observed edit origins are part of the
    comparison, not only the raw presentation timestamps), the durations
    must be equal and the movie duration must be equal.
    """

    deadline = time.monotonic() + (limits.wall_clock_milliseconds / 1000.0)
    budget = _ObservationBudget(limits, deadline)
    source = observe_container(input_path, stream_index=stream_index, limits=limits, _budget=budget)
    target = observe_container(output_path, stream_index=stream_index, limits=limits, _budget=budget)
    return compare_observations(source, target, audio_output_sha256=audio_output_sha256,
                                audio_output_origin=audio_output_origin, _budget=budget)


_OBSERVATION_RATIONALS = ("inputTimeBase", "outputTimeBase", "inputOrigin", "outputOrigin", "sectionOffset", "movieDuration")
_OBSERVATION_HASHES = ("inputPresentationSequenceSha256", "outputPresentationSequenceSha256", "samplePayloadSequenceSha256", "codecExtradataSha256")
_OBSERVATION_KEYS = {"schemaVersion", "transformClass", "streamIndex", "packetCount", "codec", "width", "height",
                     "audioStreamIndex", "audioTimeBase", "audioOrigin", "audioOutputOrigin", "audioOutputSha256",
                     "audioFirstMovieTime", "presentation", "payloads", *_OBSERVATION_RATIONALS, *_OBSERVATION_HASHES}
_RATIONAL_NUMERATOR_PATTERN = re.compile(r"(?:0|-?[1-9][0-9]*)")
_RATIONAL_DENOMINATOR_PATTERN = re.compile(r"[1-9][0-9]*")
_OBSERVATION_SHA_PATTERN = re.compile(r"[0-9a-f]{64}")


def _strict_rational(value):
    if not isinstance(value, dict) or set(value) != {"numerator", "denominator"}:
        _unsupported("an observation rational has an unexpected shape", predicate_code="t123")
    numerator, denominator = value["numerator"], value["denominator"]
    if not isinstance(numerator, str) or not isinstance(denominator, str) or len(numerator) > 32 or len(denominator) > 32:
        _unsupported("an observation rational is unbounded", predicate_code="t124")
    if not _RATIONAL_NUMERATOR_PATTERN.fullmatch(numerator) or not _RATIONAL_DENOMINATOR_PATTERN.fullmatch(denominator):
        _unsupported("an observation rational is not canonical", predicate_code="t125")
    num, den = int(numerator), int(denominator)
    result = Fraction(num, den)
    # Canonical spelling was checked above; the normalized pair proves reduction.
    if type(value) is dict and type(numerator) is str and type(denominator) is str:
        not_reduced = result.numerator != num or result.denominator != den
    else:
        not_reduced = rational_object(result) != value
    if not_reduced:
        _unsupported("an observation rational is not reduced", predicate_code="t126")
    return result


def _strict_integer(value, minimum=0, maximum=9007199254740991):
    if type(value) is not int or not minimum <= value <= maximum:
        _unsupported("an observation integer is invalid", predicate_code="t127")
    return value


def _strict_sha(value):
    if not isinstance(value, str) or _OBSERVATION_SHA_PATTERN.fullmatch(value) is None:
        _unsupported("an observation digest is invalid", predicate_code="t128")
    return value


def serialize_mapping_observation(observation, *, _budget=None):
    """Ephemeral internal metadata only; callers retain the final receipt, not this document."""
    if not isinstance(observation, MappingObservation):
        _unsupported("the mapping observation has no typed owner", predicate_code="t129")
    budget = _budget or _ObservationBudget(OBSERVER_LIMITS, time.monotonic() + OBSERVER_LIMITS.wall_clock_milliseconds / 1000)
    if not isinstance(observation.extra, dict) or set(observation.extra) - {"presentation", "payloads", "audioFirstMovieTime"}:
        _unsupported("the mapping observation has unrecognized metadata", predicate_code="t130")
    for value in (observation.input_time_base, observation.output_time_base, observation.input_origin,
                  observation.output_origin, observation.section_offset, observation.movie_duration):
        if not isinstance(value, Fraction):
            _unsupported("the typed mapping observation has an inexact time", predicate_code="t131")
    optional_rational = lambda value: rational_object(value) if isinstance(value, Fraction) else value
    document = {
        "schemaVersion": "navia-mapping-observation/internal-v1",
        "transformClass": observation.transform_class, "streamIndex": observation.stream_index,
        "packetCount": observation.packet_count, "codec": observation.codec,
        "width": observation.width, "height": observation.height,
        "inputTimeBase": rational_object(observation.input_time_base),
        "outputTimeBase": rational_object(observation.output_time_base),
        "inputOrigin": rational_object(observation.input_origin), "outputOrigin": rational_object(observation.output_origin),
        "sectionOffset": rational_object(observation.section_offset), "movieDuration": rational_object(observation.movie_duration),
        "inputPresentationSequenceSha256": observation.input_presentation_sequence_sha256,
        "outputPresentationSequenceSha256": observation.output_presentation_sequence_sha256,
        "samplePayloadSequenceSha256": observation.sample_payload_sequence_sha256,
        "codecExtradataSha256": observation.codec_extradata_sha256,
        "audioStreamIndex": observation.audio_stream_index, "audioTimeBase": optional_rational(observation.audio_time_base),
        "audioOrigin": optional_rational(observation.audio_origin), "audioOutputOrigin": optional_rational(observation.audio_output_origin),
        "audioOutputSha256": observation.audio_output_sha256,
        "audioFirstMovieTime": observation.extra.get("audioFirstMovieTime"),
        "presentation": observation.extra.get("presentation"), "payloads": observation.extra.get("payloads"),
    }
    deserialize_mapping_observation(document, _budget=budget)
    budget.check()
    return document


def deserialize_mapping_observation(document, *, _budget=None):
    """Validate compact facts received from the controlled pre-mux observer.

    This is not authentication of caller-written metadata. The acquisition
    wrapper must bind its actual observer result to the selected download.
    """
    budget = _budget or _ObservationBudget(OBSERVER_LIMITS, time.monotonic() + OBSERVER_LIMITS.wall_clock_milliseconds / 1000)
    if isinstance(document, (bytes, str)):
        if len(document) > budget.limits.metadata_bytes:
            _unsupported("the observation transport exceeded its limit", predicate_code="t132")
        budget.check()

        def unique_object(pairs):
            result = {}
            for key, value in pairs:
                if key in result:
                    _unsupported("the observation transport contains duplicate keys", predicate_code="t133")
                result[key] = value
            return result

        def integer_token(token):
            if token == "-0" or len(token) > 17:
                _unsupported("the observation transport integer is invalid", predicate_code="t134")
            return _strict_integer(int(token), -9007199254740991)

        def invalid_number(token):
            _unsupported("the observation transport has a non-integer number", predicate_code="t135")

        try:
            text = document.decode("utf-8", errors="strict") if isinstance(document, bytes) else document
            if len(text.encode("utf-8", errors="strict")) > budget.limits.metadata_bytes:
                _unsupported("the observation transport exceeded its limit", predicate_code="t136")
            document = json.loads(text, object_pairs_hook=unique_object, parse_int=integer_token,
                                  parse_float=invalid_number, parse_constant=invalid_number)
        except (UnicodeError, ValueError, RecursionError) as error:
            raise TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the observation transport is not strict JSON", predicate_code="t137") from error
        budget.check()
    if not isinstance(document, dict) or set(document) != _OBSERVATION_KEYS or document["schemaVersion"] != "navia-mapping-observation/internal-v1":
        _unsupported("the internal observation has an unexpected shape", predicate_code="t138")
    budget.encode(document)
    if document["transformClass"] not in {"identity", "affine_remux"} or document["codec"] not in {"h264", "hevc", "ffv1"}:
        _unsupported("the internal observation has an unsupported transform or codec", predicate_code="t139")
    count = _strict_integer(document["packetCount"], 1, budget.limits.video_samples)
    for key in ("streamIndex", "width", "height"):
        _strict_integer(document[key], 0 if key == "streamIndex" else 1)
    fractions = {key: _strict_rational(document[key]) for key in _OBSERVATION_RATIONALS}
    if any(fractions[key] <= 0 for key in ("inputTimeBase", "outputTimeBase", "movieDuration")) or fractions["sectionOffset"] != 0:
        _unsupported("the internal observation has unsupported timing", predicate_code="t140")
    for key in _OBSERVATION_HASHES:
        _strict_sha(document[key])
    presentation, payloads = document["presentation"], document["payloads"]
    if not isinstance(presentation, list) or not isinstance(payloads, list) or len(presentation) != count or len(payloads) != count:
        _unsupported("the internal observation has an inconsistent sample count", predicate_code="t141")
    for ordinal, (sample, payload) in enumerate(zip(presentation, payloads)):
        budget.check()
        if not isinstance(sample, dict) or set(sample) != {"ordinal", "movieTime", "duration"} or not isinstance(payload, dict) or set(payload) != {"ordinal", "byteLength", "sha256"}:
            _unsupported("an observation sample has an unexpected shape", predicate_code="t142")
        if _strict_integer(sample["ordinal"]) != ordinal or _strict_integer(payload["ordinal"]) != ordinal:
            _unsupported("the internal observation sample order is invalid", predicate_code="t143")
        _strict_rational(sample["movieTime"])
        if _strict_rational(sample["duration"]) <= 0:
            _unsupported("the internal observation sample duration is unavailable", predicate_code="t144")
        _strict_integer(payload["byteLength"], 1, budget.limits.input_bytes)
        _strict_sha(payload["sha256"])
    # The complete local document is already size/structure bounded above;
    # these same components have just passed every strict semantic check.
    budget.check()
    digest = mapping_hash("presentation/v1", presentation)
    payload_digest = mapping_hash("payload/v1", payloads)
    budget.check()
    if digest != document["inputPresentationSequenceSha256"] or digest != document["outputPresentationSequenceSha256"] or payload_digest != document["samplePayloadSequenceSha256"]:
        _unsupported("the internal observation digest does not match its sample facts", predicate_code="t145")
    audio = {}
    for key in ("audioTimeBase", "audioOrigin", "audioOutputOrigin", "audioFirstMovieTime"):
        audio[key] = _strict_rational(document[key]) if document[key] is not None else None
    if document["audioOutputSha256"] is not None:
        _strict_sha(document["audioOutputSha256"])
    if (audio["audioOutputOrigin"] is None) != (document["audioOutputSha256"] is None):
        _unsupported("the WAV digest and origin must be supplied together", predicate_code="t146")
    if document["audioStreamIndex"] is None:
        if any(value is not None for value in audio.values()) or document["audioOutputSha256"] is not None:
            _unsupported("an absent audio track cannot carry audio facts", predicate_code="t147")
    else:
        _strict_integer(document["audioStreamIndex"])
        if audio["audioTimeBase"] is not None and audio["audioTimeBase"] <= 0:
            _unsupported("the observed audio time base is invalid", predicate_code="t148")
    result = MappingObservation(
        transform_class=document["transformClass"], stream_index=document["streamIndex"],
        input_time_base=fractions["inputTimeBase"], output_time_base=fractions["outputTimeBase"],
        input_origin=fractions["inputOrigin"], output_origin=fractions["outputOrigin"],
        section_offset=fractions["sectionOffset"], movie_duration=fractions["movieDuration"], packet_count=count,
        input_presentation_sequence_sha256=document["inputPresentationSequenceSha256"], output_presentation_sequence_sha256=document["outputPresentationSequenceSha256"],
        sample_payload_sequence_sha256=document["samplePayloadSequenceSha256"],
        audio_stream_index=document["audioStreamIndex"], audio_time_base=audio["audioTimeBase"], audio_origin=audio["audioOrigin"],
        audio_output_origin=audio["audioOutputOrigin"], audio_output_sha256=document["audioOutputSha256"],
        codec=document["codec"], codec_extradata_sha256=document["codecExtradataSha256"], width=document["width"], height=document["height"],
        extra={"presentation": presentation, "payloads": payloads, "audioFirstMovieTime": document["audioFirstMovieTime"]},
    )
    budget.check()
    return result


def compare_observations(source, target, *, audio_output_sha256=None, audio_output_origin=None,
                         transform_class="affine_remux", _budget=None):
    """Compare the same acquisition's actual pre-mux and output observations."""
    budget = _budget or _ObservationBudget(OBSERVER_LIMITS, time.monotonic() + OBSERVER_LIMITS.wall_clock_milliseconds / 1000)
    left = serialize_mapping_observation(source, _budget=budget)
    right = serialize_mapping_observation(target, _budget=budget)
    result = _compare_validated_video(source, target, left, right, budget=budget,
                                      audio_output_sha256=audio_output_sha256,
                                      audio_output_origin=audio_output_origin,
                                      transform_class=transform_class)
    serialize_mapping_observation(result, _budget=budget)
    return result


def _check_validated_pair(left, right, budget):
    # Only the strict video/audio observation schemas reach here. Their
    # deepest fields are list -> row -> rational -> integer, so adding the
    # pair list stays below depth 8. Each member's scalar/shape bounds have
    # already been checked in this same call. Do not expose a trusted flag.
    budget.check()
    left_size = len(canonical_bytes(left))
    budget.check()
    right_size = len(canonical_bytes(right))
    budget.check()
    if left_size + right_size + 3 > budget.limits.metadata_bytes:
        _unsupported("the mapping metadata exceeded its limit",
                     cause=OBSERVATION_CAUSE_SIZE_EXHAUSTED, predicate_code="t197")


def _compare_validated_video(source, target, left, right, *, budget,
                             audio_output_sha256=None, audio_output_origin=None,
                             transform_class="affine_remux"):
    """Same-call validated pairs only; the final receipt validates the result."""
    budget.check()
    _check_validated_pair(left, right, budget)
    if not isinstance(transform_class, str) or transform_class not in {"identity", "affine_remux"}:
        _unsupported("the acquisition transform is unsupported")
    added_audio = source.audio_stream_index is None and target.audio_stream_index is not None
    # Equal video sample times/durations below prove the video itself is
    # unchanged. A separately muxed audio tail can extend the output container;
    # that is not a video trim or duration repair. Keep the observed output
    # movie duration and require explicit WAV facts before receipt eligibility.
    duration_matches = source.movie_duration == target.movie_duration
    added_audio_tail = added_audio and target.movie_duration >= source.movie_duration
    if (left["payloads"] != right["payloads"] or left["presentation"] != right["presentation"]
        or not (duration_matches or added_audio_tail) or source.codec != target.codec
        or source.codec_extradata_sha256 != target.codec_extradata_sha256
        or (source.width, source.height) != (target.width, target.height)):
        _unsupported("the remux changed payloads, sample order, movie timing or duration")
    if transform_class == "identity" and (
        added_audio or not duration_matches or source.input_time_base != target.output_time_base
        or source.input_origin != target.output_origin or source.stream_index != target.stream_index
        or source.audio_stream_index != target.audio_stream_index or source.audio_time_base != target.audio_time_base
        or source.audio_origin != target.audio_origin
        or source.extra.get("audioFirstMovieTime") != target.extra.get("audioFirstMovieTime")
    ):
        _unsupported("an identity acquisition changed stream timing or audio presence")
    # Preserve the public round-trip's normalization without parsing the
    # same validated target again. Never modify either input observation.
    result = replace(target, extra={"presentation": right["presentation"], "payloads": right["payloads"],
                                   "audioFirstMovieTime": right["audioFirstMovieTime"]})
    for attribute, key in (("audio_time_base", "audioTimeBase"), ("audio_origin", "audioOrigin"),
                           ("audio_output_origin", "audioOutputOrigin")):
        setattr(result, attribute, _strict_rational(right[key]) if right[key] is not None else None)
    result.transform_class = transform_class
    result.input_time_base = source.input_time_base
    result.input_origin = source.input_origin
    if audio_output_sha256 is not None or audio_output_origin is not None:
        result.audio_output_sha256 = audio_output_sha256
        result.audio_output_origin = audio_output_origin
    budget.check()
    return result


def _audio_wave_structure(reader):
    header = reader.at(0, 12)
    if header[:4] != b"RIFF" or header[8:] != b"WAVE" or int.from_bytes(header[4:8], "little") + 8 != reader.size:
        _unsupported("the PCM WAV structure is not self contained", predicate_code="t149")
    position, fmt, payload = 12, None, None
    while position < reader.size:
        reader.budget.check()
        chunk = reader.at(position, 8)
        size = int.from_bytes(chunk[4:], "little")
        start = position + 8
        if start + size > reader.size:
            _unsupported("the PCM WAV chunk is truncated", predicate_code="t150")
        if chunk[:4] == b"fmt ":
            if fmt is not None or size not in (16, 18):
                _unsupported("the PCM WAV format is ambiguous", predicate_code="t151")
            fmt = reader.at(start, size)
        elif chunk[:4] == b"data":
            if payload is not None:
                _unsupported("multiple PCM WAV data chunks are unsupported", predicate_code="t152")
            payload = size
        position = start + size + (size & 1)
    if fmt is None or payload is None or position != reader.size:
        _unsupported("the PCM WAV authority is missing", predicate_code="t153")
    codec, channels, rate, byte_rate, align, bits = struct.unpack("<HHIIHH", fmt[:16])
    if codec != 1 or bits != 16 or not channels or not rate or align != 2 * channels or byte_rate != rate * align or payload % align:
        _unsupported("only exact PCM16 WAV timing is supported", predicate_code="t154")
    if len(fmt) == 18 and fmt[16:] != b"\x00\x00":
        _unsupported("the PCM WAV extension is unsupported", predicate_code="t155")
    return {"kind": "wav", "samples": None, "pcmSamples": payload // align, "rate": rate, "channels": channels}


def _audio_skip(packet):
    if not packet.has_sidedata("skip_samples"):
        return 0, 0
    data = bytes(packet.get_sidedata("skip_samples"))
    if len(data) != 10 or data[8] not in (0, 1) or data[9] not in (0, 1):
        _unsupported("the audio skip metadata is unsupported", predicate_code="t156")
    return struct.unpack("<II", data[:8])


def observe_audio_container(path, *, stream_index=0, _budget, timing_profile="exact-v1",
                            _return_serialized=False, _on_serialize=None, _with_native_clock=False):
    """Observe one selected native AAC/PCM16 track; vectors are ephemeral.

    Decode only this track to establish actual priming/PCM PTS. No resampler,
    media copy, WAV-origin inference, or durable observation file is created.
    """
    import av
    import sys
    from .audio_timing import BOUNDED, EXACT

    if timing_profile not in {EXACT, BOUNDED}:
        _unsupported("unknown audio timing profile", predicate_code="t198")
    if timing_profile == BOUNDED and sys.byteorder != "little":
        _unsupported("bounded audio PCM byte order is unsupported", predicate_code="t199")

    if not isinstance(_budget, _ObservationBudget):
        _unsupported("audio observation requires the acquisition's original budget", predicate_code="t157")
    budget = _budget
    reader = _ObservedReader(Path(path), budget)
    packets, frames = [], []
    encoded_digest, pcm_digest = hashlib.sha256(), hashlib.sha256()
    decoded_samples, metadata_size = 0, 4
    pcm_format = None
    layout_sha, layout_names = None, None
    first_decoded = None
    expected_pcm_time = None
    explicit_leading_skip = 0
    try:
        container = av.open(reader, options={"enable_drefs": "0", "protocol_whitelist": "file"})
        audio = list(container.streams.audio)
        if type(stream_index) is not int or not 0 <= stream_index < len(audio):
            _unsupported("the selected audio track is absent", predicate_code="t158")
        stream = audio[stream_index]
        saved = reader.tell()
        signature = reader.at(0, min(reader.size, 12))
        if signature[:4] == b"RIFF":
            structure = _audio_wave_structure(reader)
        else:
            structure = _container_structure(reader, stream.index, stream.id, audio=True)
        reader.seek(saved)
        context = stream.codec_context
        codec = context.name
        if codec not in {"aac", "pcm_s16le"}:
            _unsupported("the selected audio codec has no sealed unit/priming proof", predicate_code="t159")
        context.thread_count = 1
        time_base = Fraction(stream.time_base)
        if time_base <= 0:
            _unsupported("the selected audio time base is unavailable", predicate_code="t160")
        if stream.start_time is None and structure["kind"] != "wav":
            _unsupported("the selected audio origin is unavailable", predicate_code="t161")
        origin = Fraction(stream.start_time or 0) * time_base
        rate = _strict_integer(context.sample_rate, 1)
        channels = _strict_integer(len(context.layout.channels), 1)
        extra_sha = hashlib.sha256(bytes(context.extradata or b"")).hexdigest()
        access_unit_samples = None
        if timing_profile == BOUNDED:
            from .audio_timing import aac_access_unit_samples

            if codec != "aac":
                _unsupported("bounded source requires known AAC access units", predicate_code="t200")
            access_unit_samples = aac_access_unit_samples(bytes(context.extradata or b""), context.profile, rate, channels)
        for packet in container.demux():
            budget.check()
            if packet.stream.index != stream.index:
                continue
            if not packet.size:
                # The supported AAC/PCM decoders do not retain an unbound AU.
                if packet.decode():
                    _unsupported("unbound delayed audio frames are unsupported", predicate_code="t162")
                continue
            if packet.pts is None or packet.duration is None or packet.duration <= 0:
                _unsupported("the selected audio sample has no exact timing", predicate_code="t163")
            if len(packets) >= budget.limits.video_samples:
                _unsupported("the selected audio sample metadata exceeded its bound", predicate_code="t164")
            start = Fraction(packet.pts) * time_base
            duration = Fraction(packet.duration) * time_base
            skip_start, skip_end = _audio_skip(packet)
            if not packets:
                explicit_leading_skip = skip_start
            raw = bytes(packet)
            record = {"ordinal": len(packets), "pts": rational_object(start), "duration": rational_object(duration),
                      "byteLength": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                      "skipStart": skip_start, "skipEnd": skip_end}
            encoded_digest.update(raw)
            decoded = packet.decode()
            budget.check()
            if len(decoded) > 1:
                _unsupported("an audio packet contains multiple access units", predicate_code="t165")
            if not decoded:
                if codec != "aac" or not skip_start or Fraction(skip_start, rate) != duration or skip_end:
                    _unsupported("the audio decoder withheld a sample without known priming", predicate_code="t166")
            for frame in decoded:
                budget.check()
                if frame.pts is None or frame.time_base is None or frame.sample_rate != rate or len(frame.layout.channels) != channels:
                    _unsupported("the actual decoded audio timing or geometry is unknown", predicate_code="t167")
                actual_time = Fraction(frame.pts) * Fraction(frame.time_base)
                if actual_time != start + Fraction(skip_start, rate):
                    _unsupported("the audio decoder has an unknown priming or delay transform", predicate_code="t168")
                if timing_profile == EXACT and expected_pcm_time is not None and actual_time != expected_pcm_time:
                    _unsupported("the decoded audio timeline is discontinuous", predicate_code="t169")
                if codec == "pcm_s16le" and (len(raw) != frame.samples * channels * 2 or duration != Fraction(frame.samples, rate) or skip_start or skip_end):
                    _unsupported("the PCM packet does not have exact one-to-one samples", predicate_code="t170")
                if frame.samples <= 0 or len(frames) >= budget.limits.video_samples:
                    _unsupported("the decoded audio metadata exceeded its bound", predicate_code="t171")
                fmt = frame.format.name
                layout = tuple(channel.name for channel in frame.layout.channels)
                if pcm_format is None:
                    pcm_format, layout_names, layout_sha, first_decoded = fmt, layout, hashlib.sha256(canonical_bytes(layout)).hexdigest(), actual_time
                if fmt != pcm_format or layout != layout_names:
                    _unsupported("the decoded audio format changes within the selected track", predicate_code="t172")
                data = frame.to_ndarray().tobytes(order="C")
                pcm_digest.update(data)
                decoded_record = {"ordinal": len(frames), "packetOrdinal": len(packets), "pts": rational_object(actual_time),
                                  "samples": int(frame.samples), "sha256": hashlib.sha256(data).hexdigest()}
                frames.append(decoded_record)
                decoded_samples += int(frame.samples)
                expected_pcm_time = actual_time + Fraction(frame.samples, rate)
                metadata_size += len(canonical_bytes(decoded_record)) + 1
            metadata_size += len(canonical_bytes(record)) + 1
            if metadata_size > budget.limits.metadata_bytes:
                _unsupported("the selected audio metadata exceeded its bound", predicate_code="t173")
            packets.append(record)
        if not packets or first_decoded is None:
            _unsupported("the selected audio has no proved decoded PCM", predicate_code="t174")
        if structure.get("audioLeadingEdit", Fraction(0)) != Fraction(explicit_leading_skip, rate):
            _unsupported("the audio edit is not explained by actual decoder skip metadata", predicate_code="t175")
        if structure["kind"] == "wav":
            if rate != structure["rate"] or channels != structure["channels"] or decoded_samples != structure["pcmSamples"]:
                _unsupported("the WAV PCM count disagrees with actual decoding", predicate_code="t176")
        else:
            samples = structure["samples"]
            if len(samples) != len(packets):
                _unsupported("the encoded audio sample structure disagrees with demux", predicate_code="t177")
            for structural, actual in zip(samples, packets):
                budget.check()
                pts, dur, size = structural[:3]
                actual_duration = _strict_rational(actual["duration"])
                if dur is None and codec == "pcm_s16le":
                    dur = Fraction(size, channels * 2 * rate)
                if pts != _strict_rational(actual["pts"]) or dur != actual_duration or size != actual["byteLength"]:
                    _unsupported("the encoded audio timing or payload structure disagrees", predicate_code="t178")
        result = AudioMappingObservation(stream.index, codec, extra_sha, time_base, origin, rate, channels,
                                         packets, frames, first_decoded, decoded_samples, pcm_digest.hexdigest(),
                                         encoded_digest.hexdigest(), pcm_format, layout_sha, timing_profile, access_unit_samples)
        # The serializer's unconditional strict parser proves the clock and
        # native AU geometry once, before either return form can leave here.
        if _on_serialize is not None:
            _on_serialize()
        document = serialize_audio_observation(result, _budget=budget, _with_native_clock=_with_native_clock)
        budget.check()
        return _audio_with_clock_proof(document, budget) if _with_native_clock else ((result, document) if _return_serialized else result)
    except TimelineProvenanceError:
        raise
    except Exception as error:
        raise TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the bounded selected-audio observation failed", predicate_code="t179") from error
    finally:
        try:
            if "container" in locals():
                container.close()
        finally:
            reader.close()


_AUDIO_KEYS = {"schemaVersion", "streamIndex", "codec", "codecExtradataSha256", "timeBase", "origin", "sampleRate", "channels",
               "packets", "decodedFrames", "firstDecodedTime", "decodedSamples", "pcmSha256", "encodedSha256", "pcmFormat",
               "channelLayoutSha256", "packetSequenceSha256", "decodedSequenceSha256"}


def serialize_audio_observation(obs, *, _budget, _with_native_clock=False):
    if not isinstance(obs, AudioMappingObservation):
        _unsupported("the audio observation has no typed owner", predicate_code="t180")
    document = {"schemaVersion": "navia-audio-observation/internal-v1", "streamIndex": obs.stream_index,
                "codec": obs.codec, "codecExtradataSha256": obs.codec_extradata_sha256,
                "timeBase": rational_object(obs.time_base), "origin": rational_object(obs.origin),
                "sampleRate": obs.sample_rate, "channels": obs.channels, "packets": obs.packets,
                "decodedFrames": obs.decoded_frames, "firstDecodedTime": rational_object(obs.first_decoded_time),
                "decodedSamples": obs.decoded_samples, "pcmSha256": obs.pcm_sha256, "encodedSha256": obs.encoded_sha256,
                "pcmFormat": obs.pcm_format, "channelLayoutSha256": obs.channel_layout_sha256,
                "packetSequenceSha256": "0" * 64,
                "decodedSequenceSha256": "0" * 64}
    if obs.timing_profile == "bounded-audio-10ms/v3":
        document["schemaVersion"] = "navia-audio-observation/bounded-v3"
        document["timingProfile"] = obs.timing_profile
        document["accessUnitSamples"] = obs.access_unit_samples
    elif obs.timing_profile != "exact-v1":
        _unsupported("unknown audio observation profile", predicate_code="t201")
    parsed, native_clock = _deserialize_serialized_audio(document, _budget)
    _budget.check()
    return (document, parsed, native_clock) if _with_native_clock else document


def _strict_audio_transport(document, budget):
    if not isinstance(document, (bytes, str)):
        return document
    if len(document) > budget.limits.metadata_bytes:
        _unsupported("the audio observation transport exceeded its bound", predicate_code="t181")

    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                _unsupported("the audio observation transport has duplicate keys", predicate_code="t182")
            result[key] = value
        return result

    def integer(token):
        if token == "-0" or len(token) > 17:
            _unsupported("the audio observation integer is invalid", predicate_code="t183")
        return _strict_integer(int(token), -9007199254740991)

    def number(token):
        _unsupported("the audio observation number is not an integer", predicate_code="t184")

    budget.check()
    try:
        text = document.decode("utf-8", errors="strict") if isinstance(document, bytes) else document
        if len(text.encode("utf-8", errors="strict")) > budget.limits.metadata_bytes:
            _unsupported("the audio observation transport exceeded its bound", predicate_code="t185")
        result = json.loads(text, object_pairs_hook=pairs, parse_int=integer, parse_float=number, parse_constant=number)
    except (ValueError, UnicodeError, RecursionError) as error:
        raise TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the audio observation is not strict JSON", predicate_code="t186") from error
    budget.check()
    return result


def deserialize_audio_observation(doc, *, _budget, _with_native_clock=False):
    doc, authored_hashes = _audio_observation_input(doc, _budget)
    bounded = isinstance(doc, dict) and doc.get("schemaVersion") == "navia-audio-observation/bounded-v3"
    keys = _AUDIO_KEYS | {"timingProfile", "accessUnitSamples"} if bounded else _AUDIO_KEYS
    if (not isinstance(doc, dict) or set(doc) != keys
            or (bounded and doc["timingProfile"] != "bounded-audio-10ms/v3")
            or (not bounded and doc["schemaVersion"] != "navia-audio-observation/internal-v1")):
        _unsupported("the audio observation has an unexpected shape", predicate_code="t187")
    if authored_hashes is None: _budget.encode(doc)
    if doc["codec"] not in {"aac", "pcm_s16le"} or doc["pcmFormat"] not in {"fltp", "flt", "s16", "s16p"}:
        _unsupported("the audio observation codec/PCM format is unsupported", predicate_code="t188")
    for key in ("codecExtradataSha256", "pcmSha256", "encodedSha256", "channelLayoutSha256", "packetSequenceSha256", "decodedSequenceSha256"):
        _strict_sha(doc[key])
    index = _strict_integer(doc["streamIndex"])
    rate = _strict_integer(doc["sampleRate"], 1)
    channels = _strict_integer(doc["channels"], 1)
    total = _strict_integer(doc["decodedSamples"], 1)
    time_base, origin, first = (_strict_rational(doc[k]) for k in ("timeBase", "origin", "firstDecodedTime"))
    if time_base <= 0 or not isinstance(doc["packets"], list) or not isinstance(doc["decodedFrames"], list) or not doc["packets"] or not doc["decodedFrames"]:
        _unsupported("the audio observation is incomplete", predicate_code="t189")
    for ordinal, packet in enumerate(doc["packets"]):
        _budget.check()
        if not isinstance(packet, dict) or set(packet) != {"ordinal", "pts", "duration", "byteLength", "sha256", "skipStart", "skipEnd"}:
            _unsupported("the audio packet observation has an unexpected shape", predicate_code="t190")
        if _strict_integer(packet["ordinal"]) != ordinal or _strict_rational(packet["duration"]) <= 0:
            _unsupported("the audio packet timing is invalid", predicate_code="t191")
        _strict_rational(packet["pts"])
        _strict_integer(packet["byteLength"], 1, _budget.limits.input_bytes)
        _strict_integer(packet["skipStart"])
        _strict_integer(packet["skipEnd"])
        _strict_sha(packet["sha256"])
    seen, next_time = 0, first
    for ordinal, frame in enumerate(doc["decodedFrames"]):
        _budget.check()
        if not isinstance(frame, dict) or set(frame) != {"ordinal", "packetOrdinal", "pts", "samples", "sha256"}:
            _unsupported("the decoded audio observation has an unexpected shape", predicate_code="t192")
        frame_pts = _strict_rational(frame["pts"])
        if _strict_integer(frame["ordinal"]) != ordinal or (not bounded and frame_pts != next_time):
            _unsupported("the decoded audio observation is discontinuous", predicate_code="t193")
        _strict_integer(frame["packetOrdinal"], 0, len(doc["packets"]) - 1)
        samples = _strict_integer(frame["samples"], 1)
        seen += samples
        if not bounded: next_time += Fraction(samples, rate)
        _strict_sha(frame["sha256"])
    _budget.check()
    packet_digest = authored_hashes[0] if authored_hashes else hashlib.sha256(canonical_bytes(doc["packets"])).hexdigest()
    frame_digest = authored_hashes[1] if authored_hashes else hashlib.sha256(canonical_bytes(doc["decodedFrames"])).hexdigest()
    _budget.check()
    if seen != total or packet_digest != doc["packetSequenceSha256"] or frame_digest != doc["decodedSequenceSha256"]:
        _unsupported("the audio observation count or digest is inconsistent", predicate_code="t194")
    if bounded:
        from .audio_timing import assess_native_clock

        native_clock = assess_native_clock(doc["decodedFrames"], rate, first)
    _budget.check()
    result = AudioMappingObservation(index, doc["codec"], doc["codecExtradataSha256"], time_base, origin, rate, channels,
                                    doc["packets"], doc["decodedFrames"], first, total, doc["pcmSha256"], doc["encodedSha256"],
                                    doc["pcmFormat"], doc["channelLayoutSha256"],
                                    "bounded-audio-10ms/v3" if bounded else "exact-v1",
                                    doc["accessUnitSamples"] if bounded else None)
    if bounded:
        from .audio_timing import validate_native_geometry

        validate_native_geometry(result)
    return (result, native_clock if bounded else None) if _with_native_clock else result


def compare_audio_observations(pre, post, *, input_video_origin, output_video_origin, _budget):
    """Return actual post PCM movie origin; parent proves resampled WAV separately."""
    before = serialize_audio_observation(pre, _budget=_budget)
    after = serialize_audio_observation(post, _budget=_budget)
    return _compare_validated_audio(pre, post, before, after, input_video_origin=input_video_origin,
                                     output_video_origin=output_video_origin, _budget=_budget)


def _compare_validated_audio(pre, post, before, after, *, input_video_origin,
                             output_video_origin, _budget):
    """Compare actual pairs validated in this synchronous acquisition call."""
    _budget.check()
    if not isinstance(input_video_origin, Fraction) or not isinstance(output_video_origin, Fraction):
        _unsupported("audio comparison requires exact observed video origins")
    if pre.timing_profile != post.timing_profile or pre.access_unit_samples != post.access_unit_samples:
        _unsupported("audio observation profile mismatch", predicate_code="t202")
    _check_validated_pair(before, after, _budget)
    for field in ("codec", "codecExtradataSha256", "sampleRate", "channels", "pcmFormat", "channelLayoutSha256",
                  "decodedSamples", "pcmSha256", "encodedSha256"):
        if before[field] != after[field]:
            _unsupported("the mux changed the selected audio samples or decoded priming")
    if pre.first_decoded_time - input_video_origin != post.first_decoded_time - output_video_origin:
        _unsupported("the mux changed the actual decoded audio movie origin")
    if pre.codec == "aac":
        if len(pre.packets) != len(post.packets) or len(pre.decoded_frames) != len(post.decoded_frames):
            _unsupported("the mux changed encoded audio access-unit count")
        for left, right in zip(pre.packets, post.packets):
            _budget.check()
            for field in ("ordinal", "byteLength", "sha256", "duration", "skipStart", "skipEnd"):
                if left[field] != right[field]:
                    _unsupported("the mux changed an encoded audio access unit")
            if not _same_validated_movie_time(left["pts"], right["pts"], input_video_origin, output_video_origin):
                _unsupported("the mux changed encoded audio movie timing")
        for left, right in zip(pre.decoded_frames, post.decoded_frames):
            for field in ("ordinal", "packetOrdinal", "samples", "sha256"):
                if left[field] != right[field]:
                    _unsupported("the mux changed actual decoded audio samples")
            if not _same_validated_movie_time(left["pts"], right["pts"], input_video_origin, output_video_origin):
                _unsupported("the mux changed decoded audio movie timing")
    # PCM packetization may differ, but exact per-sample PCM length/hash and
    # continuous native sample clocks above prove its one-to-one sample map.
    _budget.check()
    return post.first_decoded_time - output_video_origin


def build_mapping_receipt(
    observation: MappingObservation,
    *,
    acquisition_record_id: str,
    source_identity: str,
    page_identity_sha256: str,
    selected_representation_sha256: str,
    input_track_sha256: str,
    output_video_sha256: str,
    probe_identity_sha256: str,
    remux_identity_sha256: str,
    audio_timing: dict | None = None,
    _budget=None,
) -> Dict[str, Any]:
    """Build the frozen mapping receipt of one observed acquisition.

    Every identity is the OBSERVED one: a zero placeholder or a repeated
    source digest is refused by the caller before it reaches this owner.
    """

    if _budget is not None:
        _budget.check()
    for label, value in (
        ("acquisition record id", acquisition_record_id),
        ("source identity", source_identity),
        ("page identity", page_identity_sha256),
        ("selected representation", selected_representation_sha256),
        ("input track", input_track_sha256),
        ("output video", output_video_sha256),
        ("probe identity", probe_identity_sha256),
        ("remux identity", remux_identity_sha256),
    ):
        if not isinstance(value, str) or not value:
            raise TimelineProvenanceError(
                "DISPLAY_TIME_MAPPING_UNSUPPORTED", f"the {label} was not observed"
            )
    has_audio = observation.audio_stream_index is not None
    serialize_mapping_observation(observation, _budget=_budget)
    if has_audio and (
        observation.audio_time_base is None or observation.audio_origin is None
        or not isinstance(observation.audio_output_origin, Fraction)
        or observation.audio_output_sha256 is None
    ):
        _unsupported("audio mapping requires the actual extracted WAV digest and proved origin")
    receipt = {
        "schemaVersion": "navia-mapping-receipt/v1",
        "policyId": ADAPTER_MODE,
        "acquisitionRecordId": acquisition_record_id,
        "sourceIdentity": source_identity,
        "pageIdentitySha256": page_identity_sha256,
        "selectedRepresentationSha256": selected_representation_sha256,
        "inputTrackSha256": input_track_sha256,
        "outputVideoSha256": output_video_sha256,
        "streamIndex": int(observation.stream_index),
        "inputTimeBase": rational_object(observation.input_time_base),
        "outputTimeBase": rational_object(observation.output_time_base),
        "inputOrigin": rational_object(observation.input_origin),
        "outputOrigin": rational_object(observation.output_origin),
        "sectionOffset": rational_object(observation.section_offset),
        "movieDuration": rational_object(observation.movie_duration),
        "packetCount": int(observation.packet_count),
        "inputPresentationSequenceSha256": observation.input_presentation_sequence_sha256,
        "outputPresentationSequenceSha256": observation.output_presentation_sequence_sha256,
        "samplePayloadSequenceSha256": observation.sample_payload_sequence_sha256,
        "transformClass": observation.transform_class,
        "probeIdentitySha256": probe_identity_sha256,
        "remuxIdentitySha256": remux_identity_sha256,
        "audioStreamIndex": observation.audio_stream_index if has_audio else None,
        "audioTimeBase": rational_object(observation.audio_time_base) if has_audio else None,
        "audioOrigin": rational_object(observation.audio_origin) if has_audio else None,
        "audioOutputOrigin": rational_object(observation.audio_output_origin) if has_audio else None,
        "audioOutputSha256": observation.audio_output_sha256 if has_audio else None,
    }
    if audio_timing is not None:
        from .audio_timing import MAPPING_VERSION, POLICY_ID, validate_summary

        if not has_audio:
            _unsupported("bounded mapping requires actual audio", predicate_code="t203")
        validate_summary(audio_timing, observation.audio_output_origin)
        receipt.update(schemaVersion=MAPPING_VERSION, policyId=POLICY_ID, audioTiming=audio_timing)
    if _budget is not None:
        _budget.encode(receipt)
        _budget.check()
    return receipt


def timeline_mapping_from_receipt(receipt: Dict[str, Any]) -> Dict[str, Any]:
    """Return the manifest timeline mapping of a proved receipt."""

    from ..display_representation.contracts import canonical_hash as contract_canonical_hash

    return {
        "kind": "affine-v1",
        "streamIndex": int(receipt["streamIndex"]),
        "origin": dict(receipt["outputOrigin"]),
        "sectionOffset": dict(receipt["sectionOffset"]),
        "sourceDuration": dict(receipt["movieDuration"]),
        "mappingReceiptSha256": contract_canonical_hash(receipt),
    }


@dataclass(frozen=True)
class _AuthoredAudioDocument:
    document: dict
    budget: _ObservationBudget
    digests: tuple[str, str]


def _deserialize_serialized_audio(document, budget):
    # Both placeholders have the exact ASCII width of the computed hashes.
    # Bound the whole invocation-owned document before hashing either vector.
    budget.encode(document)
    packet_digest = hashlib.sha256(canonical_bytes(document["packets"])).hexdigest()
    budget.check()
    frame_digest = hashlib.sha256(canonical_bytes(document["decodedFrames"])).hexdigest()
    budget.check()
    document["packetSequenceSha256"], document["decodedSequenceSha256"] = packet_digest, frame_digest
    return deserialize_audio_observation(_AuthoredAudioDocument(document, budget, (packet_digest, frame_digest)),
                                         _budget=budget, _with_native_clock=True)


def _audio_observation_input(value, budget):
    if type(value) is not _AuthoredAudioDocument:
        return _strict_audio_transport(value, budget), None
    if value.budget is not budget:
        raise ValueError("authored audio document belongs to another budget")
    budget.check()
    return value.document, value.digests


def _same_validated_movie_time(left, right, input_origin, output_origin):
    if left == right:
        return input_origin == output_origin
    return _strict_rational(left) - input_origin == _strict_rational(right) - output_origin


def _audio_with_clock_proof(serialized, budget):
    from .audio_timing import _NativeClockProof

    document, parsed, clock = serialized
    proof = _NativeClockProof(parsed, parsed.packets, parsed.decoded_frames, budget, clock) if clock is not None else None
    return parsed, document, proof
