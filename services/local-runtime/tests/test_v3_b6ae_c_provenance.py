"""GC-B6AE-C (F2): the real acquisition provenance, the exact time units.

The tests drive the PRODUCTION owners: the real observer, the real
acquisition observations, the real input authority and the real materializer.
The only synthetic part is the authored media itself: lossless temporal clips,
an explicitly lossy B-frame clip, and known-origin/audio-offset fixtures.

The obligations under test are the consolidated I1 findings R01 (the real
acquisition identity and the frozen preimages) and R02 (the exact units, the
audio offset and the remux proof).
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from fractions import Fraction
from pathlib import Path

import pytest

from display_fixtures import (
    SOURCE_IDENTITY,
    TASK_ID,
    DisplayComposition,
    acquisition_observations,
    build_clip_with_audio,
    build_h264_clip,
    build_lossless_clip,
    require_ffmpeg,
)
from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
    ADAPTER_MODE,
    MAPPING_DOMAIN,
    AcquisitionObservations,
    TimelineProvenanceError,
    build_mapping_receipt,
    compare_affine_remux,
    input_track_hash,
    mapping_hash,
    observe_container,
    page_identity_hash,
    rational_object,
    remux_identity_hash,
    selected_representation_hash,
    timeline_mapping_from_receipt,
    serialize_mapping_observation,
    deserialize_mapping_observation,
    compare_observations,
)


def _independent_mapping_hash(label: str, value: object) -> str:
    """Recompute ``H(label,x)`` independently of the production owner."""

    payload = json.dumps(
        value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")
    digest = hashlib.sha256()
    digest.update(b"navia/gc-b6ae/mapping/")
    digest.update(label.encode("ascii"))
    digest.update(b"\x00")
    digest.update(payload)
    return digest.hexdigest()


# T14/T16 and TIME-01/TIME-03: these are real encoded inputs, not frame doubles.
@pytest.fixture(scope="module", params=[
    "cfr_30000_1001", "vfr", "b_reorder", "negative_origin",
])
def encoded_temporal_clip(request, tmp_path_factory):
    from temporal_display_fixtures import (
        assert_encoded_properties,
        build_temporal_clip,
        probe_clip,
    )

    clip = build_temporal_clip(tmp_path_factory.mktemp(f"temporal-{request.param}"), request.param)
    facts = probe_clip(clip.path)
    assert_encoded_properties(clip, facts)
    return clip, facts


def _assert_packet_observation(observation, facts, video_index=0):
    from temporal_display_fixtures import video_facts

    stream, packets, _frames = video_facts(facts, video_index)
    time_base = Fraction(stream["time_base"])
    origin = int(stream["start_pts"]) * time_base
    assert observation.stream_index == video_index
    assert observation.input_time_base == observation.output_time_base == time_base
    assert observation.input_origin == observation.output_origin == origin
    assert observation.packet_count == len(packets) == 12
    assert observation.extra["presentation"] == [
        {
            "ordinal": ordinal,
            "movieTime": rational_object(int(packet["pts"]) * time_base - origin),
            "duration": rational_object(int(packet["duration"]) * time_base),
        }
        for ordinal, packet in enumerate(packets)
    ]


def _run_real_temporal_worker(clip, facts, output_dir, *, stream_index=0, start_ms=101, end_ms=301, requests=None):
    import os

    from temporal_display_fixtures import video_facts
    from navia_runtime.modules.media_companion.display_representation.worker import run

    # A deliberately absent track still needs a well-formed timeline payload;
    # borrow only its units from track zero, never substitute its requested id.
    available = [s for s in facts["streams"] if s["codec_type"] == "video"]
    reference_index = stream_index if 0 <= stream_index < len(available) else 0
    stream, _packets, _frames = video_facts(facts, reference_index)
    time_base = Fraction(stream["time_base"])
    # Missing PTS must be refused, not reconstructed from fps or duration.
    origin = Fraction(int(stream.get("start_pts", 0))) * time_base
    policy = Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae/policy.json"
    limits = json.loads(policy.read_text(encoding="utf-8"))["limits"]
    return run({
        "phaseToken": "a" * 32,
        "sourceFd": os.open(clip.path, os.O_RDONLY),
        "outputDir": str(output_dir),
        "timeline": {
            "streamIndex": stream_index,
            "origin": rational_object(origin),
            "sectionOffset": rational_object(Fraction(0)),
        },
        "requests": requests if requests is not None else [
            {"chapterIndex": 0, "frameId": "authored-temporal-frame", "startMs": start_ms, "endMs": end_ms}
        ],
        "limits": limits,
    })


def test_encoded_temporal_observer_preserves_actual_packet_timeline(encoded_temporal_clip):
    clip, facts = encoded_temporal_clip
    observation = observe_container(clip.path)
    _assert_packet_observation(observation, facts)
    assert observation.input_presentation_sequence_sha256 == _independent_mapping_hash(
        "presentation/v1", observation.extra["presentation"],
    )


def test_encoded_negative_origin_rewinds_same_source_for_later_windows(tmp_path):
    from temporal_display_fixtures import assert_encoded_properties, build_temporal_clip, probe_clip

    clip = build_temporal_clip(tmp_path / "input", "negative_origin")
    facts = probe_clip(clip.path)
    assert_encoded_properties(clip, facts)
    result = _run_real_temporal_worker(clip, facts, tmp_path / "output", requests=[
        {"chapterIndex": 0, "startMs": 0, "endMs": 1},
        {"chapterIndex": 1, "startMs": 101, "endMs": 301},
    ])
    assert result["status"] == "ok"
    assert [f["decodedPts"] for f in result["frames"]] == ["-400", "-200"]
    assert [f["timelineTime"] for f in result["frames"]] == [
        rational_object(Fraction(0)), rational_object(Fraction(1, 5)),
    ]
    assert [f["pixelSha256"] for f in result["frames"]] == [
        hashlib.sha256(clip.authored_rgb[i]).hexdigest() for i in (0, 2)
    ]
    assert result["counters"]["decodedFrames"] == 7
    assert result["counters"]["pngCount"] == 2


@pytest.mark.parametrize("start_ms,end_ms", [(101, 301), (0, 300), (0, 1)])
def test_encoded_temporal_worker_selects_real_pts_and_pixels(encoded_temporal_clip, tmp_path, start_ms, end_ms):
    from temporal_display_fixtures import independent_rgb_hashes, video_facts

    clip, facts = encoded_temporal_clip
    stream, _packets, frames = video_facts(facts)
    time_base = Fraction(stream["time_base"])
    origin = int(stream["start_pts"]) * time_base
    times = [int(f["pts"]) * time_base - origin for f in frames]
    midpoint = Fraction(start_ms + end_ms, 2000)
    eligible = [i for i, t in enumerate(times) if Fraction(start_ms, 1000) <= t < Fraction(end_ms, 1000)]
    expected = min(eligible, key=lambda i: (abs(times[i] - midpoint), times[i], i))
    rgb_hashes = independent_rgb_hashes(clip)
    if clip.kind != "b_reorder":
        assert rgb_hashes == [hashlib.sha256(rgb).hexdigest() for rgb in clip.authored_rgb]
    result = _run_real_temporal_worker(clip, facts, tmp_path, start_ms=start_ms, end_ms=end_ms)
    assert result["status"] == "ok"
    selected, = result["frames"]
    assert selected["decodedPts"] == str(frames[expected]["pts"])
    assert selected["timeBase"] == rational_object(time_base)
    assert selected["timelineTime"] == rational_object(times[expected])
    assert selected["pixelSha256"] == rgb_hashes[expected]
    assert selected["streamIndex"] == 0
    assert selected["timelineTime"] != rational_object(midpoint)
    png = (tmp_path / selected["pngFilename"]).read_bytes()
    assert selected["pngSha256"] == hashlib.sha256(png).hexdigest()
    assert selected["byteLength"] == len(png)
    from navia_runtime.modules.media_companion.display_representation.pixels import decode_png_rgb24

    rgb, width, height = decode_png_rgb24(png)
    assert (width, height) == (64, 48)
    assert hashlib.sha256(rgb.tobytes()).hexdigest() == rgb_hashes[expected]


def test_encoded_missing_pts_is_refused_without_fps_inference(tmp_path):
    import av
    import time

    from temporal_display_fixtures import assert_encoded_properties, build_temporal_clip, probe_clip
    from navia_runtime.modules.media_companion.display_representation.worker import WorkerError, _decode_window

    clip = build_temporal_clip(tmp_path / "input", "missing_pts")
    facts = probe_clip(clip.path)
    assert_encoded_properties(clip, facts)
    with pytest.raises(TimelineProvenanceError) as observed:
        observe_container(clip.path)
    assert observed.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert str(observed.value) == "the container has no supported structural timeline proof"
    with pytest.raises(WorkerError) as decoded:
        _run_real_temporal_worker(clip, facts, tmp_path / "output", start_ms=0, end_ms=300)
    assert decoded.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    # Raw elementary video can be unseekable before its missing PTS is read.
    assert decoded.value.detail in {
        "frame without presentation timestamp",
        "the mapped stream start is unavailable",
        "the mapped stream cannot be sought",
    }
    assert not list((tmp_path / "output").glob("*.png"))
    # Independently exercise the real sequential decoder to prove the PTS
    # refusal itself even when the full worker refused the seek first.
    with av.open(str(clip.path)) as container:
        stream = container.streams.video[0]
        with pytest.raises(WorkerError) as scanned:
            _decode_window(
                container, stream, {"startMs": 0, "endMs": 300},
                Fraction(0), Fraction(0), Fraction(stream.time_base),
                {"totalDecodedFrames": 32768, "chapterDecodeMilliseconds": 30000},
                {"decodedFrames": 0, "decodeAttempts": 0}, 0, time.monotonic(),
            )
        assert scanned.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
        assert scanned.value.detail == "frame without presentation timestamp"


@pytest.fixture(scope="module")
def encoded_multistream_clip(tmp_path_factory):
    from temporal_display_fixtures import build_multistream_clip, independent_rgb_hashes, probe_clip, video_facts

    clip = build_multistream_clip(tmp_path_factory.mktemp("temporal-multistream"))
    facts = probe_clip(clip.path)
    assert [s["codec_type"] for s in facts["streams"]] == ["video", "video"]
    for video_index in (0, 1):
        stream, packets, frames = video_facts(facts, video_index)
        assert len(packets) == len(frames) == 12
        assert [int(f["pts"]) * Fraction(stream["time_base"]) for f in frames] == list(clip.authored_times)
    hashes = [independent_rgb_hashes(clip, i) for i in (0, 1)]
    assert hashes[0] != hashes[1], "tracks must have distinct actual decoded pixels"
    assert hashes[1] == [hashlib.sha256(rgb).hexdigest() for rgb in clip.authored_rgb]
    return clip, facts, hashes


@pytest.mark.parametrize("stream_index", [0, 1])
def test_encoded_multistream_observer_binds_only_selected_track(encoded_multistream_clip, stream_index):
    clip, facts, _hashes = encoded_multistream_clip
    observation = observe_container(clip.path, stream_index=stream_index)
    _assert_packet_observation(observation, facts, stream_index)
    assert observation.audio_stream_index is None
    assert observation.audio_output_origin is None


@pytest.mark.parametrize("stream_index", [0, 1])
def test_encoded_multistream_worker_selects_exact_track_pixels(encoded_multistream_clip, tmp_path, stream_index):
    clip, facts, hashes = encoded_multistream_clip
    result = _run_real_temporal_worker(clip, facts, tmp_path, stream_index=stream_index)
    selected, = result["frames"]
    assert selected["streamIndex"] == stream_index
    assert selected["decodedPts"] == "200"
    assert selected["timeBase"] == rational_object(Fraction(1, 1000))
    assert selected["timelineTime"] == rational_object(Fraction(1, 5))
    assert selected["pixelSha256"] == hashes[stream_index][2]
    assert selected["pixelSha256"] != hashes[1 - stream_index][2]


def test_encoded_multistream_missing_track_is_exact_refusal(encoded_multistream_clip, tmp_path):
    from navia_runtime.modules.media_companion.display_representation.worker import WorkerError

    clip, facts, _hashes = encoded_multistream_clip
    with pytest.raises(TimelineProvenanceError) as observed:
        observe_container(clip.path, stream_index=2)
    assert observed.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    with pytest.raises(WorkerError) as decoded:
        _run_real_temporal_worker(clip, facts, tmp_path, stream_index=2)
    assert decoded.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert not list(tmp_path.glob("*.png"))


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-provenance-clip")
    return build_lossless_clip(directory, frame_count=12, fps=10)


@pytest.fixture(scope="module")
def remux_clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-remux-clip")
    return build_h264_clip(directory, frame_count=12, fps=10)


@pytest.fixture(scope="module")
def av_clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-provenance-av")
    return build_clip_with_audio(directory, frame_count=12, fps=10, audio_delay_ms=250)


# ----------------------------------------------------------------------
# The frozen digest preimages
# ----------------------------------------------------------------------


def test_the_mapping_hash_uses_the_frozen_domain_and_one_nul():
    """The digest domain, the label and the NUL are exact."""

    value = {"a": 1}
    assert mapping_hash("page/v1", value) == _independent_mapping_hash("page/v1", value)
    assert MAPPING_DOMAIN == "navia/gc-b6ae/mapping/"
    # A different label is a different digest: the labels are domain separated.
    assert mapping_hash("page/v1", value) != mapping_hash("page/v2", value)
    # The NUL is ONE byte and not the two characters of an escape.
    manual = hashlib.sha256(
        b"navia/gc-b6ae/mapping/page/v1" + b"\x00" + b'{"a":1}'
    ).hexdigest()
    assert mapping_hash("page/v1", value) == manual


def test_the_page_identity_preimage_is_exact():
    """The page digest commits the complete source identity."""

    expected = _independent_mapping_hash(
        "page/v1",
        {
            "sourceIdentity": SOURCE_IDENTITY,
            "bvid": "BV11fixture",
            "playbackUnit": "41828944992",
            "part": "p1",
        },
    )
    assert (
        page_identity_hash(
            source_identity=SOURCE_IDENTITY,
            bvid="BV11fixture",
            playback_unit="41828944992",
            part="p1",
        )
        == expected
    )


def test_the_representation_preimage_is_exact():
    """The representation digest commits the selected representation."""

    page = page_identity_hash(
        source_identity=SOURCE_IDENTITY,
        bvid="BV11fixture",
        playback_unit="41828944992",
        part="p1",
    )
    expected = _independent_mapping_hash(
        "representation/v1",
        {
            "pageIdentitySha256": page,
            "videoRepresentationId": "30280",
            "audioRepresentationId": "30216",
            "videoCodec": "avc1",
            "audioCodec": "mp4a",
            "width": 640,
            "height": 360,
        },
    )
    assert (
        selected_representation_hash(
            page_identity_sha256=page,
            video_representation_id="30280",
            audio_representation_id="30216",
            video_codec="avc1",
            audio_codec="mp4a",
            width=640,
            height=360,
        )
        == expected
    )


def test_the_track_preimage_is_exact():
    """The track digest commits the OBSERVED input track."""

    expected = _independent_mapping_hash(
        "track/v1",
        {
            "codec": "avc1",
            "codecExtradataSha256": "1" * 64,
            "timeBase": {"numerator": "1", "denominator": "15360"},
            "streamIndex": 0,
            "samplePayloadSequenceSha256": "2" * 64,
        },
    )
    assert (
        input_track_hash(
            codec="avc1",
            codec_extradata_sha256="1" * 64,
            time_base={"numerator": "1", "denominator": "15360"},
            stream_index=0,
            sample_payload_sequence_sha256="2" * 64,
        )
        == expected
    )


def test_the_remux_preimage_never_uses_a_zero_placeholder():
    """The remux digest commits the executable and the configuration."""

    expected = _independent_mapping_hash(
        "remux/v1",
        {
            "transformClass": "identity",
            "executableSha256": "3" * 64,
            "configurationSha256": _independent_mapping_hash(
                "configuration/v1", {"mode": "full-part-presentation"}
            ),
        },
    )
    assert (
        remux_identity_hash(
            transform_class="identity",
            executable_sha256="3" * 64,
            configuration={"mode": "full-part-presentation"},
        )
        == expected
    )
    # A different configuration is a different identity.
    assert remux_identity_hash(
        transform_class="identity",
        executable_sha256="3" * 64,
        configuration={"mode": "full-part-presentation", "trim": True},
    ) != expected


# ----------------------------------------------------------------------
# The exact time units
# ----------------------------------------------------------------------


def test_the_observed_times_are_in_seconds(clip):
    """The duration is converted from microseconds and the origin from ticks."""

    observation = observe_container(Path(clip["path"]))
    # The clip is 12 frames at 10 fps: 1200 ms.
    assert observation.movie_duration == Fraction(1200, 1000)
    assert observation.input_origin == Fraction(0)
    # The presentation times are the REAL movie times.
    assert observation.packet_count == 12
    assert observation.extra["presentation"][0]["movieTime"] == {"numerator": "0", "denominator": "1"}
    assert observation.extra["presentation"][3]["movieTime"] == {
        "numerator": "3",
        "denominator": "10",
    }


def test_the_identity_presentation_sequences_are_equal(clip):
    """The identity transform carries the SAME movie timeline on both sides."""

    observation = observe_container(Path(clip["path"]))
    assert observation.transform_class == "identity"
    assert (
        observation.input_presentation_sequence_sha256
        == observation.output_presentation_sequence_sha256
    )
    assert observation.input_presentation_sequence_sha256 == mapping_hash(
        "presentation/v1", observation.extra["presentation"]
    )
    assert observation.sample_payload_sequence_sha256 == mapping_hash(
        "payload/v1", observation.extra["payloads"]
    )


def test_the_audio_origin_is_observed(av_clip):
    """The audio origin is the MOVIE time of the first audio sample."""

    observation = observe_container(Path(av_clip["path"]))
    assert observation.audio_stream_index is not None
    # The fixture delays the audio by exactly 250 ms.
    assert observation.audio_output_origin is None
    assert observation.extra["audioFirstMovieTime"] == rational_object(Fraction(250, 1000))


def _mapping_receipt_arguments():
    return {
        "acquisition_record_id": "mar_" + "1" * 32, "source_identity": SOURCE_IDENTITY,
        "page_identity_sha256": "1" * 64, "selected_representation_sha256": "2" * 64,
        "input_track_sha256": "3" * 64, "output_video_sha256": "4" * 64,
        "probe_identity_sha256": "5" * 64, "remux_identity_sha256": "6" * 64,
    }


def test_audio_presence_cannot_become_eligible_without_actual_wav_facts(av_clip):
    from dataclasses import replace

    observation = observe_container(Path(av_clip["path"]))
    assert observation.audio_stream_index is not None
    for changed in (observation, replace(observation, audio_output_origin=Fraction(1, 4)),
                    replace(observation, audio_output_sha256="7" * 64)):
        with pytest.raises(TimelineProvenanceError) as raised:
            build_mapping_receipt(changed, **_mapping_receipt_arguments())
        assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"


def test_explicit_controlled_pcm_wav_digest_and_origin_are_required_together(av_clip, tmp_path):
    import wave

    wav = tmp_path / "actual-extracted-asr.wav"
    command = [require_ffmpeg(), "-nostdin", "-v", "error", "-y", "-i", str(av_clip["path"]),
               "-map", "0:a:0", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "1", str(wav)]
    result = subprocess.run(command, capture_output=True, timeout=60)
    assert result.returncode == 0, result.stderr[-1000:]
    with wave.open(str(wav), "rb") as audio:
        assert (audio.getframerate(), audio.getnchannels(), audio.getsampwidth()) == (48000, 1, 2)
        assert audio.getnframes() == 57600
    digest = hashlib.sha256(wav.read_bytes()).hexdigest()
    observation = observe_container(Path(av_clip["path"]), audio_output_sha256=digest,
                                    audio_output_origin=Fraction(av_clip["audioDelayMs"], 1000))
    receipt = build_mapping_receipt(observation, **_mapping_receipt_arguments())
    assert receipt["audioOutputSha256"] == digest
    assert receipt["audioOutputOrigin"] == rational_object(Fraction(1, 4))


def test_internal_observation_transport_has_strict_metadata_only_shape(clip):
    observation = observe_container(Path(clip["path"]))
    document = serialize_mapping_observation(observation)
    decoded = deserialize_mapping_observation(json.loads(json.dumps(document)))
    assert serialize_mapping_observation(decoded) == document
    assert serialize_mapping_observation(deserialize_mapping_observation(json.dumps(document).encode())) == document
    assert set(decoded.extra) == {"presentation", "payloads", "audioFirstMovieTime"}
    for key, value in (("path", "/not/allowed"), ("url", "https://not-allowed.invalid"), ("text", "not allowed")):
        with pytest.raises(TimelineProvenanceError):
            deserialize_mapping_observation({**document, key: value})
    changed = json.loads(json.dumps(document))
    changed["payloads"][0]["sha256"] = "0" * 64
    with pytest.raises(TimelineProvenanceError):
        deserialize_mapping_observation(changed)
    original = json.dumps(document, separators=(",", ":")).encode()
    for wrong in (
        original.replace(b'"packetCount":12', b'"packetCount":12,"packetCount":12'),
        original.replace(b'"packetCount":12', b'"packetCount":NaN'),
        original.replace(b'"packetCount":12', b'"packetCount":-0'),
        original.replace(b'"packetCount":12', b'"packetCount":9007199254740992'),
        b"\xff" + original,
    ):
        assert wrong != original
        with pytest.raises(TimelineProvenanceError):
            deserialize_mapping_observation(wrong)


def test_pre_mux_observation_comparison_does_not_need_the_source_path(clip, tmp_path):
    source = observe_container(Path(clip["path"]))
    output = tmp_path / "owned-remux.mkv"
    _remux(Path(clip["path"]), output)
    target = observe_container(output)
    compared = compare_observations(deserialize_mapping_observation(serialize_mapping_observation(source)), target)
    assert compared.transform_class == "affine_remux"
    assert compared.input_time_base == source.input_time_base
    assert compared.output_time_base == target.output_time_base
    assert compared.input_presentation_sequence_sha256 == compared.output_presentation_sequence_sha256
    changed = deserialize_mapping_observation(serialize_mapping_observation(target))
    changed.movie_duration += Fraction(1, 1000)
    with pytest.raises(TimelineProvenanceError):
        compare_observations(source, changed)


def test_acquisition_metadata_requires_the_actual_pre_input_observation(clip):
    from dataclasses import replace

    facts = acquisition_observations(output_video_sha256=hashlib.sha256(Path(clip["path"]).read_bytes()).hexdigest(),
                                     audio_representation_id=None, audio_codec=None)
    assert facts.input_observation is None
    assert "input_observation" in facts.missing()
    assert facts.observed_transform_class is None
    assert "observed_transform_class" in facts.missing()
    observed = observe_container(Path(clip["path"]))
    complete = replace(facts, input_observation=observed, observed_transform_class="identity")
    assert complete.input_observation is observed
    assert "input_observation" not in complete.missing()
    assert "observed_transform_class" not in complete.missing()
    assert "observed_transform_class" in replace(complete, observed_transform_class="unknown").missing()


def test_progressive_identity_requires_unchanged_stream_coordinates(clip):
    from dataclasses import replace

    source = observe_container(Path(clip["path"]))
    verified = compare_observations(source, source, transform_class="identity")
    assert verified.transform_class == "identity"
    with pytest.raises(TimelineProvenanceError):
        compare_observations(source, replace(source, output_origin=Fraction(1, 4)), transform_class="identity")
    for invalid in (None, "unknown", [], {}, True):
        with pytest.raises(TimelineProvenanceError):
            compare_observations(source, source, transform_class=invalid)


def test_split_video_mux_keeps_video_proof_and_explicit_wav_binding(av_clip, tmp_path):
    input_video = tmp_path / "actual-video-only.mp4"
    _remux(Path(av_clip["path"]), input_video, "-map", "0:v:0", "-an")
    pre = observe_container(input_video)
    post = observe_container(Path(av_clip["path"]))
    assert pre.audio_stream_index is None and post.audio_stream_index is not None
    assert post.movie_duration > pre.movie_duration
    partial = compare_observations(pre, post)
    assert partial.extra["presentation"] == pre.extra["presentation"]
    assert partial.movie_duration == post.movie_duration
    assert partial.audio_output_sha256 is None and partial.audio_output_origin is None
    with pytest.raises(TimelineProvenanceError):
        build_mapping_receipt(partial, **_mapping_receipt_arguments())
    with pytest.raises(TimelineProvenanceError):
        compare_observations(pre, post, transform_class="identity")
    wav = tmp_path / "actual-mux-asr.wav"
    completed = subprocess.run(
        [require_ffmpeg(), "-nostdin", "-v", "error", "-y", "-i", str(av_clip["path"]),
         "-map", "0:a:0", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "1", str(wav)],
        capture_output=True, timeout=60,
    )
    assert completed.returncode == 0, completed.stderr[-1000:]
    wav_sha = hashlib.sha256(wav.read_bytes()).hexdigest()
    verified = compare_observations(pre, post, audio_output_sha256=wav_sha,
                                    audio_output_origin=Fraction(av_clip["audioDelayMs"], 1000))
    receipt = build_mapping_receipt(verified, **_mapping_receipt_arguments())
    assert receipt["audioOutputSha256"] == wav_sha
    assert receipt["audioOutputOrigin"] == rational_object(Fraction(1, 4))
    assert receipt["movieDuration"] == rational_object(post.movie_duration)
    with pytest.raises(TimelineProvenanceError):
        compare_observations(pre, post, audio_output_sha256=wav_sha)


def test_actual_non_affine_mp4_edit_is_explicitly_unsupported(tmp_path):
    from temporal_display_fixtures import build_temporal_clip, change_authored_mp4_edit_rate

    clip = build_temporal_clip(tmp_path, "cfr_30000_1001")
    assert observe_container(clip.path).packet_count == 12
    change_authored_mp4_edit_rate(clip.path)
    with pytest.raises(TimelineProvenanceError) as raised:
        observe_container(clip.path)
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert raised.value.message == "non-affine MP4 edit rate is unsupported"


def test_actual_mp4_packet_with_two_access_units_is_explicitly_unsupported(tmp_path):
    from temporal_display_fixtures import build_multi_access_unit_clip

    original, changed = build_multi_access_unit_clip(tmp_path)
    assert observe_container(original.path).packet_count == 12
    with pytest.raises(TimelineProvenanceError) as raised:
        observe_container(changed)
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert raised.value.message == "container packets do not map one-to-one to encoded access units"


@pytest.mark.parametrize("discontinuous", [False, True])
def test_actual_fragmented_avc_has_explicit_sample_mapping(tmp_path, discontinuous):
    from temporal_display_fixtures import (
        TemporalClip, assert_encoded_properties, authored_mp4_boxes,
        build_temporal_clip, change_authored_fragment_decode_origin, probe_clip,
    )

    original = build_temporal_clip(tmp_path, "cfr_30000_1001")
    fragmented = tmp_path / "fragmented-full-part.mp4"
    _remux(original.path, fragmented, "-movflags", "+frag_keyframe+empty_moov+default_base_moof",
           "-frag_duration", "100000")
    boxes = list(authored_mp4_boxes(fragmented.read_bytes()))
    assert sum(kind == b"moof" for kind, _, _ in boxes) >= 2
    changed = TemporalClip(fragmented, original.kind, original.authored_times, original.authored_rgb, original.authored_yuv)
    assert_encoded_properties(changed, probe_clip(fragmented))
    if discontinuous:
        change_authored_fragment_decode_origin(fragmented)
        with pytest.raises(TimelineProvenanceError) as raised:
            observe_container(fragmented)
        assert raised.value.message == "discontinuous MP4 fragment timing is unsupported"
    else:
        source = observe_container(original.path)
        target = observe_container(fragmented)
        assert target.packet_count == 12
        compared = compare_observations(source, target)
        assert compared.input_presentation_sequence_sha256 == compared.output_presentation_sequence_sha256


# ----------------------------------------------------------------------
# The remux proof
# ----------------------------------------------------------------------


def _remux(source: Path, destination: Path, *extra: str) -> None:
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(source),
        "-c",
        "copy",
        *extra,
        str(destination),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    assert completed.returncode == 0, completed.stderr[-400:]


def test_an_affine_remux_keeps_the_movie_timeline(remux_clip, tmp_path):
    """A stream copy that keeps the movie timeline is proved."""

    output = tmp_path / "remux.mp4"
    _remux(Path(remux_clip["path"]), output, "-video_track_timescale", "1000")
    observation = compare_affine_remux(Path(remux_clip["path"]), output)
    assert observation.transform_class == "affine_remux"
    assert (
        observation.input_presentation_sequence_sha256
        == observation.output_presentation_sequence_sha256
    )


def test_a_timestamp_shift_that_keeps_the_movie_timeline_is_proved(remux_clip, tmp_path):
    """A timestamp shift with a matching edit origin keeps the movie timeline."""

    output = tmp_path / "shifted.mp4"
    _remux(Path(remux_clip["path"]), output, "-output_ts_offset", "0.25")
    observation = compare_affine_remux(Path(remux_clip["path"]), output)
    assert observation.transform_class == "affine_remux"
    assert (
        observation.input_presentation_sequence_sha256
        == observation.output_presentation_sequence_sha256
    )


def test_a_trimmed_remux_is_refused(remux_clip, tmp_path):
    """A remux that REMOVES the head of the track changes the movie timeline."""

    output = tmp_path / "trimmed.mp4"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-ss",
        "0.25",
        "-i",
        str(remux_clip["path"]),
        "-c",
        "copy",
        str(output),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    assert completed.returncode == 0, completed.stderr[-400:]
    with pytest.raises(TimelineProvenanceError):
        compare_affine_remux(Path(remux_clip["path"]), output)


def test_a_re_encoded_remux_is_refused(remux_clip, tmp_path):
    """A remux that changed the payloads is refused."""

    output = tmp_path / "reencoded.mkv"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(remux_clip["path"]),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "gbrp",
        str(output),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    assert completed.returncode == 0, completed.stderr[-400:]
    with pytest.raises(TimelineProvenanceError):
        compare_affine_remux(Path(remux_clip["path"]), output)


# ----------------------------------------------------------------------
# The real identity: no placeholder is ever written
# ----------------------------------------------------------------------


def test_a_receipt_without_observations_is_never_written(tmp_path, clip):
    """The acquisition identity is never invented."""

    composition = DisplayComposition(tmp_path)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    entry = composition.cache.get_or_create(
        SOURCE_IDENTITY, lambda destination: destination.write_bytes(b"media")
    )
    assert entry is not None
    assert composition.input_authority.record_portal_consumption(
        TASK_ID, source_identity=SOURCE_IDENTITY, cache=composition.cache
    ) is None
    assert composition.input_authority.load_source_consumption(TASK_ID) is None


def test_a_receipt_with_incomplete_observations_is_never_written(tmp_path):
    """A missing observation leaves the task without a receipt."""

    composition = DisplayComposition(tmp_path)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    composition.cache.get_or_create(
        SOURCE_IDENTITY, lambda destination: destination.write_bytes(b"media")
    )
    observations = acquisition_observations(output_video_sha256="4" * 64)
    broken = AcquisitionObservations(
        **{
            **{
                field: getattr(observations, field)
                for field in observations.__dataclass_fields__
            },
            "acquisition_record_id": "",
        }
    )
    assert broken.missing() == ["acquisition_record_id", "input_observation", "observed_transform_class"]
    assert composition.input_authority.record_portal_consumption(
        TASK_ID,
        source_identity=SOURCE_IDENTITY,
        cache=composition.cache,
        observations=broken,
    ) is None


def test_display_composition_records_actual_no_audio_mapping_sidecar(tmp_path, clip):
    """Lifetime isolation still supplies a strict, actually observed source mapping."""
    import hashlib
    import shutil

    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import probe_identity

    composition = DisplayComposition(tmp_path)

    def produce(destination: Path) -> None:
        shutil.copyfile(Path(clip["path"]), destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.publish_task()
    receipt = composition.input_authority.load_source_consumption(TASK_ID)
    mapping = composition.input_authority.load_mapping_receipt(TASK_ID)
    assert receipt is not None
    assert mapping is not None
    expected_sha256 = hashlib.sha256(Path(clip["path"]).read_bytes()).hexdigest()
    assert receipt["sourceMediaSha256"] == mapping["outputVideoSha256"] == expected_sha256
    assert receipt["probeIdentitySha256"] == mapping["probeIdentitySha256"] == probe_identity()
    assert receipt["timelineMapping"] == timeline_mapping_from_receipt(mapping)
    assert mapping["audioStreamIndex"] is None
    assert mapping["audioOutputSha256"] is None
    assert mapping["transformClass"] == "identity"
    assert mapping["packetCount"] == observe_container(Path(clip["path"])).packet_count


def test_the_receipt_carries_the_observed_identities(tmp_path, clip, monkeypatch):
    """The receipt binds the real acquisition, page, representation and track."""

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as provenance
    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.proof_context import finalize_acquisition_proof
    from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority

    probe_sha256 = provenance.probe_identity()
    budget = provenance.start_observation_budget()
    initial = provenance.export_observation_budget(budget)
    pre_input = observe_container(Path(clip["path"]), _budget=budget)
    input_document = serialize_mapping_observation(pre_input, _budget=budget)
    completed = provenance.export_observation_budget(budget)
    composition = DisplayComposition(tmp_path)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    def produce(destination: Path) -> None:
        import shutil as _shutil

        _shutil.copyfile(Path(clip["path"]), destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    observations = acquisition_observations(
        source_identity=SOURCE_IDENTITY,
        output_video_sha256=str(entry["contentSha256"]),
        input_observation=pre_input,
        observed_transform_class="identity",
        audio_representation_id=None,
        audio_codec=None,
        probe_identity_sha256=probe_sha256,
    )
    context = {
        "acquisitionRecordId": observations.acquisition_record_id,
        "dependencyGeneration": observations.dependency_generation,
        "consentRevision": observations.consent_revision,
    }
    proved, final_budget = finalize_acquisition_proof(
        pending={
            "sourceIdentity": SOURCE_IDENTITY, "context": context, "entry": entry,
            "identity": MediaIdentity(
                "bilibili", observations.bvid, observations.playback_unit, observations.part,
                1, 1, float(pre_input.movie_duration),
            ),
            "lineage": {
                "transformClass": "identity",
                "transport": {
                    "inputObservation": input_document, "inputAudioObservation": None,
                    "configuration": {"mode": "identity", "remux": False},
                    "initialBudget": initial, "completedBudget": completed,
                },
            },
        },
        source_path=composition.cache.root / entry["filename"],
        selected={"video": {
            "formatId": observations.video_representation_id, "videoCodec": pre_input.codec,
            "width": pre_input.width, "height": pre_input.height,
        }},
        wav_path=None, wav_sha256=None, audio_output_pts=None,
        probe_sha256=probe_sha256, ffmpeg_sha256=probe_sha256,
    )
    assert composition.cache.bind_acquisition_receipt(
        SOURCE_IDENTITY, cache_entry_generation=entry["cacheEntryGeneration"],
        content_sha256=entry["contentSha256"], byte_length=entry["byteLength"],
        task_id=TASK_ID, acquisition_record_id=observations.acquisition_record_id,
        dependency_generation=observations.dependency_generation,
        consent_revision=observations.consent_revision, receipt=proved,
        deadline_check=final_budget.check,
    )
    composition.store.reserve_source_authority(
        SOURCE_IDENTITY, TASK_ID, "bilibili", "owned-provenance-fixture", observations.consent_revision,
    )
    authority = MediaInputAuthority(
        task_store=composition.store, private_root=composition.private_root,
        generation_resolver=lambda task_id: observations.dependency_generation if task_id == TASK_ID else None,
    )

    def no_reprobe(*args, **kwargs):
        pytest.fail("finalized receipt consumption must not re-probe the container")

    monkeypatch.setattr(provenance, "observe_container", no_reprobe)
    receipt = authority.record_portal_consumption(
        TASK_ID,
        source_identity=SOURCE_IDENTITY,
        cache=composition.cache,
        mapping_receipt=proved,
        acquisition_record_id=observations.acquisition_record_id,
        dependency_generation=observations.dependency_generation,
        consent_revision=observations.consent_revision,
        probe_identity_sha256=probe_sha256,
    )
    assert receipt is not None
    assert receipt["acquisitionRecordId"] == observations.acquisition_record_id
    assert receipt["dependencyGeneration"] == observations.dependency_generation
    assert receipt["probeIdentitySha256"] == observations.probe_identity_sha256
    # The mapping receipt is kept beside the consumption receipt.
    mapping = authority.load_mapping_receipt(TASK_ID)
    assert mapping is not None
    assert mapping["policyId"] == ADAPTER_MODE
    assert mapping["pageIdentitySha256"] == observations.page_identity_sha256()
    assert mapping["selectedRepresentationSha256"] == observations.selected_representation_sha256()
    assert mapping["outputVideoSha256"] == observations.output_video_sha256
    assert mapping["inputTrackSha256"] != mapping["outputVideoSha256"]
    assert mapping["remuxIdentitySha256"] != "0" * 64
    # The timeline mapping is derived from the proved receipt.
    timeline = timeline_mapping_from_receipt(mapping)
    assert timeline["mappingReceiptSha256"]
    assert timeline["origin"] == mapping["outputOrigin"]


def test_the_receipt_is_refused_when_the_container_cannot_be_observed(tmp_path, clip):
    """An unobservable source leaves the task without a receipt."""

    pre_input = observe_container(Path(clip["path"]))
    composition = DisplayComposition(tmp_path)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    composition.cache.get_or_create(
        SOURCE_IDENTITY, lambda destination: destination.write_bytes(b"not-a-media-file")
    )
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    observations = acquisition_observations(
        output_video_sha256=str(entry["contentSha256"]), input_observation=pre_input,
        observed_transform_class="identity", audio_representation_id=None, audio_codec=None,
    )
    assert composition.input_authority.record_portal_consumption(
        TASK_ID,
        source_identity=SOURCE_IDENTITY,
        cache=composition.cache,
        observations=observations,
    ) is None


def test_the_build_receipt_refuses_a_missing_observation(clip):
    """The receipt owner refuses an identity that was not observed."""

    observation = observe_container(Path(clip["path"]))
    with pytest.raises(TimelineProvenanceError):
        build_mapping_receipt(
            observation,
            acquisition_record_id="",
            source_identity=SOURCE_IDENTITY,
            page_identity_sha256="6" * 64,
            selected_representation_sha256="7" * 64,
            input_track_sha256="8" * 64,
            output_video_sha256="9" * 64,
            probe_identity_sha256="a" * 64,
            remux_identity_sha256="b" * 64,
        )


# ----------------------------------------------------------------------
# The audio to movie offset
# ----------------------------------------------------------------------


def test_the_transcript_times_are_translated_by_the_proved_offset():
    """The transcript local seconds move onto the movie timeline."""

    from navia_runtime.modules.media_companion.product_materializer import (
        MediaProductMaterializer,
    )

    class _Store:
        pass

    class _Projection:
        def get(self, task_id):
            # The SELECTED route owner reads the route of the projection:
            # this fixture selects the WAV-local ASR route, so the proved
            # offset is applied once.
            return {
                "taskId": task_id,
                "sourceIdentity": "portal:bilibili:BV11owned:41828944992:p1",
                "state": "succeeded",
                "terminal": True,
                "route": "credentialed_media_asr",
                "segments": [],
            }

    materializer = MediaProductMaterializer(
        _Store(),
        _Projection(),
        "/tmp/navia-b6ae-c-unused",
        audio_origin_resolver=lambda task_id: 250,
    )
    segments = [{"startMs": 0, "endMs": 100, "text": "a"}]
    translated = materializer._translated_segments(TASK_ID, segments)
    assert translated == [{"startMs": 250, "endMs": 350, "text": "a"}]
    # The original segments are never mutated in place.
    assert segments == [{"startMs": 0, "endMs": 100, "text": "a"}]


def test_an_unproved_offset_keeps_the_legacy_times():
    """A task without a proved mapping keeps its legacy times."""

    from navia_runtime.modules.media_companion.product_materializer import (
        MediaProductMaterializer,
    )

    class _Store:
        pass

    materializer = MediaProductMaterializer(
        _Store(), None, "/tmp/navia-b6ae-c-unused"
    )
    segments = [{"startMs": 10, "endMs": 20, "text": "a"}]
    assert materializer._translated_segments(TASK_ID, segments) == segments


def test_the_rational_object_is_reduced_and_canonical():
    """The exact times are reduced decimal rationals."""

    assert rational_object(Fraction(2, 4)) == {"numerator": "1", "denominator": "2"}
    assert rational_object(Fraction(0, 5)) == {"numerator": "0", "denominator": "1"}
    assert rational_object(Fraction(-3, 6)) == {"numerator": "-1", "denominator": "2"}
