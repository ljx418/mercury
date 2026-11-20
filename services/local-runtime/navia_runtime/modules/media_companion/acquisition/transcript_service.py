from __future__ import annotations

import math
import logging
import secrets
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from threading import Event, RLock, Thread
from typing import Any

from ..asr.provider import AsrProviderAdapter, AsrProviderError
from .audio_consumption import AudioConsumptionStore, TranscriptAudioConsumption
from .audio_ref import AudioStagingError, AudioStagingReceipt, TaskAudioStager
from .contracts import AcquisitionAudioRef
from .transcript_validator import ValidatedTranscript, validate_transcript


TRANSCRIPT_FAILURE_CODES = frozenset(
    {
        "V3_MEDIA_TRANSCRIPT_TASK_INVALID",
        "V3_MEDIA_TRANSCRIPT_SOURCE_MISMATCH",
        "V3_MEDIA_TRANSCRIPT_AUDIO_UNAVAILABLE",
        "V3_MEDIA_TRANSCRIPT_AUDIO_UNSAFE",
        "V3_MEDIA_TRANSCRIPT_MODEL_MISMATCH",
        "V3_MEDIA_TRANSCRIPT_PROCESS_TIMEOUT",
        "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
        "V3_MEDIA_TRANSCRIPT_OUTPUT_LIMIT",
        "V3_MEDIA_TRANSCRIPT_EMPTY",
        "V3_MEDIA_TRANSCRIPT_INVALID",
        "V3_MEDIA_TRANSCRIPT_COVERAGE_INDETERMINATE",
        "V3_MEDIA_TRANSCRIPT_CANCELLED",
        "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE",
    }
)
TERMINAL = {"succeeded", "failed", "cancelled"}
LOGGER = logging.getLogger(__name__)


def utc_now() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


@dataclass(frozen=True)
class TranscriptTask:
    audio: AcquisitionAudioRef


