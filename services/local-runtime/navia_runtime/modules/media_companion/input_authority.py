"""The ONE composition point between an acquisition input and the grounded
comprehension chain.

The Stage B chain may consume EITHER an automatic acquisition OR an explicit
local import, but always under ONE exact acquisition task and source identity.
This module is that single place: it resolves the authoritative input facts of
a task and refuses anything that does not belong to it.

It never infers an identity from a file name, a digest, a similarity or a test
seed, and it introduces no second orchestrator: it only READS the durable
owners (the task store's source authority, the local-import store and the
coordinator's binding) and VERIFIES that they agree.

The current dependency generation is NOT read from a global map. It is supplied
by the dependency manager itself, which is the only owner of a verified
snapshot, and a task that has no verifiable CURRENT generation is refused
before any Provider is asked.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import stat
from contextvars import ContextVar
from datetime import UTC, datetime
from fractions import Fraction
from pathlib import Path
from typing import Any, Callable

from .source_lifetime import parse_source_lifetime

from .local_import.binding import (
    SOURCE_MISMATCH_CODE,
    LocalImportBinding,
    resolve_binding,
    source_identity_parts,
    verify_binding,
)
from .local_import.store import LocalMediaImportStore

#: The existing Stage B failure code for a revision that moved.
REVISION_CONFLICT_CODE = "V3510B_TASK_REVISION_CONFLICT"
#: The existing media failure code for a dependency generation that cannot be
#: verified right now. It is reused; no inventory is edited.
DEPENDENCY_NOT_READY_CODE = "V3_MEDIA_DEPENDENCY_NOT_READY"

ROUTE_AUTOMATIC = "automatic_acquisition"
ROUTE_LOCAL = "explicit_local_media_asr"

#: The INVOCATION-SCOPED collector of the structural source facts.
#:
#: It is bound to ONE validation pipeline and it is reset in a finally.  It
#: is NEVER a cache on the authority: a later call can never mutate an
#: earlier result and two independent contexts never share an observation.
_SOURCE_FACT_COLLECTOR: ContextVar[dict[str, str] | None] = ContextVar(
    "navia_source_fact_collector", default=None
)


class MediaInputAuthority:
    """Resolve and verify the input provenance of a task.

    The task store owns the source authority, the local-import store owns the
    local binding, the coordinator owns the in-flight acquisition and the
    dependency manager owns the current generation. This class composes them
    into one verdict.
    """

    def __init__(
        self,
        *,
        task_store: Any,
        local_import_store: Any = None,
        coordinator: Any = None,
        generation_resolver: Callable[[str], str | None] | None = None,
        private_root: str | Path | None = None,
        transcript_audio_resolver: Callable[[str], Any] | None = None,
    ) -> None:
        self._task_store = task_store
        self._local_import_store = local_import_store
        self._coordinator = coordinator
        self._generation_resolver = generation_resolver
        self._private_root = Path(private_root) if private_root else None
        self._transcript_audio_resolver = transcript_audio_resolver

    # -- composition ---------------------------------------------------------

    @classmethod
    def for_task_store(cls, task_store: Any) -> "MediaInputAuthority":
        """The authority composed from the durable owners of ONE Runtime.

        The local-import store lives in the SAME Runtime database as the task
        store, so the durable binding of a task is read from that database.

        This composition carries NO generation resolver: a local input can
        therefore never be verified against a CURRENT dependency generation
        here, and the local route is refused before the Provider. The
        production composition in `navia_runtime/app.py` supplies the
        manager-owned resolver.
        """
        return cls(
            task_store=task_store,
            local_import_store=LocalMediaImportStore(task_store.db_path),
        )

    # -- source consumption receipt (GC-B6AE) ---------------------------------

    def _receipt_path(self, task_id: str, source_binding_id: str) -> Path:
        if self._private_root is None:
            raise ValueError("the input authority has no private root for source receipts")
        return (
            self._private_root
            / "source-consumption"
            / task_id
            / f"{source_binding_id}.json"
        )

    def record_source_consumption(
        self,
        task_id: str,
        *,
        source_binding_id: str,
        acquisition_record_id: str,
        cache_entry_generation: str,
        source_media_sha256: str,
        byte_length: int,
        created_at_utc: str,
        expires_at_utc: str,
        consent_revision: int,
        dependency_generation: str,
        probe_identity_sha256: str,
        stream_index: int,
        timeline_mapping: dict[str, Any],
        mapping_receipt: dict[str, Any] | None = None,
        producer_trace: Any = None,
    ) -> dict[str, Any]:
        """Record the receipt of an *actual* raw input consumption.

        The receipt is written when the raw bytes are really read, never
        because a caller asserted an identity.  The local import route is
        not supported by the new display operation and is refused here.
        """

        from .source_producer_diagnostics import (
            REFUSAL_WRITE_CONTRACT,
            REFUSAL_WRITE_FAILED,
            REFUSAL_WRITE_LIFETIME,
            REFUSAL_WRITE_MAPPING_FAILED,
            REFUSAL_WRITE_ROUTE,
            STAGE_WRITE_COMPLETION,
        )

        def _refuse(refusal: str) -> None:
            """Record the FIRST refusal of THIS atomic write."""

            if producer_trace is not None:
                producer_trace.refuse(STAGE_WRITE_COMPLETION, refusal)

        facts = self._resolve(task_id)[0]
        if facts.get("route") == ROUTE_LOCAL:
            _refuse(REFUSAL_WRITE_ROUTE)
            raise ValueError(SOURCE_MISMATCH_CODE)
        receipt = {
            "schemaVersion": "navia-source-consumption-receipt/v1",
            "sourceBindingId": source_binding_id,
            "taskId": task_id,
            "sourceIdentity": facts["sourceIdentity"],
            "route": "portal_cache",
            "acquisitionRecordId": acquisition_record_id,
            "cacheEntryGeneration": cache_entry_generation,
            "sourceMediaSha256": source_media_sha256,
            "byteLength": byte_length,
            "createdAtUtc": created_at_utc,
            "expiresAtUtc": expires_at_utc,
            "consentRevision": consent_revision,
            "dependencyGeneration": dependency_generation,
            "probeIdentitySha256": probe_identity_sha256,
            "streamIndex": stream_index,
            "timelineMapping": timeline_mapping,
        }
        from .display_representation.contracts import CONTRACT_SCHEMA_IDS, package

        try:
            package().validate(CONTRACT_SCHEMA_IDS["sourceConsumptionReceipt"], receipt)
        except Exception:
            _refuse(REFUSAL_WRITE_CONTRACT)
            raise
        try:
            parse_source_lifetime(created_at_utc, expires_at_utc, now=datetime.now(UTC))
        except Exception:
            _refuse(REFUSAL_WRITE_LIFETIME)
            raise
        path = self._receipt_path(task_id, source_binding_id)
        temporary = path.with_name(path.name + ".tmp")
        payload = json.dumps(receipt, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        try:
            path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            try:
                os.write(descriptor, payload.encode("utf-8"))
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
            temporary.replace(path)
        except OSError:
            # The atomic write FAILED: it is recorded as such and the legacy
            # exception of this owner is unchanged.
            _refuse(REFUSAL_WRITE_FAILED)
            raise
        if mapping_receipt is not None:
            # The proved mapping receipt is kept beside the consumption
            # receipt: the audio to movie offset is a durable fact of the
            # acquisition, not a value that is recomputed later.
            mapping_path = path.with_suffix(".mapping.json")
            mapping_temporary = mapping_path.with_name(mapping_path.name + ".tmp")
            mapping_payload = json.dumps(
                mapping_receipt, ensure_ascii=False, sort_keys=True, separators=(",", ":")
            )
            try:
                descriptor = os.open(mapping_temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                try:
                    os.write(descriptor, mapping_payload.encode("utf-8"))
                    os.fsync(descriptor)
                finally:
                    os.close(descriptor)
                mapping_temporary.replace(mapping_path)
            except OSError:
                # The SECOND actual write failed.  The source document IS
                # present and the partial outcome is recorded as such: the
                # legacy exception of this owner is unchanged.
                _refuse(REFUSAL_WRITE_MAPPING_FAILED)
                raise
        if producer_trace is not None:
            # The ATOMIC write of the source document AND of its mapping
            # completed: this stage is reached only now.
            producer_trace.reach(STAGE_WRITE_COMPLETION)
        return receipt

    def _read_private_record(self, path: Path, *, limit: int = 16777216) -> dict[str, Any]:
        from .display_representation.contracts import strict_json_loads

        if self._private_root is None or not path.resolve().is_relative_to(self._private_root.resolve()):
            raise ValueError("Private input receipt escaped its owner")
        if any(parent.is_symlink() for parent in (path.parent, *path.parent.parents)):
            raise ValueError("Private input receipt parent is a symbolic link")
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        try:
            metadata = os.fstat(descriptor)
            if not stat.S_ISREG(metadata.st_mode) or metadata.st_size > limit:
                raise ValueError("Private input receipt exceeds its metadata budget")
            with os.fdopen(descriptor, "rb", closefd=False) as stream:
                payload = stream.read(limit + 1)
            if len(payload) > limit:
                raise ValueError("Private input receipt exceeds its metadata budget")
        finally:
            os.close(descriptor)
        result = strict_json_loads(payload.decode("utf-8"))
        if not isinstance(result, dict):
            raise ValueError("Private input receipt is not an object")
        return result

    def _audio_extraction_path(self, task_id: str, acquisition_record_id: str) -> Path:
        if (self._private_root is None or not isinstance(task_id, str)
                or re.fullmatch(r"media_task_[0-9a-f]{32}", task_id) is None
                or not isinstance(acquisition_record_id, str)
                or re.fullmatch(r"mar_[0-9a-f]{32}", acquisition_record_id) is None):
            raise ValueError("Audio extraction identity is invalid")
        return self._private_root / "audio-extraction" / task_id / (acquisition_record_id + ".json")

    @staticmethod
    def _validate_audio_extraction(record: dict[str, Any]) -> None:
        from .display_representation.rational import to_fraction

        if set(record) != {
            "schemaVersion", "taskId", "sourceIdentity", "acquisitionRecordId", "sourceMediaSha256",
            "cacheEntryGeneration", "audioOutputSha256", "audioOutputOrigin",
        } or record["schemaVersion"] != "navia-audio-extraction/private-v1":
            raise ValueError("Audio extraction receipt shape is invalid")
        if (not isinstance(record["taskId"], str) or re.fullmatch(r"media_task_[0-9a-f]{32}", record["taskId"]) is None
                or not isinstance(record["acquisitionRecordId"], str)
                or re.fullmatch(r"mar_[0-9a-f]{32}", record["acquisitionRecordId"]) is None):
            raise ValueError("Audio extraction task binding is invalid")
        if not isinstance(record["sourceIdentity"], str) or not record["sourceIdentity"].startswith("portal:"):
            raise ValueError("Audio extraction source identity is invalid")
        if any(not value for value in source_identity_parts(record["sourceIdentity"])):
            raise ValueError("Audio extraction source identity is incomplete")
        for key in ("sourceMediaSha256", "audioOutputSha256"):
            if not isinstance(record[key], str) or re.fullmatch(r"[0-9a-f]{64}", record[key]) is None:
                raise ValueError("Audio extraction digest is invalid")
        if (not isinstance(record["cacheEntryGeneration"], str) or re.fullmatch(
            r"[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}",
            record["cacheEntryGeneration"],
        ) is None):
            raise ValueError("Audio extraction cache identity is invalid")
        to_fraction(record["audioOutputOrigin"])

    def record_audio_extraction(
        self, task_id: str, source_identity: str, acquisition_record_id: str,
        source_media_sha256: str, cache_entry_generation: str,
        audio_output_sha256: str, audio_output_origin: Fraction,
    ) -> dict[str, Any]:
        """Keep only the extraction owner's actual WAV digest and decoded PCM origin."""
        from .display_representation.contracts import canonical_bytes
        from .display_representation.rational import from_fraction

        if not isinstance(audio_output_origin, Fraction):
            raise ValueError("Audio extraction origin must be an observed exact Fraction")
        path = self._audio_extraction_path(task_id, acquisition_record_id)
        record = {
            "schemaVersion": "navia-audio-extraction/private-v1", "taskId": task_id,
            "sourceIdentity": source_identity, "acquisitionRecordId": acquisition_record_id,
            "sourceMediaSha256": source_media_sha256, "cacheEntryGeneration": cache_entry_generation,
            "audioOutputSha256": audio_output_sha256, "audioOutputOrigin": from_fraction(audio_output_origin),
        }
        self._validate_audio_extraction(record)
        payload = canonical_bytes(record)
        if len(payload) > 4096:
            raise ValueError("Audio extraction receipt exceeds its private metadata budget")
        if any(parent.is_symlink() for parent in (path, *path.parents)):
            raise ValueError("Audio extraction receipt path is a symbolic link")
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        temporary = path.with_name(path.name + ".tmp." + secrets.token_hex(16))
        descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
        try:
            with os.fdopen(descriptor, "wb") as stream:
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
            try:
                # This hardlink publishes private JSON only, never raw media.
                # O_EXCL-equivalent installation cannot overwrite another acquisition fact.
                os.link(temporary, path, follow_symlinks=False)
            except FileExistsError:
                if self._read_private_record(path, limit=4096) != record:
                    raise ValueError("Audio extraction identity already owns different facts")
        finally:
            temporary.unlink(missing_ok=True)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        return record

    def load_audio_extraction(self, task_id: str, acquisition_record_id: str) -> dict[str, Any] | None:
        try:
            result = self._read_private_record(self._audio_extraction_path(task_id, acquisition_record_id), limit=4096)
            self._validate_audio_extraction(result)
            if (result["taskId"], result["acquisitionRecordId"]) != (task_id, acquisition_record_id):
                return None
            return result
        except (OSError, ValueError, TypeError):
            return None

    def _matched_audio_extraction(
        self, task_id: str, acquisition_record_id: str, source_identity: str,
        source_media_sha256: str, cache_entry_generation: str,
    ) -> dict[str, Any] | None:
        from .acquisition.transcript_service import TranscriptAudioConsumption

        if self._transcript_audio_resolver is None:
            # No ASR consumption owner: neither predicate was reached.
            self._record_source_fact("sourceExtraction", "not_checked")
            self._record_source_fact("sourceAsrConsumption", "not_checked")
            return None
        try:
            # The ORIGINAL order of the calls is unchanged: the resolver
            # answers first, the extraction is read second and the route
            # facts are read third.  No read is added and no validator is
            # added.
            fact = self._transcript_audio_resolver(task_id)
            # The consumption EXISTS as soon as the resolver answered.
            self._record_source_fact(
                "sourceAsrConsumption",
                "present" if isinstance(fact, TranscriptAudioConsumption) else "absent",
            )
            extraction = self.load_audio_extraction(task_id, acquisition_record_id)
            # The extraction EXISTS as soon as it was read.
            self._record_source_fact(
                "sourceExtraction", "present" if extraction is not None else "absent",
            )
            facts, _ = self._resolve(task_id)
            # --- the ORIGINAL predicates, in the ORIGINAL order ----------
            # Each branch classifies the predicate it reached and it NEVER
            # invalidates a stage that another predicate owns.  The whole
            # evaluation stays inside the original guard.
            if not isinstance(fact, TranscriptAudioConsumption):
                # The resolver answered and it holds NO consumption.
                return None
            if extraction is None:
                # The extraction record is MISSING: the extraction is
                # absent and the consumption of a missing extraction is
                # not qualified.
                self._record_source_fact("sourceAsrConsumption", "invalid")
                return None
            if facts["route"] == ROUTE_LOCAL or facts["sourceIdentity"] != source_identity:
                # The ROUTE facts are not the ones of this acquisition.
                self._record_source_fact("sourceAsrConsumption", "invalid")
                return None
            if (fact.task_id, fact.source_identity, fact.acquisition_record_id) != (
                task_id, source_identity, acquisition_record_id
            ):
                # The consumption belongs to ANOTHER acquisition.
                self._record_source_fact("sourceAsrConsumption", "invalid")
                return None
            if (
                extraction["taskId"], extraction["sourceIdentity"],
                extraction["acquisitionRecordId"], extraction["sourceMediaSha256"],
                extraction["cacheEntryGeneration"],
            ) != (
                task_id, source_identity, acquisition_record_id, source_media_sha256,
                cache_entry_generation,
            ):
                # The extraction is a legitimate record of ANOTHER source
                # generation: the EXTRACTION is invalid and the
                # consumption, which is a valid consumption of this
                # acquisition, is not.
                self._record_source_fact("sourceExtraction", "invalid")
                return None
            if (
                fact.source_sha256 != fact.staged_sha256
                or fact.staged_sha256 != extraction["audioOutputSha256"]
                or type(fact.byte_length) is not int or fact.byte_length <= 0
            ):
                # The consumption does not match the extracted audio: the
                # ASR consumption is invalid and the VALID extraction
                # stays valid.
                self._record_source_fact("sourceAsrConsumption", "invalid")
                return None
            return extraction
        except Exception:  # metadata or owner uncertainty cannot manufacture a mapping
            # A failure BEFORE the extraction was read leaves it unchecked.
            # A failure AFTER it keeps the stages that were already
            # observed: an observed stage is never reset to an unchecked
            # one and no performed check is claimed.
            self._record_source_fact_once("sourceAsrConsumption", "invalid")
            self._record_source_fact_once("sourceExtraction", "not_checked")
            return None

    def load_mapping_receipt(self, task_id: str) -> dict[str, Any] | None:
        """Read the mapping paired to the exact source receipt, not another sorted UUID."""
        result, _fact = self._read_mapping_receipt(task_id)
        return result

    def _read_mapping_receipt(self, task_id: str) -> tuple[dict[str, Any] | None, str]:
        """The mapping receipt and its FIXED structural fact.

        The fact is recorded at THIS existing validation point.  A mapping the
        validation did NOT reach is ``not_checked``: it is never an observed
        absence.
        """

        from .display_representation.contracts import CONTRACT_SCHEMA_IDS, canonical_hash, package
        from .acquisition.timeline_provenance import timeline_mapping_from_receipt

        source = self._load_source_consumption_document(task_id)
        if source is None:
            self._record_source_fact("sourceMapping", "not_checked")
            return None, "not_checked"
        binding = source.get("sourceBindingId")
        if not isinstance(binding, str) or re.fullmatch(r"[0-9a-f-]{36}", binding) is None:
            self._record_source_fact("sourceMapping", "invalid")
            return None, "invalid"
        try:
            mapping = self._read_private_record(self._receipt_path(task_id, binding).with_suffix(".mapping.json"))
            from .display_representation.contracts import validate_mapping_receipt

            validate_mapping_receipt(mapping)
            if ((mapping["acquisitionRecordId"], mapping["sourceIdentity"], mapping["outputVideoSha256"])
                    != (source["acquisitionRecordId"], source["sourceIdentity"], source["sourceMediaSha256"])
                    or canonical_hash(mapping) != source["timelineMapping"]["mappingReceiptSha256"]
                    or timeline_mapping_from_receipt(mapping) != source["timelineMapping"]):
                self._record_source_fact("sourceMapping", "invalid")
                return None, "invalid"
            self._record_source_fact("sourceMapping", "present")
            return mapping, "present"
        except (OSError, ValueError, KeyError, TypeError):
            self._record_source_fact("sourceMapping", "invalid")
            return None, "invalid"

    def audio_origin_milliseconds(self, task_id: str) -> int | None:
        """Return the proved audio to movie offset of a task, in milliseconds.

        The offset is the movie time of the first audio sample: the
        transcript local seconds are translated with it before the catalog
        is published.  An unproved offset is ``None``, never zero.
        """

        source = self._load_source_consumption_document(task_id)
        mapping = self.load_mapping_receipt(task_id)
        if source is None or mapping is None or mapping.get("audioStreamIndex") is None:
            if mapping is not None and mapping.get("audioStreamIndex") is None:
                # The task has NO audio stream: the origin is NOT APPLICABLE
                # and no extraction is read for it.
                self._record_source_fact("sourceAudioOrigin", "not_applicable")
            return None
        try:
            extraction = self._matched_audio_extraction(
                task_id, source["acquisitionRecordId"], source["sourceIdentity"],
                source["sourceMediaSha256"], source["cacheEntryGeneration"],
            )
        except (KeyError, TypeError):
            self._record_source_fact("sourceAudioOrigin", "invalid")
            return None
        if extraction is None or (
            mapping["audioOutputSha256"], mapping["audioOutputOrigin"]
        ) != (extraction["audioOutputSha256"], extraction["audioOutputOrigin"]):
            self._record_source_fact("sourceAudioOrigin", "invalid")
            return None
        from .display_representation.rational import to_fraction

        try:
            milliseconds = to_fraction(extraction["audioOutputOrigin"]) * 1000
        except (TypeError, ValueError):
            self._record_source_fact("sourceAudioOrigin", "invalid")
            return None
        if mapping.get("schemaVersion") == "navia-mapping-receipt/bounded-audio-v3":
            from .acquisition.audio_timing import round_milliseconds, validate_summary

            origin = to_fraction(extraction["audioOutputOrigin"])
            validate_summary(mapping["audioTiming"], origin)
            self._record_source_fact("sourceAudioOrigin", "present")
            return round_milliseconds(origin)
        if milliseconds.denominator != 1:
            self._record_source_fact("sourceAudioOrigin", "invalid")
            return None
        self._record_source_fact("sourceAudioOrigin", "present")
        return int(milliseconds)

    def validate_audio_intervals(self, task_id: str, segments: list[dict[str, Any]]) -> bool | None:
        """Bounded WAV-local endpoints are checked before immutable catalog commit."""
        mapping = self.load_mapping_receipt(task_id)
        if mapping is None:
            return None
        if mapping.get("schemaVersion") != "navia-mapping-receipt/bounded-audio-v3":
            return True
        from .acquisition.audio_timing import intervals_supported, validate_summary
        from .display_representation.rational import to_fraction

        offset = self.audio_origin_milliseconds(task_id)
        if offset is None:
            return False
        duration = validate_summary(mapping["audioTiming"], to_fraction(mapping["audioOutputOrigin"]))
        return intervals_supported(segments, duration=duration, offset_ms=offset,
                                   movie_duration=to_fraction(mapping["movieDuration"]))

    def record_portal_consumption(
        self,
        task_id: str,
        *,
        source_identity: str,
        cache: Any,
        observations: Any = None,
        dependency_generation: str | None = None,
        consent_revision: int = 1,
        probe_identity_sha256: str | None = None,
        mapping_receipt: dict[str, Any] | None = None,
        acquisition_record_id: str | None = None,
        producer_trace: Any = None,
    ) -> dict[str, Any] | None:
        """Project only the same acquisition's already-finalized strict cache proof.

        The acquisition owner finalized the receipt while its bounded sample
        observations and actual extraction were live. This consumer never
        retains vectors, retags an old proof, or probes the container again.
        ASR consumption is checked separately before translation/display use.
        """
        from .display_representation.contracts import CONTRACT_SCHEMA_IDS, canonical_bytes, package
        from .display_representation.identity import derive_uuid
        from .acquisition.timeline_provenance import timeline_mapping_from_receipt
        from .source_producer_diagnostics import (
            REFUSAL_QUALIFICATION_CACHE,
            REFUSAL_QUALIFICATION_CONTEXT,
            REFUSAL_QUALIFICATION_EXTRACTION,
            REFUSAL_QUALIFICATION_GENERATION,
            REFUSAL_QUALIFICATION_MAPPING,
            REFUSAL_QUALIFICATION_OBSERVATIONS,
            REFUSAL_QUALIFICATION_PROVENANCE,
            REFUSAL_QUALIFICATION_UNEXPECTED,
            STAGE_QUALIFICATION,
        )

        def _refuse(refusal: str) -> None:
            """Record the FIRST refusal of THIS qualification.

            The refusal is a fixed enum of the private producer owner and it
            never changes the legacy result of this method.
            """

            if producer_trace is not None:
                producer_trace.refuse(STAGE_QUALIFICATION, refusal)

        try:
            if observations is not None:
                from .acquisition.timeline_provenance import AcquisitionObservations

                if not isinstance(observations, AcquisitionObservations) or observations.source_identity != source_identity:
                    _refuse(REFUSAL_QUALIFICATION_OBSERVATIONS)
                    return None
                supplied = getattr(observations, "proved_mapping_receipt", None)
                if mapping_receipt is None:
                    mapping_receipt = supplied
                elif supplied is not None and supplied != mapping_receipt:
                    _refuse(REFUSAL_QUALIFICATION_OBSERVATIONS)
                    return None
                if acquisition_record_id is None:
                    acquisition_record_id = observations.acquisition_record_id
                if dependency_generation is None:
                    dependency_generation = observations.dependency_generation
                if (acquisition_record_id, dependency_generation, consent_revision) != (
                    observations.acquisition_record_id, observations.dependency_generation, observations.consent_revision,
                ):
                    _refuse(REFUSAL_QUALIFICATION_OBSERVATIONS)
                    return None
            if not isinstance(mapping_receipt, dict) or type(consent_revision) is not int:
                _refuse(REFUSAL_QUALIFICATION_MAPPING)
                return None
            from .display_representation.contracts import validate_mapping_receipt

            validate_mapping_receipt(mapping_receipt)
            facts, _ = self._resolve(task_id)
            authority = self._task_store.source_authority(source_identity)
            refusal = self._portal_authority_refusal(facts, authority, task_id, source_identity, consent_revision)
            if refusal is not None:
                _refuse(refusal)
                return None
            context = self._coordinator.acquisition_context(task_id) if self._coordinator is not None else None
            if context is not None and (
                context.get("acquisitionRecordId"), context.get("dependencyGeneration"), context.get("consentRevision")
            ) != (acquisition_record_id, dependency_generation, consent_revision):
                _refuse(REFUSAL_QUALIFICATION_CONTEXT)
                return None
            if self._generation_resolver is not None:
                if self._generation_resolver(task_id) != dependency_generation:
                    _refuse(REFUSAL_QUALIFICATION_GENERATION)
                    return None
            elif context is None:
                _refuse(REFUSAL_QUALIFICATION_CONTEXT)
                return None
            entry = cache.lookup_exact(source_identity)
            if entry is None or (
                mapping_receipt["acquisitionRecordId"], mapping_receipt["sourceIdentity"], mapping_receipt["outputVideoSha256"]
            ) != (acquisition_record_id, source_identity, entry["contentSha256"]):
                _refuse(REFUSAL_QUALIFICATION_CACHE)
                return None
            proved = cache.acquisition_provenance(
                source_identity, content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
                byte_length=entry["byteLength"], task_id=task_id, acquisition_record_id=acquisition_record_id,
                dependency_generation=dependency_generation, consent_revision=consent_revision,
            )
            if proved is None or canonical_bytes(proved) != canonical_bytes(mapping_receipt):
                _refuse(REFUSAL_QUALIFICATION_PROVENANCE)
                return None
            if probe_identity_sha256 is not None and probe_identity_sha256 != proved["probeIdentitySha256"]:
                _refuse(REFUSAL_QUALIFICATION_PROVENANCE)
                return None
            if proved["audioStreamIndex"] is not None:
                extraction = self.load_audio_extraction(task_id, acquisition_record_id)
                if extraction is None or (
                    extraction["sourceIdentity"], extraction["sourceMediaSha256"], extraction["cacheEntryGeneration"],
                    extraction["audioOutputSha256"], extraction["audioOutputOrigin"],
                ) != (
                    source_identity, entry["contentSha256"], entry["cacheEntryGeneration"],
                    proved["audioOutputSha256"], proved["audioOutputOrigin"],
                ):
                    _refuse(REFUSAL_QUALIFICATION_EXTRACTION)
                    return None
        except Exception:  # private context or cache uncertainty leaves v1 unchanged
            _refuse(REFUSAL_QUALIFICATION_UNEXPECTED)
            return None
        timeline = timeline_mapping_from_receipt(proved)
        if producer_trace is not None:
            producer_trace.reach(STAGE_QUALIFICATION)
        return self.record_source_consumption(
            task_id,
            source_binding_id=derive_uuid(
                "navia-source-binding/v1", source_identity, str(entry["cacheEntryGeneration"])
            ),
            acquisition_record_id=acquisition_record_id,
            cache_entry_generation=str(entry["cacheEntryGeneration"]),
            source_media_sha256=str(entry["contentSha256"]),
            byte_length=int(entry["byteLength"]),
            created_at_utc=str(entry["createdAt"]),
            expires_at_utc=str(entry["expiresAt"]),
            consent_revision=consent_revision,
            dependency_generation=dependency_generation,
            probe_identity_sha256=proved["probeIdentitySha256"],
            stream_index=proved["streamIndex"],
            timeline_mapping=timeline,
            mapping_receipt=proved,
            producer_trace=producer_trace,
        )

    @staticmethod
    def _portal_authority_refusal(facts, authority, task_id, source_identity, consent_revision):
        from .source_producer_diagnostics import QUALIFICATION_AUTHORITY_REFUSALS

        # Preserve the original short-circuit order and single authority read.
        checks = (
            lambda: facts["route"] == ROUTE_LOCAL,
            lambda: facts["sourceIdentity"] != source_identity,
            lambda: source_identity_parts(source_identity)[0] != "bilibili",
            lambda: authority is None,
            lambda: authority["task_id"] != task_id,
            lambda: authority["source_identity"] != source_identity,
            lambda: authority["consent_policy_revision"] != consent_revision,
            lambda: authority["state"] not in {"active", "published"},
        )
        for check, refusal in zip(checks, QUALIFICATION_AUTHORITY_REFUSALS, strict=True):
            if check():
                return refusal
        return None

    @staticmethod
    def _source_fact_values() -> tuple[str, ...]:
        """The CLOSED vocabulary of the structural source facts."""

        from .display_representation.service import SOURCE_FACT_VALUES

        return tuple(SOURCE_FACT_VALUES)

    def _record_source_fact(self, key: str, value: str) -> None:
        """Record ONE structural fact at an EXISTING validation point.

        Outside a collector the original behaviour is kept: nothing is
        stored, no read is added and no result changes.
        """

        collector = _SOURCE_FACT_COLLECTOR.get()
        if collector is None:
            return
        if value in self._source_fact_values():
            collector[key] = value

    def _record_source_fact_once(self, key: str, value: str) -> None:
        """Record ONE structural fact only when it was never observed.

        A later failure keeps the stages that were already observed: it
        never resets a reached predicate to an unchecked one and it never
        overwrites a fact that its own predicate already decided.
        """

        from .display_representation.service import SOURCE_FACT_NOT_CHECKED

        collector = _SOURCE_FACT_COLLECTOR.get()
        if collector is None:
            return
        current = collector.get(key)
        if current is None or current == SOURCE_FACT_NOT_CHECKED:
            self._record_source_fact(key, value)

    def _load_source_consumption_document(self, task_id: str) -> dict[str, Any] | None:
        """Return the source receipt of a task, or None when it has none."""

        result, _fact = self._read_source_consumption_document(task_id)
        return result

    def _read_source_consumption_document(
        self, task_id: str
    ) -> tuple[dict[str, Any] | None, str]:
        """The source receipt of a task and its FIXED structural fact.

        The receipt and the fact come from the SAME read: the fact
        distinguishes the states that the None result alone collapses into
        one, and it never guesses.
        """

        unavailable, absent, invalid, present = (
            "unavailable", "absent", "invalid", "present",
        )
        if (self._private_root is None or not isinstance(task_id, str)
                or re.fullmatch(r"media_task_[0-9a-f]{32}", task_id) is None):
            self._record_source_fact("sourceDocument", unavailable)
            return None, unavailable
        directory = self._private_root / "source-consumption" / task_id
        if not directory.is_dir():
            self._record_source_fact("sourceDocument", absent)
            return None, absent
        receipts = sorted(
            path for path in directory.glob("*.json") if not path.name.endswith(".mapping.json")
        )
        if not receipts:
            self._record_source_fact("sourceDocument", absent)
            return None, absent
        try:
            result = self._read_private_record(receipts[-1])
            from .display_representation.contracts import CONTRACT_SCHEMA_IDS, package

            package().validate(CONTRACT_SCHEMA_IDS["sourceConsumptionReceipt"], result)
            # Historical derived products outlive raw input. Admission/borrow/
            # publication owners enforce expiry against their actual clocks.
            parse_source_lifetime(result["createdAtUtc"], result["expiresAtUtc"])
            if result.get("taskId") != task_id:
                self._record_source_fact("sourceDocument", invalid)
                return None, invalid
            self._record_source_fact("sourceDocument", present)
            return result, present
        except (OSError, ValueError):
            self._record_source_fact("sourceDocument", invalid)
            return None, invalid

    def load_source_consumption(self, task_id: str) -> dict[str, Any] | None:
        """Audio-bearing display mappings must still bind the actual ASR input."""
        source, _facts = self.source_consumption_decision(task_id)
        return source

    def source_consumption_decision(
        self, task_id: str
    ) -> tuple[dict[str, Any] | None, dict[str, str]]:
        """The SAME validated receipt and its FIXED structural facts.

        The result and its refusal order are EXACTLY the ones of
        ``load_source_consumption``: this is the same validation execution and
        not a second, parallel one.  The facts only describe what that
        execution observed; a skipped or an unavailable dependency is never
        reported as absent and never as a proved zero.
        """

        # A FRESH invocation-scoped collector around the ORIGINAL validation
        # pipeline.  It is bound for THIS call only and it is reset in a
        # finally: a later call can never mutate an earlier result and two
        # independent contexts never share an observation.
        collector: dict[str, str] = {}
        token = _SOURCE_FACT_COLLECTOR.set(collector)
        try:
            source, document_fact = self._read_source_consumption_document(task_id)
            collector["sourceDocument"] = document_fact
            if source is None:
                return None, self._source_fact_snapshot(collector)
            mapping = self.load_mapping_receipt(task_id)
            if mapping is None:
                return None, self._source_fact_snapshot(collector)
            if mapping.get("audioStreamIndex") is not None:
                # The origin is proved by the EXISTING matcher and validator:
                # the decision reads no extra file and it adds no read of its
                # own.
                if self.audio_origin_milliseconds(task_id) is None:
                    return None, self._source_fact_snapshot(collector)
            return source, self._source_fact_snapshot(collector)
        finally:
            _SOURCE_FACT_COLLECTOR.reset(token)

    @staticmethod
    def _source_fact_snapshot(collector: dict[str, str]) -> dict[str, str]:
        """The COPIED fixed-fact snapshot of ONE invocation.

        A dependency that this execution did not reach stays
        ``not_checked``: it is never an observed absence and never a proved
        zero.
        """

        from .display_representation.service import (
            SOURCE_FACT_KEYS,
            SOURCE_FACT_NOT_CHECKED,
            SOURCE_FACT_PRESENT,
            SOURCE_FACT_VALUES,
        )

        snapshot = {key: SOURCE_FACT_NOT_CHECKED for key in SOURCE_FACT_KEYS}
        for key in SOURCE_FACT_KEYS:
            value = collector.get(key)
            if isinstance(value, str) and value in SOURCE_FACT_VALUES:
                snapshot[key] = value
        snapshot["inputAuthority"] = SOURCE_FACT_PRESENT
        return snapshot

    # -- resolution ----------------------------------------------------------

    def resolve(self, task_id: str) -> dict[str, Any]:
        """The authoritative input facts of a task.

        The facts are read from the durable owners. A task with no local import
        was served by the automatic route.
        """
        facts, _binding = self._resolve(task_id)
        return facts

    def _resolve(
        self, task_id: str
    ) -> tuple[dict[str, Any], LocalImportBinding | None]:
        task = self._task_store.get(task_id)
        source_identity = str(task["sourceIdentity"])
        facts: dict[str, Any] = {
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "route": ROUTE_AUTOMATIC,
            "importId": None,
            "dependencyGeneration": None,
            "videoManifestSha256": None,
            "visualReceiptSha256": None,
            "barrierPhase": None,
        }
        try:
            adapter, media_id, unit_id, part_id = source_identity_parts(source_identity)
            facts["adapterId"] = adapter
            facts["mediaId"] = media_id
            facts["playbackUnitId"] = unit_id
            facts["partId"] = part_id
        except ValueError:
            facts["adapterId"] = None
            facts["mediaId"] = None
            facts["playbackUnitId"] = None
            facts["partId"] = None

        binding = self._local_binding(task_id)
        if binding is not None:
            facts.update(
                route=ROUTE_LOCAL,
                importId=binding.import_id,
                dependencyGeneration=binding.dependency_generation,
                videoManifestSha256=binding.video_manifest_sha256,
                visualReceiptSha256=binding.visual_receipt_sha256,
                barrierPhase=binding.barrier_phase,
            )
        return facts, binding

    def _local_binding(self, task_id: str) -> LocalImportBinding | None:
        return resolve_binding(store=self._local_import_store, task_id=task_id)

    # -- verification --------------------------------------------------------

    def require_current_input(
        self,
        task_id: str,
        *,
        expected_revision: int | None = None,
    ) -> dict[str, Any]:
        """Refuse anything that does not belong to the CURRENT task.

        The caller maps the raised `ValueError` to its own error type. No new
        failure code is introduced and no public contract changes.
        """
        # 1. The source authority must still be the current one.
        self._task_store.require_current_authority(task_id)
        task = self._task_store.get(task_id)
        if expected_revision is not None and int(task["revision"]) != int(expected_revision):
            raise ValueError(REVISION_CONFLICT_CODE)

        facts, binding = self._resolve(task_id)

        # 2. The coordinator's LIVE task, when it holds one, must be THIS task
        #    under THIS identity — on both routes. A coordinator that holds no
        #    live entry (a Runtime restart) is NOT a refusal: the durable
        #    task authority above stays decisive, so a valid durable terminal
        #    product never becomes unreadable because a process restarted.
        acquired = self._acquired_task(task_id)
        if acquired is not None:
            if str(acquired.get("sourceIdentity") or "") != facts["sourceIdentity"]:
                raise ValueError(SOURCE_MISMATCH_CODE)

        if binding is None:
            # The automatic route: the durable task authority and the
            # coordinator's live task are the whole verdict.
            return facts

        # 3. The local route: the asset must belong to THIS task, under THIS
        #    identity, and under the CURRENT dependency generation. A current
        #    generation that cannot be verified is a refusal, never a skipped
        #    comparison.
        verify_binding(
            binding,
            task_id=task_id,
            source_identity=facts["sourceIdentity"],
            dependency_generation=self._current_generation(task_id),
        )
        return facts

    def _current_generation(self, task_id: str) -> str | None:
        """The CURRENT verified dependency generation of a task.

        The resolver is the dependency manager's own seam: it returns the
        generation the task holds right now, re-verifying it when the task
        holds no lease (a Runtime restart). It returns None when no current
        generation can be verified, and the caller then refuses.
        """
        if self._generation_resolver is None:
            return None
        try:
            generation = self._generation_resolver(task_id)
        except Exception:  # noqa: BLE001 - an unverifiable generation is a refusal
            return None
        return generation if isinstance(generation, str) and generation else None

    def _acquired_task(self, task_id: str) -> dict[str, Any] | None:
        """The acquisition task the coordinator holds, if it holds one."""
        if self._coordinator is None:
            return None
        try:
            task = self._coordinator.get(task_id)
        except Exception:  # noqa: BLE001 - an unknown task has no acquisition
            return None
        return task if isinstance(task, dict) else None
