"""The P2 local processing handoff owner.

A handoff is the VERIFIED LOCAL INPUT of a task-bound local processing step:
the full video bytes that a credential-authorized acquisition produced, the
task/source/acquisition/dependency/consent identity they belong to and the
ORIGINAL cache lifetime of the source.

A handoff is an OBSERVATION, never an authorization input.  It grants no
network access, no credential access and no new processing right: the
already-authorized local work continues inside its existing budgets, and
every cancellation, revocation, source change or expiry still stops it.
"""

from __future__ import annotations

import hashlib
import json
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from threading import Event, RLock
from typing import Any, Iterator

from .bilibili_policy import (
    SOURCE_PROOF_CONSENT_POLICY_REVISION,
    SOURCE_PROOF_HANDOFF_SCHEMA_ID,
    SOURCE_PROOF_POLICY_ID,
    SourceProofPolicyPackage,
    parse_navia_utc_millisecond,
    source_proof_package,
)
from .credential_transport import AcquisitionAccessContext, CredentialLeaseStore
from .task_store import MediaTaskStore, MediaTaskStoreError


HANDOFF_SCHEMA_VERSION = "navia-task-local-processing-handoff/private-v1"

#: The states of the private handoff audit row.
HANDOFF_STATES = ("committed", "consumed", "stopped", "released")

#: The stop reasons of the monotonic local stop latch.
HANDOFF_STOP_REASONS = (
    "task_cancel",
    "consent_revoke",
    "permission_revoke",
    "page_close",
    "source_navigation",
    "credential_revoke",
    "persistent_disable",
    "persistent_delete",
    "persistent_replace",
    "source_expiry",
    "resource_deadline",
    "runtime_shutdown",
)


