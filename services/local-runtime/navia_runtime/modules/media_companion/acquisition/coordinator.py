from __future__ import annotations

import re
import json
import math
import os
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from threading import Event, RLock, current_thread
from typing import Any

from ..credential_transport import AcquisitionAccessContext, MediaCredentialFailure
from ..task_store import MediaTaskStoreError, process_start_token
from .contracts import AcquisitionAudioRef, MediaAcquirer, MediaIdentity
from .task_artifacts import ArtifactRef, TASK_ID_RE, TaskArtifactError, TaskArtifactSandbox


ADAPTER_RE = re.compile(r"^[a-z][a-z0-9_-]{1,31}$")
SOURCE_IDENTITY_RE = re.compile(r"^portal:([a-z][a-z0-9_-]{1,31}):([^:]+):([^:]+):([^:]+)$")
POLICY_RE = re.compile(r"^[a-z0-9_-]+-media-consent/v([1-9][0-9]*)$")
TERMINAL_STATES = {"succeeded", "degraded", "blocked", "failed", "cancelled"}
CAPTURE_FALLBACK_ROUTES = (
    "credentialed_subtitle",
    "credentialed_media_asr",
    "public_or_page_subtitle",
)
ROUTE_FAILURE_CODES = {
    "V3_MEDIA_SUBTITLE_UNAVAILABLE",
    "V3_MEDIA_PLATFORM_REJECTED",
    "V3_MEDIA_TRANSCRIPT_PROVENANCE_INVALID",
    "V3_MEDIA_RUNTIME_OFFLINE",
}


def utc_now() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


