"""Finalize one active acquisition's ephemeral mapping proof, then discard it."""

from __future__ import annotations

from fractions import Fraction
from pathlib import Path
import hashlib
import wave

from . import timeline_provenance as timeline
from .video_codec import observed_video_codec_for_declaration
from ..display_representation.contracts import CONTRACT_SCHEMA_IDS, canonical_bytes, package
from ..display_representation.contracts import validate_mapping_receipt


def finalize_acquisition_proof(*, pending: dict, source_path: Path, selected: dict,
                               wav_path: Path | None, wav_sha256: str | None,
                               audio_output_pts: Fraction | None, probe_sha256: str,
                               ffmpeg_sha256: str, expected_audio_profile="exact-v1",
                               extraction_observation: dict | None = None) -> tuple[dict, object]:
    """Only called by the downloader's owned active acquisition context.

    No sample vector leaves this function's active context. A completed receipt
    belongs to its original acquisition; a new cache consumer cannot retag it.
    """
    lineage = pending["lineage"]
    transport = lineage["transport"]
    # The PRIVATE single-container profile: it is an explicit, versioned
    # eligibility evidence and never a skipped comparison.  Every provided
    # declaration must still match and an explicit absence or a conflict
    # still refuses.
    profile = lineage.get("selectionProfile") == "single-container-audio-unknown/v1"
    declaration = lineage.get("selectedDeclaration") or {}
    budget = timeline.import_completed_observation_budget(transport["initialBudget"], transport["completedBudget"])
    if extraction_observation is not None:
        budget.encode({"input": transport, "extraction": extraction_observation})
    else:
        budget.encode(transport)
    before = timeline.deserialize_mapping_observation(transport["inputObservation"], _budget=budget)
    after, after_document = timeline.observe_container(
        source_path, _budget=budget, require_single_av=profile, _return_serialized=True,
    )
    audio_origin = audio_output_pts - after.output_origin if audio_output_pts is not None else None
    video_selection = selected["video"]
    if (video_selection["width"], video_selection["height"]) != (before.width, before.height):
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected video dimensions were not observed")
    # The OBSERVED-codec scalar stays its own name: `declaration` is the
    # ORIGINAL selection document and the single-container branch below still
    # answers a question about that document.
    selected_video_codec = video_selection["videoCodec"]
    if selected_video_codec != before.codec and observed_video_codec_for_declaration(selected_video_codec) != before.codec:
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected video codec was not observed")
    transform = lineage["transformClass"]
    actual_audio = None
    audio_timing = None
    input_audio_document = transport["inputAudioObservation"]
    if input_audio_document is not None:
        if after.audio_stream_index is None or wav_path is None or audio_origin is None or wav_sha256 is None:
            raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the actual selected audio has no complete WAV observation")
        input_audio = timeline.deserialize_audio_observation(input_audio_document, _budget=budget)
        if input_audio.timing_profile != expected_audio_profile:
            raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected audio profile differs")
        actual_audio, actual_audio_document, observed_native_clock = timeline.observe_audio_container(
            source_path, _budget=budget, timing_profile=expected_audio_profile, _with_native_clock=True)
        if profile:
            # The ORIGINAL declaration carried NO audio codec: the actual
            # audio is admitted ONLY under that qualified declaration and
            # the COMPLETE proof below still applies unchanged.
            if declaration.get("audioCodec") is not None:
                raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the declared audio codec contradicts the profile")
        else:
            audio_codec = str(selected.get("audio", {}).get("audioCodec", ""))
            if audio_codec != actual_audio.codec and not (actual_audio.codec == "aac" and audio_codec.startswith("mp4a.")):
                raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected audio representation was not observed")
        timeline._compare_validated_audio(
            input_audio, actual_audio, input_audio_document, actual_audio_document,
            input_video_origin=before.input_origin,
            output_video_origin=after.output_origin, _budget=budget,
        )
        if timeline.hash_observed_file(wav_path, budget) != wav_sha256:
            raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the extracted WAV bytes changed")
        # The extraction owner records the first final 16 kHz PCM sample.
        # Its start is the decoded (priming-trimmed) start rescaled to that
        # output clock, never the first encoded AAC packet.
        scaled = actual_audio.first_decoded_time * 16000
        numerator, denominator = scaled.numerator, scaled.denominator
        first_sample = ((abs(numerator) * 2 + denominator) // (2 * denominator)) * (1 if numerator >= 0 else -1)
        if expected_audio_profile == "bounded-audio-10ms/v3":
            from .audio_timing import _build_summary
            from ..display_representation.rational import to_fraction

            if (not isinstance(extraction_observation, dict) or not extraction_observation.get("frames")
                    or to_fraction(extraction_observation["frames"][0]["pts"]) != audio_output_pts):
                raise ValueError("The actual extraction origin is not bound")
            reader = timeline._ObservedReader(wav_path, budget)
            digest = hashlib.sha256()
            try:
                with wave.open(reader, "rb") as wav:
                    if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getcomptype()) != (16000, 1, 2, "NONE"):
                        raise ValueError("The actual WAV format differs")
                    wav_samples, consumed = wav.getnframes(), 0
                    while data := wav.readframes(8192):
                        budget.check()
                        consumed += len(data)
                        digest.update(data)
                    if consumed != wav_samples * 2:
                        raise ValueError("The WAV sample data is incomplete")
            finally:
                reader.close()
            budget.check()
            audio_timing = _build_summary(
                actual_audio, extraction_observation, movie_origin=after.output_origin,
                wav_samples=wav_samples, wav_pcm_sha256=digest.hexdigest(), executable_sha256=ffmpeg_sha256,
                observed_native_clock=observed_native_clock,
                observation_budget=budget,
            )
            budget.check()
        elif audio_origin != Fraction(first_sample, 16000) - after.output_origin:
            raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the resampled WAV origin is not proved")
    elif after.audio_stream_index is not None:
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected input audio was not observed")
    elif selected.get("audio") is not None:
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the selected audio stream is absent")
    verified = timeline._compare_validated_video(
        before, after, transport["inputObservation"], after_document,
        transform_class=transform, audio_output_sha256=wav_sha256,
        audio_output_origin=audio_origin, budget=budget,
    )
    entry, context = pending["entry"], pending["context"]
    if timeline.hash_observed_file(source_path, budget) != entry["contentSha256"]:
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the actual output changed before proof publication")
    identity = pending["identity"]
    page = timeline.page_identity_hash(source_identity=pending["sourceIdentity"], bvid=identity.media_id,
                                       playback_unit=identity.playback_unit_id, part=identity.part_id)
    representation = timeline.selected_representation_hash(
        page_identity_sha256=page, video_representation_id=selected["video"]["formatId"],
        audio_representation_id=(
            selected["video"]["formatId"] if profile
            else selected.get("audio", {}).get("formatId")
        ),
        video_codec=before.codec, audio_codec=actual_audio.codec if actual_audio else None,
        width=before.width, height=before.height,
    )
    configuration = transport["configuration"]
    receipt = timeline.build_mapping_receipt(
        verified, acquisition_record_id=context["acquisitionRecordId"], source_identity=pending["sourceIdentity"],
        page_identity_sha256=page, selected_representation_sha256=representation,
        input_track_sha256=timeline.input_track_hash(
            codec=before.codec, codec_extradata_sha256=before.codec_extradata_sha256,
            time_base=timeline.rational_object(before.input_time_base), stream_index=before.stream_index,
            sample_payload_sequence_sha256=before.sample_payload_sequence_sha256,
        ),
        output_video_sha256=entry["contentSha256"], probe_identity_sha256=probe_sha256,
        remux_identity_sha256=timeline.remux_identity_hash(
            transform_class=transform,
            executable_sha256=ffmpeg_sha256 if transform == "affine_remux" else probe_sha256,
            configuration=configuration,
        ), audio_timing=audio_timing, _budget=budget,
    )
    validate_mapping_receipt(receipt)
    budget.encode(receipt)
    budget.check()
    if len(canonical_bytes(receipt)) > 32768:
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "the finalized receipt is not bounded")
    return receipt, budget
