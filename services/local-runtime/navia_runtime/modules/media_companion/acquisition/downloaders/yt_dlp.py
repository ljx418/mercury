from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import selectors
import signal
import stat
import subprocess
import sys
import tempfile
import time
import wave
from datetime import datetime
from fractions import Fraction
from dataclasses import replace
from collections.abc import Sequence
from pathlib import Path
from threading import RLock

from ...bilibili_policy import BILIBILI_CREDENTIAL_ENVELOPE_POLICY
from ...media_cache import MediaDownloadCache
from ..contracts import AcquiredMedia, MediaIdentity
from ..coordinator import MediaAcquisitionError
from ..task_artifacts import ArtifactRef, TaskArtifactError, TaskArtifactSandbox


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


#: The attribute that carries the OWNED process group of ONE spawned child.
#: It is captured at the successful spawn, while the PID identity of the
#: child is still known, and it is the ONLY authority the cleanup uses.
OWNED_PROCESS_GROUP_ATTRIBUTE = "_navia_owned_process_group"

#: The EXACT ingress selection expression of the bounded video download.
#:
#: It is an INGRESS POLICY and not a proof: the physical bytes of the
#: selected representation must still pass the UNCHANGED owner in
#: timeline_provenance.py.  The expression keeps the existing height bound
#: and it filters BOTH alternatives:
#:
#:   * the separate video plus audio merge, and
#:   * the combined container fallback.
#:
#: Only an ANCHORED declared H.264/HEVC codec family is admitted.  The
#: anchored family grammar is a real downloader filter and it is the
#: EXACT bounded declaration of the owner: the whole codec value must be
#: one of the six known family spellings, optionally followed by ONE
#: dotted profile suffix, and it must END there.  A whitespace separated
#: token, a prefix LOOKALIKE, an unknown, a missing, a null, a "none", an
#: AV1, a VP9 or an MPEG-4 value are refused by this ingress and never
#: reach the download.  There is no unknown-codec fallback, no best-effort
#: selection, no second metadata request and no retry: a source without an
#: eligible representation is refused by the EXISTING acquisition refusal.
VIDEO_INGRESS_FORMAT_EXPRESSION = (
    r'bv*[height<=480][vcodec~="^(avc1|avc3|h264|hev1|hvc1|hevc)(\.[A-Za-z0-9._-]+)?$"]+ba'
    r'/b[height<=480][vcodec~="^(avc1|avc3|h264|hev1|hvc1|hevc)(\.[A-Za-z0-9._-]+)?$"]'
)


def _observe_descriptor_state(trace: Any, state: str) -> None:
    """Record the ACTUAL descriptor state of the private observation.

    A private diagnostic is never fatal: the legacy result of the caller
    is unchanged whatever this observation records.
    """

    if trace is None:
        return
    try:
        trace.observe_descriptor(state)
    except Exception:  # noqa: BLE001 - a private diagnostic is never fatal
        return


def _observe_phase(trace: Any, phase: str) -> None:
    """Record the ACTUAL observation phase that was entered."""

    if trace is None:
        return
    try:
        trace.observe_phase(phase)
    except Exception:  # noqa: BLE001 - a private diagnostic is never fatal
        return


def _observe_transport(trace: Any, fact: dict) -> None:
    if trace is None:
        return
    try:
        trace.observe_transport(fact)
    except Exception:
        return


def _observation_descriptor_is_bound(descriptor: int, expected: tuple | None, before: Any) -> bool:
    if expected is None or type(descriptor) is not int:
        return False
    try:
        after = os.fstat(descriptor)
        return (
            (before.st_dev, before.st_ino) == expected == (after.st_dev, after.st_ino)
            and all(stat.S_ISREG(item.st_mode) and item.st_nlink == 0
                    and item.st_uid == os.geteuid() and item.st_mode & 0o777 == 0o600
                    for item in (before, after))
            and os.readlink(f"/proc/self/fd/{descriptor}") == "/memfd:navia-acquisition-proof (deleted)"
        )
    except Exception:
        return False


def _observation_exception_family(error: BaseException) -> str:
    """The OWNED type family of an ACTUAL observation exception.

    The family is a fixed enum: no dynamic class name, no message, no
    errno, no path and no identifier ever enters a record.
    """

    from ...source_producer_diagnostics import (
        OBSERVATION_EXCEPTION_ATTRIBUTE,
        OBSERVATION_EXCEPTION_OS,
        OBSERVATION_EXCEPTION_OTHER,
        OBSERVATION_EXCEPTION_TIMELINE,
        OBSERVATION_EXCEPTION_VALUE,
    )
    from ..timeline_provenance import TimelineProvenanceError

    if isinstance(error, TimelineProvenanceError):
        return OBSERVATION_EXCEPTION_TIMELINE
    if isinstance(error, AttributeError):
        return OBSERVATION_EXCEPTION_ATTRIBUTE
    if isinstance(error, OSError):
        return OBSERVATION_EXCEPTION_OS
    if isinstance(error, ValueError):
        return OBSERVATION_EXCEPTION_VALUE
    return OBSERVATION_EXCEPTION_OTHER


def _observation_cause_class(error: BaseException) -> str:
    """The OWNED cause class of an ACTUAL observation exception.

    The cause is the OWNED cause of the budget owner or it stays
    untagged: it is never inferred from a message or a clock re-read.
    """

    from ...source_producer_diagnostics import (
        OBSERVATION_CAUSE_INVALID,
        OBSERVATION_CAUSE_SIZE_EXHAUSTED,
        OBSERVATION_CAUSE_TIME_EXHAUSTED,
        OBSERVATION_CAUSE_UNTAGGED,
    )
    from ..timeline_provenance import (
        OBSERVATION_CAUSE_CLOCK_INVALID,
        OBSERVATION_CAUSE_METADATA_MALFORMED,
        OBSERVATION_CAUSE_STATE_FOREIGN,
        OBSERVATION_CAUSE_STATE_MALFORMED,
        OBSERVATION_CAUSE_STATE_ROLLBACK,
        OBSERVATION_CAUSE_SIZE_EXHAUSTED,
        OBSERVATION_CAUSE_TIME_EXHAUSTED,
    )

    cause = getattr(error, "cause", None)
    if cause == OBSERVATION_CAUSE_TIME_EXHAUSTED:
        return OBSERVATION_CAUSE_TIME_EXHAUSTED
    if cause == OBSERVATION_CAUSE_SIZE_EXHAUSTED:
        return OBSERVATION_CAUSE_SIZE_EXHAUSTED
    if cause in {
        OBSERVATION_CAUSE_CLOCK_INVALID,
        OBSERVATION_CAUSE_METADATA_MALFORMED,
        OBSERVATION_CAUSE_STATE_FOREIGN,
        OBSERVATION_CAUSE_STATE_MALFORMED,
        OBSERVATION_CAUSE_STATE_ROLLBACK,
    }:
        return OBSERVATION_CAUSE_INVALID
    return OBSERVATION_CAUSE_UNTAGGED


# The THREE states of an absent projection: the projection never printed,
# the projection printed but could not be parsed and the projection printed
# and parsed.  They are DISTINCT facts: an absent or a malformed projection
# is never the pinned empty-list sentinel.
_PROJECTION_ABSENT = object()
_PROJECTION_MALFORMED = object()


def _strict_selected_source_document(text: str) -> object:
    """Parse ONE selected source document with the EXISTING strict owner.

    The strict bounded duplicate-rejecting parser is the only accepted one:
    a document with a DUPLICATE key can never be a v1 or a v2 document and
    it is never repaired.  The owner is called legally and a parse failure
    is never caught as an acceptance.
    """

    from ...display_representation.contracts import strict_json_loads

    return strict_json_loads(text)


