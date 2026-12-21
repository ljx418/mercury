from __future__ import annotations

import os
import re
import time
from dataclasses import dataclass
from pathlib import Path
from threading import Event

from .model_manager import AsrModelManager
from .native_process import NativeAsrProcessHost, NativeProcessResult, NativeProcessSpec
from .provider import AsrProviderError, RawAsrTranscript, TaskAudioRef


@dataclass(frozen=True)
class FunAsrLlamaCppModelSpec:
    model_id: str
    executable_base_name: str
    model_name: str
    extra_arguments: tuple[str, ...] = ()


FUNASR_MODEL_SPECS = {
    "funasr-paraformer-q8": FunAsrLlamaCppModelSpec(
        "funasr-paraformer-q8", "llama-funasr-paraformer", "paraformer-q8.gguf"
    ),
    "funasr-sensevoice-small-q8": FunAsrLlamaCppModelSpec(
        "funasr-sensevoice-small-q8", "llama-funasr-sensevoice", "sensevoice-small-q8.gguf", ("--backend", "cpu")
    ),
}

VAD_READY_RE = re.compile(r"(?m)^\[sensevoice\] VAD ready: (0|[1-9][0-9]*) segments\s*$")
VAD_TERMINAL_RE = re.compile(r"(?m)^\[sensevoice\] (0|[1-9][0-9]*) vad segments\s*$")
CUDA_READY = re.compile(r"(?m)^cuda backend ready on CUDA[0-9]+$")


def _device_failure(error: AsrProviderError) -> str | None:
    if error.code == "V3_ASR_CUDA_UNAVAILABLE":
        return "unavailable"
    diagnostic = error.private_diagnostic or {}
    stderr = diagnostic.get("stderr")
    if error.code != "V3_ASR_PROCESS_FAILED" or not isinstance(stderr, str):
        return None
    # Match terminal vendor errors, not incidental "CUDA" in a model or audio error.
    last = stderr.rstrip().split("\n")[-1]
    if diagnostic.get("exitCode") == 127 and re.fullmatch(
        r"[^\n]+: error while loading shared libraries: libcuda\.so\.1: cannot open shared object file: No such file or directory",
        stderr.strip(),
    ):
        return "unavailable"
    if diagnostic.get("exitCode") == 1 and not CUDA_READY.search(stderr):
        if last == "CUDA backend requested, but no GPU backend is available; build with -DGGML_CUDA=ON":
            return "unavailable"
        if re.fullmatch(r"failed to initialize cuda backend on CUDA[0-9]+|cuda backend on CUDA[0-9]+ has no default buffer type", last):
            return "initialization"
    if diagnostic.get("exitCode") == 1 and last == "failed to allocate model weights buffer" and CUDA_READY.search(stderr):
        if re.search(r"(?m)^ggml_backend_cuda_buffer_type_alloc_buffer: allocating [0-9.]+ MiB on device [0-9]+: cudaMalloc failed: out of memory$", stderr):
            return "memory"
    return None