class SenseVoiceTranscriptService:
    """Synchronous local transcript service with a single native-ASR execution lane."""

    def __init__(
        self,
        stager: TaskAudioStager,
        provider_factory: Callable[[], AsrProviderAdapter],
        acquisition_cleanup: Callable[[str], dict[str, Any]],
        acquisition_failure_cleanup: Callable[[str], dict[str, Any]] | None = None,
        deferred_routes: frozenset[str] = frozenset(),
        barrier_terminal: Callable[[str], None] | None = None,
        proof_stager: TaskAudioStager | None = None,
    ) -> None:
        self._stager = stager
        # P1: the auxiliary source proof stages from the VISUAL sandbox.  It
        # uses the original ASR task root and the original receipt DB, and
        # every before/after staging validation uses THAT instance.
        self._proof_stager = proof_stager
        self._provider_factory = provider_factory
        self._acquisition_cleanup = acquisition_cleanup
        self._acquisition_failure_cleanup = acquisition_failure_cleanup or acquisition_cleanup
        # WP-B: on a deferred (local import) route the ASR stage is ONE OF TWO
        # consumers of the shared input, so it must NOT clean that input up. It
        # only submits a terminal receipt; `LocalMediaConsumerBarrier` is the
        # single cleanup owner. Every other route keeps the existing behaviour.
        self._deferred_routes = deferred_routes
        self._barrier_terminal = barrier_terminal
        # Tasks whose shared input the barrier owns. The orchestrator registers
        # them explicitly: the service can only see its own input, never the
        # coordinator's route table, and guessing would release someone else's
        # bytes.
        self._deferred_tasks: set[str] = set()
        # P1: the auxiliary source-proof reservations.  They are NOT public
        # transcript tasks: no entry is created in _tasks, _requests or
        # _private_results, and no auxiliary text is ever published.
        self._proof_reservations: set[str] = set()
        self._tasks: dict[str, dict[str, Any]] = {}
        self._requests: dict[str, TranscriptTask] = {}
        self._staged_audio: dict[str, tuple[Any, Any]] = {}
        self._cancel: dict[str, Event] = {}
        # The ACTUAL stop owner of the credentialed primaries.  It is bound
        # per task and it owns the ONE Event the primary observes.
        self._owners: dict[str, Any] = {}
        # The tasks whose queued cleanup a cancel claimed.  A worker and a
        # queued cancel never delete the same input.
        self._queued_cancels: set[str] = set()
        # The private publication gates of the tasks WITHOUT an owner.
        self._gates: dict[str, RLock] = {}
        self._private_results: dict[str, ValidatedTranscript] = {}
        self._audio_consumption: dict[str, TranscriptAudioConsumption] = {}
        self._audio_consumption_store = AudioConsumptionStore(stager.tasks_root)
        self._private_diagnostics: dict[str, dict[str, object]] = {}
        self._threads: dict[str, Thread] = {}
        self._lock = RLock()
        self._execution_lock = RLock()

    def _gate(self, task_id: str) -> RLock:
        with self._lock:
            gate = self._gates.get(task_id)
            if gate is None:
                gate = RLock()
                self._gates[task_id] = gate
            return gate

    @contextmanager
    def _publication_guard(self, task_id: str) -> Iterator[None]:
        """The publication gate of ONE task.

        With an owner it is the OWNER's gate: the selected authority, then the
        task stop/publication gate, then the service lock.  Without an owner
        it is the private gate of this service and the legacy behaviour is
        preserved.
        """

        owner = self._owners.get(task_id)
        if owner is not None:
            with owner.local_processing_guard(task_id):
                yield
            return
        with self._gate(task_id):
            yield

    def create(self, request: TranscriptTask, *, stop_owner: Any = None) -> dict[str, Any]:
        """Create ONE transcript task.

        The optional ``stop_owner`` binds the ACTUAL stop owner of the task:
        the primary then observes the OWNER's Event and its publication is
        serialized with the owner's stop.  A legacy direct service call keeps
        the private Event and the original default behaviour.
        """

        try:
            request.audio.validate()
        except ValueError as exc:
            raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Transcript task input is invalid.") from exc
        task_id = request.audio.task_id
        with self._lock:
            previous = self._requests.get(task_id)
            if previous is not None:
                if previous != request:
                    raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Task ID is bound to another input.")
                return self._public(task_id)
            if task_id in self._proof_reservations:
                # The auxiliary source proof owns this task: the primary
                # request refuses BEFORE it touches any staging directory.
                raise AsrProviderError(
                    "V3_MEDIA_TRANSCRIPT_TASK_INVALID", "The task already owns a source proof."
                )
            self._requests[task_id] = request
            try:
                audio, staging_receipt = self._stager.stage(request.audio)
            except Exception:
                self._requests.pop(task_id, None)
                self._cancel.pop(task_id, None)
                try:
                    self._acquisition_failure_cleanup(task_id)
                except Exception:
                    pass
                raise
            self._staged_audio[task_id] = (audio, staging_receipt)
            self._cancel[task_id] = self._stop_event(task_id, stop_owner)
            if stop_owner is not None:
                self._owners[task_id] = stop_owner
            self._tasks[task_id] = {
                "schemaVersion": "v3-media-transcript-execution/v2",
                "taskId": task_id,
                "sourceIdentity": request.audio.source_identity,
                "acquisitionRecordId": request.audio.acquisition_record_id,
                "state": "queued",
                "progress": [],
                "coverage": None,
                "resources": None,
                "result": None,
            }
            self._tasks[task_id]["resources"] = {
                "acquisitionArtifactBytes": staging_receipt.byte_length,
                "temporaryDiskPeakBytes": staging_receipt.byte_length * 2,
                "cpuCoreLimit": 8,
                "memoryLimitBytes": 8 * 1024**3,
                "gpuUsed": False,
            }
            self._observe(task_id, "queued", 0)
            return self._public(task_id)

    def _stop_event(self, task_id: str, stop_owner: Any) -> Event:
        """The stop Event of ONE task.

        With an owner it is the OWNER's actual Event: the primary, the
        acquisition processes and the auxiliary ASR observe the SAME latch.
        Without an owner it is this service's own private Event and the
        legacy behaviour is preserved.
        """

        if stop_owner is None:
            return Event()
        event = stop_owner.stop_event(task_id)
        if not isinstance(event, Event):
            # The bound owner did not supply its actual Event: the primary
            # never silently falls back to a new one.
            raise AsrProviderError(
                "V3_MEDIA_TRANSCRIPT_TASK_INVALID", "The bound stop owner supplied no actual stop event."
            )
        return event

    def start(self, task_id: str) -> dict[str, Any]:
        with self._lock:
            task = self._require(task_id)
            thread = self._threads.get(task_id)
            if task["state"] == "queued" and (thread is None or not thread.is_alive()):
                thread = Thread(target=self.run, args=(task_id,), daemon=True, name=f"navia-transcript-{task_id}")
                self._threads[task_id] = thread
                thread.start()
            return self._public(task_id)

    def wait(self, task_id: str, timeout: float | None = None) -> dict[str, Any]:
        with self._lock:
            self._require(task_id)
            thread = self._threads.get(task_id)
        if thread is not None:
            thread.join(timeout)
        return self.get(task_id)

    def run(self, task_id: str) -> dict[str, Any]:
        with self._execution_lock:
            with self._lock:
                task = self._require(task_id)
                if task["state"] in TERMINAL:
                    return self._public(task_id)
                if task_id in self._queued_cancels:
                    # A queued cancel claimed the cleanup: the worker never
                    # touches the input again.
                    return self._public(task_id)
                request = self._requests[task_id]
                cancelled = self._cancel[task_id]
                self._transition(task_id, "loading_model", 1)
            provider: AsrProviderAdapter | None = None
            validated: ValidatedTranscript | None = None
            consumption: TranscriptAudioConsumption | None = None
            failure_code: str | None = None
            try:
                if cancelled.is_set():
                    raise AsrProviderError("V3_ASR_PROCESS_CANCELLED", "Transcript task was cancelled.")
                audio, _staging_receipt = self._staged_audio[task_id]
                consumption = self._staging_consumption(request.audio, audio, _staging_receipt)
                if not self._staging_input_is_current(task_id):
                    consumption = None
                provider = self._provider_factory()
                provider.load()
                self._transition(task_id, "transcribing", 5)
                timeout = min(14_400.0, max(600.0, math.ceil(request.audio.duration_ms / 1000 * 3.0)))
                raw = provider.transcribe(audio, timeout=timeout, cancel_event=cancelled)
                if consumption is not None and not self._staging_input_is_current(task_id):
                    consumption = None
                with self._lock:
                    self._tasks[task_id]["resources"].update({
                        "elapsedMs": round(raw.elapsed_seconds * 1000),
                        "peakRssBytes": raw.peak_rss_bytes,
                    })
                self._transition(task_id, "validating", 95)
                validated = validate_transcript(raw, request.audio)
                self._transition(task_id, "cleaning", 99)
            except (AsrProviderError, AudioStagingError) as exc:
                failure_code = self._map_failure(exc.code)
                if isinstance(exc, AsrProviderError) and exc.private_diagnostic is not None:
                    self._private_diagnostics[task_id] = dict(exc.private_diagnostic)
                LOGGER.error(
                    "V3 transcript task %s failed with %s; privateDiagnostic=%r",
                    task_id,
                    exc.code,
                    exc.private_diagnostic if isinstance(exc, AsrProviderError) else None,
                )
            except Exception:
                LOGGER.exception("V3 transcript task %s failed unexpectedly", task_id)
                failure_code = "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED"
            finally:
                if provider is not None:
                    try:
                        provider.close()
                    except Exception:
                        failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
                try:
                    stage_receipt = self._stager.cleanup(task_id)
                    if self._is_deferred_route(task_id):
                        # The shared input still belongs to BOTH consumers.
                        acquisition_receipt = {"residualCount": 0}
                        if self._barrier_terminal is not None:
                            self._barrier_terminal(task_id)
                    else:
                        acquisition_receipt = (
                            self._acquisition_failure_cleanup(task_id)
                            if cancelled.is_set() or failure_code is not None or validated is None
                            else self._acquisition_cleanup(task_id)
                        )
                    if stage_receipt.get("residualCount") or acquisition_receipt.get("residualCount"):
                        failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
                except Exception:
                    failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"

            # The final private result, the consumption receipt and the
            # succeeded status are committed inside ONE short publication
            # gate that is shared with the stop.  No inference, staging,
            # provider close, process wait or cleanup belongs under it: the
            # provider close and the cleanup above already finished.
            try:
                with self._publication_guard(task_id):
                    with self._lock:
                        task = self._require(task_id)
                        if task["state"] in TERMINAL:
                            return self._public(task_id)
                        if cancelled.is_set() or failure_code == "V3_MEDIA_TRANSCRIPT_CANCELLED":
                            self._terminal(task_id, "cancelled", "V3_MEDIA_TRANSCRIPT_CANCELLED", None)
                        elif failure_code is not None or validated is None:
                            self._terminal(task_id, "failed", failure_code or "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED", None)
                        else:
                            self._private_results[task_id] = validated
                            if consumption is not None:
                                try:
                                    self._audio_consumption_store.publish(consumption)
                                except Exception:
                                    # This optional new proof cannot change v1's
                                    # validated success or authorize an unknown display.
                                    LOGGER.exception("Private ASR consumption proof could not be published")
                                else:
                                    self._audio_consumption[task_id] = consumption
                            task["coverage"] = {
                                "algorithm": "speech_interval_overlap/v1",
                                "speechIntervalCount": validated.speech_interval_count,
                                "speechDurationMs": validated.speech_duration_ms,
                                "coveredSpeechDurationMs": validated.speech_duration_ms,
                                "coverageRatio": 1.0,
                                "passed": True,
                            }
                            self._terminal(task_id, "succeeded", None, validated)
                        return self._public(task_id)
            except (AsrProviderError, AudioStagingError) as exc:
                publication_failure = self._map_failure(exc.code)
            except Exception:
                # A REFUSED publication never manufactures a success and never
                # leaves the task unfinished.
                LOGGER.exception("V3 transcript task %s could not publish its result", task_id)
                publication_failure = "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED"
            with self._lock:
                task = self._require(task_id)
                if task["state"] not in TERMINAL:
                    self._terminal(task_id, "failed", publication_failure, None)
                return self._public(task_id)

    def prove_consumption(
        self,
        *,
        audio: AcquisitionAudioRef,
        cancel_event: Any | None = None,
        release_input: Callable[[], None] | None = None,
        budget_seconds: float | None = None,
    ) -> dict[str, Any]:
        """The PRIVATE synchronous source-proof operation (P1 auxiliary ASR).

        It shares the existing native execution lane, the provider factory,
        the staging byte checks, the transcribe, the validator, the provider
        close and the durable consumption owner.

        It creates NO public transcript task, publishes NO transcript text
        and never competes with the primary route.
        """

        try:
            audio.validate()
        except ValueError as exc:
            raise AsrProviderError(
                "V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Source proof input is invalid."
            ) from exc
        task_id = audio.task_id
        with self._lock:
            if task_id in self._proof_reservations:
                raise AsrProviderError(
                    "V3_MEDIA_TRANSCRIPT_TASK_INVALID", "The task already owns a source proof."
                )
            if task_id in self._requests:
                # A primary transcript request OWNS this task: the auxiliary
                # proof refuses BEFORE it touches any staging directory.
                raise AsrProviderError(
                    "V3_MEDIA_TRANSCRIPT_TASK_INVALID", "The task already owns a primary transcript request."
                )
            self._proof_reservations.add(task_id)
        provider: AsrProviderAdapter | None = None
        consumption: TranscriptAudioConsumption | None = None
        failure_code: str | None = None
        validated: ValidatedTranscript | None = None
        # The cleanup failure of the provider is remembered so that it never
        # loses to the failure that preceded it.
        cleanup_failure = False
        cancelled = cancel_event if cancel_event is not None else Event()
        # The auxiliary proof stages from the VISUAL sandbox with its own
        # injected stager; the primary stager is never used by accident.
        stager = self._proof_stager if self._proof_stager is not None else self._stager
        staged = False
        try:
            # ONE monotonic budget for the wait, the load, the inference and
            # the close.  Waiting for the native lane consumes it and a
            # fresh timeout is never started after the wait.
            budget = (
                float(budget_seconds)
                if budget_seconds is not None
                else min(14_400.0, max(600.0, math.ceil(audio.duration_ms / 1000 * 3.0)))
            )
            deadline = time.monotonic() + budget
            if not self._acquire_native_lane(deadline, cancelled):
                raise AsrProviderError(
                    "V3_ASR_PROCESS_TIMEOUT", "The native lane did not become available in budget."
                )
            try:
                if cancelled.is_set():
                    raise AsrProviderError("V3_ASR_PROCESS_CANCELLED", "Source proof was cancelled.")
                staged_audio, staging_receipt = stager.stage(audio)
                staged = True
                consumption = self._staging_consumption(audio, staged_audio, staging_receipt)
                if consumption is None:
                    raise AsrProviderError(
                        "V3_MEDIA_TRANSCRIPT_AUDIO_UNSAFE", "The staged audio does not match its binding."
                    )
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise AsrProviderError(
                        "V3_ASR_PROCESS_TIMEOUT", "The source proof budget is exhausted."
                    )
                # The BEFORE validation uses the SAME injected stager
                # instance and its own bounded streaming digest.
                self._validate_staged_input(stager, audio, task_id)
                provider = self._provider_factory()
                provider.load()
                # R7: the remaining budget is measured AFTER the load, so the
                # load time is part of the ONE monotonic budget.
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise AsrProviderError(
                        "V3_ASR_PROCESS_TIMEOUT", "The source proof budget is exhausted by the load."
                    )
                raw = provider.transcribe(staged_audio, timeout=remaining, cancel_event=cancelled)
                validated = validate_transcript(raw, audio)
                # The AFTER validation proves that the staged input was not
                # changed during the inference.
                self._validate_staged_input(stager, audio, task_id)
                # The provider closes INSIDE the lane: the lane ownership
                # covers the whole operation.
                provider.close()
                provider = None
                # R7: a budget that ran out during the close refuses the
                # publication instead of extending the execution window.
                if deadline - time.monotonic() <= 0:
                    raise AsrProviderError(
                        "V3_ASR_PROCESS_TIMEOUT", "The source proof budget is exhausted by the close."
                    )
            finally:
                # R7: the provider close is INSIDE the lane on EVERY path.
                # The exception path closes the ACTUAL provider before the
                # lane owner is released, so the lane ownership covers the
                # whole operation and no second lane is needed.
                if provider is not None:
                    try:
                        provider.close()
                    except Exception:
                        cleanup_failure = True
                self._release_native_lane()
        except (AsrProviderError, AudioStagingError) as exc:
            if not cleanup_failure:
                failure_code = self._map_failure(exc.code)
            if isinstance(exc, AsrProviderError) and exc.private_diagnostic is not None:
                self._private_diagnostics[task_id] = dict(exc.private_diagnostic)
        except Exception:
            LOGGER.exception("V3 source proof failed unexpectedly")
            if not cleanup_failure:
                failure_code = "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED"
        finally:
            if cleanup_failure:
                # A cleanup failure is TERMINAL: it never loses to the
                # failure that preceded it and it is never swallowed.
                failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
            try:
                if staged:
                    # Only the directory THIS operation created is cleaned.
                    stage_receipt = stager.cleanup(task_id)
                    if stage_receipt.get("residualCount"):
                        failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
            except Exception:
                failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
            if release_input is not None:
                try:
                    release_input()
                except Exception:
                    # The input WAV deletion FAILED: the cleanup failure is
                    # terminal and is never swallowed.
                    failure_code = "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
            with self._lock:
                self._proof_reservations.discard(task_id)
        if failure_code == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE":
            # A cleanup failure is TERMINAL: the task fails, it does not
            # merely lose a binding.
            raise AsrProviderError(
                "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE",
                "The source proof cleanup did not complete.",
            )
        if failure_code is not None or validated is None:
            # No eligible new proof: the legacy subtitle capability stays
            # honest and unbound.
            return {
                "outcome": "refused",
                "failureCode": failure_code or "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
                "consumptionPublished": False,
                "segmentCount": 0,
            }
        if consumption is None:
            return {
                "outcome": "refused",
                "failureCode": "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
                "consumptionPublished": False,
                "segmentCount": validated.speech_interval_count,
            }
        # The FINAL cancellation barrier: a cancelled or stopped proof never
        # publishes a consumption fact.
        if cancelled.is_set():
            return {
                "outcome": "refused",
                "failureCode": "V3_MEDIA_TRANSCRIPT_CANCELLED",
                "consumptionPublished": False,
                "segmentCount": validated.speech_interval_count,
            }
        try:
            self._audio_consumption_store.publish(consumption)
        except Exception:
            LOGGER.exception("The private source-proof consumption could not be published")
            return {
                "outcome": "refused",
                "failureCode": "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE",
                "consumptionPublished": False,
                "segmentCount": validated.speech_interval_count,
            }
        return {
            "outcome": "proved",
            "failureCode": None,
            "consumptionPublished": True,
            "segmentCount": validated.speech_interval_count,
            "speechDurationMs": validated.speech_duration_ms,
            "contentSha256": validated.content_sha256,
        }

    def _validate_staged_input(self, stager: Any, audio: AcquisitionAudioRef, task_id: str) -> None:
        """Re-verify the staged input bytes with the OWNING stager.

        The validation uses the SAME injected stager instance: the primary
        stager is never used by accident and no foreign directory is
        inspected.
        """

        stager._validate_recovery_owner(task_id, stager.tasks_root / task_id)

    def _acquire_native_lane(self, deadline: float, cancelled: Any) -> bool:
        """Take the ONE native execution lane inside the shared budget.

        The wait is bounded and CANCELLABLE: a cancelled or stopped
        operation never waits for the whole remaining time.
        """

        while True:
            if cancelled.is_set():
                return False
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return False
            acquired = self._execution_lock.acquire(timeout=min(0.25, remaining))
            if acquired:
                return True
        return False

    def _release_native_lane(self) -> None:
        try:
            self._execution_lock.release()
        except RuntimeError:
            pass

    def cancel(self, task_id: str) -> dict[str, Any]:
        """Cancel ONE transcript task.

        The state is SNAPSHOTED under the service lock and the lock is
        RELEASED before the stop owner is asked.  The cleanup of a queued
        task happens OUTSIDE the publication gate and outside the service
        lock, and it is owned exactly once.
        """

        owner: Any = None
        cancelled: Event | None = None
        queued = False
        with self._lock:
            task = self._require(task_id)
            if task["state"] in TERMINAL:
                return self._public(task_id)
            owner = self._owners.get(task_id)
            cancelled = self._cancel.get(task_id)
            if task["state"] == "queued":
                # The queued cleanup is CLAIMED here: a worker and a queued
                # cancel never delete the same input.
                queued = True
                self._queued_cancels.add(task_id)
                task["state"] = "cleaning"
            elif owner is None and cancelled is not None:
                # The legacy private event: there is no owner to ask.
                cancelled.set()
        stop_failure: BaseException | None = None
        if owner is not None:
            # The stop is asked through the OWNER: the primary never sets a
            # shared Event directly and the stop is latched under the owner's
            # publication gate.  The latch outcome is CONSUMED: an already
            # latched stop is idempotent, a FAILED latch is a real failure.
            try:
                owner.request_stop(task_id, "task_cancel")
            except Exception as exc:  # noqa: BLE001 - the failure is propagated
                stop_failure = exc
        if queued:
            try:
                self._stager.cleanup(task_id)
                self._acquisition_failure_cleanup(task_id)
            except Exception as exc:
                with self._lock:
                    self._terminal(task_id, "failed", "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", None)
                raise AsrProviderError("V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", "Queued transcript cleanup failed.") from exc
            with self._lock:
                if stop_failure is None:
                    self._terminal(task_id, "cancelled", "V3_MEDIA_TRANSCRIPT_CANCELLED", None)
                else:
                    # The stop was NOT established: the cancellation is not a
                    # completed one.
                    self._terminal(task_id, "failed", "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE", None)
        if stop_failure is not None:
            # The shared Event may still be unset and the inference could
            # publish: the cancellation is never reported as a success.
            raise AsrProviderError(
                "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE",
                "The transcript stop could not be established.",
            ) from stop_failure
        with self._lock:
            return self._public(task_id)

    def get(self, task_id: str) -> dict[str, Any]:
        with self._lock:
            self._require(task_id)
            return self._public(task_id)

    def private_segments(self, task_id: str) -> tuple[dict[str, Any], ...]:
        with self._lock:
            result = self._private_results.get(task_id)
            if result is None:
                raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Transcript is not available.")
            return tuple(
                {"segmentId": segment.segment_id, "startMs": segment.start_ms, "endMs": segment.end_ms, "text": segment.text}
                for segment in result.candidate.segments
            )

    def private_diagnostic(self, task_id: str) -> dict[str, object] | None:
        with self._lock:
            value = self._private_diagnostics.get(task_id)
            return dict(value) if value is not None else None

    def private_audio_consumption(self, task_id: str) -> TranscriptAudioConsumption | None:
        """Read the durable fact, including after restart and raw-input cleanup."""
        with self._lock:
            task = self._tasks.get(task_id)
            expected = self._audio_consumption.get(task_id)
            if task is not None and (task.get("state") != "succeeded" or expected is None):
                return None
            fact = self._audio_consumption_store.load(task_id)
            if expected is not None and fact != expected:
                return None
            return fact

    @staticmethod
    def _staging_consumption(reference: AcquisitionAudioRef, audio: Any, receipt: Any) -> TranscriptAudioConsumption | None:
        if not isinstance(receipt, AudioStagingReceipt):
            return None
        if (
            audio.task_id != reference.task_id or receipt.task_id != reference.task_id
            or audio.relative_path != receipt.relative_path
            or receipt.source_sha256 != receipt.staged_sha256
            or receipt.source_sha256 != reference.artifact.sha256
            or receipt.byte_length != reference.artifact.byte_length
            or receipt.duration_ms != reference.duration_ms
            or (receipt.sample_rate_hz, receipt.channels, receipt.sample_width_bytes)
            != (reference.sample_rate_hz, reference.channels, reference.sample_width_bytes)
        ):
            return None
        return TranscriptAudioConsumption(
            task_id=reference.task_id, source_identity=reference.source_identity,
            acquisition_record_id=reference.acquisition_record_id,
            source_sha256=receipt.source_sha256, staged_sha256=receipt.staged_sha256,
            byte_length=receipt.byte_length,
        )

    def _staging_input_is_current(self, task_id: str) -> bool:
        try:
            # Reuse the staging owner's bounded streaming digest/manifest
            # checks around ASR consumption. No raw copy or retention is added.
            self._stager._validate_recovery_owner(task_id, self._stager.tasks_root / task_id)
            return True
        except Exception:  # private proof failure does not change the v1 ASR outcome
            return False

    def _observe(self, task_id: str, phase: str, percent: int) -> None:
        task = self._tasks[task_id]
        task["progress"].append(
            {
                "sequence": len(task["progress"]),
                "phase": phase,
                "completedMs": round(task["sourceIdentity"] and self._requests[task_id].audio.duration_ms * percent / 100),
                "totalMs": self._requests[task_id].audio.duration_ms,
                "percent": percent,
                "observedAt": utc_now(),
            }
        )

    def _transition(self, task_id: str, phase: str, percent: int) -> None:
        with self._lock:
            task = self._require(task_id)
            if task["state"] in TERMINAL:
                raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Terminal task cannot transition.")
            task["state"] = phase
            self._observe(task_id, phase, percent)

    def _terminal(
        self,
        task_id: str,
        status: str,
        failure_code: str | None,
        validated: ValidatedTranscript | None,
    ) -> None:
        if failure_code is not None and failure_code not in TRANSCRIPT_FAILURE_CODES:
            failure_code = "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED"
        task = self._tasks[task_id]
        if task["state"] in TERMINAL:
            return
        task["state"] = status
        self._observe(task_id, "completed" if status == "succeeded" else status, 100)
        task["result"] = {
            "status": status,
            "transcriptId": f"mtr_{secrets.token_hex(16)}" if validated else None,
            "segmentCount": len(validated.candidate.segments) if validated else 0,
            "contentSha256": validated.content_sha256 if validated else None,
            "failureCode": failure_code,
            "terminalAt": utc_now(),
        }

    def _public(self, task_id: str) -> dict[str, Any]:
        task = self._tasks[task_id]
        return {
            "schemaVersion": task["schemaVersion"],
            "taskId": task["taskId"],
            "sourceIdentity": task["sourceIdentity"],
            "acquisitionRecordId": task["acquisitionRecordId"],
            "state": task["state"],
            "progress": [dict(item) for item in task["progress"]],
            "coverage": dict(task["coverage"]) if task["coverage"] else None,
            "resources": dict(task["resources"]) if task["resources"] else None,
            "result": dict(task["result"]) if task["result"] else None,
        }

    def defer_to_barrier(self, task_id: str) -> None:
        """Declare that THIS task's shared input belongs to the barrier.

        Called by the local-import orchestrator right after `create()`. While the
        task is deferred the ASR stage submits a terminal receipt instead of
        cleaning the shared input, and the barrier remains the only owner.
        """
        with self._lock:
            self._deferred_tasks.add(task_id)

    def _is_deferred_route(self, task_id: str) -> bool:
        """True when the shared input is owned by the two-consumer barrier."""
        with self._lock:
            if task_id in self._deferred_tasks:
                return True
        if not self._deferred_routes:
            return False
        with self._lock:
            record = self._tasks.get(task_id) or {}
        route = record.get("route")
        return isinstance(route, str) and route in self._deferred_routes

    def _require(self, task_id: str) -> dict[str, Any]:
        task = self._tasks.get(task_id)
        if task is None:
            raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Transcript task was not found.")
        return task

    @staticmethod
    def _map_failure(code: str) -> str:
        return {
            "V3_ASR_PROCESS_TIMEOUT": "V3_MEDIA_TRANSCRIPT_PROCESS_TIMEOUT",
            "V3_ASR_PROCESS_FAILED": "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
            "V3_ASR_PROCESS_START_FAILED": "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
            "V3_ASR_PROCESS_OUTPUT_LIMIT": "V3_MEDIA_TRANSCRIPT_OUTPUT_LIMIT",
            "V3_ASR_PROCESS_CANCELLED": "V3_MEDIA_TRANSCRIPT_CANCELLED",
            "V3_ASR_VAD_RECEIPT_INVALID": "V3_MEDIA_TRANSCRIPT_COVERAGE_INDETERMINATE",
        }.get(code, code if code in TRANSCRIPT_FAILURE_CODES else "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED")