class MediaAcquisitionError(RuntimeError):
    def __init__(self, code: str, message: str, *, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


@dataclass(frozen=True)
class MediaAcquisitionRequest:
    task_id: str
    source_identity: str
    adapter_id: str
    media_id: str
    playback_unit_id: str
    part_id: str
    consent_policy_id: str
    consent_policy_revision: int


#: Routes that produce a real ASR input and may therefore back an
#: `AcquisitionAudioRef`. The explicit local route is the user-gesture one.
AUDIO_INPUT_ROUTES: tuple[str, ...] = ("credentialed_media_asr", "explicit_local_media_asr")


@dataclass
class _Order6InFlight:
    cancel_requested: bool = False
    finishing: bool = False
    stop_event: Event | None = None
    stop_callback: Callable[[], None] | None = None
    signal_pending: bool = False
    signal_failed: bool = False
    signal_done: Event = field(default_factory=Event)


@dataclass(frozen=True)
class _Order6AcquisitionResult:
    outcome: str
    transport: Any = None
    callback_closed: bool = False
    binding_closed: bool = False
    sandbox_removed: bool = False


class MediaAcquisitionCoordinator:
    def __init__(
        self,
        sandbox: TaskArtifactSandbox,
        *,
        adapter_policies: dict[str, tuple[str, int]] | None = None,
        access_owner: Any | None = None,
        authority_store: Any = None,
        dependency_generation_resolver: Any = None,
    ) -> None:
        self.sandbox = sandbox
        self._authority_store = authority_store
        # GC-B6AE-C (R01): the owner of the CURRENT verified dependency
        # generation.  It is a resolver, never a global map: a generation
        # that cannot be verified is a refusal.
        self._dependency_generation_resolver = dependency_generation_resolver
        self._adapter_policies = dict(adapter_policies or {"bilibili": ("bilibili-media-consent/v1", 1)})
        # P2: the credential access owner of this acquisition.
        self._access_owner = access_owner
        self._tasks: dict[str, dict[str, Any]] = {}
        self._requests: dict[str, MediaAcquisitionRequest] = {}
        # WP-B: local-import bindings are keyed by the SAME task; this is not a
        # second task registry and never creates a second source authority.
        self._local_imports: dict[str, dict[str, Any]] = {}
        self._cancel_hooks: dict[str, list[Callable[[], None]]] = {}
        # The SIGNAL-ONLY stop callbacks of a task.  They only latch a stop:
        # they never clean an input and they are not another stop-state
        # owner.
        self._stop_signals: dict[str, list[Callable[[], None]]] = {}
        self._inputs: dict[str, dict[str, Any]] = {}
        self._public_segments: dict[str, tuple[dict[str, Any], ...]] = {}
        self._route_failures: dict[str, list[dict[str, str]]] = {}
        self._cleanup_events: dict[str, Event] = {}
        self._executing: set[str] = set()
        self._order6_active: dict[str, _Order6InFlight] = {}
        self._order6_used: set[str] = set()
        self._lock = RLock()

    def create(self, request: MediaAcquisitionRequest) -> dict[str, Any]:
        self._validate_request(request)
        with self._lock:
            previous = self._requests.get(request.task_id)
            if previous is not None:
                if previous != request:
                    raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Task ID is already bound to another source.", status=409)
                return dict(self._tasks[request.task_id])
            if self._active_for_source(request.source_identity) is not None:
                raise MediaAcquisitionError("V3_MEDIA_SOURCE_TASK_ACTIVE", "Another task already owns this media source.", status=409)
            return self._create_locked(request)

    def bind_local_import(
        self,
        *,
        task_id: str,
        source_identity: str,
        route: str,
        import_id: str,
        dependency_generation: str,
        video_manifest_sha256: str,
        visual_receipt_sha256: str,
        audio_artifact: dict[str, Any] | None = None,
        duration_ms: int | None = None,
        sample_rate_hz: int | None = None,
        channels: int | None = None,
        sample_width_bytes: int | None = None,
    ) -> dict[str, Any]:
        """Bind the explicit local-import route under THIS task's lock.

        The automatic route order, the credential resolver, the downloader and
        tabCapture are all untouched: this only adds one selected route to an
        EXISTING task. No second source authority and no second task is created.
        """
        if route != "explicit_local_media_asr":
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Unknown local import route.", status=400)
        if not task_id or not source_identity or not import_id:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Local import binding is incomplete.", status=400)
        if not dependency_generation or not video_manifest_sha256 or not visual_receipt_sha256:
            raise MediaAcquisitionError(
                "V3_MEDIA_TASK_INVALID", "Local import binding is missing a durable manifest.", status=400
            )
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError(
                    "V3_MEDIA_TASK_INVALID", "Local import is not bound to a known task.", status=404
                )
            if task.get("sourceIdentity") != source_identity:
                raise MediaAcquisitionError(
                    "V3_MEDIA_TASK_INVALID", "Local import source does not match the task.", status=409
                )
            existing = self._local_imports.get(task_id)
            if existing is not None:
                if existing["importId"] != import_id:
                    raise MediaAcquisitionError(
                        "V3_MEDIA_TASK_INVALID", "Task already holds another local import.", status=409
                    )
                return dict(existing)
            binding = {
                "taskId": task_id,
                "sourceIdentity": source_identity,
                "route": route,
                "importId": import_id,
                "dependencyGeneration": dependency_generation,
                "videoManifestSha256": video_manifest_sha256,
                "visualReceiptSha256": visual_receipt_sha256,
            }
            self._local_imports[task_id] = binding
            if audio_artifact is not None:
                # The selected local input must live in the SAME structure the
                # audio consumers already read, so `selected_input()` and
                # `audio_reference()` see one truthful record under its real
                # route name instead of a second, private one.
                self._inputs[task_id] = {
                    "route": "explicit_local_media_asr",
                    "artifact": dict(audio_artifact),
                    "fallbackReasonCodes": [
                        str(item["failureCode"])
                        for item in self.capture_eligibility(task_id)["failures"]
                    ],
                    "subtitleDiscovery": None,
                    # These are the MEASURED WAV facts, never the container's:
                    # `audio_reference()` must bind what the ASR will really read.
                    "durationMs": int(duration_ms or 0),
                    "sampleRateHz": int(sample_rate_hz or 16000),
                    "channels": int(channels or 1),
                    "sampleWidthBytes": int(sample_width_bytes or 2),
                    "importId": import_id,
                    "videoManifestSha256": video_manifest_sha256,
                    "visualReceiptSha256": visual_receipt_sha256,
                }
            return dict(binding)

    def resolve(self, request: MediaAcquisitionRequest) -> dict[str, Any]:
        self._validate_request(request)
        with self._lock:
            previous = self._requests.get(request.task_id)
            if previous is not None and previous != request:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Task ID is already bound to another source.", status=409)
            active = self._active_for_source(request.source_identity)
            if active is not None:
                owner_request = self._requests[active["taskId"]]
                if (owner_request.adapter_id, owner_request.consent_policy_id, owner_request.consent_policy_revision) != (
                    request.adapter_id, request.consent_policy_id, request.consent_policy_revision
                ):
                    raise MediaAcquisitionError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "An existing source task uses a different consent policy.", status=409)
                disposition = "created" if active["taskId"] == request.task_id and active["state"] == "created" else "attached"
                return {"disposition": disposition, "authoritativeTaskId": active["taskId"], "task": dict(active)}
            if previous is not None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_TERMINAL", "A terminal task ID cannot be reused for retry.", status=409)
            if self._authority_store is not None:
                authority = self._authority_store.source_authority(request.source_identity)
                if authority is None:
                    authority = self._authority_store.adopt_published_source(
                        request.source_identity, request.adapter_id,
                        request.consent_policy_id, request.consent_policy_revision,
                    )
                if authority is not None and authority["state"] == "cleanup_incomplete":
                    raise MediaAcquisitionError(
                        "V3_MEDIA_CLEANUP_INCOMPLETE", "Stored task cleanup is incomplete.", status=409
                    )
                if authority is not None and authority["state"] == "cancelling":
                    raise MediaAcquisitionError(
                        "V3_MEDIA_CANCELLATION_IN_PROGRESS", "Stored task cancellation is still cleaning up.", status=409
                    )
                if authority is not None and authority["state"] not in {"failed", "cancelled"}:
                    legacy_published = authority["state"] == "published" and authority["consent_policy_id"] == "legacy-unverified"
                    if not legacy_published and (authority["adapter_id"], authority["consent_policy_id"], authority["consent_policy_revision"]) != (
                        request.adapter_id, request.consent_policy_id, request.consent_policy_revision
                    ):
                        raise MediaAcquisitionError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "A stored source task uses another consent policy.", status=409)
                    try:
                        published = self._authority_store.get(authority["task_id"])
                    except Exception as error:
                        raise MediaAcquisitionError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Stored media authority is unavailable.", status=409) from error
                    if (published["sourceIdentity"] != request.source_identity
                        or published["state"] not in {"ready", "degraded"}
                        or published["projections"] is None):
                        raise MediaAcquisitionError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Stored media result is not published.", status=409)
                    if authority["state"] != "published":
                        self._authority_store.mark_source_authority(authority["task_id"], "published")
                    return {
                        "disposition": "published", "authoritativeTaskId": published["taskId"],
                        "task": None, "publishedRevision": published["revision"],
                        "policyProvenance": "unverified_legacy" if legacy_published else "verified_current",
                    }
            task = self._create_locked(request)
            return {"disposition": "created", "authoritativeTaskId": task["taskId"], "task": task}

    def replace_published_policy(
        self, request: MediaAcquisitionRequest, *, old_task_id: str,
        old_policy_id: str, old_policy_revision: int, confirmation: str,
    ) -> dict[str, Any]:
        self._validate_request(request)
        if (
            not isinstance(old_task_id, str) or not TASK_ID_RE.fullmatch(old_task_id)
            or not isinstance(old_policy_id, str) or not POLICY_RE.fullmatch(old_policy_id)
            or type(old_policy_revision) is not int
            or confirmation != "reanalyze_under_current_policy"
            or self._authority_store is None
        ):
            raise MediaAcquisitionError("V3_MEDIA_POLICY_SWITCH_INVALID", "Policy switch confirmation is invalid.", status=400)
        with self._lock:
            previous = self._requests.get(request.task_id)
            if previous is not None:
                authority = self._authority_store.source_authority(request.source_identity)
                if previous != request or authority is None or authority["task_id"] != request.task_id:
                    raise MediaAcquisitionError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "Policy switch task is no longer authoritative.", status=409)
                task = dict(self._tasks[request.task_id])
                return {"disposition": "replayed", "authoritativeTaskId": request.task_id, "task": task}
            receipt = self._authority_store.policy_switch_receipt(request.task_id)
            if receipt is not None:
                authority = self._authority_store.source_authority(request.source_identity)
                if authority is None or (
                    authority["task_id"] != request.task_id
                    or receipt["source_identity"] != request.source_identity
                    or receipt["old_task_id"] != old_task_id
                    or receipt["old_policy_id"] != old_policy_id
                    or receipt["old_policy_revision"] != old_policy_revision
                    or receipt["new_policy_id"] != request.consent_policy_id
                    or receipt["new_policy_revision"] != request.consent_policy_revision
                    or authority["adapter_id"] != request.adapter_id
                ):
                    raise MediaAcquisitionError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "Policy switch replay no longer owns this source.", status=409)
                return {"disposition": "replayed", "authoritativeTaskId": request.task_id, "task": None}
            try:
                self.sandbox.create(request.task_id)
            except TaskArtifactError as exc:
                raise MediaAcquisitionError(exc.code, str(exc), status=409) from exc
            try:
                receipt = self._authority_store.replace_published_source_authority(
                    source_identity=request.source_identity, old_task_id=old_task_id,
                    old_policy_id=old_policy_id, old_policy_revision=old_policy_revision,
                    new_task_id=request.task_id, adapter_id=request.adapter_id,
                    new_policy_id=request.consent_policy_id,
                    new_policy_revision=request.consent_policy_revision,
                )
            except Exception as exc:
                self.sandbox.cleanup(request.task_id)
                if isinstance(exc, MediaTaskStoreError):
                    raise MediaAcquisitionError(exc.code, str(exc), status=exc.status) from exc
                raise MediaAcquisitionError("V3_MEDIA_POLICY_SWITCH_FAILED", "Policy switch did not commit.", status=500) from exc
            task = self._remember_created_request(request)
            return {"disposition": "created", "authoritativeTaskId": request.task_id, "task": task, "switchReceipt": receipt}

    def _active_for_source(self, source_identity: str) -> dict[str, Any] | None:
        if self._authority_store is not None:
            authority = self._authority_store.source_authority(source_identity)
            if authority is not None:
                if authority["state"] in {"cancelling", "failed", "cancelled", "cleanup_incomplete"}:
                    return None
                task = self._tasks.get(authority["task_id"])
                if task is None or task["state"] in {"failed", "cancelled", "blocked", "degraded"}:
                    return None
                return task
        candidates = [task for task in self._tasks.values() if task["sourceIdentity"] == source_identity]
        if not candidates:
            return None
        latest = max(candidates, key=lambda item: (item["startedAt"], item["taskId"]))
        if latest["state"] in {"failed", "cancelled", "blocked", "degraded"}:
            return None
        return latest

    def source_authority(self, source_identity: str) -> dict[str, Any] | None:
        identity = SOURCE_IDENTITY_RE.fullmatch(source_identity)
        if identity is None or self._authority_store is None:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media source identity is invalid.")
        with self._lock:
            authority = self._authority_store.source_authority(source_identity)
            if authority is None:
                authority = self._authority_store.adopt_published_source(
                    source_identity, identity.group(1), "legacy-unverified", 0,
                )
            if authority is None:
                return None
            state = authority["state"]
            if state in {"active", "cancelling"} and self._active_for_source(source_identity) is None:
                owner_pid = authority.get("owner_pid")
                owner_start = authority.get("owner_start")
                if not isinstance(owner_pid, int) or not isinstance(owner_start, str):
                    state = "ownership_uncertain"
                else:
                    observed_start = process_start_token(owner_pid)
                    if observed_start is not None:
                        state = ("active_elsewhere" if state == "active" else "cancelling") if observed_start == owner_start else "ownership_uncertain"
                    else:
                        try:
                            os.kill(owner_pid, 0)
                        except ProcessLookupError:
                            state = "interrupted"
                        except OSError:
                            state = "ownership_uncertain"
                        else:
                            state = "active_elsewhere" if state == "active" else "cancelling"
            return {
                "taskId": authority["task_id"], "state": state,
                "adapterId": authority["adapter_id"],
                "consentPolicyId": authority["consent_policy_id"],
                "consentPolicyRevision": authority["consent_policy_revision"],
                "policyProvenance": "unverified_legacy" if authority["consent_policy_id"] == "legacy-unverified" else "verified_current",
            }

    def recover_interrupted(
        self, source_identity: str, cleanup_unpublished: Callable[[str], None] | None = None,
        cleanup_staged_audio: Callable[[str], dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        if SOURCE_IDENTITY_RE.fullmatch(source_identity) is None or self._authority_store is None:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media source identity is invalid.")
        with self._lock:
            if self._active_for_source(source_identity) is not None:
                raise MediaAcquisitionError("V3_MEDIA_SOURCE_TASK_ACTIVE", "An active Runtime task cannot be recovered.", status=409)
            authority = self._authority_store.source_authority(source_identity)
            if authority is None or authority["state"] not in {"active", "cancelling", "cleanup_incomplete"}:
                raise MediaAcquisitionError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "No interrupted source task is available for recovery.", status=409)
            task_id = authority["task_id"]
            try:
                product = self._authority_store.get(task_id)
            except Exception:
                product = None
            if authority["state"] != "cleanup_incomplete" and product is not None and product["sourceIdentity"] == source_identity and product["state"] in {"ready", "degraded"} and product["projections"] is not None:
                self._authority_store.mark_source_authority(task_id, "published")
                return {"disposition": "published", "authoritativeTaskId": task_id}
            owner_pid = authority.get("owner_pid")
            owner_start = authority.get("owner_start")
            if not isinstance(owner_pid, int) or not isinstance(owner_start, str) or not owner_start:
                raise MediaAcquisitionError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Interrupted task ownership is unverified.", status=409)
            observed_start = process_start_token(owner_pid)
            if observed_start is not None:
                raise MediaAcquisitionError("V3_MEDIA_SOURCE_TASK_ACTIVE" if observed_start == owner_start else "V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Task owner process is still running or has been reused.", status=409)
            try:
                os.kill(owner_pid, 0)
            except ProcessLookupError:
                pass
            except OSError as exc:
                raise MediaAcquisitionError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Task owner liveness cannot be verified.", status=409) from exc
            else:
                raise MediaAcquisitionError("V3_MEDIA_SOURCE_TASK_ACTIVE", "Task owner process is still running.", status=409)
            try:
                receipt = self.sandbox.cleanup(task_id)
            except TaskArtifactError as exc:
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Interrupted task cleanup failed.", status=500) from exc
            if receipt["residualCount"] != 0:
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Interrupted task retains private artifacts.", status=500)
            if cleanup_staged_audio is not None:
                try:
                    staged_receipt = cleanup_staged_audio(task_id)
                except Exception as exc:
                    raise MediaAcquisitionError(
                        "V3_MEDIA_CLEANUP_INCOMPLETE", "Interrupted ASR staging cleanup failed.", status=500
                    ) from exc
                if staged_receipt.get("residualCount") != 0:
                    raise MediaAcquisitionError(
                        "V3_MEDIA_CLEANUP_INCOMPLETE", "Interrupted ASR staging retains private artifacts.", status=500
                    )
            if cleanup_unpublished is not None:
                try:
                    cleanup_unpublished(task_id)
                except Exception as exc:
                    raise MediaAcquisitionError(
                        "V3_MEDIA_CLEANUP_INCOMPLETE", "Interrupted product evidence cleanup failed.", status=500
                    ) from exc
            self._authority_store.mark_source_authority(
                task_id, "cancelled" if authority["state"] == "cancelling" else "failed"
            )
            return {"disposition": "abandoned", "authoritativeTaskId": task_id}

    def _create_locked(self, request: MediaAcquisitionRequest) -> dict[str, Any]:
        try:
            self.sandbox.create(request.task_id)
        except TaskArtifactError as exc:
            raise MediaAcquisitionError(exc.code, str(exc), status=409) from exc
        if self._authority_store is not None:
            try:
                authority = self._authority_store.reserve_source_authority(
                    request.source_identity, request.task_id, request.adapter_id,
                    request.consent_policy_id, request.consent_policy_revision,
                )
            except Exception:
                self.sandbox.cleanup(request.task_id)
                raise
            if authority["task_id"] != request.task_id:
                self.sandbox.cleanup(request.task_id)
                raise MediaAcquisitionError("V3_MEDIA_SOURCE_TASK_ACTIVE", "Another Runtime owns this media source.", status=409)
        return self._remember_created_request(request)

    def _remember_created_request(self, request: MediaAcquisitionRequest) -> dict[str, Any]:
        task = {
            "schemaVersion": "media-acquisition-task/v1",
            "taskId": request.task_id,
            "sourceIdentity": request.source_identity,
            "adapterId": request.adapter_id,
            "mediaId": request.media_id,
            "playbackUnitId": request.playback_unit_id,
            "partId": request.part_id,
            # GC-B6AE-C (R01): the acquisition record id is minted ONCE by
            # the acquisition owner and never changes.  The consumption
            # receipt and the ASR reference bind the SAME id.
            "acquisitionRecordId": f"mar_{secrets.token_hex(16)}",
            "state": "created",
            "consentPolicyId": request.consent_policy_id,
            "consentPolicyRevision": request.consent_policy_revision,
            "credentialLeaseId": None,
            "captureGrantId": None,
            "startedAt": utc_now(),
            "terminalAt": None,
            "failureCode": None,
        }
        self._requests[request.task_id] = request
        self._tasks[request.task_id] = task
        self._cancel_hooks[request.task_id] = []
        self._route_failures[request.task_id] = []
        self._cleanup_events[request.task_id] = Event()
        return dict(task)

    def record_route_failure(self, task_id: str, route: str, failure_code: str) -> dict[str, Any]:
        if not re.fullmatch(r"V3_MEDIA_[A-Z0-9_]{3,80}", failure_code):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Route failure code is invalid.", status=400)
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None or task["state"] in TERMINAL_STATES:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Task cannot record route failure.", status=409)
            failures = self._route_failures[task_id]
            expected_index = len(failures)
            if expected_index >= len(CAPTURE_FALLBACK_ROUTES) or route != CAPTURE_FALLBACK_ROUTES[expected_index]:
                raise MediaAcquisitionError("V3_MEDIA_ROUTE_ORDER_INVALID", "Route failures must follow the frozen order.", status=409)
            failures.append({"route": route, "failureCode": failure_code})
            eligible = len(failures) == len(CAPTURE_FALLBACK_ROUTES)
            task["state"] = "acquiring"
            return {"taskId": task_id, "failures": [dict(item) for item in failures], "captureFallbackEligible": eligible}

    def capture_eligibility(self, task_id: str) -> dict[str, Any]:
        with self._lock:
            if task_id not in self._tasks:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            failures = self._route_failures.get(task_id, [])
            return {
                "taskId": task_id,
                "failures": [dict(item) for item in failures],
                "captureFallbackEligible": len(failures) == len(CAPTURE_FALLBACK_ROUTES),
            }

    def local_import_eligibility(self, task_id: str, source_identity: str) -> dict[str, Any]:
        """Prove a task/source is an eligible BLOCKED acquisition for a local import.

        This is the PRODUCTION eligibility query. It is the only thing that may
        authorise allocating an import record, a token, a quota reservation, a
        sandbox or a writer, so every condition is checked here and nowhere
        else:

          * the exact taskId AND sourceIdentity are the ones this task owns;
          * all three automatic routes have failed in the frozen order;
          * there is NO selected input yet;
          * there is NO active capture on the task;
          * there is NO terminal or published source authority.
        """
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError(
                    "V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404
                )
            if task["sourceIdentity"] != source_identity:
                raise MediaAcquisitionError(
                    "V3_MEDIA_TASK_INVALID", "Media source identity does not match the task.", status=409
                )
            failures = self._route_failures.get(task_id, [])
            if len(failures) != len(CAPTURE_FALLBACK_ROUTES):
                raise MediaAcquisitionError(
                    "V3_MEDIA_CAPTURE_NOT_ELIGIBLE",
                    "The three automatic routes have not all failed.",
                    status=409,
                )
            if task.get("selectedInput") is not None:
                raise MediaAcquisitionError(
                    "V3_MEDIA_CAPTURE_NOT_ELIGIBLE", "The task already holds a selected input.", status=409
                )
            if task.get("captureGrantId") is not None or task["state"] == "capturing":
                raise MediaAcquisitionError(
                    "V3_MEDIA_CAPTURE_NOT_ELIGIBLE", "The task already has an active capture.", status=409
                )
            if task["state"] in TERMINAL_STATES:
                raise MediaAcquisitionError(
                    "V3_MEDIA_CAPTURE_NOT_ELIGIBLE", "The task already reached a terminal state.", status=409
                )
            authority = self._authority_store.source_authority(source_identity) if self._authority_store is not None else None
            if authority is not None and authority["state"] in {
                "published", "cancelling", "failed", "cancelled", "cleanup_incomplete",
            }:
                raise MediaAcquisitionError(
                    "V3_MEDIA_CAPTURE_NOT_ELIGIBLE", "The media source already has a terminal authority.", status=409
                )
            return {
                "taskId": task_id,
                "sourceIdentity": source_identity,
                "failures": [dict(item) for item in failures],
                "eligible": True,
            }

    def bind_capture_grant(self, task_id: str, grant_id: str) -> dict[str, Any]:
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            failures = self._route_failures.get(task_id, [])
            if task is None or task["state"] in TERMINAL_STATES or len(failures) != len(CAPTURE_FALLBACK_ROUTES):
                raise MediaAcquisitionError("V3_MEDIA_CAPTURE_NOT_ELIGIBLE", "Task has not exhausted the three prior routes.", status=409)
            if task["captureGrantId"] not in {None, grant_id}:
                raise MediaAcquisitionError("V3_MEDIA_CAPTURE_ALREADY_ACTIVE", "Task already has a capture grant.", status=409)
            task["captureGrantId"] = grant_id
            task["state"] = "capturing"
            return dict(task)

    def _require_non_diagnostic_task(self, task_id: str) -> None:
        if task_id in self._order6_active:
            raise MediaAcquisitionError("V3_MEDIA_ACQUISITION_IN_PROGRESS", "Diagnostic acquisition owns this task.", status=409)
        if task_id in self._order6_used:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Diagnostic acquisition task is retired.", status=409)

    def _diagnose_order6_transport(
        self, *, task_id: str, identity: MediaIdentity, expected_format_ids: tuple[str, ...] | None,
        access: AcquisitionAccessContext, work_deadline: float, downloader: Any, handoff_owner: Any,
        selection_policy: str | None = None,
    ) -> _Order6AcquisitionResult:
        """One private transport launch; never a normal acquisition result."""
        from ..processing_handoff import ProcessingHandoffOwner, _order6_selection_scope
        from .downloaders.yt_dlp import _ORDER6_CHILD_TEARDOWN_SECONDS, YtDlpMediaDownloader, _Order6TransportResult

        def refused() -> MediaAcquisitionError:
            return MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Diagnostic task binding is invalid.", status=409)

        if not (
            type(task_id) is str and TASK_ID_RE.fullmatch(task_id)
            and type(identity) is MediaIdentity and identity.adapter_id == "bilibili"
            and type(identity.media_id) is str and re.fullmatch(r"BV[A-Za-z0-9]{1,94}", identity.media_id)
            and type(identity.playback_unit_id) is str and re.fullmatch(r"[1-9][0-9]{0,15}", identity.playback_unit_id)
            and type(identity.part_index) is int and type(identity.part_count) is int
            and 1 <= identity.part_index <= identity.part_count <= 65536 and identity.part_id == f"p{identity.part_index}"
            and type(identity.duration_seconds) in (int, float) and 0 < identity.duration_seconds
            and math.isfinite(identity.duration_seconds)
            and _order6_selection_scope(expected_format_ids, selection_policy)
            and type(work_deadline) in (int, float) and time.monotonic() < work_deadline
            and math.isfinite(work_deadline)
            and type(access) is AcquisitionAccessContext and access.is_valid_identity()
            and access.mode == "task_lease" and access.session_generation is None
            and type(access.lease_id) is str and bool(access.lease_id)
            and access.task_id == task_id and access.adapter_id == identity.adapter_id
            and self._authority_store is not None and self._access_owner is not None
            and callable(getattr(downloader, "_diagnose_order6_transport", None))
            and callable(getattr(handoff_owner, "bind_order6_transport", None))
            and callable(getattr(handoff_owner, "close_order6_transport", None))
            and callable(getattr(handoff_owner, "order6_transport_invocation", None))
            and (selection_policy is None or (
                type(handoff_owner) is ProcessingHandoffOwner and type(downloader) is YtDlpMediaDownloader
                and downloader._handoff_owner is handoff_owner and downloader._access_owner is self._access_owner
            ))
        ):
            raise refused()
        source = f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        store = self._authority_store
        owner_start = process_start_token(os.getpid())
        reservation = _Order6InFlight()
        worker = current_thread()

        def current_authority(states: tuple[str, ...]) -> bool:
            authority = store.source_authority(source)
            return (
                bool(owner_start) and authority is not None and authority.get("state") in states
                and authority.get("task_id") == task_id and authority.get("adapter_id") == identity.adapter_id
                and authority.get("owner_pid") == os.getpid() and authority.get("owner_start") == owner_start
                and authority.get("authority_epoch") == access.authority_epoch
                and (authority.get("consent_policy_id"), authority.get("consent_policy_revision"))
                == (request.consent_policy_id, request.consent_policy_revision)
            )

        with self._lock:
            self._require_non_diagnostic_task(task_id)
            if task_id in self._executing:
                raise MediaAcquisitionError("V3_MEDIA_ACQUISITION_IN_PROGRESS", "Media acquisition is already running.", status=409)
            task = self._tasks.get(task_id)
            request = self._requests.get(task_id)
            if (task is None or request is None or request.source_identity != source
                    or task["state"] != "created" or task.get("credentialLeaseId") is not None
                    or task.get("captureGrantId") is not None or task_id in self._inputs
                    or task_id in self._local_imports or self._route_failures.get(task_id)
                    or self._cancel_hooks.get(task_id)
                    or not current_authority(("active",))):
                raise refused()
            acquisition_record_id = task["acquisitionRecordId"]
            self._executing.add(task_id)
            self._order6_used.add(task_id)
            self._order6_active[task_id] = reservation

        def coordinator_check() -> bool:
            with self._lock:
                current = self._tasks.get(task_id)
                return (
                    current_thread() is worker and self._order6_active.get(task_id) is reservation
                    and task_id in self._executing
                    and not reservation.cancel_requested and not reservation.finishing
                    and current is task and self._requests.get(task_id) is request
                    and task["state"] == "created" and task["sourceIdentity"] == source
                    and task["acquisitionRecordId"] == acquisition_record_id
                    and time.monotonic() < work_deadline and current_authority(("active",))
                )

        def attach_stop(event: Event, callback: Callable[[], None]) -> bool:
            with self._lock:
                if (type(event) is not Event or event.is_set() or not callable(callback)
                        or reservation.stop_event is not None or not coordinator_check()):
                    return False
                reservation.stop_event = event
                reservation.stop_callback = callback
                return True

        binding = transport = None
        callback_closed = binding_closed = local_closed = sandbox_removed = False
        try:
            binding = handoff_owner.bind_order6_transport(
                task_id=task_id, identity=identity, expected_format_ids=expected_format_ids, access=access,
                acquisition_record_id=acquisition_record_id, coordinator_check=coordinator_check, attach_stop=attach_stop,
                **({"selection_policy": selection_policy} if selection_policy is not None else {}),
            )
        except Exception as exc:
            # This code means the handoff owner proved nothing was retained.
            local_closed = callback_closed = binding_closed = (
                getattr(exc, "code", None) == "V3_MEDIA_ORDER6_BINDING_REFUSED"
            )
            if local_closed:
                with self._lock:
                    if not reservation.cancel_requested:
                        del self._order6_active[task_id]
                        self._order6_used.remove(task_id)
                        self._executing.remove(task_id)
                        return _Order6AcquisitionResult(
                            "binding_refused", callback_closed=True, binding_closed=True,
                        )
                # Cancellation won, so retiring the task also requires
                # releasing its exact lease even though binding never opened.
                local_closed = False
                try:
                    owner = self._access_owner
                    with owner.commit_guard(access):
                        selected = owner.select(
                            task_id=task_id, adapter_id=identity.adapter_id, lease_id=access.lease_id,
                        )
                        with self._lock:
                            current = (
                                self._order6_active.get(task_id) is reservation and reservation.cancel_requested
                                and self._tasks.get(task_id) is task and self._requests.get(task_id) is request
                                and task["state"] == "created" and task["sourceIdentity"] == source
                                and task["acquisitionRecordId"] == acquisition_record_id
                                and current_authority(("active", "cancelling"))
                            )
                        if selected == access and current:
                            local_closed = owner._release_task_lease_credentials(access) is True
                except Exception:
                    pass
        teardown_deadline = None
        if binding is not None:
            process_closed = True
            owns_stop = False

            def authorize_selection(proposal: dict[str, Any]) -> tuple[str, ...]:
                from .selected_download import verify_order6_selection

                if selection_policy is None or not coordinator_check():
                    raise refused()
                verified = verify_order6_selection(
                    downloader._yt_dlp, downloader._yt_dlp_sha256, identity, proposal,
                )
                if verified is None:
                    raise refused()
                # Replay uses no task locks. Revalidate the live reservation
                # and lease under the formal owner before granting a send.
                return handoff_owner._lock_order6_selection(binding, verified_format_ids=verified)

            try:
                stop_event = binding.stop_event
                if type(stop_event) is not Event or stop_event is not reservation.stop_event:
                    raise refused()
                owns_stop = True
                with handoff_owner.order6_transport_invocation(binding):
                    process_closed = False
                    candidate = downloader._diagnose_order6_transport(
                        task_id=task_id, identity=identity, expected_format_ids=expected_format_ids, access=access,
                        stop_event=stop_event, work_deadline=work_deadline,
                        **({"selection_policy": selection_policy, "authorize_selection": authorize_selection}
                           if selection_policy is not None else {}),
                    )
                if type(candidate) is _Order6TransportResult:
                    transport = candidate
                    process_closed = transport.process in {"not_started", "exit_observed"}
                    local_closed = transport.local_cleanup_proved
            except Exception:
                local_closed = False
            # If the child did not start, the coordinator still owns the
            # formally bound lease. Never retry an explicit release failure.
            if process_closed and owns_stop and (
                transport is None or (local_closed and transport.process == "not_started"
                                      and transport.lease_credentials_released is None)
            ):
                local_closed = False
                try:
                    local_closed = self._access_owner._release_task_lease_credentials(access) is True
                except Exception:
                    pass
            elif local_closed and transport is not None and transport.lease_credentials_released is not True:
                local_closed = False
            # An unproved child retains its stop registration; removing it
            # would take away revocation's remaining way to signal the child.
            teardown_deadline = time.monotonic() + _ORDER6_CHILD_TEARDOWN_SECONDS
            if process_closed:
                try:
                    receipt = handoff_owner.close_order6_transport(binding, deadline=teardown_deadline)
                    callback_closed = receipt.callback_closed is True
                    binding_closed = receipt.binding_closed is True
                except Exception:
                    pass

        teardown_deadline = teardown_deadline or time.monotonic() + _ORDER6_CHILD_TEARDOWN_SECONDS
        with self._lock:
            reservation.finishing = True
            pending = reservation.signal_pending
        if pending:
            reservation.signal_done.wait(max(0.0, teardown_deadline - time.monotonic()))
        with self._lock:
            signal_closed = not reservation.signal_pending and not reservation.signal_failed
        if local_closed and callback_closed and binding_closed and signal_closed:
            try:
                sandbox_removed = self.sandbox.cleanup(task_id)["residualCount"] == 0
            except Exception:
                pass
        with self._lock:
            clean = sandbox_removed
            cancelled = (
                reservation.cancel_requested
                or (reservation.stop_event is not None and reservation.stop_event.is_set())
                or (transport is not None and transport.outcome == "cancelled")
            )
        # The authority store can dispatch post-commit cleanup callbacks.
        # Do not run it while holding this coordinator's lock.
        try:
            if not current_authority(("active", "cancelling", "cancelled")):
                clean = False
            else:
                store.mark_source_authority(task_id, "cancelled" if clean else "cleanup_incomplete")
        except Exception:
            clean = False
        with self._lock:
            task.update(
                state="cancelled" if clean else "failed", terminalAt=utc_now(),
                failureCode=None if clean else "V3_MEDIA_CLEANUP_INCOMPLETE",
            )
            if clean:
                self._order6_active.pop(task_id)
                self._executing.discard(task_id)
                self._stop_signals.pop(task_id, None)
                self._cleanup_events[task_id].set()
            else:
                reservation.finishing = False
        return _Order6AcquisitionResult(
            ("cancelled" if cancelled else "closed") if clean else "cleanup_incomplete",
            transport, callback_closed, binding_closed, sandbox_removed,
        )

    def acquire_input(
        self,
        task_id: str,
        *,
        lease_store: Any,
        acquirers: dict[str, MediaAcquirer],
        preserve_expected_failures: bool = False,
    ) -> dict[str, Any]:
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            if task_id in self._executing:
                raise MediaAcquisitionError("V3_MEDIA_ACQUISITION_IN_PROGRESS", "Media acquisition is already running.", status=409)
            self._executing.add(task_id)
        try:
            return self._acquire_input(
                task_id, lease_store=lease_store, acquirers=acquirers,
                preserve_expected_failures=preserve_expected_failures,
            )
        finally:
            with self._lock:
                self._executing.discard(task_id)

    def _acquire_input(
        self,
        task_id: str,
        *,
        lease_store: Any,
        acquirers: dict[str, MediaAcquirer],
        preserve_expected_failures: bool = False,
    ) -> dict[str, Any]:
        with self._lock:
            task = self._tasks.get(task_id)
            request = self._requests.get(task_id)
            if task is None or request is None or task["state"] in TERMINAL_STATES:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Task cannot acquire media input.", status=409)
            existing = self._inputs.get(task_id)
            if existing is not None:
                return dict(existing)
            existing_failures = self._route_failures.get(task_id, [])
            if preserve_expected_failures and len(existing_failures) >= 2:
                return {
                    "outcome": "awaiting_public_subtitle",
                    "input": None,
                    "failures": [dict(item) for item in existing_failures],
                }
            acquirer = acquirers.get(request.adapter_id)
            if acquirer is None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "No registered media acquirer exists.")
            task["state"] = "acquiring"
        try:
            # P2: the credential authority is SELECTED once and the
            # material is resolved only for the call that needs it.  The
            # coordinator never keeps a naked credential list across the
            # local processing.
            access = self._select_access(task_id, request.adapter_id)
            try:
                credentials = self._resolve_credentials(access)
                try:
                    identity = acquirer.resolve_identity(
                        request.media_id, request.playback_unit_id, request.part_id, credentials
                    )
                finally:
                    credentials.clear()
            except MediaAcquisitionError as exc:
                if not preserve_expected_failures or exc.code not in ROUTE_FAILURE_CODES:
                    raise
                self.record_route_failure(task_id, "credentialed_subtitle", exc.code)
                second = self.record_route_failure(task_id, "credentialed_media_asr", exc.code)
                return {
                    "outcome": "awaiting_public_subtitle",
                    "input": None,
                    "failures": second["failures"],
                }
            subtitle_failures: list[str] = []
            try:
                discovery = acquirer.probe_subtitles_with_receipt(identity, self._resolve_credentials(access))
                candidates = discovery.candidates
                discovery_receipt = {
                    "authority": "acquisition_task",
                    "subtitleItemCount": len(candidates),
                    "discoverySha256": discovery.response_sha256,
                    "observedAt": discovery.observed_at,
                }
            except MediaAcquisitionError as exc:
                if not preserve_expected_failures or exc.code not in ROUTE_FAILURE_CODES:
                    raise
                candidates = ()
                discovery_receipt = None
                subtitle_failures.append(exc.code)
            for candidate in candidates:
                try:
                    subtitle = acquirer.acquire_subtitle(identity, candidate, self._resolve_credentials(access))
                    payload = json.dumps({
                        "language": subtitle.language,
                        "bodySha256": subtitle.body_sha256,
                        "sourceSha256": subtitle.source_sha256,
                        "segments": [
                            {"startMs": item.start_ms, "endMs": item.end_ms, "text": item.text, "textSha256": item.text_sha256}
                            for item in subtitle.segments
                        ],
                    }, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
                    artifact = self.sandbox.write_bytes(task_id, "subtitle", payload)
                    self._public_segments[task_id] = tuple(
                        {
                            "segmentId": f"seg_{index:06d}",
                            "startMs": item.start_ms,
                            "endMs": item.end_ms,
                            "text": item.text,
                        }
                        for index, item in enumerate(subtitle.segments)
                    )
                    result = {
                        "route": "credentialed_subtitle",
                        "artifact": artifact.public_dict(),
                        "fallbackReasonCodes": [],
                        "subtitleDiscovery": discovery_receipt,
                    }
                    break
                except MediaAcquisitionError as exc:
                    if exc.code not in {"V3_MEDIA_SUBTITLE_UNAVAILABLE", "V3_MEDIA_PLATFORM_REJECTED", "V3_MEDIA_TRANSCRIPT_PROVENANCE_INVALID"}:
                        raise
                    subtitle_failures.append(exc.code)
            else:
                first_failure = subtitle_failures[0] if subtitle_failures else "V3_MEDIA_SUBTITLE_UNAVAILABLE"
                try:
                    media = acquirer.acquire_audio(task_id, identity, access)
                except MediaAcquisitionError as exc:
                    if not preserve_expected_failures or exc.code not in ROUTE_FAILURE_CODES:
                        raise
                    first = self.record_route_failure(task_id, "credentialed_subtitle", first_failure)
                    second = self.record_route_failure(task_id, "credentialed_media_asr", exc.code)
                    return {
                        "outcome": "awaiting_public_subtitle",
                        "input": None,
                        "failures": second["failures"],
                    }
                result = {
                    "route": "credentialed_media_asr",
                    "artifact": media.artifact.public_dict(),
                    "fallbackReasonCodes": [first_failure],
                    "subtitleDiscovery": discovery_receipt,
                    "durationMs": round(media.identity.duration_seconds * 1000),
                    "sampleRateHz": media.sample_rate_hz,
                    "channels": media.channels,
                    "sampleWidthBytes": 2,
                }
        except MediaCredentialFailure as exc:
            if not self._fail_acquisition(task_id, exc.code):
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Acquisition cleanup failed.", status=500) from exc
            raise MediaAcquisitionError(exc.code, "Credential lease is unavailable.", status=exc.status) from exc
        except Exception as exc:
            # The projection is read again after the panel reopens. Keep local
            # handoff conflicts distinct from an upstream platform refusal.
            failure_code = "V3_MEDIA_PLATFORM_REJECTED"
            if isinstance(exc, MediaAcquisitionError) and exc.code in {
                "V3_MEDIA_HANDOFF_AUTHORITY_CHANGED", "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH",
                "V3_MEDIA_HANDOFF_INPUT_INVALID", "V3_MEDIA_HANDOFF_INVALID",
                "V3_MEDIA_HANDOFF_REVISION_MISMATCH", "V3_MEDIA_HANDOFF_STOPPED",
            }:
                failure_code = exc.code
            if not self._fail_acquisition(task_id, failure_code):
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Acquisition cleanup failed.", status=500) from exc
            raise
        with self._lock:
            self._inputs[task_id] = result
            return dict(result)

    def _fail_acquisition(self, task_id: str, failure_code: str) -> bool:
        with self._lock:
            try:
                receipt = self.sandbox.cleanup(task_id)
                cleaned = receipt["residualCount"] == 0
            except Exception:
                cleaned = False
            current = self._tasks[task_id]
            current.update(
                state="failed", terminalAt=utc_now(),
                failureCode=failure_code if cleaned else "V3_MEDIA_CLEANUP_INCOMPLETE",
            )
            if self._authority_store is not None:
                self._authority_store.mark_source_authority(task_id, "failed" if cleaned else "cleanup_incomplete")
            return cleaned

    def get(self, task_id: str) -> dict[str, Any]:
        with self._lock:
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            return dict(task)

    def latest_for_source(self, source_identity: str) -> dict[str, Any]:
        with self._lock:
            if self._authority_store is not None:
                authority = self._authority_store.source_authority(source_identity)
                if authority is not None:
                    task = self._tasks.get(authority["task_id"])
                    if task is None:
                        raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Current source task is unavailable in this Runtime.", status=404)
                    return dict(task)
            candidates = [task for task in self._tasks.values() if task["sourceIdentity"] == source_identity]
            if not candidates:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            return dict(max(candidates, key=lambda item: (item["startedAt"], item["taskId"])))

    def selected_input(self, task_id: str) -> dict[str, Any] | None:
        with self._lock:
            self.get(task_id)
            value = self._inputs.get(task_id)
            return dict(value) if value is not None else None

    def public_segments(self, task_id: str) -> tuple[dict[str, Any], ...]:
        with self._lock:
            self.get(task_id)
            return tuple(dict(item) for item in self._public_segments.get(task_id, ()))

    def acquisition_context(self, task_id: str) -> dict[str, Any] | None:
        """Return the bound acquisition facts of a task.

        The facts are the ONCE minted acquisition record id, the consent
        revision of the task and the CURRENT verified dependency generation.
        A generation that cannot be verified is a refusal, never a
        placeholder.
        """

        with self._lock:
            task = self._tasks.get(task_id)
            if task is None:
                return None
            record_id = self._stable_acquisition_record_id(task)
            consent_revision = int(task.get("consentPolicyRevision") or 0)
        if not record_id:
            return None
        generation = self._current_dependency_generation(task_id)
        if not generation:
            return None
        return {
            "acquisitionRecordId": record_id,
            "consentRevision": consent_revision,
            "dependencyGeneration": generation,
        }

    def _current_dependency_generation(self, task_id: str) -> str | None:
        """Return the CURRENT verified dependency generation of a task."""

        if self._dependency_generation_resolver is None:
            return None
        try:
            generation = self._dependency_generation_resolver(task_id)
        except Exception:  # noqa: BLE001 - an unverifiable generation is a refusal
            return None
        return generation if isinstance(generation, str) and generation else None

    @staticmethod
    def _stable_acquisition_record_id(task: dict[str, Any]) -> str:
        """Return the ONCE minted acquisition record id of a task.

        The id belongs to the acquisition, not to a reader of it: the
        consumption receipt and the ASR reference bind the SAME id.
        """

        record_id = str(task.get("acquisitionRecordId") or "")
        if not record_id:
            record_id = f"mar_{secrets.token_hex(16)}"
            task["acquisitionRecordId"] = record_id
        return record_id

    def audio_reference(self, task_id: str) -> AcquisitionAudioRef:
        """Rebuild a private, task-bound ASR input from a successful audio route."""
        with self._lock:
            task = self._tasks.get(task_id)
            result = self._inputs.get(task_id)
            # `explicit_local_media_asr` is the user-gesture route; it lands in
            # this same structure, so both audio routes are rebuilt here.
            if task is None or result is None or result.get("route") not in AUDIO_INPUT_ROUTES:
                raise MediaAcquisitionError("V3_MEDIA_TRANSCRIPT_AUDIO_UNAVAILABLE", "Task has no acquired audio input.", status=409)
            artifact = result.get("artifact")
            if not isinstance(artifact, dict):
                raise MediaAcquisitionError("V3_MEDIA_TRANSCRIPT_AUDIO_UNAVAILABLE", "Task audio receipt is invalid.", status=409)
            return AcquisitionAudioRef(
                task_id=task_id,
                source_identity=task["sourceIdentity"],
                acquisition_record_id=self._stable_acquisition_record_id(task),
                artifact=ArtifactRef(
                    task_id=task_id,
                    artifact_id=str(artifact["artifactId"]),
                    kind=str(artifact["kind"]),
                    byte_length=int(artifact["byteLength"]),
                    sha256=str(artifact["sha256"]),
                ),
                duration_ms=int(result["durationMs"]),
                sample_rate_hz=int(result["sampleRateHz"]),
                channels=int(result["channels"]),
                sample_width_bytes=int(result["sampleWidthBytes"]),
            )

    def register_cancel_hook(self, task_id: str, callback: Callable[[], None]) -> None:
        if not callable(callback):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Cancellation hook must be callable.")
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None or task["state"] in TERMINAL_STATES:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Task cannot accept cancellation work.", status=409)
            self._cancel_hooks[task_id].append(callback)

    def register_stop_signal(self, task_id: str, callback: Callable[[], None]) -> None:
        """Register a SIGNAL-ONLY stop callback of ONE task.

        A signal callback only LATCHES a stop: it never deletes an input,
        never removes an artifact and never runs a cleanup.  It is callback
        WIRING and not another stop-state owner: the task stop latch and its
        publication gate stay with their single owner.
        """

        if not callable(callback):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Stop signal must be callable.")
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            self._stop_signals.setdefault(task_id, []).append(callback)

    def _emit_stop_signals(self, task_id: str, signals: tuple[Callable[[], None], ...]) -> None:
        """Emit the signal-only stop callbacks of ONE task.

        The emission happens OUTSIDE the coordinator lock and BEFORE any
        cleanup hook runs.  A failing callback is OBSERVABLE and never a
        success.
        """

        for callback in signals:
            try:
                callback()
            except Exception as exc:
                raise MediaAcquisitionError(
                    "V3_MEDIA_CLEANUP_INCOMPLETE", "The task stop signal failed.", status=500
                ) from exc

    def cancel(self, task_id: str) -> dict[str, Any]:
        wait_for_cleanup: Event | None = None
        stop_signals: tuple[Callable[[], None], ...] = ()
        executing = False
        diagnostic_signal = None
        with self._lock:
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            diagnostic = self._order6_active.get(task_id)
            if diagnostic is not None:
                executing = True
                if not diagnostic.cancel_requested and not diagnostic.finishing:
                    diagnostic.cancel_requested = True
                    diagnostic.signal_pending = True
                    diagnostic_signal = diagnostic.stop_callback
                    stop_signals = tuple(self._stop_signals.get(task_id, ()))
                    owns_signal = True
                else:
                    owns_signal = False
            else:
                owns_signal = False
                if task["state"] in TERMINAL_STATES:
                    return dict(task)
                # These callbacks run only after releasing the coordinator lock.
                stop_signals = tuple(self._stop_signals.get(task_id, ()))
                if task_id in self._executing:
                    executing = True
                else:
                    cleanup_event = self._cleanup_events[task_id]
                    if task["state"] == "cleaning":
                        wait_for_cleanup = cleanup_event
                        hooks = ()
                    else:
                        cleanup_event.clear()
                        task["state"] = "cleaning"
                        hooks = tuple(self._cancel_hooks.get(task_id, ()))
                        self._cancel_hooks[task_id] = []
        # The stop is emitted BEFORE any cleanup hook: a running acquisition
        # is signalled first and its own worker owns its cleanup.
        if owns_signal:
            signal_failed = True
            try:
                self._emit_stop_signals(task_id, (diagnostic_signal,) if diagnostic_signal else ())
                self._emit_stop_signals(task_id, stop_signals)
                signal_failed = False
            finally:
                with self._lock:
                    diagnostic.signal_failed = signal_failed
                    diagnostic.signal_pending = False
                    diagnostic.signal_done.set()
        else:
            self._emit_stop_signals(task_id, stop_signals)
        if executing:
            raise MediaAcquisitionError("V3_MEDIA_ACQUISITION_IN_PROGRESS", "Acquisition must finish before task cleanup can begin.", status=409)
        if wait_for_cleanup is not None:
            if not wait_for_cleanup.wait(timeout=30):
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task cleanup did not reach a terminal state.", status=500)
            return self.get(task_id)
        try:
            for callback in hooks:
                callback()
            receipt = self.sandbox.cleanup(task_id)
            if receipt["residualCount"] != 0:
                raise TaskArtifactError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task sandbox retained artifacts.")
        except Exception as exc:
            with self._lock:
                task = self._tasks[task_id]
                task.update(state="failed", terminalAt=utc_now(), failureCode="V3_MEDIA_CLEANUP_INCOMPLETE")
                if self._authority_store is not None:
                    self._authority_store.mark_source_authority(task_id, "cleanup_incomplete")
                cleanup_event.set()
            raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task cancellation cleanup did not complete.", status=500) from exc
        with self._lock:
            task = self._tasks[task_id]
            task.update(state="cancelled", terminalAt=utc_now(), failureCode=None)
            if self._authority_store is not None:
                self._authority_store.mark_source_authority(task_id, "cancelled")
            cleanup_event.set()
            return dict(task)

    def complete(self, task_id: str) -> dict[str, Any]:
        wait_for_cleanup: Event | None = None
        with self._lock:
            self._require_non_diagnostic_task(task_id)
            task = self._tasks.get(task_id)
            if task is None:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task was not found.", status=404)
            if task["state"] == "succeeded":
                return dict(task)
            if task["state"] in TERMINAL_STATES:
                raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task cannot complete.", status=409)
            cleanup_event = self._cleanup_events[task_id]
            if task["state"] == "cleaning":
                wait_for_cleanup = cleanup_event
                hooks = ()
            else:
                cleanup_event.clear()
                task["state"] = "cleaning"
                # R6: the NORMAL completion is NOT a cancellation.  The
                # cancellation hooks belong to `cancel()` only: a successful
                # cleanup must never latch a stop on the local work of a
                # task that is finishing normally.
                hooks = ()
                self._cancel_hooks[task_id] = []
        if wait_for_cleanup is not None:
            if not wait_for_cleanup.wait(timeout=30):
                raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task cleanup did not reach a terminal state.", status=500)
            current = self.get(task_id)
            if current["state"] == "succeeded":
                return current
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition task cannot complete.", status=409)
        try:
            for callback in hooks:
                callback()
            receipt = self.sandbox.cleanup(task_id)
            if receipt["residualCount"] != 0:
                raise TaskArtifactError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task sandbox retained artifacts.")
        except Exception as exc:
            with self._lock:
                task = self._tasks[task_id]
                task.update(state="failed", terminalAt=utc_now(), failureCode="V3_MEDIA_CLEANUP_INCOMPLETE")
                if self._authority_store is not None:
                    self._authority_store.mark_source_authority(task_id, "cleanup_incomplete")
                cleanup_event.set()
            raise MediaAcquisitionError("V3_MEDIA_CLEANUP_INCOMPLETE", "Task completion cleanup did not complete.", status=500) from exc
        with self._lock:
            task = self._tasks[task_id]
            task.update(state="succeeded", terminalAt=utc_now(), failureCode=None)
            cleanup_event.set()
            return dict(task)

    def active_task_count(self) -> int:
        with self._lock:
            return sum(task["state"] not in TERMINAL_STATES for task in self._tasks.values())

    def _select_access(self, task_id: str, adapter_id: str) -> Any:
        """Select EXACTLY ONE credential authority for THIS acquisition."""

        owner = self._access_owner
        if owner is None:
            raise MediaAcquisitionError(
                "V3_MEDIA_LEASE_REQUIRED", "No credential access owner is composed.", status=403
            )
        return owner.select_for_task(task_id=task_id, adapter_id=adapter_id)

    def _resolve_credentials(self, access: Any) -> list[dict[str, Any]]:
        """Resolve the credential material of the SELECTED authority."""

        owner = self._access_owner
        if owner is None:
            raise MediaAcquisitionError(
                "V3_MEDIA_LEASE_REQUIRED", "No credential access owner is composed.", status=403
            )
        return owner.resolve(access)

    def _validate_request(self, request: MediaAcquisitionRequest) -> None:
        identity = SOURCE_IDENTITY_RE.fullmatch(request.source_identity)
        policy = POLICY_RE.fullmatch(request.consent_policy_id)
        registered_policy = self._adapter_policies.get(request.adapter_id)
        if (
            not TASK_ID_RE.fullmatch(request.task_id)
            or not ADAPTER_RE.fullmatch(request.adapter_id)
            or registered_policy is None
            or identity is None
            or identity.group(1) != request.adapter_id
            or identity.groups()[1:] != (request.media_id, request.playback_unit_id, request.part_id)
            or any(not isinstance(value, str) or not value or len(value) > 128 for value in (request.media_id, request.playback_unit_id, request.part_id))
            or policy is None
            # The REGISTERED frozen policy is the authority of the consent
            # REVISION.  The policy ID keeps its stable name and its version
            # suffix is a legacy name, not the revision: the approved P1/P2
            # profile is `bilibili-media-consent/v1` at revision 2.  A
            # revision-1 grant therefore never matches the registered
            # revision-2 policy and is refused here.
            or registered_policy != (request.consent_policy_id, request.consent_policy_revision)
        ):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition request is outside the frozen contract.")


def request_from_payload(payload: dict[str, Any]) -> MediaAcquisitionRequest:
    return MediaAcquisitionRequest(
        task_id=payload["taskId"],
        source_identity=payload["sourceIdentity"],
        adapter_id=payload["adapterId"],
        media_id=payload["mediaId"],
        playback_unit_id=payload["playbackUnitId"],
        part_id=payload["partId"],
        consent_policy_id=payload["consentPolicyId"],
        consent_policy_revision=payload["consentPolicyRevision"],
    )