class ProcessingHandoffError(RuntimeError):
    """The handoff could not be committed, read or stopped."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


@dataclass(frozen=True)
class LocalProcessingHandoff:
    """The private handoff observation of ONE task-bound local step."""

    schema_version: str
    policy_id: str
    task_id: str
    source_identity: str
    acquisition_record_id: str
    dependency_generation: str
    consent_policy_revision: int
    authority_epoch: int
    credential_mode: str
    credential_binding_sha256: str
    runtime_owner_epoch: str
    input_kind: str
    input_sha256: str
    byte_length: int
    cache_entry_generation: str
    original_source_created_at_utc: str
    original_source_expires_at_utc: str
    handed_off_at_utc: str
    credential_material_released: bool
    verified_local_input: bool

    def document(self) -> dict[str, Any]:
        """The private projection of the handoff (the schema shape)."""

        return {
            "schemaVersion": self.schema_version,
            "policyId": self.policy_id,
            "taskId": self.task_id,
            "sourceIdentity": self.source_identity,
            "acquisitionRecordId": self.acquisition_record_id,
            "dependencyGeneration": self.dependency_generation,
            "consentPolicyRevision": self.consent_policy_revision,
            "authorityEpoch": self.authority_epoch,
            "credentialMode": self.credential_mode,
            "credentialBindingSha256": self.credential_binding_sha256,
            "runtimeOwnerEpoch": self.runtime_owner_epoch,
            "inputKind": self.input_kind,
            "inputSha256": self.input_sha256,
            "byteLength": self.byte_length,
            "cacheEntryGeneration": self.cache_entry_generation,
            "originalSourceCreatedAtUtc": self.original_source_created_at_utc,
            "originalSourceExpiresAtUtc": self.original_source_expires_at_utc,
            "handedOffAtUtc": self.handed_off_at_utc,
            "credentialMaterialReleased": self.credential_material_released,
            "verifiedLocalInput": self.verified_local_input,
        }

    def audit_row(self, *, generation_id: str, state: str, consent_policy_id: str) -> dict[str, Any]:
        """The private audit row of the handoff."""

        return {
            "taskId": self.task_id,
            "generationId": generation_id,
            "state": state,
            "policyId": self.policy_id,
            "consentPolicyId": consent_policy_id,
            "consentPolicyRevision": self.consent_policy_revision,
            "sourceIdentity": self.source_identity,
            "acquisitionRecordId": self.acquisition_record_id,
            "dependencyGeneration": self.dependency_generation,
            "authorityEpoch": self.authority_epoch,
            "credentialMode": self.credential_mode,
            "credentialBindingSha256": self.credential_binding_sha256,
            "runtimeOwnerEpoch": self.runtime_owner_epoch,
            "inputKind": self.input_kind,
            "inputSha256": self.input_sha256,
            "byteLength": self.byte_length,
            "cacheEntryGeneration": self.cache_entry_generation,
            "originalSourceCreatedAt": self.original_source_created_at_utc,
            "originalSourceExpiresAt": self.original_source_expires_at_utc,
            "handedOffAt": self.handed_off_at_utc,
            "credentialMaterialReleased": self.credential_material_released,
            "verifiedLocalInput": self.verified_local_input,
        }


class ProcessingHandoffOwner:
    """The owner of the local processing handoff of a task.

    The owner commits a handoff only while the SELECTED credential authority
    is still valid, records the private audit row and keeps the monotonic
    stop latch that every local participant observes.
    """

    def __init__(
        self,
        *,
        store: MediaTaskStore,
        leases: CredentialLeaseStore,
        access: Any,
        package: SourceProofPolicyPackage | None = None,
    ) -> None:
        self._store = store
        self._leases = leases
        # The access owner owns the SELECTED authority's guard and its stop
        # registration.  The commit and its stop share one serialized owner.
        self._access = access
        self._package = package
        self._lock = RLock()
        self._stops: dict[str, Event] = {}
        self._stop_reasons: dict[str, str] = {}
        # The per-task publication/stop gate.  The final publication of the
        # local work and the stop latch share it, so a stop that won the
        # latch is never overwritten by a publication that follows.
        self._gates: dict[str, RLock] = {}
        # The EARLY acquisition bindings: the credential binding digest of the
        # selected authority each task bound its early local work to, and the
        # RETAINED selected context of that authority.
        self._early_bindings: dict[str, str] = {}
        self._early_contexts: dict[str, AcquisitionAccessContext] = {}

    @property
    def package(self) -> SourceProofPolicyPackage:
        if self._package is None:
            self._package = source_proof_package()
        return self._package

    # -- the task gate ------------------------------------------------------

    def _gate(self, task_id: str) -> RLock:
        """The stop/publication gate of ONE task."""

        with self._lock:
            gate = self._gates.get(task_id)
            if gate is None:
                gate = RLock()
                self._gates[task_id] = gate
            return gate

    @contextmanager
    def publication_guard(self, task_id: str) -> Iterator[None]:
        """Hold the task stop/publication gate of ONE task.

        The final publication of the local work and the stop latch share it:
        a stop-first ordering can never publish and a publication-first
        ordering is a legitimate completed-before-stop.  No inference,
        staging, provider close, process wait or cleanup belongs under it.
        """

        gate = self._gate(task_id)
        with gate:
            yield

    # -- validation ---------------------------------------------------------

    def _validate_document(self, document: dict[str, Any]) -> None:
        schema = self.package.schema(SOURCE_PROOF_HANDOFF_SCHEMA_ID)
        from jsonschema import Draft202012Validator, FormatChecker

        checker = FormatChecker()
        checker.checks("navia-utc-millisecond")(lambda value: parse_navia_utc_millisecond(value) is not None)
        validator = Draft202012Validator(schema, format_checker=checker)
        errors = sorted(validator.iter_errors(document), key=lambda error: list(error.path))
        if errors:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_INVALID", "The local processing handoff does not satisfy the frozen contract."
            )

    def _verify_local_input(self, path: Path, *, input_sha256: str, byte_length: int) -> str:
        """Verify the ACTUAL owned bytes of the handed-off input."""

        candidate = Path(path)
        try:
            if candidate.is_symlink() or not candidate.is_file():
                raise ProcessingHandoffError(
                    "V3_MEDIA_HANDOFF_INPUT_INVALID", "The handed-off input is not an owned regular file."
                )
            observed_length = candidate.stat().st_size
            if observed_length != byte_length:
                raise ProcessingHandoffError(
                    "V3_MEDIA_HANDOFF_INPUT_INVALID", "The handed-off input length changed."
                )
            observed_digest = _sha256_file(candidate)
        except OSError as exc:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_INPUT_INVALID", "The handed-off input cannot be read."
            ) from exc
        if observed_digest != input_sha256:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_INPUT_INVALID", "The handed-off input digest changed."
            )
        return observed_digest

    # -- the commit path ----------------------------------------------------

    def commit(
        self,
        *,
        task_id: str,
        source_identity: str,
        access: AcquisitionAccessContext,
        acquisition_record_id: str,
        dependency_generation: str,
        consent_policy_revision: int = SOURCE_PROOF_CONSENT_POLICY_REVISION,
        authority_epoch: int | None = None,
        input_path: Path,
        input_sha256: str,
        byte_length: int,
        cache_entry_generation: str,
        original_source_created_at: str,
        original_source_expires_at: str,
        consent_policy_id: str = "bilibili-media-consent/v1",
    ) -> LocalProcessingHandoff:
        """Commit the verified local handoff of ONE task.

        The commit is serialized with the expiry and revoke check of the
        SELECTED authority: a natural expiry that happens first aborts the
        commit, and a commit that happens first keeps the already-authorized
        local work.
        """

        # The access may be a RESOLVER: the authority is selected only
        # when the handoff actually needs it.
        if callable(access):
            access = access()
        if consent_policy_revision != SOURCE_PROOF_CONSENT_POLICY_REVISION:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_REVISION_MISMATCH",
                "The local processing handoff requires the approved consent revision.",
            )
        if not access.is_valid_identity() or access.task_id != task_id:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH", "The handoff authority does not belong to this task."
            )
        epoch = int(access.authority_epoch if authority_epoch is None else authority_epoch)
        verified_digest = self._verify_local_input(
            input_path, input_sha256=input_sha256, byte_length=byte_length
        )
        document = {
            "schemaVersion": HANDOFF_SCHEMA_VERSION,
            "policyId": SOURCE_PROOF_POLICY_ID,
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "acquisitionRecordId": acquisition_record_id,
            "dependencyGeneration": dependency_generation,
            "consentPolicyRevision": consent_policy_revision,
            "authorityEpoch": epoch,
            "credentialMode": access.mode,
            "credentialBindingSha256": access.credential_binding_sha256,
            "runtimeOwnerEpoch": self._store.runtime_owner_epoch(),
            "inputKind": "verified_portal_full_video",
            "inputSha256": verified_digest,
            "byteLength": int(byte_length),
            "cacheEntryGeneration": cache_entry_generation,
            "originalSourceCreatedAtUtc": original_source_created_at,
            "originalSourceExpiresAtUtc": original_source_expires_at,
            "handedOffAtUtc": _utc_now(),
            "credentialMaterialReleased": True,
            "verifiedLocalInput": True,
        }
        self._validate_document(document)
        handoff = LocalProcessingHandoff(
            schema_version=document["schemaVersion"],
            policy_id=document["policyId"],
            task_id=document["taskId"],
            source_identity=document["sourceIdentity"],
            acquisition_record_id=document["acquisitionRecordId"],
            dependency_generation=document["dependencyGeneration"],
            consent_policy_revision=document["consentPolicyRevision"],
            authority_epoch=document["authorityEpoch"],
            credential_mode=document["credentialMode"],
            credential_binding_sha256=document["credentialBindingSha256"],
            runtime_owner_epoch=document["runtimeOwnerEpoch"],
            input_kind=document["inputKind"],
            input_sha256=document["inputSha256"],
            byte_length=document["byteLength"],
            cache_entry_generation=document["cacheEntryGeneration"],
            original_source_created_at_utc=document["originalSourceCreatedAtUtc"],
            original_source_expires_at_utc=document["originalSourceExpiresAtUtc"],
            handed_off_at_utc=document["handedOffAtUtc"],
            credential_material_released=document["credentialMaterialReleased"],
            verified_local_input=document["verifiedLocalInput"],
        )
        generation_id = "hnd_" + hashlib.sha256(
            f"{task_id}:{handoff.handed_off_at_utc}:{handoff.input_sha256}".encode("utf-8")
        ).hexdigest()[:32]
        row = handoff.audit_row(
            generation_id=generation_id, state="committed", consent_policy_id=consent_policy_id
        )
        # The commit, the stop registration and the consumed marker share ONE
        # serialized guard of the SELECTED authority: a revocation, an expiry
        # or a persistent generation change can never pass between them.
        #
        # The lock order is ONE WAY: the selected authority, then the task
        # stop/publication gate, then the store.  The task gate re-checks the
        # MEMORY latch: a stop that already won it can never be overwritten
        # by a commit that follows.
        with self._access.commit_guard(access):
            with self.publication_guard(task_id):
                if self.stopped(task_id):
                    raise ProcessingHandoffError(
                        "V3_MEDIA_HANDOFF_STOPPED",
                        "The local processing of this task was already stopped.",
                    )
                # The stop registration is CONSUMED: a refused registration
                # refuses the commit BEFORE any visible row and before any
                # consumed change.
                registered = self._access.register_stop(
                    access, lambda: self.request_stop(task_id, "credential_revoke")
                )
                if not registered:
                    raise ProcessingHandoffError(
                        "V3_MEDIA_HANDOFF_INVALID",
                        "The stop of the local work could not be registered.",
                    )
                self._store.record_processing_handoff(row)
                if access.mode == "task_lease" and access.lease_id:
                    self._leases.mark_handoff_consumed(access.lease_id, task_id)
                # The REAL selected context of this task is established here:
                # the local processing of an owner-bound task publishes under
                # it.  A missing context is never reconstructed from the
                # audit row.
                self._early_contexts[task_id] = access
                if task_id not in self._early_bindings:
                    self._early_bindings[task_id] = access.credential_binding_sha256
        return handoff

    # -- the early acquisition binding --------------------------------------

    def register_early_acquisition(
        self,
        *,
        task_id: str,
        access: AcquisitionAccessContext,
    ) -> bool:
        """Bind the EARLY local work of ONE task to this owner.

        The binding happens under the EXISTING selected authority guard: the
        exact task and context are verified, the task must not be stopped and
        the stop callback is registered with THAT authority.  The boolean
        return of the registration is CONSUMED: a refused registration is a
        refusal and never a silent success.

        The locks are RELEASED before the caller copies a credential or
        starts any process, and NO committed handoff and NO consumed marker
        is written here: the early binding is a callback wiring, not a
        handoff.  The binding happens ONCE per task: the authority is never
        reselected or switched after an error or an expiry.
        """

        if not access.is_valid_identity() or access.task_id != task_id:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH", "The early authority does not belong to this task."
            )
        with self._access.commit_guard(access):
            with self.publication_guard(task_id):
                if self.stopped(task_id):
                    return False
                bound = self._early_bindings.get(task_id)
                if bound is not None:
                    if bound != access.credential_binding_sha256:
                        raise ProcessingHandoffError(
                            "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH",
                            "The early acquisition is already bound to another authority.",
                        )
                    return True
                registered = self._access.register_stop(
                    access, lambda: self.request_stop(task_id, "credential_revoke")
                )
                if not registered:
                    return False
                self._early_bindings[task_id] = access.credential_binding_sha256
                self._early_contexts[task_id] = access
                return True

    @contextmanager
    def local_processing_guard(self, task_id: str) -> Iterator[None]:
        """Hold the selected authority and the task gate of ONE task.

        The lock order is ONE WAY: the selected authority, then the task
        stop/publication gate.  A CONSUMED task lease may pass its natural
        expiry: the local work was already authorized and its handoff was
        consumed.  The guard never resolves a credential, never renews an
        expiry and never issues a token.

        A task WITHOUT a bound selected context REFUSES: the authority was
        never established or the Runtime restarted, and a missing context is
        never reconstructed from the audit.
        """

        context = self._early_contexts.get(task_id)
        if context is None:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH",
                "The task has no bound selected authority context.",
            )
        with self._access.local_processing_guard(context):
            with self.publication_guard(task_id):
                yield

    # -- the reuse path -----------------------------------------------------

    def load(self, task_id: str) -> LocalProcessingHandoff | None:
        """Read a COMMITTED handoff of ONE task.

        The row is an audit: a serialized projection of it is never a handle
        and never authorizes processing by itself.
        """

        row = self._store.load_processing_handoff(task_id)
        if row is None or row.get("state") not in {"committed", "consumed"}:
            return None
        if row.get("runtimeOwnerEpoch") != self._store.runtime_owner_epoch():
            # A restart never resumes an unfinished handoff automatically.
            return None
        return LocalProcessingHandoff(
            schema_version="navia-task-local-processing-handoff/private-v1",
            policy_id=str(row.get("policyId") or ""),
            task_id=str(row.get("taskId") or ""),
            source_identity=str(row.get("sourceIdentity") or ""),
            acquisition_record_id=str(row.get("acquisitionRecordId") or ""),
            dependency_generation=str(row.get("dependencyGeneration") or ""),
            consent_policy_revision=int(row.get("consentPolicyRevision") or 0),
            authority_epoch=int(row.get("authorityEpoch") or 0),
            credential_mode=str(row.get("credentialMode") or ""),
            credential_binding_sha256=str(row.get("credentialBindingSha256") or ""),
            runtime_owner_epoch=str(row.get("runtimeOwnerEpoch") or ""),
            input_kind=str(row.get("inputKind") or ""),
            input_sha256=str(row.get("inputSha256") or ""),
            byte_length=int(row.get("byteLength") or 0),
            cache_entry_generation=str(row.get("cacheEntryGeneration") or ""),
            original_source_created_at_utc=str(row.get("originalSourceCreatedAt") or ""),
            original_source_expires_at_utc=str(row.get("originalSourceExpiresAt") or ""),
            handed_off_at_utc=str(row.get("handedOffAt") or ""),
            credential_material_released=bool(row.get("credentialMaterialReleased")),
            verified_local_input=bool(row.get("verifiedLocalInput")),
        )

    def mark_consumed(self, task_id: str) -> None:
        """Record that the local work actually consumed the handoff.

        A stop-first ordering is never cleared by the completion: the latch
        is checked under the task gate.
        """

        with self.publication_guard(task_id):
            with self._lock:
                if task_id in self._stop_reasons:
                    return
            self._store.update_processing_handoff_state(task_id, "consumed")

    # -- the monotonic stop latch -------------------------------------------

    def stop_event(self, task_id: str) -> Event:
        """The stop latch of ONE task.

        The native host polls ``is_set()``.  The latch is monotonic: it is
        never cleared.

        It is the ONE actual Event of the task: the acquisition processes,
        the auxiliary ASR and the primary ASR observe THIS event and never a
        mirrored one.
        """

        with self._lock:
            event = self._stops.get(task_id)
            if event is None:
                event = Event()
                self._stops[task_id] = event
            return event

    def request_stop(self, task_id: str, reason: str) -> bool:
        """Latch the stop of ONE task's local work.

        The latch and its DATABASE update share the task gate: a commit that
        follows can never overwrite a latch whose stopped update is still
        pending.
        """

        if reason not in HANDOFF_STOP_REASONS:
            raise ProcessingHandoffError(
                "V3_MEDIA_HANDOFF_STOP_INVALID", "The local stop reason is not a frozen reason."
            )
        with self.publication_guard(task_id):
            with self._lock:
                event = self._stops.setdefault(task_id, Event())
                if event.is_set():
                    return False
                self._stop_reasons[task_id] = reason
                event.set()
            try:
                self._store.update_processing_handoff_state(task_id, "stopped")
            except MediaTaskStoreError:
                pass
            return True

    def stop_reason(self, task_id: str) -> str | None:
        with self._lock:
            return self._stop_reasons.get(task_id)

    def stopped(self, task_id: str) -> bool:
        with self._lock:
            event = self._stops.get(task_id)
            return bool(event is not None and event.is_set())

    def structural_diagnostic(self, task_id: str) -> dict[str, Any]:
        """A private STRUCTURAL diagnostic of the local work.

        It carries counts, enums and booleans only: no text, no media, no
        private path, no credential and no Provider identity.
        """

        row = self._store.load_processing_handoff(task_id)
        return {
            "handoffPresent": row is not None,
            "handoffState": (row or {}).get("state"),
            "credentialMode": (row or {}).get("credentialMode"),
            "inputKind": (row or {}).get("inputKind"),
            "inputByteLength": (row or {}).get("byteLength"),
            "verifiedLocalInput": (row or {}).get("verifiedLocalInput"),
            "credentialMaterialReleased": (row or {}).get("credentialMaterialReleased"),
            "stopped": self.stopped(task_id),
            "stopReason": self.stop_reason(task_id),
        }


def json_dumps(value: Any) -> str:
    """The canonical private encoding used by the private diagnostics."""

    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


__all__ = [
    "HANDOFF_SCHEMA_VERSION",
    "HANDOFF_STATES",
    "HANDOFF_STOP_REASONS",
    "LocalProcessingHandoff",
    "ProcessingHandoffError",
    "ProcessingHandoffOwner",
    "json_dumps",
]
