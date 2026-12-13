"""USER-selected bounded nominal audio-clock policy; no I/O or process owner."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from fractions import Fraction

from ..display_representation.contracts import canonical_bytes
from ..display_representation.rational import from_fraction, to_fraction

EXACT = "exact-v1"
BOUNDED = "bounded-audio-10ms/v3"
MAPPING_VERSION = "navia-mapping-receipt/bounded-audio-v3"
POLICY_ID = "bilibili-full-part-bounded-audio/v3"
OUTPUT_RATE = 16000
TOTAL_BUDGET = Fraction(1, 100)
STEP_BUDGET = Fraction(1, 1000)
OUTPUT_BUDGET = Fraction(1, OUTPUT_RATE)
ROUNDING_BUDGET = Fraction(1, 2000)
FILTER_GRAPH = (
    "[0:a:0]asplit=2[navia_native][navia_derived];"
    "[navia_native]asettb=1/sr,ashowinfo@navia_native,anullsink;"
    "[navia_derived]atrim=end_sample=<N>,asetpts=N/SR/TB+STARTPTS,"
    "aformat=sample_fmts=s16:sample_rates=16000:channel_layouts=mono,"
    "asplit=2[navia_pcm][navia_probe];[navia_probe]ashowinfo@navia_output,anullsink"
)


def extraction_graph(native_samples):
    return FILTER_GRAPH.replace("<N>", str(integer(native_samples, 1)))


def aac_access_unit_samples(extradata, profile, rate, channels):
    """Only the sealed AAC-LC GASpecificConfig geometry authorizes tail exclusion."""
    if not isinstance(extradata, bytes) or len(extradata) < 2 or profile != "LC":
        raise ValueError("Unsupported AAC configuration")
    bits = int.from_bytes(extradata[:2], "big")
    frequencies = (96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)
    index, channel_config = (bits >> 7) & 15, (bits >> 3) & 15
    if (bits >> 11 != 2 or index >= len(frequencies) or frequencies[index] != rate
            or channel_config not in {1, 2} or channel_config != channels or bits & 3):
        raise ValueError("Unsupported AAC configuration geometry")
    # An optional sync extension is accepted only when it explicitly declares
    # no SBR; unknown/extended configurations cannot authorize trimming.
    rest = int.from_bytes(extradata[2:], "big")
    if rest and (len(extradata) != 5 or rest >> 13 != 0x2B7 or (rest >> 8) & 31 != 5 or rest & 255):
        raise ValueError("Unsupported AAC extension")
    return 960 if bits & 4 else 1024


def validate_native_geometry(native):
    k = integer(native.access_unit_samples, 1)
    if native.codec != "aac" or k not in {960, 1024}:
        raise ValueError("Unknown native access-unit geometry")
    rate = native.sample_rate
    last = len(native.decoded_frames) - 1
    integer_rate = type(rate) is int and rate > 0
    seen_packets = set()
    for i, frame in enumerate(native.decoded_frames):
        ordinal = integer(frame["packetOrdinal"])
        if ordinal >= len(native.packets) or ordinal in seen_packets:
            raise ValueError("Native AU ownership mismatch")
        seen_packets.add(ordinal)
        packet = native.packets[ordinal]
        lead, tail = integer(packet["skipStart"]), integer(packet["skipEnd"])
        if (lead and i != 0) or (tail and i != last):
            raise ValueError("Unexpected internal audio skip")
        samples = integer(frame["samples"], 1)
        duration = to_fraction(packet["duration"])
        if integer_rate:
            incomplete_final_frame = i == last and (samples + lead) * duration.denominator != duration.numerator * rate
        else:
            extent = duration * rate - lead
            incomplete_final_frame = i == last and samples != extent
        if (incomplete_final_frame or samples > k - lead
                or (i < last and samples != k - lead)
                or (tail and tail != k - lead - samples)):
            raise ValueError("Native AU sample extent mismatch")
        frame_pts, packet_pts = to_fraction(frame["pts"]), to_fraction(packet["pts"])
        if lead or not integer_rate:
            packet_pts += Fraction(lead, rate)
        if frame_pts != packet_pts:
            raise ValueError("Native AU timestamp mismatch")
    for i, packet in enumerate(native.packets):
        if i not in seen_packets and not (i == 0 and packet["skipStart"] == k and packet["skipEnd"] == 0
                                         and to_fraction(packet["duration"]) * native.sample_rate == k):
            raise ValueError("Unexplained withheld native AU")


def validate_decoder_frames(native, frames):
    validate_native_geometry(native)
    _compare_decoder_frames(native, frames)


def _compare_decoder_frames(native, frames):
    if not isinstance(frames, list) or len(frames) != len(native.decoded_frames):
        raise ValueError("Decoder native frame count mismatch")
    for i, (actual, presented) in enumerate(zip(frames, native.decoded_frames)):
        if not isinstance(actual, dict) or set(actual) != {"ordinal", "pts", "samples", "rate", "channels", "format"}:
            raise ValueError("Decoder native frame shape mismatch")
        scaled = to_fraction(presented["pts"]) * native.sample_rate
        nearest = (2 * abs(scaled.numerator) + scaled.denominator) // (2 * scaled.denominator)
        nearest = nearest if scaled >= 0 else -nearest
        if (integer(actual["ordinal"]) != i or integer(actual["rate"], 1) != native.sample_rate
                or integer(actual["channels"], 1) != native.channels or actual["format"] != native.pcm_format
                or to_fraction(actual["pts"]) != Fraction(nearest, native.sample_rate)):
            raise ValueError("Decoder native timing/geometry mismatch")
        count = integer(actual["samples"], 1)
        if count != presented["samples"]:
            packet = native.packets[presented["packetOrdinal"]]
            if (i != len(frames) - 1 or count <= presented["samples"]
                    or count != native.access_unit_samples - packet["skipStart"]):
                raise ValueError("Unproved decoder sample difference")


def integer(value, minimum=0):
    if type(value) is not int or not minimum <= value <= 9007199254740991:
        raise ValueError("Invalid audio sample integer")
    return value


def sha(value):
    if not isinstance(value, str) or re.fullmatch(r"[0-9a-f]{64}", value) is None:
        raise ValueError("Invalid audio digest")
    return value


def round_milliseconds(value: Fraction) -> int:
    if not isinstance(value, Fraction):
        raise ValueError("Audio origin is not rational")
    scaled = value * 1000
    result = (2 * abs(scaled.numerator) + scaled.denominator) // (2 * scaled.denominator)
    return result if scaled >= 0 else -result


def _sample_clock_residual(pts: Fraction, first: Fraction, count: int, rate: int) -> tuple[int, int]:
    # Compare exact ratios in the loop; normalize only the final maxima.
    pd, fd = pts.denominator, first.denominator
    n = (pts.numerator * fd - first.numerator * pd) * rate - count * pd * fd
    return n, rate * pd * fd


def _max_magnitude(current: tuple[int, int], n: int, d: int) -> tuple[int, int]:
    n = abs(n)
    return (n, d) if n * current[1] > current[0] * d else current


def assess_native_clock(frames, rate, first):
    integer(rate, 1)
    if not isinstance(first, Fraction) or not isinstance(frames, list) or not frames:
        raise ValueError("Audio clock observations are absent")
    count, maximum, step, previous_residual, previous_pts = 0, (0, 1), (0, 1), None, None
    for frame in frames:
        pts = to_fraction(frame["pts"])
        samples = integer(frame["samples"], 1)
        n, d = _sample_clock_residual(pts, first, count, rate)
        if previous_pts is None and pts != first:
            raise ValueError("Audio first sample mismatch")
        if previous_pts is not None and pts <= previous_pts:
            raise ValueError("Audio frame order is not monotone")
        maximum = _max_magnitude(maximum, n, d)
        if previous_residual is not None:
            prev_n, prev_d = previous_residual
            step = _max_magnitude(step, n * prev_d - prev_n * d, d * prev_d)
        previous_pts, previous_residual = pts, (n, d)
        count += samples
        integer(count, 1)
    maximum, step = Fraction(*maximum), Fraction(*step)
    if maximum > TOTAL_BUDGET or step > STEP_BUDGET:
        raise ValueError("Audio clock exceeds the selected budget")
    return maximum, step, count


def recipe_hash(executable_sha256, native_samples):
    return hashlib.sha256(canonical_bytes({
        "schemaVersion": "navia-audio-extraction-recipe/v3", "profileId": BOUNDED,
        "executableSha256": sha(executable_sha256), "nativeSamples": integer(native_samples, 1),
        "filterGraph": extraction_graph(native_samples),
        "copyTimestamps": True, "outputCodec": "pcm_s16le",
        "outputRate": OUTPUT_RATE, "outputChannels": 1,
    })).hexdigest()


_ERRORS = {"sourceMaxSkew", "sourceMaxStep", "outputOriginError", "outputMaxSkew",
           "offsetRoundingError", "totalError"}
_HASHES = {"nativeAudioPcmSha256", "outputPcmSha256", "extractionSequenceSha256", "recipeSha256", "decoderInputSequenceSha256"}
_KEYS = _ERRORS | _HASHES | {"profileId", "nativeSampleRate", "nativeSamples",
                            "outputSamples", "supportedAudioDuration"}


def validate_summary(value, audio_movie_origin):
    if not isinstance(value, dict) or set(value) != _KEYS or value["profileId"] != BOUNDED:
        raise ValueError("Unexpected bounded audio summary")
    rate = integer(value["nativeSampleRate"], 1)
    native, output = integer(value["nativeSamples"], 1), integer(value["outputSamples"], 1)
    for key in _HASHES:
        sha(value[key])
    errors = {key: to_fraction(value[key]) for key in _ERRORS}
    if any(x < 0 for x in errors.values()):
        raise ValueError("Negative audio error bound")
    count = Fraction(native * OUTPUT_RATE, rate)
    if output not in {count.numerator // count.denominator, -(-count.numerator // count.denominator)}:
        raise ValueError("Unexpected resampler output count")
    duration = min(Fraction(native, rate), Fraction(output, OUTPUT_RATE))
    if to_fraction(value["supportedAudioDuration"]) != duration:
        raise ValueError("Unsupported audio domain")
    offset_error = abs(Fraction(round_milliseconds(audio_movie_origin), 1000) - audio_movie_origin)
    total = errors["sourceMaxSkew"] + errors["outputOriginError"] + errors["outputMaxSkew"] + offset_error
    if (errors["offsetRoundingError"] != offset_error or errors["totalError"] != total
            or errors["sourceMaxStep"] > STEP_BUDGET
            or errors["outputOriginError"] + errors["outputMaxSkew"] > OUTPUT_BUDGET
            or offset_error > ROUNDING_BUDGET or total > TOTAL_BUDGET):
        raise ValueError("Bounded audio error composition failed")
    return duration


def build_summary(native, extraction, *, movie_origin, wav_samples, wav_pcm_sha256, executable_sha256):
    return _build_summary(native, extraction, movie_origin=movie_origin, wav_samples=wav_samples,
                          wav_pcm_sha256=wav_pcm_sha256, executable_sha256=executable_sha256)


@dataclass(frozen=True)
class _NativeClockProof:
    native: object
    packets: list
    frames: list
    budget: object
    clock: tuple


def _build_summary(native, extraction, *, movie_origin, wav_samples, wav_pcm_sha256, executable_sha256,
                   observed_native_clock=None, observation_budget=None):
    if not isinstance(extraction, dict) or set(extraction) != {"frames", "nativeFrames", "recipeSha256"}:
        raise ValueError("Full extraction observations are absent")
    if extraction["recipeSha256"] != recipe_hash(executable_sha256, native.decoded_samples):
        raise ValueError("Extraction recipe mismatch")
    if observed_native_clock is None:
        validate_decoder_frames(native, extraction["nativeFrames"])
    else:
        # Finalization already checked the clock and access-unit geometry of
        # this exact observation. The actual extraction is a separate proof.
        proof = observed_native_clock
        if (type(proof) is not _NativeClockProof or proof.native is not native
                or proof.packets is not native.packets or proof.frames is not native.decoded_frames
                or observation_budget is None or proof.budget is not observation_budget):
            raise ValueError("Native clock observation binding mismatch")
        _compare_decoder_frames(native, extraction["nativeFrames"])
    frames = extraction["frames"]
    if not isinstance(frames, list) or not frames or len(frames) > 65536:
        raise ValueError("Extraction frame sequence is absent or unbounded")
    first = to_fraction(frames[0]["pts"])
    count, residual, previous_pts = 0, (0, 1), None
    for index, frame in enumerate(frames):
        if not isinstance(frame, dict) or set(frame) != {"ordinal", "pts", "samples"} or frame["ordinal"] != index:
            raise ValueError("Extraction frame shape/order mismatch")
        integer(frame["ordinal"])
        pts = to_fraction(frame["pts"])
        if previous_pts is not None and pts <= previous_pts:
            raise ValueError("Extraction output order is not monotone")
        previous_pts = pts
        residual = _max_magnitude(residual, *_sample_clock_residual(pts, first, count, OUTPUT_RATE))
        count += integer(frame["samples"], 1)
    if count != integer(wav_samples, 1):
        raise ValueError("Extraction and consumed WAV counts differ")
    residual = Fraction(*residual)
    source_error, step, native_count = (observed_native_clock.clock if observed_native_clock is not None else
                                       assess_native_clock(native.decoded_frames, native.sample_rate, native.first_decoded_time))
    if native_count != native.decoded_samples:
        raise ValueError("Native sample count mismatch")
    origin_error = abs(first - native.first_decoded_time)
    audio_origin = first - movie_origin
    offset_error = abs(Fraction(round_milliseconds(audio_origin), 1000) - audio_origin)
    result = {
        "profileId": BOUNDED, "nativeSampleRate": native.sample_rate,
        "nativeSamples": native_count, "outputSamples": count,
        "sourceMaxSkew": from_fraction(source_error), "sourceMaxStep": from_fraction(step),
        "outputOriginError": from_fraction(origin_error), "outputMaxSkew": from_fraction(residual),
        "offsetRoundingError": from_fraction(offset_error),
        "totalError": from_fraction(source_error + origin_error + residual + offset_error),
        "supportedAudioDuration": from_fraction(min(Fraction(native_count, native.sample_rate), Fraction(count, OUTPUT_RATE))),
        "nativeAudioPcmSha256": sha(native.pcm_sha256), "outputPcmSha256": sha(wav_pcm_sha256),
        "extractionSequenceSha256": hashlib.sha256(canonical_bytes(frames)).hexdigest(),
        "decoderInputSequenceSha256": hashlib.sha256(canonical_bytes(extraction["nativeFrames"])).hexdigest(),
        "recipeSha256": extraction["recipeSha256"],
    }
    validate_summary(result, audio_origin)
    return result


def intervals_supported(segments, *, duration, offset_ms, movie_duration):
    integer(abs(offset_ms))
    if type(offset_ms) is not int or not isinstance(segments, (list, tuple)) or not segments:
        return False
    for item in segments:
        start, end = item.get("startMs"), item.get("endMs")
        if type(start) is not int or type(end) is not int or not 0 <= start < end:
            return False
        if Fraction(end, 1000) > duration or not 0 <= start + offset_ms < end + offset_ms:
            return False
        if Fraction(end + offset_ms, 1000) > movie_duration:
            return False
    return True