class YtDlpMediaDownloader:
    def __init__(
        self,
        sandbox: TaskArtifactSandbox,
        *,
        yt_dlp: Path,
        yt_dlp_sha256: str,
        ffmpeg: Path,
        ffmpeg_sha256: str,
        media_cache: MediaDownloadCache | None = None,
        consumption_recorder: object | None = None,
        audio_extraction_recorder: object | None = None,
        acquisition_context_provider: object | None = None,
        access_owner: object | None = None,
        handoff_owner: object | None = None,
        source_proof_consumer: object | None = None,
        consumption_present: object | None = None,
        timeout_seconds: int = 1800,
        source_producer_root: Path | str | None = None,
        source_producer_identity_resolver: object | None = None,
    ) -> None:
        self._sandbox = sandbox
        self._yt_dlp = Path(yt_dlp).resolve()
        self._yt_dlp_sha256 = yt_dlp_sha256
        self._ffmpeg = Path(ffmpeg).resolve()
        self._ffmpeg_sha256 = ffmpeg_sha256
        self._media_cache = media_cache
        self._consumption_recorder = consumption_recorder
        self._audio_extraction_recorder = audio_extraction_recorder
        self._acquisition_context_provider = acquisition_context_provider
        # P2: the credential material is resolved by the access owner from an
        # EXPLICIT, task-bound authority.  The caller never holds a naked
        # credential list.
        self._access_owner = access_owner
        # P1/P2: the private source-proof consumer and the local handoff
        # owner of the visual acquisition.
        self._handoff_owner = handoff_owner
        self._source_proof_consumer = source_proof_consumer
        # The REAL local input of a task that this downloader already
        # imported, and the fact that the task's REAL ASR consumption
        # exists.  Both are used to REUSE a complete same-acquisition
        # proof without a credential, a download or another ASR.
        self._local_inputs: dict[str, tuple[ArtifactRef, int]] = {}
        self._consumption_present = consumption_present
        self._proof_lock = RLock()
        self._pending_proofs: dict[str, dict] = {}
        self._timeout_seconds = timeout_seconds
        # The OWNED private root of the PRIVATE producer diagnostics.  It is
        # the same root as the source consumption receipts: the diagnostics
        # are private facts of the acquisition, never a public route.
        self._source_producer_root = (
            Path(source_producer_root) if source_producer_root is not None else None
        )
        # The READ-ONLY owner binding of the STABLE producer tuple: the
        # acquisition task, the once-created acquisition record and the
        # consumed source identity.  It never resolves a credential and it
        # never depends on a published source document.
        self._source_producer_identity_resolver = source_producer_identity_resolver
        if _sha256_file(self._yt_dlp) != yt_dlp_sha256 or _sha256_file(self._ffmpeg) != ffmpeg_sha256:
            raise MediaAcquisitionError("V3_MEDIA_RUNTIME_OFFLINE", "Frozen media tool hash mismatch.", status=503)

    def _producer_trace(self, task_id: str) -> Any:
        """The PRIVATE trace of ONE acquisition.

        It is created for THIS execution only and it travels with it: it is
        never a cross-call or cross-task cache.  It is best effort and it
        never changes a legacy result.
        """

        if self._source_producer_root is None:
            return None
        # The STABLE owner tuple is bound ONCE, from the owner itself.  A
        # later observation that disagrees can never retag the record and an
        # owner identity that cannot be resolved stays absent.
        owner = self._producer_owner_tuple(task_id)
        try:
            from ...source_producer_diagnostics import ProducerTrace

            # An UNKNOWN owner is never retagged: the trace can never be
            # bound from another seam and its record stays unbound.
            trace = ProducerTrace(task_id=task_id, owner_resolved=owner is not None)
        except (ImportError, TypeError, ValueError):
            return None
        if owner is not None:
            trace.bind_owner_tuple(
                acquisition_record_id=owner["acquisitionRecordId"],
                source_identity=owner["sourceIdentity"],
            )
        return trace

    def _persist_producer_trace(self, producer_trace: Any) -> None:
        """Persist the PRIVATE producer facts of THIS acquisition.

        It is BEST EFFORT: a failed write changes no legacy result and it
        never creates a qualified source document.
        """

        if producer_trace is None or self._source_producer_root is None:
            return
        try:
            producer_trace.persist(self._source_producer_root)
        except Exception:  # noqa: BLE001 - a private diagnostic is never fatal
            return

    def acquire_audio(
        self, task_id: str, identity: MediaIdentity, access: Any
    ) -> AcquiredMedia:
        """The PRIMARY acquisition of the audio route.

        The credential-dependent acquisition completes, its credential
        material is RELEASED and the verified full video is handed off
        while the authority is still valid: the local inference NEVER holds
        a credential and NEVER outlives its authority.
        """

        cookie_path = self._sandbox.create_private_temp(task_id, suffix=".txt")
        raw_marker = self._sandbox.create_private_temp(task_id)
        wav_path = self._sandbox.create_private_temp(task_id, suffix=".wav")
        raw_marker.unlink()
        wav_path.unlink()
        raw_files: list[Path] = []
        credentials: list[dict[str, object]] = []
        # The authority context is bound to the ACTUAL selection of this step.
        # It stays None when the selection itself failed, so the teardown
        # never releases an authority that was never obtained and never
        # selects a second one.
        context_access: Any = None
        # The PRIVATE trace of THIS acquisition.  It is created here and it
        # travels with this execution only.
        producer_trace = self._producer_trace(task_id)
        try:
            context_access = self._resolve_context(access)
            deadline = self._authority_deadline(context_access)
            # The EARLY local work of this task is bound to the owner BEFORE
            # any credential is copied and before any process starts.  A
            # refused binding refuses before the work: no credential is
            # copied, no process is spawned and no consumed marker exists.
            self._register_early_acquisition(task_id, context_access)
            credentials = self._resolve_access(context_access)
            if self._media_cache is not None:
                raw = self._cached_video(
                    identity, credentials, task_id=task_id, deadline=deadline,
                    producer_trace=producer_trace,
                )
            else:
                cookie_path.write_text(self._netscape_cookiefile(credentials), encoding="utf-8")
                cookie_path.chmod(0o600)
                output_template = f"{raw_marker}.%(ext)s"
                url = f"https://www.bilibili.com/video/{identity.media_id}?p={identity.part_index}"
                command = [
                    str(self._yt_dlp), "--ignore-config", "--no-plugin-dirs", "--no-update", "--no-playlist",
                    "--no-cache-dir", "--no-write-info-json", "--no-write-comments", "--no-write-thumbnail",
                    "--retries", "0", "--fragment-retries", "0", "--socket-timeout", "20",
                    "--max-filesize", str(self._sandbox.maximum_audio_bytes),
                    "--cookies", str(cookie_path), "--format", "bestaudio/best", "--output", output_template, url,
                ]
                self._run(command, stop_event=self._handoff_stop_event(task_id))
                raw_files = [entry for entry in raw_marker.parent.glob(f"{raw_marker.name}.*") if entry != cookie_path]
                if len(raw_files) != 1 or raw_files[0].is_symlink():
                    raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Media download did not produce one audio input.", status=502)
                raw = raw_files[0]
                raw.chmod(0o600)
            # The credential-dependent acquisition is COMPLETE: the material
            # is released and the verified full video is handed off BEFORE
            # the local inference.
            credentials.clear()
            self._release_access(context_access)
            if self._media_cache is not None:
                entry = self._media_cache.lookup_exact(
                    f"portal:{identity.adapter_id}:{identity.media_id}:"
                    f"{identity.playback_unit_id}:{identity.part_id}"
                )
                if entry is not None:
                    self._commit_handoff(
                        task_id, identity, Path(raw), str(entry["contentSha256"]),
                        int(entry["byteLength"]), context_access,
                    )
            audio_pts = self._extract_audio(raw, wav_path, task_id)
            with wave.open(str(wav_path), "rb") as reader:
                duration_seconds = reader.getnframes() / reader.getframerate()
            artifact = self._sandbox.publish_private_temp(task_id, "audio", wav_path)
            mapping = self._finalize_mapping(
                task_id, identity, raw, artifact=artifact, audio_pts=audio_pts,
                producer_trace=producer_trace,
            )
            self._record_audio_extraction(task_id, identity, artifact, mapping)
            self._record_consumption(task_id, identity, raw, producer_trace=producer_trace)
            return AcquiredMedia(replace(identity, duration_seconds=duration_seconds), artifact, "wav-pcm-s16le", 16000, 1)
        except subprocess.TimeoutExpired as exc:
            raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Media acquisition timed out.", status=504) from exc
        except (OSError, subprocess.CalledProcessError, TaskArtifactError) as exc:
            code = exc.code if isinstance(exc, TaskArtifactError) else "V3_MEDIA_PLATFORM_REJECTED"
            raise MediaAcquisitionError(code, "Media acquisition failed.", status=502) from exc
        finally:
            self._discard_pending_proof(task_id)
            # The PRIVATE producer facts of THIS acquisition are persisted on
            # every exit path.  The persistence is best effort and it never
            # changes the result of the caller.
            self._persist_producer_trace(producer_trace)
            # The credential material and the reference of THIS selected task
            # are released on the failure as well as on the success.  The
            # release never masks the original failure and never selects
            # another authority.
            credentials.clear()
            try:
                if context_access is not None:
                    self._release_access(context_access)
            except Exception:
                pass
            # A failed yt-dlp process can leave a .part file before raw_files is
            # assigned. Re-enumerate only this sandbox-generated staging prefix.
            leftovers = list(raw_marker.parent.glob(f"{raw_marker.name}.*"))
            for path in [cookie_path, wav_path, *raw_files, *leftovers]:
                try:
                    self._sandbox.remove_private_temp(task_id, path)
                except (FileNotFoundError, TaskArtifactError):
                    pass

    def _extract_audio(self, source: Path, destination: Path, task_id: str | None = None) -> Fraction | None:
        # Observe the first final PCM sample, after decoder priming and
        # resampling. Encoded AAC packet timestamps are not WAV origins.
        stop_event = self._handoff_stop_event(task_id) if task_id is not None else None
        command = [str(self._ffmpeg), "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                   "-protocol_whitelist", "file,pipe,crypto,data", "-i", str(source), "-map", "0:a:0", "-vn",
                   "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
                   "-fs", str(self._sandbox.maximum_audio_bytes), str(destination)]
        if self._audio_extraction_recorder is None or self._media_cache is None:
            self._run(command, stop_event=stop_event)
            return None
        command[command.index("error")] = "info"
        command.insert(command.index("-i"), "-copyts")
        map_index = command.index("-map")
        command[map_index:map_index + 2] = [
            "-filter_complex",
            "[0:a:0]aformat=sample_fmts=s16:sample_rates=16000:channel_layouts=mono,asplit=2[navia_pcm][navia_probe];"
            "[navia_probe]atrim=end_sample=1,ashowinfo,anullsink",
            "-map", "[navia_pcm]",
        ]
        command.insert(command.index("-y"), "-nostats")
        # The stop is checked BEFORE the extraction spawn.
        self._raise_if_stopped(command, stop_event)
        # The EXACT extraction spawn is delegated to the EXISTING spawn
        # seam: the command, the environment, the DEVNULL stdin/stdout,
        # the PIPE stderr, the BINARY text mode, the UNBUFFERED bufsize
        # and the child's OWN session are unchanged.  The seam captures the
        # OWNED group at the successful spawn, exactly as it does for every
        # other child.
        child = self._spawn_process(
            command,
            env={"PATH": os.environ.get("PATH", ""), "HOME": "", "XDG_CONFIG_HOME": "", "PYTHONNOUSERSITE": "1"},
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=False,
            bufsize=0,
        )
        deadline = time.monotonic() + self._timeout_seconds
        first_line = b""
        pending = b""
        dropping = False
        try:
            with selectors.DefaultSelector() as selector:
                selector.register(child.stderr, selectors.EVENT_READ)
                while selector.get_map():
                    self._raise_if_stopped(command, stop_event)
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise subprocess.TimeoutExpired(command, self._timeout_seconds)
                    for key, _ in selector.select(min(remaining, 0.5)):
                        chunk = os.read(key.fd, 16384)
                        if not chunk:
                            selector.unregister(key.fileobj)
                            break
                        # Drain all stderr, retaining at most one bounded
                        # diagnostic line. Neither disk usage nor memory grows
                        # with the number of audio frames.
                        for fragment in chunk.splitlines(keepends=True):
                            complete = fragment.endswith((b"\n", b"\r"))
                            if not dropping and len(pending) + len(fragment) <= 4096:
                                pending += fragment
                            else:
                                dropping = True
                                pending = b""
                            if complete:
                                if not first_line and not dropping and b"Parsed_ashowinfo_" in pending and re.search(rb"\bn:0\s+pts:", pending):
                                    first_line = pending
                                pending = b""
                                dropping = False
                # The EOF-to-wait interval is a BOUNDED poll under the SAME
                # total deadline: it never waits for the whole remaining
                # time and it stays cancellable.
                while True:
                    self._raise_if_stopped(command, stop_event)
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise subprocess.TimeoutExpired(command, self._timeout_seconds)
                    try:
                        result = child.wait(timeout=min(0.25, remaining))
                        break
                    except subprocess.TimeoutExpired:
                        continue
                # The stop is checked IMMEDIATELY before the successful
                # return.
                self._raise_if_stopped(command, stop_event)
                # The recorded OWNED group is evaluated after the launcher
                # exited: a residual owned group can never be a success.
                group = self._owned_group_of(child)
                if group is not None and self._owned_group_alive(group):
                    raise MediaAcquisitionError(
                        "V3_MEDIA_PLATFORM_REJECTED",
                        "The owned extraction process left a residual process group.",
                        status=502,
                    )
                if result:
                    raise subprocess.CalledProcessError(result, command)
        finally:
            # The cleanup does NOT stop because the launcher exited: a
            # descendant may still hold the recorded OWNED group and its
            # pipes.  The group is terminated and killed, the pipes are
            # drained and the child is reaped.  A cleanup failure is
            # observable and stronger than the earlier failure.
            cleanup_failure = self._close_owned_group(child)
            if cleanup_failure is not None:
                raise MediaAcquisitionError(
                    "V3_MEDIA_PLATFORM_REJECTED",
                    "The owned extraction process could not be cleaned up.",
                    status=502,
                ) from cleanup_failure
        first = re.search(rb"\[Parsed_ashowinfo_[^\]]+\]\s+n:0\s+pts:(-?\d+)\s+pts_time:[^\r\n]+", first_line)
        if first is None or not all(token in first.group(0) for token in (b"fmt:s16", b"channels:1", b"rate:16000")):
            return None
        # This is an absolute PCM PTS, not an invented movie offset. The
        # carried-budget finalizer observes the actual video origin once.
        return Fraction(int(first.group(1)), 16000)

    def _record_audio_extraction(self, task_id: str, identity: MediaIdentity, artifact: ArtifactRef, mapping: dict | None) -> None:
        if self._media_cache is None or self._audio_extraction_recorder is None:
            return
        context = self._acquisition_context(task_id)
        if context is None:
            return
        source_identity = f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        try:
            entry = self._media_cache.lookup_exact(source_identity)
            if entry is None:
                return
            current = self._media_cache.acquisition_provenance(
                source_identity, task_id=task_id, acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"], consent_revision=context["consentRevision"],
                content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
                byte_length=entry["byteLength"],
            )
            if current is None or (mapping is not None and mapping != current) or current["audioOutputSha256"] != artifact.sha256:
                return
            origin = current["audioOutputOrigin"]
            if origin is None:
                return
            origin = Fraction(int(origin["numerator"]), int(origin["denominator"]))
            self._audio_extraction_recorder(
                task_id=task_id, source_identity=source_identity,
                acquisition_record_id=context["acquisitionRecordId"], source_media_sha256=entry["contentSha256"],
                cache_entry_generation=entry["cacheEntryGeneration"], audio_output_sha256=artifact.sha256,
                audio_output_origin=origin,
            )
        except Exception:
            # Legacy ASR remains available; no display proof may be invented.
            return

    def acquire_video(
        self, task_id: str, identity: MediaIdentity, access: Any
    ) -> tuple[ArtifactRef, int]:
        """Import one cached complete low-resolution video into the task sandbox.

        The order is the P1/P2 contract:

        1. a COMPLETE same-acquisition proof, its real consumption and its
           handoff are reused WITHOUT a credential, a download or an
           auxiliary ASR;
        2. otherwise the credential-dependent acquisition runs and its
           credential material is RELEASED;
        3. the verified full video is handed off while the selected
           authority is still valid;
        4. ONLY THEN does the local derivation and the auxiliary native
           inference run.
        """

        if self._media_cache is None:
            raise MediaAcquisitionError("V3_MEDIA_RUNTIME_OFFLINE", "Media download cache is unavailable.", status=503)
        # The PRIVATE trace of THIS acquisition.  It is created before the
        # reuse decision: a REUSED proof reaches no callback and that fact is
        # itself observable.
        producer_trace = self._producer_trace(task_id)
        reused = self._reuse_proved_acquisition(task_id, identity, access)
        if reused is not None:
            self._persist_producer_trace(producer_trace)
            return reused
        credentials: list[dict[str, object]] = []
        # The authority context is bound to the ACTUAL selection of this
        # step.  It stays None when the selection itself failed, so the
        # teardown never releases an authority that was never obtained and
        # never selects a second one.
        context_access: Any = None
        try:
            context_access = self._resolve_context(access)
            deadline = self._authority_deadline(context_access)
            # The EARLY local work of this task is bound to the owner BEFORE
            # any credential is copied and before any process starts.
            self._register_early_acquisition(task_id, context_access)
            credentials = self._resolve_access(context_access)
            source = self._cached_video(
                identity, credentials, task_id=task_id, deadline=deadline,
                producer_trace=producer_trace,
            )
            artifact = self._sandbox.import_private_file(task_id, "video", source)
            completed = self._run([
                str(self._ffmpeg.parent / "ffprobe"), "-v", "error", "-show_entries", "format=duration",
                "-of", "default=nw=1:nk=1", str(source),
            ], capture_text=True, stop_event=self._handoff_stop_event(task_id))
            duration_ms = round(float(completed.stdout.strip()) * 1000)
            if duration_ms <= 0:
                raise ValueError("duration")
            self._local_inputs[task_id] = (artifact, duration_ms)
            # The credential-dependent acquisition is COMPLETE: its
            # credential material is released BEFORE any local inference.
            credentials.clear()
            self._release_access(context_access)
            # The verified local input is handed off while the selected
            # credential authority is still valid.
            self._commit_handoff(
                task_id, identity,
                self._sandbox.private_path(task_id, artifact),
                artifact.sha256, artifact.byte_length, context_access,
            )
            # The fresh pending observations of THIS acquisition are read
            # BEFORE the finalization consumes them: a NEW proof requires
            # them, and a warm cache without them is never re-observed.
            fresh_observations = self._has_pending_observations(task_id)
            # The local derivation and the physical mapping happen at their
            # established timing, BEFORE the inference.
            wav = self._extract_wav(task_id, identity, artifact)
            if wav is not None:
                mapping = self._finalize_mapping(
                    task_id, identity, source, artifact=wav[0], audio_pts=wav[1],
                    producer_trace=producer_trace,
                )
                self._record_audio_extraction(task_id, identity, wav[0], mapping)
            # The auxiliary native consumption: the real load, the real
            # transcribe, the real validation and the real cleanup.
            self._prove_source(task_id, identity, artifact, access, wav, fresh_observations)
            # The source consumption is recorded AFTER the proved mapping and
            # after the auxiliary consumption exists.
            self._record_consumption(task_id, identity, source, producer_trace=producer_trace)
            return artifact, duration_ms
        except (OSError, ValueError, subprocess.CalledProcessError, subprocess.TimeoutExpired, TaskArtifactError) as exc:
            code = exc.code if isinstance(exc, TaskArtifactError) else "V3_MEDIA_PLATFORM_REJECTED"
            raise MediaAcquisitionError(code, "Cached video acquisition failed.", status=502) from exc
        finally:
            credentials.clear()
            # The PRIVATE producer facts of THIS acquisition are persisted on
            # every exit path.  The persistence is best effort and it never
            # changes the result of the caller.
            self._persist_producer_trace(producer_trace)
            try:
                # The release of the ACTUALLY obtained authority never masks
                # the original failure and never selects another authority.
                if context_access is not None:
                    self._release_access(context_access)
            finally:
                # The pending proof of THIS acquisition is ALWAYS discarded:
                # a failed release never skips the pending teardown.
                self._discard_pending_proof(task_id)

    # -- P1: the auxiliary native consumption ------------------------------

    def _extract_wav(
        self, task_id: str, identity: MediaIdentity, video: ArtifactRef
    ) -> tuple[ArtifactRef, Fraction] | None:
        """Extract the actual WAV of the verified input.

        The WAV is a real local derivation of the verified input.  It is
        published as an owned artifact and it is removed again by its owner.
        """

        wav_path = self._sandbox.create_private_temp(task_id, suffix=".wav")
        wav_path.unlink(missing_ok=True)
        try:
            audio_pts = self._extract_audio(self._sandbox.private_path(task_id, video), wav_path, task_id)
            with wave.open(str(wav_path), "rb") as reader:
                duration_ms = round(reader.getnframes() / reader.getframerate() * 1000)
            if duration_ms <= 0:
                raise ValueError("duration")
            artifact = self._sandbox.publish_private_temp(task_id, "audio", wav_path)
        except (OSError, ValueError, TaskArtifactError, subprocess.SubprocessError):
            try:
                self._sandbox.remove_private_temp(task_id, wav_path)
            except (FileNotFoundError, TaskArtifactError):
                pass
            return None
        return artifact, audio_pts

    def _prove_source(
        self,
        task_id: str,
        identity: MediaIdentity,
        video: ArtifactRef,
        access: Any,
        wav: tuple[ArtifactRef, Fraction] | None = None,
        fresh_observations: bool = False,
    ) -> None:
        """Run the at-most-once auxiliary proof of THIS acquisition.

        The auxiliary text is discarded: the consumption fact is published and
        nothing else is.  A NEW proof requires the fresh pending
        observations of THIS acquisition.
        """

        if self._source_proof_consumer is None:
            return
        context = self._acquisition_context(task_id)
        if context is None:
            return
        source_identity = (
            f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        )
        if self._acquisition_already_proved(source_identity, context, task_id):
            # The acquisition ALREADY has its proved mapping and its real
            # ASR consumption: the auxiliary proof is not repeated.  The
            # original ASR positive control therefore adds NO extra auxiliary
            # operation.
            return
        if wav is None:
            return
        if not fresh_observations:
            # A NEW proof requires the ORIGINAL fresh pending observations
            # of this acquisition.  A warm cache without them is never
            # re-observed, re-tagged or given a new lifetime.
            return
        wav_artifact, audio_pts = wav
        duration_ms = 0
        try:
            with wave.open(str(self._sandbox.private_path(task_id, wav_artifact)), "rb") as reader:
                duration_ms = round(reader.getnframes() / reader.getframerate() * 1000)
        except (OSError, ValueError):
            duration_ms = 0
        if duration_ms <= 0:
            self._delete_owned_audio(task_id, wav_artifact)
            return
        from ..contracts import AcquisitionAudioRef

        audio = AcquisitionAudioRef(
            task_id=task_id,
            source_identity=source_identity,
            acquisition_record_id=context["acquisitionRecordId"],
            artifact=wav_artifact,
            duration_ms=duration_ms,
            sample_rate_hz=16000,
            channels=1,
            sample_width_bytes=2,
        )

        def release_input() -> None:
            # Only the owning downloader removes the WAV it published.
            self._delete_owned_audio(task_id, wav_artifact)

        from ...asr.provider import AsrProviderError

        try:
            self._source_proof_consumer.prove(
                task_id=task_id,
                source_identity=source_identity,
                acquisition_record_id=context["acquisitionRecordId"],
                audio=audio,
                cancel_event=self._handoff_stop_event(task_id),
                release_input=release_input,
            )
        except AsrProviderError as error:
            if getattr(error, "code", "") == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE":
                # A cleanup failure is TERMINAL: it fails the task instead
                # of only losing a binding.
                raise MediaAcquisitionError(
                    "V3_MEDIA_CLEANUP_INCOMPLETE",
                    "The source proof cleanup did not complete.",
                    status=500,
                ) from error
            # An unsupported, failed or cancelled auxiliary operation leaves
            # the legacy subtitle capability honest and unbound.  It never
            # retries and never replaces the subtitle text.
            return
        except Exception:
            return

    def _has_pending_observations(self, task_id: str) -> bool:
        """True when THIS acquisition still has its fresh pending proof."""

        with self._proof_lock:
            return task_id in self._pending_proofs

    def _acquisition_already_proved(
        self, source_identity: str, context: dict[str, Any], task_id: str
    ) -> bool:
        """True when THIS acquisition already carries a COMPLETE proof.

        A complete same-acquisition proof is a proved mapping AND its REAL
        ASR consumption: a mapping without its consumption is not complete
        and never suppresses the auxiliary proof that creates it.
        """

        if self._media_cache is None:
            return False
        if self._consumption_present is None or not self._consumption_present(task_id):
            return False
        entry = self._media_cache.lookup_exact(source_identity)
        if entry is None:
            return False
        proved = self._media_cache.acquisition_provenance(
            source_identity,
            task_id=task_id,
            acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=context["dependencyGeneration"],
            consent_revision=context["consentRevision"],
            content_sha256=entry["contentSha256"],
            cache_entry_generation=entry["cacheEntryGeneration"],
            byte_length=entry["byteLength"],
        )
        return proved is not None

    def _reuse_proved_acquisition(
        self, task_id: str, identity: MediaIdentity, access: Any
    ) -> tuple[ArtifactRef, int] | None:
        """Reuse the COMPLETE same-acquisition proof, consumption and handoff.

        A complete same-acquisition proof is reused WITHOUT reading a
        credential, downloading again or running another auxiliary ASR.  A
        PARTIAL or foreign warm cache is never retagged, re-observed,
        redownloaded for history or given a renewed lifetime.
        """

        if self._handoff_owner is None or self._media_cache is None:
            return None
        context = self._acquisition_context(task_id)
        if context is None:
            return None
        source_identity = (
            f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        )
        handoff = self._handoff_owner.load(task_id)
        if handoff is None:
            return None
        if (
            handoff.source_identity != source_identity
            or handoff.acquisition_record_id != context["acquisitionRecordId"]
            or handoff.dependency_generation != context["dependencyGeneration"]
        ):
            return None
        entry = self._media_cache.lookup_exact(source_identity)
        if entry is None or entry["contentSha256"] != handoff.input_sha256:
            return None
        if not self._acquisition_already_proved(source_identity, context, task_id):
            return None
        if self._consumption_present is None or not self._consumption_present(task_id):
            # The proof without its REAL consumption is not a complete
            # proof: it is never reused as one.
            return None
        # The CACHE OWNER provides the verified bytes: the durable entry is
        # read, its bytes are verified, and NOTHING is downloaded, renewed
        # or re-observed.
        entry = self._media_cache.lookup_exact(source_identity)
        if entry is None or entry["contentSha256"] != handoff.input_sha256:
            return None
        cached = Path(self._media_cache.root) / str(entry["filename"])
        try:
            if not cached.is_file() or cached.stat().st_size != int(entry["byteLength"]):
                return None
        except OSError:
            return None
        artifact = self._sandbox.import_private_file(task_id, "video", cached)
        if artifact.sha256 != handoff.input_sha256:
            return None
        completed = self._run([
            str(self._ffmpeg.parent / "ffprobe"), "-v", "error", "-show_entries", "format=duration",
            "-of", "default=nw=1:nk=1", str(cached),
        ], capture_text=True, stop_event=self._handoff_stop_event(task_id))
        duration_ms = round(float(completed.stdout.strip()) * 1000)
        if duration_ms <= 0:
            raise ValueError("duration")
        return artifact, duration_ms

    def _delete_owned_audio(self, task_id: str, artifact: ArtifactRef) -> None:
        """Delete ONLY the WAV this downloader published.

        A FAILED deletion is a terminal cleanup failure: it is never
        swallowed and never reported as a completed cleanup.
        """

        self._sandbox.delete_artifact(task_id, artifact)

    # -- P2: the access and the handoff -----------------------------------

    def _resolve_access(self, access: Any) -> list[dict[str, object]]:
        """Resolve the credential material of the PINNED access context.

        The access may be a RESOLVER: the credential authority is selected
        ONLY when the credential-dependent work actually needs it, so a
        complete local proof is reused before any credential is touched.
        The production composition always provides the P2 access owner, so
        the caller never holds the material.  A downloader that is composed
        WITHOUT that owner keeps the legacy direct-list behaviour.
        """

        context = access() if callable(access) else access
        if self._access_owner is None:
            if isinstance(context, list):
                return [dict(item) for item in context if isinstance(item, dict)]
            raise MediaAcquisitionError(
                "V3_MEDIA_RUNTIME_OFFLINE", "No credential access owner is composed.", status=503
            )
        if context is None:
            raise MediaAcquisitionError(
                "V3_MEDIA_RUNTIME_OFFLINE", "No credential access owner is composed.", status=503
            )
        try:
            credentials = self._access_owner.resolve(context)
        except Exception as exc:
            code = getattr(exc, "code", "V3_MEDIA_LEASE_REQUIRED")
            status = getattr(exc, "status", 403)
            raise MediaAcquisitionError(code, "The credential access was refused.", status=status) from exc
        if not isinstance(credentials, list) or not credentials:
            raise MediaAcquisitionError(
                "V3_MEDIA_LEASE_REQUIRED", "The credential access returned no material.", status=403
            )
        return [dict(item) for item in credentials if isinstance(item, dict)]

    def _release_access(self, access: Any) -> None:
        """Release the credential material reference of the selected authority."""

        if self._access_owner is None or access is None:
            return
        try:
            self._access_owner.release(access)
        except Exception:
            pass

    def _handoff_stop_event(self, task_id: str) -> Any:
        """The ACTUAL stop Event of ONE task.

        Without an owner there is NO stop event and the legacy composition
        keeps its behaviour.  With an owner the Event must exist and must be
        a real one: a missing or malformed Event REFUSES and is never
        silently treated as the no-owner legacy mode.
        """

        owner = self._handoff_owner
        if owner is None:
            return None
        event = owner.stop_event(task_id)
        if not callable(getattr(event, "is_set", None)):
            raise MediaAcquisitionError(
                "V3_MEDIA_RUNTIME_OFFLINE",
                "The bound stop owner supplied no actual stop event.",
                status=503,
            )
        return event

    def _register_early_acquisition(self, task_id: str, access: Any) -> None:
        """Bind the EARLY local work of ONE task to the handoff owner.

        The binding happens under the SELECTED authority guard and it
        releases its locks BEFORE any credential copy or process work.  A
        refused binding refuses BEFORE the work: no credential is copied, no
        process is spawned and no consumed marker is written.
        """

        owner = self._handoff_owner
        if owner is None or access is None:
            return
        if isinstance(access, list):
            # The legacy direct list carries no authority context: there is
            # nothing to bind and no context is invented.
            return
        if not hasattr(owner, "register_early_acquisition"):
            return
        if not owner.register_early_acquisition(task_id=task_id, access=access):
            raise MediaAcquisitionError(
                "V3_MEDIA_TASK_CANCELLED", "The media acquisition was stopped.", status=409
            )

    def _commit_handoff(
        self,
        task_id: str,
        identity: MediaIdentity,
        path: Path,
        digest: str,
        size: int,
        access: Any,
    ) -> None:
        """Commit the verified local handoff of the acquired input.

        The handoff is committed while the SELECTED credential authority is
        still valid and BEFORE any local inference runs.
        """

        if self._handoff_owner is None or access is None:
            return
        context = self._acquisition_context(task_id)
        if context is None or self._media_cache is None:
            return
        source_identity = (
            f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        )
        entry = self._media_cache.lookup_exact(source_identity)
        if entry is None or entry["contentSha256"] != digest:
            return
        try:
            self._handoff_owner.commit(
                task_id=task_id,
                source_identity=source_identity,
                access=access,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"],
                consent_policy_revision=int(context["consentRevision"]),
                authority_epoch=int(getattr(access, "authority_epoch", 0) or 0),
                input_path=path,
                input_sha256=digest,
                byte_length=int(size),
                cache_entry_generation=str(entry["cacheEntryGeneration"]),
                original_source_created_at=str(entry["createdAt"]),
                original_source_expires_at=str(entry["expiresAt"]),
            )
        except Exception as exc:
            code = getattr(exc, "code", "V3_MEDIA_HANDOFF_INVALID")
            raise MediaAcquisitionError(
                code, "The verified local input could not be handed off.", status=409
            ) from exc

    def _producer_owner_tuple(self, task_id: str) -> dict[str, Any] | None:
        """The STABLE owner tuple of THIS acquisition.

        The resolver is the READ-ONLY owner binding that the app injects: it
        reads the acquisition owner's own record and it never resolves a
        credential, a dependency or a source document.  An owner identity that
        cannot be resolved stays absent.
        """

        resolver = self._source_producer_identity_resolver
        if resolver is None:
            return None
        try:
            value = resolver(task_id)
        except Exception:  # noqa: BLE001 - an unresolvable owner is absent
            return None
        if not isinstance(value, dict):
            return None
        task = value.get("taskId")
        acquisition = value.get("acquisitionRecordId")
        source_identity = value.get("sourceIdentity")
        if not isinstance(task, str) or not task:
            return None
        if not isinstance(acquisition, str) or not acquisition:
            return None
        if not isinstance(source_identity, str) or not source_identity:
            return None
        return {
            "taskId": task,
            "acquisitionRecordId": acquisition,
            "sourceIdentity": source_identity,
        }

    def _record_consumption(self, task_id: str, identity: MediaIdentity, source: Path, *, producer_trace: Any = None) -> None:
        """Record the source consumption receipt of the consumed raw media.

        The receipt is written at the moment the raw bytes are really read.
        A failure here NEVER fails the acquisition: the receipt is an
        additional fact, and a task without a proved receipt simply cannot
        use the new display operation.

        The receipt carries the OBSERVED facts of THIS acquisition: the
        selected representation of the authorized download, the produced
        output digest and the real tool identities.  A missing observation
        means NO receipt, never a placeholder identity.
        """

        from ...source_producer_diagnostics import (
            REFUSAL_CALLBACK_NOT_CONFIGURED,
            REFUSAL_CALLBACK_NO_CACHE_ENTRY,
            REFUSAL_CALLBACK_NO_CONTEXT,
            REFUSAL_CALLBACK_NO_PROVENANCE,
            REFUSAL_CALLBACK_UNEXPECTED,
            STAGE_CALLBACK_DISPATCH,
        )
        recorder = self._consumption_recorder
        if recorder is None or self._media_cache is None:
            if producer_trace is not None:
                producer_trace.refuse(STAGE_CALLBACK_DISPATCH, REFUSAL_CALLBACK_NOT_CONFIGURED)
            return
        source_identity = (
            f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        )
        context = self._acquisition_context(task_id)
        if context is None:
            # Without the bound acquisition context there is no receipt.
            if producer_trace is not None:
                producer_trace.refuse(STAGE_CALLBACK_DISPATCH, REFUSAL_CALLBACK_NO_CONTEXT)
            return
        try:
            if producer_trace is not None:
                # The diagnostic bind stays INSIDE the original best-effort
                # boundary: a malformed or partial context can never raise
                # where the legacy recorder returned nonfatally.  The binding
                # itself is once-only: the owner tuple that was bound with
                # the trace is never rewritten here.
                producer_trace.bind_owner_tuple(
                    acquisition_record_id=context["acquisitionRecordId"],
                    source_identity=source_identity,
                )
                # The bind is ONCE and it can never retag an owner that the
                # owner resolver could not resolve: an unknown owner stays
                # unbound and its record is no evidence.
            entry = self._media_cache.lookup_exact(source_identity)
            if entry is None:
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_CALLBACK_DISPATCH, REFUSAL_CALLBACK_NO_CACHE_ENTRY)
                return
            receipt = self._media_cache.acquisition_provenance(
                source_identity, task_id=task_id,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"], consent_revision=context["consentRevision"],
                content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
                byte_length=entry["byteLength"],
            )
            if receipt is None:
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_CALLBACK_DISPATCH, REFUSAL_CALLBACK_NO_PROVENANCE)
                return
            recorder(
                task_id=task_id,
                source_identity=source_identity,
                cache=self._media_cache,
                mapping_receipt=receipt,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"],
                consent_revision=context["consentRevision"],
                producer_trace=producer_trace,
            )
            if producer_trace is not None:
                producer_trace.reach(STAGE_CALLBACK_DISPATCH)
        except Exception:  # noqa: BLE001 - a receipt is never fatal
            if producer_trace is not None:
                producer_trace.refuse(STAGE_CALLBACK_DISPATCH, REFUSAL_CALLBACK_UNEXPECTED)
            return

    def _acquisition_context(self, task_id: str) -> dict[str, object] | None:
        """Return the bound acquisition facts of a task.

        The context is owned by the acquisition coordinator: it binds the
        acquisition record id, the verified dependency generation and the
        consent revision of THIS task.
        """

        if self._acquisition_context_provider is None:
            return None
        try:
            context = self._acquisition_context_provider(task_id)
        except Exception:  # noqa: BLE001 - an unprovable context is a refusal
            return None
        return context if isinstance(context, dict) else None

    @staticmethod
    def _selected_format_documents(output: str) -> list | None:
        """The ACTUAL selected representations of THIS download.

        The two projections are DISJOINT owners: the FORMATS array is the
        pinned traverse of the requested formats and the SINGLE object is
        the one selected format.

        A NONEMPTY FORMATS array is AUTHORITATIVE: it is consumed as it is
        and an invalid entry refuses the download; it NEVER falls back to
        the SINGLE projection.  The EXACT empty array is the pinned
        sentinel of a selection without a requested-format list and it may
        consume ONE independently valid SINGLE projection, after which the
        unchanged authenticated selected-source ID/source/part agreement
        is still required.  A MISSING, MALFORMED or WRONG-TYPE FORMATS is
        NEVER that sentinel: no malformed projection byte is normalized,
        substituted or treated as an empty selection.
        """

        from ...display_representation.contracts import strict_json_loads

        documents: dict[str, object] = {}
        for line in (output or "").splitlines():
            for prefix in ("NAVIA_FORMATS:", "NAVIA_SINGLE:"):
                if not line.startswith(prefix):
                    continue
                if prefix in documents:
                    # A repeated projection is never a selection.
                    return None
                try:
                    documents[prefix] = strict_json_loads(line.removeprefix(prefix))
                except (ValueError, RecursionError):
                    documents[prefix] = _PROJECTION_MALFORMED
        formats = documents.get("NAVIA_FORMATS:", _PROJECTION_ABSENT)
        single = documents.get("NAVIA_SINGLE:", _PROJECTION_ABSENT)
        if formats is _PROJECTION_ABSENT or formats is _PROJECTION_MALFORMED:
            # The FORMATS projection did not print, or it printed and could
            # not be parsed: neither is the pinned empty-list sentinel.
            return None
        if not isinstance(formats, list):
            # A wrong-type projection is not the pinned empty-list sentinel
            # either: the selection is refused instead of normalized.
            return None
        if formats:
            # The NONEMPTY selection is authoritative.
            return formats
        # The EXACT empty array IS the pinned sentinel: ONE independently
        # valid SINGLE projection may be consumed.  A missing, a malformed
        # or a wrong-type SINGLE projection is a refusal.
        if single is _PROJECTION_ABSENT or single is _PROJECTION_MALFORMED:
            return None
        if not isinstance(single, dict):
            return None
        return [single]

    @staticmethod
    def _selected_source_agrees(output: str, identity: MediaIdentity, formats: object) -> bool:
        from ...display_representation.contracts import strict_json_loads

        lines = [line.removeprefix("NAVIA_SOURCE_ID:") for line in (output or "").splitlines()
                 if line.startswith("NAVIA_SOURCE_ID:")]
        if len(lines) != 1 or len(lines[0].encode("utf-8")) > 4096 or not isinstance(formats, list):
            return False
        try:
            document = strict_json_loads(lines[0])
            expected = {
                "schemaVersion": "navia-selected-source/internal-v1", "adapterId": identity.adapter_id,
                "bvid": identity.media_id, "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
                "partIndex": identity.part_index,
                "selectedFormatIds": [record["format_id"] for record in formats],
            }
            return document == expected and type(document["partIndex"]) is int
        except (ValueError, TypeError, KeyError, RecursionError):
            return False

    @staticmethod
    def _selected_source_profile(output: str, identity: MediaIdentity, formats: object) -> dict | None:
        """The PRIVATE single-container profile evidence of THIS selection.

        The validation is VERSION SPECIFIC: a v1 document never activates
        the profile and an unknown version is never accepted.  The source
        identity, the ACTUAL selected id and the known video declaration must
        cross-bind the ACTUAL completed download projection.  No caller flag
        authorizes the profile.
        """

        lines = [
            line for line in (output or "").splitlines()
            if line.startswith("NAVIA_SOURCE_ID:")
        ]
        if len(lines) != 1:
            return None
        try:
            document = _strict_selected_source_document(
                lines[0].removeprefix("NAVIA_SOURCE_ID:"),
            )
        except (ValueError, TypeError, RecursionError):
            return None
        if not isinstance(document, dict):
            return None
        # The EXACT version specific key set: a missing or an extra root key
        # is never a v2 document.
        if set(document) != {
            "schemaVersion", "adapterId", "bvid", "playbackUnit", "part",
            "partIndex", "selectedFormatIds", "selectionProfile",
            "selectedDeclaration",
        }:
            return None
        if document.get("schemaVersion") != "navia-selected-source/internal-v2":
            return None
        if type(document.get("partIndex")) is not int or isinstance(document.get("partIndex"), bool):
            return None
        if (document.get("adapterId") != identity.adapter_id
                or document.get("bvid") != identity.media_id
                or document.get("playbackUnit") != identity.playback_unit_id
                or document.get("part") != identity.part_id
                or document.get("partIndex") != identity.part_index
                or type(identity.part_index) is not int):
            return None
        if document.get("selectionProfile") != "single-container-audio-unknown/v1":
            return None
        ids = document.get("selectedFormatIds")
        if type(ids) is not list or len(ids) != 1:
            return None
        if type(formats) is not list or len(formats) != 1 or type(formats[0]) is not dict:
            return None
        actual = formats[0]
        if actual.get("format_id") != ids[0]:
            return None
        declaration = document.get("selectedDeclaration")
        if not isinstance(declaration, dict) or set(declaration) != {
            "formatId", "videoCodec", "audioCodec", "width", "height", "protocolClass",
        }:
            return None
        if declaration.get("formatId") != ids[0] or declaration.get("audioCodec") is not None:
            return None
        if declaration.get("protocolClass") != "direct-http":
            return None
        video_codec = declaration.get("videoCodec")
        if type(video_codec) is not str or not video_codec or video_codec.strip().lower() == "none":
            return None
        if actual.get("vcodec") != video_codec:
            return None
        for key in ("width", "height"):
            value = declaration.get(key)
            if type(value) is not int or isinstance(value, bool) or not 0 < value <= 16384:
                return None
            # The COMPLETED dimensions of the ACTUAL representation must
            # match the ORIGINAL declaration.
            if actual.get(key) != value:
                return None
        if actual.get("acodec") not in (None, "none"):
            return None
        protocol = actual.get("protocol")
        if protocol not in {"http", "https"} or actual.get("fragments"):
            return None
        return {
            "selectionProfile": "single-container-audio-unknown/v1",
            "selectedDeclaration": dict(declaration),
        }

    @staticmethod
    def _selected_source_identity_agrees(
        output: str, identity: MediaIdentity, formats: object,
    ) -> bool | None:
        """The ACTUAL source/part/selected-ID agreement of a v2 selection.

        It is INDEPENDENT of the private profile's OTHER constraints: a
        versioned document whose source, part and selected ids agree is a
        TRUE agreement even when the profile itself is ineligible.  A
        missing, a malformed or a repeated document is NEVER an agreement
        and never a refusal of the ids: it is not evaluated.
        """

        lines = [
            line for line in (output or "").splitlines()
            if line.startswith("NAVIA_SOURCE_ID:")
        ]
        if len(lines) != 1 or not isinstance(formats, list):
            return None
        try:
            document = _strict_selected_source_document(
                lines[0].removeprefix("NAVIA_SOURCE_ID:"),
            )
        except (ValueError, TypeError, RecursionError):
            return None
        if not isinstance(document, dict):
            return None
        if document.get("schemaVersion") != "navia-selected-source/internal-v2":
            # The v1 document carries no profile: its agreement stays the
            # EXISTING v1 agreement owner.
            return None
        if type(document.get("partIndex")) is not int or isinstance(document.get("partIndex"), bool):
            return False
        if (document.get("adapterId") != identity.adapter_id
                or document.get("bvid") != identity.media_id
                or document.get("playbackUnit") != identity.playback_unit_id
                or document.get("part") != identity.part_id
                or document.get("partIndex") != identity.part_index
                or type(identity.part_index) is not int):
            return False
        ids = document.get("selectedFormatIds")
        if type(ids) is not list:
            return False
        actual: list[object] = []
        for record in formats:
            if not isinstance(record, dict) or "format_id" not in record:
                return False
            actual.append(record["format_id"])
        return ids == actual

    @staticmethod
    def _selected_source_version(output: str) -> str | None:
        """The EXACT version of the selected source document.

        A versioned document is never turned into a v1 or a profile
        fallback: the caller refuses a malformed or an ineligible one.
        """

        lines = [
            line for line in (output or "").splitlines()
            if line.startswith("NAVIA_SOURCE_ID:")
        ]
        if len(lines) != 1:
            return None
        try:
            document = _strict_selected_source_document(
                lines[0].removeprefix("NAVIA_SOURCE_ID:"),
            )
        except (ValueError, TypeError, RecursionError):
            return None
        if not isinstance(document, dict):
            return None
        version = document.get("schemaVersion")
        return version if isinstance(version, str) else None


    @staticmethod
    def _observation_budget_refusal(error: Exception) -> str:
        """The private refusal of ONE observation budget refusal.

        The classification comes from the OWNER's own cause: a proved time
        or size exhaustion is an exhaustion and an invalid, foreign,
        malformed or rolled-back observation is not one.  An exception
        without a cause stays unknown and is never inferred from a later
        clock read.
        """

        from ...source_producer_diagnostics import (
            REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED,
            REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
            REFUSAL_PENDING_PROOF_OBSERVATION_INVALID,
        )
        from ..timeline_provenance import (
            OBSERVATION_CAUSE_CLOCK_INVALID,
            OBSERVATION_CAUSE_METADATA_MALFORMED,
            OBSERVATION_CAUSE_SIZE_EXHAUSTED,
            OBSERVATION_CAUSE_STATE_FOREIGN,
            OBSERVATION_CAUSE_STATE_MALFORMED,
            OBSERVATION_CAUSE_STATE_ROLLBACK,
            OBSERVATION_CAUSE_TIME_EXHAUSTED,
        )

        cause = getattr(error, "cause", None)
        if cause in {OBSERVATION_CAUSE_TIME_EXHAUSTED, OBSERVATION_CAUSE_SIZE_EXHAUSTED}:
            return REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED
        if cause in {
            OBSERVATION_CAUSE_CLOCK_INVALID,
            OBSERVATION_CAUSE_METADATA_MALFORMED,
            OBSERVATION_CAUSE_STATE_FOREIGN,
            OBSERVATION_CAUSE_STATE_MALFORMED,
            OBSERVATION_CAUSE_STATE_ROLLBACK,
        }:
            # An INVALID budget fact reuses the EXISTING observation
            # vocabulary: it is never a proved exhaustion.
            return REFUSAL_PENDING_PROOF_OBSERVATION_INVALID
        return REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT

    @staticmethod
    def _postprocessor_mode(completed: subprocess.CompletedProcess, *, identity: MediaIdentity) -> str | None:
        # A positive completion and the fixed library's paired PP hooks are
        # required. An absent observation channel alone NEVER proves identity.
        events = []
        identities = {"NAVIA_DOWNLOAD_ID:": [], "NAVIA_DOWNLOAD_COMPLETE:": []}
        if (identity.adapter_id != "bilibili" or type(identity.part_index) is not int
                or identity.part_index < 1 or not isinstance(identity.media_id, str)
                or re.fullmatch(r"[A-Za-z0-9_-]{1,96}", identity.media_id) is None):
            return None
        # The pinned BiliBili extractor appends _pN when the request has ?p=N.
        # This downloader always supplies that explicit part parameter.
        expected_id = f"{identity.media_id}_p{identity.part_index}"
        for stream in (completed.stdout, completed.stderr):
            for raw in (stream or "").splitlines():
                line = raw.strip()
                prefix = next((prefix for prefix in identities if line.startswith(prefix)), None)
                if prefix is not None:
                    try:
                        media_id = json.loads(line.removeprefix(prefix))
                    except ValueError:
                        return None
                    if not isinstance(media_id, str) or re.fullmatch(r"[A-Za-z0-9_-]{1,128}", media_id) is None:
                        return None
                    identities[prefix].append(media_id)
                elif line.startswith("NAVIA_PP:"):
                    match = re.fullmatch(r"NAVIA_PP:([A-Za-z][A-Za-z0-9]{0,63}):(started|finished)", line)
                    if match is None:
                        return None
                    events.append(match.groups())
        if any(values != [expected_id] for values in identities.values()):
            return None
        moved = [("MoveFiles", "started"), ("MoveFiles", "finished")]
        if events == moved:
            return "identity"
        if events == [("Merger", "started"), ("Merger", "finished"), *moved]:
            return "affine_remux"
        return None

    @staticmethod
    def _selected_representations(
        formats: object, profile: dict | None = None,
    ) -> dict[str, dict[str, object]] | None:
        """Return the representations selected by the authorized download.

        The ids come from the metadata response that the download already
        fetched: no extra metadata request is introduced.

        The APPROVED private profile route is the ONLY way a representation
        with an ORIGINAL unknown audio declaration is selected: the ACTUAL
        known-video container is selected and its audio codec and its audio
        id are NEVER authored.  The ordinary v1/DASH branch is unchanged.
        """

        selected: dict[str, dict[str, object]] = {}
        if not isinstance(formats, list) or not 1 <= len(formats) <= 2:
            return None
        if profile is not None and len(formats) != 1:
            return None
        for raw in formats:
            if not isinstance(raw, dict) or set(raw) - {"format_id", "vcodec", "acodec", "width", "height", "protocol"}:
                return None
            format_id, vcodec, acodec = (raw.get(key) for key in ("format_id", "vcodec", "acodec"))
            if profile is not None:
                # The validated private profile: the audio declaration is
                # genuinely absent and the video is a REAL known stream.
                if acodec is not None and acodec != "none":
                    return None
                if type(format_id) is not str or not format_id:
                    return None
                if type(vcodec) is not str or not vcodec or vcodec == "none":
                    return None
                width, height = raw.get("width"), raw.get("height")
                if any(type(value) is not int or not 1 <= value <= 16384 for value in (width, height)):
                    return None
                selected["video"] = {
                    "formatId": format_id,
                    "videoCodec": vcodec,
                    "audioCodec": "",
                    "width": width,
                    "height": height,
                    "protocol": raw.get("protocol"),
                }
                continue
            if any(not isinstance(value, str) or re.fullmatch(r"[A-Za-z0-9_.+-]{1,128}", value) is None for value in (format_id, vcodec, acodec)):
                return None
            width, height = raw.get("width"), raw.get("height")
            if vcodec != "none" and any(type(value) is not int or not 1 <= value <= 16384 for value in (width, height)):
                return None
            entry = {
                "formatId": format_id,
                "videoCodec": "" if vcodec == "none" else vcodec,
                "audioCodec": "" if acodec == "none" else acodec,
                "width": width,
                "height": height,
                "protocol": raw.get("protocol"),
            }
            if entry["videoCodec"]:
                if "video" in selected:
                    return None
                selected["video"] = entry
            if entry["audioCodec"]:
                if "audio" in selected:
                    return None
                selected["audio"] = entry
        if "video" not in selected:
            return None
        return selected

    def _discard_pending_proof(self, task_id: str) -> None:
        with self._proof_lock:
            self._pending_proofs.pop(task_id, None)

    def _cached_video(
        self,
        identity: MediaIdentity,
        credentials: Sequence[dict[str, object]],
        *,
        task_id: str | None = None,
        deadline: float | None = None,
        producer_trace: Any = None,
    ) -> Path:
        if self._media_cache is None:
            raise MediaAcquisitionError("V3_MEDIA_RUNTIME_OFFLINE", "Media download cache is unavailable.", status=503)
        if deadline is not None and deadline <= time.time():
            # The authority expired BEFORE the download started.
            raise MediaAcquisitionError(
                "V3_MEDIA_LEASE_EXPIRED", "The credential authority expired before the download.", status=403
            )
        source_identity = f"portal:{identity.adapter_id}:{identity.media_id}:{identity.playback_unit_id}:{identity.part_id}"
        context = self._acquisition_context(task_id) if task_id is not None else None
        probe_sha256 = None
        if context is not None:
            try:
                from ..timeline_provenance import probe_identity
                probe_sha256 = probe_identity()
            except Exception:
                # GC-B6B-SOURCE-READINESS-REPAIR: the observer identity is
                # its OWN predicate: the failure is recorded HERE, where it
                # is really evaluated, and it is never the generic absence
                # of a context.
                if producer_trace is not None:
                    from ...source_producer_diagnostics import (
                        REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE,
                        STAGE_PENDING_PROOF,
                    )

                    producer_trace.refuse(
                        STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE,
                    )
                context = None
        elif task_id is not None and producer_trace is not None:
            # The CONTEXT predicate is recorded AT ITS EVALUATION TIME, before
            # the download and before any later transport refusal can win it.
            from ...source_producer_diagnostics import (
                REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE,
                STAGE_PENDING_PROOF,
            )

            producer_trace.refuse(
                STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE,
            )
        produced = {}

        def download(destination):
            produced["lineage"] = self._download_video_file(
                identity, credentials, destination, deadline=deadline, task_id=task_id,
                producer_trace=producer_trace,
            )

        result = self._media_cache.get_or_create(source_identity, download)
        # GC-B6B-SOURCE-READINESS-REPAIR: the ACTUAL creation predicate is
        # recorded HERE, where it is really evaluated.  The pending proof's
        # absence is never one undifferentiated code: the lineage and the
        # exact post-download cache entry are two different facts and the
        # context was already recorded at its own evaluation time.
        if task_id is not None and producer_trace is not None:
            from ...source_producer_diagnostics import (
                REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
                REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
                STAGE_PENDING_PROOF,
            )

            if produced.get("lineage") is None:
                producer_trace.refuse(
                    STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
                )
        if task_id is not None and context is not None and produced.get("lineage") is not None:
            entry = self._media_cache.lookup_exact(source_identity)
            if entry is None:
                if producer_trace is not None:
                    from ...source_producer_diagnostics import (
                        REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
                        STAGE_PENDING_PROOF,
                    )

                    producer_trace.refuse(
                        STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
                    )
            else:
                with self._proof_lock:
                    self._pending_proofs[task_id] = {
                        "sourceIdentity": source_identity, "context": dict(context), "entry": dict(entry),
                        "lineage": produced["lineage"], "identity": identity, "probeSha256": probe_sha256,
                    }
        return result

    def _finalize_mapping(self, task_id: str, identity: MediaIdentity, source: Path, *, artifact: ArtifactRef | None = None, audio_pts: Fraction | None = None, producer_trace: Any = None) -> dict | None:
        from ...source_producer_diagnostics import (
            OUTCOME_UNREACHED,
            REFUSAL_MAPPING_NOT_BOUND,
            REFUSAL_MAPPING_PROOF_FAILED,
            REFUSAL_PENDING_PROOF_CACHE,
            REFUSAL_PENDING_PROOF_CONTEXT,
            REFUSAL_PENDING_PROOF_MISSING,
            REFUSAL_PENDING_PROOF_SELECTION,
            REFUSAL_PENDING_PROOF_UNEXPECTED,
            STAGE_MAPPING_FINALIZATION,
            STAGE_PENDING_PROOF,
        )
        with self._proof_lock:
            pending = self._pending_proofs.pop(task_id, None)
        if pending is None or self._media_cache is None:
            if producer_trace is not None:
                producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_MISSING)
            return
        try:
            from ..proof_context import finalize_acquisition_proof

            if pending["context"] != self._acquisition_context(task_id) or pending["identity"] != identity:
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_CONTEXT)
                return
            entry = self._media_cache.lookup_exact(pending["sourceIdentity"])
            if entry is None or any(entry[key] != pending["entry"][key] for key in ("filename", "cacheEntryGeneration", "contentSha256", "byteLength")):
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_CACHE)
                return
            lineage_profile = None
            if pending["lineage"].get("selectionProfile") == "single-container-audio-unknown/v1":
                lineage_profile = {
                    "selectionProfile": pending["lineage"]["selectionProfile"],
                    "selectedDeclaration": pending["lineage"].get("selectedDeclaration") or {},
                }
            selected = self._selected_representations(
                pending["lineage"]["selectedRepresentations"], lineage_profile,
            )
            if selected is None:
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_SELECTION)
                return
            if producer_trace is not None:
                producer_trace.reach(STAGE_PENDING_PROOF)
            wav_path = self._sandbox.private_path(task_id, artifact) if artifact is not None else None
            receipt, budget = finalize_acquisition_proof(
                pending=pending, source_path=source, selected=selected,
                wav_path=wav_path, wav_sha256=artifact.sha256 if artifact else None,
                audio_output_pts=audio_pts, probe_sha256=pending["probeSha256"], ffmpeg_sha256=self._ffmpeg_sha256,
            )
            context = pending["context"]
            bound = self._media_cache.bind_acquisition_receipt(
                pending["sourceIdentity"], task_id=task_id, acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"], consent_revision=context["consentRevision"],
                cache_entry_generation=entry["cacheEntryGeneration"], content_sha256=entry["contentSha256"],
                byte_length=entry["byteLength"], receipt=receipt, deadline_check=budget.check,
            )
            if not bound:
                if producer_trace is not None:
                    producer_trace.refuse(STAGE_MAPPING_FINALIZATION, REFUSAL_MAPPING_NOT_BOUND)
                return None
            if producer_trace is not None:
                producer_trace.reach(STAGE_MAPPING_FINALIZATION)
            return receipt
        except Exception:
            # Unsupported or exhausted observation cannot fail legacy media
            # acquisition and cannot leave a new mapping authority.
            if producer_trace is not None:
                if producer_trace.stage_fact(STAGE_PENDING_PROOF)["outcome"] == OUTCOME_UNREACHED:
                    producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_UNEXPECTED)
                else:
                    producer_trace.refuse(STAGE_MAPPING_FINALIZATION, REFUSAL_MAPPING_PROOF_FAILED)
            return None

    def _download_video_file(
        self,
        identity: MediaIdentity,
        credentials: Sequence[dict[str, object]],
        destination: Path,
        *,
        deadline: float | None = None,
        task_id: str | None = None,
        producer_trace: Any = None,
    ) -> dict | None:
        cookie_path = destination.with_name(f".cookie_{os.getpid()}_{hashlib.sha256(str(destination).encode()).hexdigest()[:12]}.txt")
        observation_descriptor = None
        observation_descriptor_identity = None
        # GC-B6B-SOURCE-READINESS-REPAIR: the ACTUAL transport-observation
        # predicate.  It is a fixed enum, it is set where the predicate is
        # really evaluated and no exception text, path, format id, sample
        # or credential ever enters it.
        observation_failure: str | None = None
        # The OBSERVATION was refused: the transport observation never
        # completed and the refusal is the observation's own, never the
        # selection's.
        observation_refused = False
        # The PRIVATE single-container profile evidence of THIS selection.
        # It is absent unless the ACTUAL selected source document is the
        # versioned v2 one and the observation proves its eligibility.
        profile: dict | None = None
        try:
            cookie_path.write_text(self._netscape_cookiefile(credentials), encoding="utf-8")
            cookie_path.chmod(0o600)
            destination.unlink(missing_ok=True)
            url = f"https://www.bilibili.com/video/{identity.media_id}?p={identity.part_index}"
            cache_maximum = self._media_cache.settings()["maximumBytes"] if self._media_cache is not None else self._sandbox.maximum_video_bytes
            maximum = min(cache_maximum, self._sandbox.maximum_video_bytes)
            from ...task_store import process_start_token
            owner_start = process_start_token(os.getpid())
            # GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the ACTUAL descriptor
            # boundary is OBSERVED.  The state is the real create/chmod
            # outcome of THIS execution and it is never inferred.
            if owner_start and (self._consumption_recorder is not None or self._audio_extraction_recorder is not None):
                try:
                    observation_descriptor = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
                except (AttributeError, OSError):
                    if observation_descriptor is not None:
                        os.close(observation_descriptor)
                    observation_descriptor = None
                    _observe_descriptor_state(producer_trace, "create_failed")
                else:
                    try:
                        os.fchmod(observation_descriptor, 0o600)
                    except OSError:
                        try:
                            os.close(observation_descriptor)
                        except OSError:
                            pass
                        observation_descriptor = None
                        _observe_descriptor_state(producer_trace, "permission_failed")
                    else:
                        _observe_descriptor_state(producer_trace, "ready")
                        try:
                            owned = os.fstat(observation_descriptor)
                            observation_descriptor_identity = (owned.st_dev, owned.st_ino)
                        except OSError:
                            pass
            elif not owner_start:
                _observe_descriptor_state(producer_trace, "owner_unavailable")
            else:
                _observe_descriptor_state(producer_trace, "recorder_unconfigured")
            with tempfile.TemporaryDirectory(prefix=".premux_", dir=destination.parent) as directory:
                wrapper_root = Path(directory)
                config = wrapper_root / "config.json"
                invocation_id = secrets.token_hex(16)
                config.write_text(json.dumps({
                    "executable": str(self._ffmpeg), "mediaRoot": str(destination.parent),
                    "factsOwnerPid": os.getpid(), "factsOwnerStart": owner_start, "factsDescriptor": observation_descriptor,
                    "invocationId": invocation_id,
                }), encoding="utf-8")
                config.chmod(0o600)
                runtime_root = Path(__file__).resolve().parents[5]
                wrapper = wrapper_root / "ffmpeg"
                wrapper.write_text(
                    f"#!{sys.executable}\nimport sys\nsys.path.insert(0, {str(runtime_root)!r})\n"
                    "from navia_runtime.modules.media_companion.acquisition.remux_observer import main\n"
                    f"raise SystemExit(main({str(config)!r}, sys.argv[1:]))\n",
                    encoding="utf-8",
                )
                wrapper.chmod(0o700)
                if (self._ffmpeg.parent / "ffprobe").is_file():
                    (wrapper_root / "ffprobe").symlink_to(self._ffmpeg.parent / "ffprobe")
                command = [
                    str(self._yt_dlp), "--ignore-config", "--no-plugin-dirs", "--no-update", "--no-playlist",
                    "--no-cache-dir", "--no-write-info-json", "--no-write-comments", "--no-write-thumbnail",
                    "--retries", "2", "--fragment-retries", "2", "--socket-timeout", "20",
                    "--max-filesize", str(maximum), "--cookies", str(cookie_path),
                    "--format", VIDEO_INGRESS_FORMAT_EXPRESSION, "--merge-output-format", "mp4",
                    "--ffmpeg-location", str(wrapper_root if observation_descriptor is not None else self._ffmpeg.parent), "--output", str(destination),
                    # The selected representations are printed by the SAME
                    # authorized download: no extra metadata request is made.
                    "--no-simulate",
                    "--no-colors", "--progress-template",
                    "postprocess:NAVIA_PP:%(progress.postprocessor)s:%(progress.status)s",
                    "--print",
                    "before_dl:NAVIA_FORMATS:%(requested_formats.:.{format_id,vcodec,acodec,width,height,protocol})j",
                    "--print", "before_dl:NAVIA_SINGLE:%(.{format_id,vcodec,acodec,width,height,protocol})j",
                    "--print", "before_dl:NAVIA_DOWNLOAD_ID:%(id)j",
                    "--print", "after_move:NAVIA_DOWNLOAD_COMPLETE:%(id)j",
                    url,
                ]
                if observation_descriptor is not None:
                    entry = (
                        f"import sys;sys.path.insert(0,{str(runtime_root)!r});"
                        "from navia_runtime.modules.media_companion.acquisition.selected_download import main;"
                        "raise SystemExit(main())"
                    )
                    command = [sys.executable, "-c", entry,
                        "--tool", str(self._yt_dlp), "--tool-sha256", self._yt_dlp_sha256,
                        "--bvid", identity.media_id, "--cid", identity.playback_unit_id,
                        "--part", identity.part_id, "--part-index", str(identity.part_index),
                        "--part-count", str(identity.part_count), "--duration-seconds", str(identity.duration_seconds),
                        "--", *command[1:]]
                # The download never outlives the authority that authorized it.
                remaining = None if deadline is None else deadline - time.time()
                if remaining is not None and remaining <= 0:
                    raise MediaAcquisitionError(
                        "V3_MEDIA_LEASE_EXPIRED",
                        "The credential authority expired during the download.",
                        status=403,
                    )
                completed = self._run(
                    command,
                    capture_text=True,
                    timeout=remaining,
                    stop_event=self._handoff_stop_event(task_id) if task_id is not None else None,
                )
                transport = None
                transform_class = None
                formats = None
                from ...source_producer_diagnostics import (
                    REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED,
                    REFUSAL_PENDING_PROOF_OBSERVATION_INVALID,
                    REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT,
                    REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH,
                    REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED,
                )
                try:
                    if observation_descriptor is not None:
                        if producer_trace is not None:
                            producer_trace.observe_entered()
                        # The ACTUAL phase is marked BEFORE the fallible
                        # boundary it names: a failure INSIDE that boundary
                        # is localized by the phase that was really entered
                        # and it is never reported as the phase that
                        # follows it.
                        _observe_phase(producer_trace, "selection")
                        formats = self._selected_format_documents(completed.stdout)
                        # The PRIVATE single-container profile evidence is
                        # read from the ACTUAL selected source document and
                        # it is VERSION SPECIFIC: a v1 document never
                        # activates the profile and a malformed version is
                        # never accepted.
                        version = self._selected_source_version(completed.stdout)
                        if version == "navia-selected-source/internal-v2":
                            # A VERSIONED document is never turned into a
                            # v1 or a profile fallback: an invalid v2 is a
                            # refusal.
                            profile = self._selected_source_profile(
                                completed.stdout, identity, formats,
                            )
                            if profile is None:
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH
                                raise ValueError("the versioned selected source is not eligible")
                        else:
                            profile = None
                            if not self._selected_source_agrees(completed.stdout, identity, formats):
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH
                                raise ValueError("the selected metadata does not belong to the current source and part")
                        _observe_phase(producer_trace, "postprocessor")
                        processing_mode = self._postprocessor_mode(completed, identity=identity)
                        if processing_mode is None:
                            observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT
                            raise ValueError("the postprocessor completion channel is unavailable")
                        from ..timeline_provenance import (
                            observe_container, serialize_mapping_observation,
                            start_observation_budget, export_observation_budget, import_completed_observation_budget,
                        )
                        from ...display_representation.contracts import strict_json_loads

                        # The transport boundary is entered BEFORE its
                        # first fallible operation: the size read, the
                        # oversize refusal and the read itself belong to
                        # the transport phase and never to the phase that
                        # follows it.
                        _observe_phase(producer_trace, "transport_read")
                        metadata = os.fstat(observation_descriptor)
                        metadata_size = metadata.st_size
                        if metadata_size:
                            if processing_mode != "affine_remux":
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED
                                raise ValueError("the observed transform disagrees with the completed postprocessor chain")
                            if metadata_size > 16 * 1024**2:
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_INVALID
                                raise ValueError("oversized observation")
                            from ...source_producer_diagnostics import default_transport_fact, transport_read_fact

                            try:
                                payload = os.pread(observation_descriptor, metadata_size, 0)
                            except Exception:
                                _observe_transport(producer_trace, {
                                    **default_transport_fact(), "readState": "read_failed",
                                })
                                raise
                            try:
                                transport = strict_json_loads(payload)
                            except Exception:
                                _observe_transport(producer_trace, transport_read_fact(payload, parsed=False))
                                raise
                            descriptor_bound = _observation_descriptor_is_bound(
                                observation_descriptor, observation_descriptor_identity, metadata,
                            )
                            fact = transport_read_fact(
                                payload, parsed=True, document=transport,
                                expected_invocation_id=invocation_id, descriptor_bound=descriptor_bound,
                            )
                            _observe_transport(producer_trace, fact)
                            if fact["payloadClass"] == "failure_envelope":
                                # Parsing succeeded; this is an intentional
                                # diagnostic refusal, never a success budget.
                                raise ValueError("the current wrapper observation was refused")
                            if set(transport) != {"schemaVersion", "inputObservation", "inputAudioObservation", "configuration", "initialBudget", "completedBudget"} or transport["schemaVersion"] != "navia-premux-observation/internal-v1":
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_INVALID
                                raise ValueError("invalid observation")
                            _observe_phase(producer_trace, "budget_import")
                            try:
                                budget = import_completed_observation_budget(transport["initialBudget"], transport["completedBudget"])
                            except Exception as error:
                                # The budget OWNER classifies its own
                                # refusal: a proved time or size exhaustion
                                # and an invalid, foreign, malformed or
                                # rolled-back observation are different
                                # facts.  An exception without a cause stays
                                # unknown.
                                observation_failure = self._observation_budget_refusal(error)
                                raise
                            try:
                                budget.encode(transport)
                            except Exception as error:
                                observation_failure = self._observation_budget_refusal(error)
                                raise
                            transform_class = "affine_remux"
                        else:
                            if processing_mode != "identity":
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED
                                raise ValueError("an unobserved transform cannot become a progressive identity")
                            if not isinstance(formats, list) or len(formats) != 1 or formats[0].get("protocol") not in {"http", "https"}:
                                observation_failure = REFUSAL_PENDING_PROOF_OBSERVATION_INVALID
                                raise ValueError("an unobserved transform cannot become a progressive identity")
                            # A progressive download had no mux or fixup. Its
                            # downloaded bytes are the actual unchanged input.
                            budget = start_observation_budget()
                            initial = export_observation_budget(budget)
                            _observe_phase(producer_trace, "video_observation")
                            video = observe_container(
                                destination, _budget=budget,
                                require_single_av=profile is not None,
                            )
                            audio = None
                            if video.audio_stream_index is not None:
                                from ..timeline_provenance import observe_audio_container, serialize_audio_observation
                                _observe_phase(producer_trace, "audio_observation")
                                audio = serialize_audio_observation(observe_audio_container(destination, _budget=budget), _budget=budget)
                            _observe_phase(producer_trace, "serialization")
                            transport = {
                                "schemaVersion": "navia-premux-observation/internal-v1",
                                "inputObservation": serialize_mapping_observation(video, _budget=budget),
                                "inputAudioObservation": audio, "configuration": {"mode": "no-remux"},
                                "initialBudget": initial, "completedBudget": export_observation_budget(budget),
                            }
                            budget.encode(transport)
                            budget.check()
                            transform_class = "identity"
                        _observe_phase(producer_trace, "complete")
                        if producer_trace is not None:
                            producer_trace.observe_completed()
                except Exception as error:
                    # The OBSERVATION is the ACTUAL predicate that failed:
                    # the selection is never blamed for a refused
                    # observation.
                    observation_refused = True
                    transport = None
                    if producer_trace is not None:
                        try:
                            producer_trace.observe_exception(
                                _observation_exception_family(error),
                                _observation_cause_class(error),
                            )
                        except Exception:  # noqa: BLE001 - a private diagnostic is never fatal
                            pass
                    if observation_failure is None:
                        # The OWNER classifier decides this refusal: a
                        # known time or size cause keeps the exhausted
                        # name, a tagged invalid cause keeps the invalid
                        # name and an untagged failure stays absent.  A
                        # preassigned source, postprocessor or transform
                        # refusal and a nested remux classification are
                        # never overwritten here.
                        observation_failure = self._observation_budget_refusal(error)
            if not destination.is_file() or destination.is_symlink() or destination.stat().st_size <= 0:
                raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Media download did not produce a video file.", status=502)
            destination.chmod(0o600)
            # The profile enters ONLY the completed direct whole-container
            # identity/no-remux observation: an affine remux or a fragmented
            # protocol never carries it.
            eligible_profile = profile if transform_class == "identity" else None
            selected = self._selected_representations(formats, eligible_profile)
            if transport is not None and selected is not None:
                lineage = {
                    "selectedRepresentations": formats,
                    "transport": transport,
                    "transformClass": transform_class,
                }
                if eligible_profile is not None:
                    # The ORIGINAL declaration and the LATER physical
                    # observations stay SEPARATE: the declaration is the
                    # eligibility evidence and the observation is the
                    # physical proof.
                    lineage["selectionProfile"] = eligible_profile["selectionProfile"]
                    lineage["selectedDeclaration"] = eligible_profile["selectedDeclaration"]
                return lineage
            # The ACTUAL predicate that failed is observed HERE, where it is
            # really evaluated: the selected representations are missing (the
            # selection document carried no real video stream) or the
            # transport observation was not established.  The refusal is the
            # one that really happened and it never changes the legacy result
            # of the caller.
            if producer_trace is not None:
                from ...source_producer_diagnostics import (
                    REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
                    REFUSAL_PENDING_PROOF_SELECTION,
                    STAGE_PENDING_PROOF,
                )

                if observation_refused:
                    # The transport observation was not established and the
                    # ACTUAL predicate that failed is recorded HERE: the
                    # pending proof's absence is never one undifferentiated
                    # code any more.
                    producer_trace.refuse(
                        STAGE_PENDING_PROOF,
                        observation_failure or REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
                    )
                elif selected is None:
                    producer_trace.refuse(STAGE_PENDING_PROOF, REFUSAL_PENDING_PROOF_SELECTION)
                else:
                    producer_trace.refuse(
                        STAGE_PENDING_PROOF,
                        observation_failure or REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
                    )
            return None
        except subprocess.TimeoutExpired as exc:
            raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Media download timed out.", status=504) from exc
        except (OSError, subprocess.CalledProcessError) as exc:
            raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Media download failed.", status=502) from exc
        finally:
            if observation_descriptor is not None:
                os.close(observation_descriptor)
            cookie_path.unlink(missing_ok=True)

    def acquire_video_section(
        self,
        task_id: str,
        identity: MediaIdentity,
        credentials: Sequence[dict[str, object]],
        *,
        start_seconds: int = 0,
        end_seconds: int = 8,
    ) -> tuple[ArtifactRef, int]:
        """Download a bounded low-resolution section for task-local visual evidence."""
        if (
            type(start_seconds) is not int
            or start_seconds < 0
            or type(end_seconds) is not int
            or end_seconds <= start_seconds
            or end_seconds - start_seconds > 8
            or identity.adapter_id != "bilibili"
            or re.fullmatch(r"BV[A-Za-z0-9]+", identity.media_id) is None
            or type(identity.part_index) is not int
            or identity.part_index < 1
        ):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Visual media section is outside the frozen budget.")
        cookie_path = self._sandbox.create_private_temp(task_id, suffix=".txt")
        output_path = self._sandbox.create_private_temp(task_id, suffix=".mp4")
        output_path.unlink()
        try:
            cookie_path.write_text(self._netscape_cookiefile(credentials), encoding="utf-8")
            cookie_path.chmod(0o600)
            url = f"https://www.bilibili.com/video/{identity.media_id}?p={identity.part_index}"
            self._run([
                str(self._yt_dlp), "--ignore-config", "--no-plugin-dirs", "--no-update", "--no-playlist",
                "--no-cache-dir", "--no-write-info-json", "--no-write-comments", "--no-write-thumbnail",
                "--retries", "1", "--fragment-retries", "1", "--socket-timeout", "20",
                "--max-filesize", str(self._sandbox.maximum_video_bytes), "--cookies", str(cookie_path),
                "--download-sections", f"*{start_seconds}-{end_seconds}", "--force-keyframes-at-cuts",
                "--format", "bv*[height<=480]+ba/b[height<=480]", "--merge-output-format", "mp4",
                "--ffmpeg-location", str(self._ffmpeg.parent), "--output", str(output_path), url,
            ], stop_event=self._handoff_stop_event(task_id))
            if not output_path.is_file() or output_path.is_symlink() or output_path.stat().st_size <= 0:
                raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Visual media download did not produce one video section.", status=502)
            output_path.chmod(0o600)
            completed = self._run([
                str(self._ffmpeg.parent / "ffprobe"), "-v", "error", "-show_entries", "format=duration",
                "-of", "default=nw=1:nk=1", str(output_path),
            ], capture_text=True, stop_event=self._handoff_stop_event(task_id))
            duration_ms = round(float(completed.stdout.strip()) * 1000)
            if duration_ms <= 0 or duration_ms > (end_seconds - start_seconds + 2) * 1000:
                raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Visual media duration exceeded the frozen section.", status=502)
            artifact = self._sandbox.publish_private_temp(task_id, "video", output_path)
            return artifact, duration_ms
        except (ValueError, subprocess.TimeoutExpired) as exc:
            raise MediaAcquisitionError("V3_MEDIA_PLATFORM_REJECTED", "Visual media acquisition failed.", status=502) from exc
        except (OSError, subprocess.CalledProcessError, TaskArtifactError) as exc:
            code = exc.code if isinstance(exc, TaskArtifactError) else "V3_MEDIA_PLATFORM_REJECTED"
            raise MediaAcquisitionError(code, "Visual media acquisition failed.", status=502) from exc
        finally:
            for path in (cookie_path, output_path):
                try:
                    self._sandbox.remove_private_temp(task_id, path)
                except (FileNotFoundError, TaskArtifactError):
                    pass

    def _run(
        self,
        command: list[str],
        *,
        capture_text: bool = False,
        timeout: float | None = None,
        stop_event: Any = None,
    ) -> subprocess.CompletedProcess:
        """Run ONE owned child process and observe its exact result.

        The child is a REAL owned process group.  The stop is checked before
        the spawn, during the work and before the successful return, the
        TOTAL deadline is never reset by a poll and every failure terminates
        or kills the EXACT owned group, drains and reaps it and closes its
        pipes.  A cleanup failure is STRONGER than the earlier failure.

        The nonzero and timeout semantics are the existing ones: a nonzero
        exit raises ``CalledProcessError`` and an exhausted budget raises
        ``TimeoutExpired``.
        """

        # R7: the download never ROUNDS UP a nearly exhausted budget.
        budget = self._timeout_seconds if timeout is None else max(0.0, min(self._timeout_seconds, timeout))
        deadline = time.monotonic() + budget
        env = {"PATH": os.environ.get("PATH", ""), "HOME": "", "XDG_CONFIG_HOME": "", "PYTHONNOUSERSITE": "1"}
        self._raise_if_stopped(command, stop_event)
        process = self._spawn_process(
            command,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=capture_text,
        )
        try:
            stdout: Any = "" if capture_text else b""
            stderr: Any = "" if capture_text else b""
            while True:
                self._raise_if_stopped(command, stop_event)
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise subprocess.TimeoutExpired(command, budget)
                try:
                    stdout, stderr = process.communicate(timeout=min(0.25, remaining))
                    break
                except subprocess.TimeoutExpired:
                    continue
            self._raise_if_stopped(command, stop_event)
            returncode = int(process.returncode or 0)
            if returncode != 0:
                raise subprocess.CalledProcessError(returncode, command, output=stdout, stderr=stderr)
            # The recorded OWNED group is evaluated even after the launcher
            # exited and was reaped: a descendant may still hold the group
            # and its pipes.  A residual owned group can never be a success.
            group = self._owned_group_of(process)
            if group is not None and self._owned_group_alive(group):
                raise MediaAcquisitionError(
                    "V3_MEDIA_PLATFORM_REJECTED",
                    "The owned media process left a residual process group.",
                    status=502,
                )
            return subprocess.CompletedProcess(command, returncode, stdout, stderr)
        except BaseException as failure:
            cleanup_failure = self._close_owned_group(process)
            if cleanup_failure is not None:
                # The cleanup failure is STRONGER than the earlier failure and
                # the earlier failure stays its cause.
                raise MediaAcquisitionError(
                    "V3_MEDIA_PLATFORM_REJECTED",
                    "The owned media process could not be cleaned up.",
                    status=502,
                ) from failure
            raise

    @staticmethod
    def _raise_if_stopped(command: list[str], stop_event: Any) -> None:
        """Refuse the work when the task was stopped."""

        if stop_event is None:
            return
        is_set = getattr(stop_event, "is_set", None)
        if not callable(is_set):
            return
        if is_set():
            raise MediaAcquisitionError(
                "V3_MEDIA_TASK_CANCELLED", "The media acquisition was stopped.", status=409
            )

    def _spawn_process(
        self,
        command: list[str],
        *,
        env: dict[str, str],
        stdin: Any,
        stdout: Any,
        stderr: Any,
        text: bool,
        bufsize: int = -1,
    ) -> subprocess.Popen:
        """The ONE thin physical-spawn seam.

        The default is the REAL ``Popen`` with an owned process group.  A test
        seam may replace this method, but it never becomes a second lifecycle
        implementation: the production ``_run`` executes unchanged.

        ``bufsize`` is the NARROW optional parameter of the seam: every
        other caller keeps the default of ``Popen`` and the EXACT
        extraction spawn keeps its own unbuffered binary mode.

        The OWNED group is captured HERE, at the successful spawn, while the
        PID identity of the child is still known.  The cleanup uses that
        recorded ownership and never an arbitrary fetched group.
        """

        process = subprocess.Popen(
            command,
            shell=False,
            stdin=stdin,
            stdout=stdout,
            stderr=stderr,
            text=text,
            env=env,
            bufsize=bufsize,
            start_new_session=True,
        )
        try:
            setattr(process, OWNED_PROCESS_GROUP_ATTRIBUTE, int(process.pid))
        except Exception:  # noqa: BLE001 - the ownership is best effort
            pass
        return process

    @staticmethod
    def _owned_group_of(process: Any) -> int | None:
        """The OWNED group of ONE child, or None.

        The group was CAPTURED at the successful spawn, while the PID
        identity of the child was still known: the child created its own
        session and its own group.  The ownership is NEVER inferred from a
        fetched group: a group that was not recorded as the OWNED one is
        never signalled.
        """

        recorded = getattr(process, OWNED_PROCESS_GROUP_ATTRIBUTE, None)
        if isinstance(recorded, int) and recorded > 0:
            return recorded
        return None

    @staticmethod
    def _owned_group_alive(group: int) -> bool:
        try:
            os.killpg(group, 0)
        except ProcessLookupError:
            return False
        except OSError:
            return True
        return True

    @classmethod
    def _close_owned_group(cls, process: Any) -> BaseException | None:
        """Terminate, drain and reap the EXACT owned group of ONE child.

        Only the child's OWN group is signalled: no process name, no process
        group prefix and no broad kill is ever used.  The cleanup does NOT
        stop because the launcher exited: a descendant may still hold the
        owned group and its pipes, so the recorded group is terminated and
        killed and the pipes are drained before the cleanup is claimed.  A
        group that is still alive after the drain is an OBSERVABLE cleanup
        failure.  The failure is returned so that the caller can make it
        stronger than the earlier failure.
        """

        failure: BaseException | None = None
        group = cls._owned_group_of(process)
        if group is not None:
            for signal_number in (signal.SIGTERM, signal.SIGKILL):
                try:
                    os.killpg(group, signal_number)
                except ProcessLookupError:
                    break
                except OSError as exc:
                    failure = failure or exc
                    break
                deadline = time.monotonic() + 5.0
                while time.monotonic() < deadline:
                    if not cls._owned_group_alive(group):
                        break
                    time.sleep(0.05)
        try:
            # The pipes of the dead child are drained and the child is
            # reaped.
            process.communicate(timeout=5.0)
        except (subprocess.TimeoutExpired, ValueError, OSError) as exc:
            failure = failure or exc
        try:
            process.wait(timeout=5.0)
        except (subprocess.TimeoutExpired, ValueError, OSError) as exc:
            failure = failure or exc
        for stream in (getattr(process, "stdin", None), getattr(process, "stdout", None), getattr(process, "stderr", None)):
            if stream is None:
                continue
            try:
                stream.close()
            except (OSError, ValueError) as exc:
                failure = failure or exc
        if group is not None and cls._owned_group_alive(group):
            # A live owned group is a residual: the cleanup is NOT complete
            # and the failure is observable.
            failure = failure or RuntimeError("the owned process group survived the cleanup")
        return failure

    @staticmethod
    def _resolve_context(access: Any) -> Any:
        """The authority CONTEXT of this step, resolved exactly ONCE.

        A RESOLVER is called here and its result is used for the whole
        step: the authority is never selected twice and never switched.

        A legacy direct LIST is preserved until the decision owner that
        owns it: the access resolution is the owner of the legacy list
        support, so the context must not discard it here.
        """

        if access is None:
            return None
        if callable(access):
            return access()
        return access

    @staticmethod
    def _authority_deadline(access: Any) -> float | None:
        """The wall-clock deadline of the SELECTED credential authority.

        A download that would outlive its authority is bounded by it: the
        credential-dependent work never continues past the expiry it was
        authorized for.
        """

        expires = getattr(access, "expires_at", None)
        if not isinstance(expires, str) or not expires:
            return None
        try:
            moment = datetime.fromisoformat(expires.replace("Z", "+00:00"))
        except ValueError:
            return None
        if moment.tzinfo is None:
            return None
        return moment.timestamp()

    @staticmethod
    def _netscape_cookiefile(credentials: Sequence[dict[str, object]]) -> str:
        rows = ["# Netscape HTTP Cookie File"]
        seen: set[str] = set()
        for item in credentials:
            name, value, domain = item.get("name"), item.get("value"), item.get("domain")
            if (
                not isinstance(name, str) or name not in BILIBILI_CREDENTIAL_ENVELOPE_POLICY.allowed_credential_names
                or name in seen or not isinstance(value, str) or not value
                or any(ord(char) < 0x21 or ord(char) == 0x7F or char in ";\t" for char in value)
                or not isinstance(domain, str) or not BILIBILI_CREDENTIAL_ENVELOPE_POLICY.domain_allowed(domain)
            ):
                raise MediaAcquisitionError("V3_MEDIA_LEASE_REQUIRED", "Credential lease is invalid.", status=403)
            seen.add(name)
            normalized_domain = domain if domain.startswith(".") else f".{domain}"
            expiration = item.get("expirationDate")
            expires = int(expiration) if isinstance(expiration, (int, float)) and not isinstance(expiration, bool) else 0
            rows.append("\t".join([normalized_domain, "TRUE", "/", "TRUE" if item.get("secure") else "FALSE", str(expires), name, value]))
        if not BILIBILI_CREDENTIAL_ENVELOPE_POLICY.required_credential_names.issubset(seen):
            raise MediaAcquisitionError("V3_MEDIA_LEASE_REQUIRED", "Credential lease is incomplete.", status=403)
        return "\n".join(rows) + "\n"
