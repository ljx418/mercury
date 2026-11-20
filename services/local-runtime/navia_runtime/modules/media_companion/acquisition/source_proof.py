"""The P1 auxiliary source-proof consumer.

The consumer is ONE private, injected participant of the existing visual
acquisition.  It performs at most one same-acquisition native ASR
consumption so that the EXISTING source-mapping qualification can be
established for a task whose primary input was a subtitle.

It is source VERIFICATION, not a second input route:

* the primary route stays authoritative and its text and movie-time
  timestamps are never replaced;
* the auxiliary text is discarded and never published, never projected and
  never counted as a primary ASR fallback;
* no public transcript task is created;
* the real native lane, the real provider, the real staging checks, the
  real validator and the real durable consumption owner are used;
* every observation is STRUCTURAL: counts, enums and booleans only.
"""

from __future__ import annotations

from threading import RLock
from typing import Any, Callable

from .contracts import AcquisitionAudioRef


class SourceProofRefusal(RuntimeError):
    """The auxiliary source proof refused to run or to publish."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class SourceProofConsumer:
    """The ONE injected, private source-proof consumer."""

    def __init__(
        self,
        *,
        transcript_service: Any,
        handoff_owner: Any | None = None,
        maximum_attempts: int = 1,
    ) -> None:
        self._transcript_service = transcript_service
        self._handoff_owner = handoff_owner
        self._maximum_attempts = max(1, int(maximum_attempts))
        self._attempts: dict[str, int] = {}
        self._diagnostics: dict[str, dict[str, Any]] = {}
        self._lock = RLock()

    # -- the attempt ledger ------------------------------------------------

    def _reserve(self, acquisition_record_id: str) -> None:
        with self._lock:
            used = self._attempts.get(acquisition_record_id, 0)
            if used >= self._maximum_attempts:
                # The auxiliary attempt is NEVER repeated, not even after a
                # failure: a legacy subtitle task stays honestly unbound.
                raise SourceProofRefusal(
                    "V3_MEDIA_SOURCE_PROOF_ATTEMPTED", "The acquisition already used its source proof."
                )
            self._attempts[acquisition_record_id] = used + 1

    # -- the operation ------------------------------------------------------

    def prove(
        self,
        *,
        task_id: str,
        source_identity: str,
        acquisition_record_id: str,
        audio: AcquisitionAudioRef,
        cancel_event: Any | None = None,
        release_input: Callable[[], None] | None = None,
        budget_seconds: float | None = None,
    ) -> dict[str, Any]:
        """Perform the at-most-once auxiliary consumption of ONE acquisition."""

        if not isinstance(acquisition_record_id, str) or not acquisition_record_id.startswith("mar_"):
            raise SourceProofRefusal(
                "V3_MEDIA_SOURCE_PROOF_IDENTITY_MISMATCH", "The source proof has no acquisition identity."
            )
        if audio.task_id != task_id or audio.source_identity != source_identity:
            raise SourceProofRefusal(
                "V3_MEDIA_SOURCE_PROOF_IDENTITY_MISMATCH", "The source proof input belongs to another task."
            )
        if audio.acquisition_record_id != acquisition_record_id:
            raise SourceProofRefusal(
                "V3_MEDIA_SOURCE_PROOF_IDENTITY_MISMATCH", "The source proof input belongs to another acquisition."
            )
        if self._handoff_owner is not None and self._handoff_owner.stopped(task_id):
            raise SourceProofRefusal(
                "V3_MEDIA_SOURCE_PROOF_STOPPED", "The source proof of this task was stopped."
            )
        self._reserve(acquisition_record_id)
        diagnostic: dict[str, Any]
        try:
            result = self._transcript_service.prove_consumption(
                audio=audio,
                cancel_event=cancel_event,
                release_input=release_input,
                budget_seconds=budget_seconds,
            )
            diagnostic = self.structural_diagnostic(
                task_id,
                acquisition_record_id,
                outcome=str(result.get("outcome") or "unknown"),
                failure_code=result.get("failureCode"),
                consumption_published=bool(result.get("consumptionPublished")),
                segment_count=int(result.get("segmentCount") or 0),
            )
        except Exception as error:
            # The ACTUAL auxiliary work is disclosed even when it FAILED:
            # the outcome class and the FIXED failure code, never a message.
            diagnostic = self.structural_diagnostic(
                task_id,
                acquisition_record_id,
                outcome="failed",
                failure_code=getattr(error, "code", None),
                consumption_published=False,
                segment_count=0,
            )
            raise
        finally:
            with self._lock:
                self._diagnostics[task_id] = diagnostic
        return diagnostic

    # -- the structural diagnostics ----------------------------------------

    def structural_diagnostic(
        self,
        task_id: str,
        acquisition_record_id: str,
        *,
        outcome: str,
        failure_code: Any = None,
        consumption_published: bool = False,
        segment_count: int = 0,
    ) -> dict[str, Any]:
        """A STRUCTURAL diagnostic of the auxiliary work.

        It carries enums, counts and booleans only: no transcript text, no
        media, no private path, no credential and no Provider identity.
        """

        with self._lock:
            attempts = self._attempts.get(acquisition_record_id, 0)
        return {
            "taskId": task_id,
            "outcome": outcome,
            "failureCode": failure_code if isinstance(failure_code, str) else None,
            "attemptCount": attempts,
            "consumptionPublished": bool(consumption_published),
            "segmentCount": int(segment_count),
            "publicTranscriptTaskCreated": False,
            "auxiliaryTextPublished": False,
            "countsAsPrimaryAsr": False,
        }

    def diagnostics(self, task_id: str) -> dict[str, Any] | None:
        with self._lock:
            value = self._diagnostics.get(task_id)
            return dict(value) if value is not None else None