class FunAsrLlamaCppProviderAdapter:
    provider_id = "funasr_edge_local"
    vad_name = "fsmn-vad.gguf"
    vad_max_segment_ms = 15_000

    def __init__(
        self,
        install_root: Path,
        tasks_root: Path,
        *,
        model_id: str = "funasr-paraformer-q8",
        max_output_bytes: int = 4 * 1024 * 1024,
        platform_name: str | None = None,
        device_settings: AsrModelManager | None = None,
    ):
        try:
            self._model_spec = FUNASR_MODEL_SPECS[model_id]
        except KeyError as exc:
            raise AsrProviderError("V3_ASR_MODEL_NOT_REGISTERED", "ASR model is not registered for the FunASR runtime.") from exc
        self.model_id = self._model_spec.model_id
        self.model_name = self._model_spec.model_name
        target_platform = platform_name or ("windows" if os.name == "nt" else "linux")
        if target_platform not in {"linux", "windows"}:
            raise AsrProviderError("V3_ASR_PLATFORM_UNSUPPORTED", "ASR provider platform is not supported.")
        self.executable_name = self._model_spec.executable_base_name + (".exe" if target_platform == "windows" else "")
        self._devices = device_settings if model_id == "funasr-sensevoice-small-q8" else None
        self._host = NativeAsrProcessHost(
            install_root,
            tasks_root,
            cuda_root=self._devices.root / "cuda" if self._devices and target_platform == "linux" else None,
            allowed_executables=frozenset({self.executable_name}),
            max_output_bytes=max_output_bytes,
        )
        self._loaded = False
        self._closed = False

    def load(self) -> None:
        if self._closed:
            raise AsrProviderError("V3_ASR_PROVIDER_CLOSED", "ASR provider is closed.")
        self._host.validate_install_file(self.executable_name)
        self._host.validate_install_file(self.model_name)
        self._host.validate_install_file(self.vad_name)
        self._loaded = True

    def self_test(self, audio: TaskAudioRef, *, cancel_event: Event | None = None) -> RawAsrTranscript:
        return self._transcribe(audio, timeout=120.0, cancel_event=cancel_event, require_positive_vad=False)

    def transcribe(self, audio: TaskAudioRef, *, timeout: float, cancel_event: Event | None = None) -> RawAsrTranscript:
        return self._transcribe(audio, timeout=timeout, cancel_event=cancel_event, require_positive_vad=True)

    def _transcribe(
        self,
        audio: TaskAudioRef,
        *,
        timeout: float,
        cancel_event: Event | None,
        require_positive_vad: bool,
    ) -> RawAsrTranscript:
        if self._closed:
            raise AsrProviderError("V3_ASR_PROVIDER_CLOSED", "ASR provider is closed.")
        if not self._loaded:
            raise AsrProviderError("V3_ASR_PROVIDER_NOT_LOADED", "ASR provider must be loaded before transcription.")
        audio_path = self._host.validate_audio(audio)
        model_path = self._host.validate_install_file(self.model_name)
        vad_path = self._host.validate_install_file(self.vad_name)
        devices = self._devices if require_positive_vad else None
        preference = devices.device_preference if devices else "cpu"
        cuda = preference != "cpu"
        reason = None
        previous_peak = 0
        started = time.monotonic()

        def check_cancelled() -> None:
            if self._closed or (cancel_event and cancel_event.is_set()):
                raise AsrProviderError("V3_ASR_PROCESS_CANCELLED", "ASR transcription cancelled.")

        def run(use_cuda: bool, remaining: float) -> NativeProcessResult:
            check_cancelled()
            spec = NativeProcessSpec(
                executable_name=self.executable_name,
                task_id=audio.task_id,
                cuda=use_cuda,
                arguments=(
                    "-m", str(model_path),
                    "--vad", str(vad_path),
                    "--vad-maxseg", str(self.vad_max_segment_ms),
                    "-a", str(audio_path),
                    *(("--backend", "cuda") if use_cuda else self._model_spec.extra_arguments),
                    "--srt",
                ),
            )
            from ..reading_metrics import span
            with span(audio.task_id, "asr_native_cuda" if use_cuda else "asr_native_cpu"):
                return self._host.run(spec, timeout=remaining, cancel_event=cancel_event)

        try:
            result = run(cuda, timeout)
        except AsrProviderError as exc:
            check_cancelled()
            reason = _device_failure(exc) if preference == "auto" else None
            if not reason:
                raise
            peak = (exc.private_diagnostic or {}).get("peakRssBytes")
            previous_peak = peak if isinstance(peak, int) else 0
            remaining = timeout - (time.monotonic() - started)
            if remaining <= 0:
                raise AsrProviderError("V3_ASR_PROCESS_TIMEOUT", "ASR timeout exhausted.") from exc
            cuda = False
            result = run(False, remaining)
        check_cancelled()
        vad_segment_count = 0
        if self.model_id == "funasr-sensevoice-small-q8":
            ready = VAD_READY_RE.findall(result.stderr)
            terminal = VAD_TERMINAL_RE.findall(result.stderr)
            if (
                len(ready) != 1
                or len(terminal) != 1
                or ready[0] != terminal[0]
                or (require_positive_vad and int(ready[0]) <= 0)
            ):
                raise AsrProviderError(
                    "V3_ASR_VAD_RECEIPT_INVALID",
                    "Native ASR did not emit one consistent FSMN-VAD count receipt.",
                )
            vad_segment_count = int(ready[0])
            # The vendor skips very short segments and may exit zero after compute failed.
            lines = result.stderr.splitlines()
            statuses = [line for line in lines if line.startswith("[sensevoice] compute complete:")]
            if "compute failed" in lines or any(line != "[sensevoice] compute complete: status=0" for line in statuses):
                raise AsrProviderError("V3_ASR_COMPUTE_FAILED", "ASR compute failed.")
            if cuda and (
                len(CUDA_READY.findall(result.stderr)) != 1
                or not 0 < len(statuses) <= vad_segment_count
                or len(statuses) != lines.count("[sensevoice] compute starting")
            ):
                raise AsrProviderError("V3_ASR_DEVICE_RECEIPT_INVALID", "Missing CUDA computation evidence.")
            if devices:
                check_cancelled()
                devices.record_device("cuda" if cuda else "cpu", reason)
        return RawAsrTranscript(
            provider_id=self.provider_id,
            model_id=self.model_id,
            task_id=audio.task_id,
            format="srt",
            text=result.stdout,
            elapsed_seconds=time.monotonic() - started if reason else result.elapsed_seconds,
            vad_segment_count=vad_segment_count,
            peak_rss_bytes=max(previous_peak, result.peak_rss_bytes),
        )

    def close(self) -> None:
        if self._closed:
            return
        self._host.close()
        self._loaded = False
        self._closed = True
