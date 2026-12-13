"""Child side decode worker for the GC-B6AE display generation.

The worker runs inside the decode sandbox (see ``sandbox_bootstrap.py``).  It

* reads the source only through the inherited read-only descriptor, counting
  every byte that is actually read;
* decodes with the sealed PyAV build and produces the *real* decoded frame
  presentation timestamp, never the requested timestamp;
* selects, per chapter window, the real frame whose presentation time falls
  inside the half open window and which is closest to the window midpoint;
* applies the sealed pixel transform and writes one deterministic PNG per
  chapter into the staging directory;
* writes a machine readable result document.

The module is package agnostic on purpose: it is executed by path inside the
sandbox and must not use relative imports.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from contextlib import contextmanager
from fractions import Fraction

try:
    from .phase_watchdog import PhaseError, PhaseWriter
except ImportError:  # Standalone script inside the sealed /dp namespace.
    from phase_watchdog import PhaseError, PhaseWriter

RESULT_FILENAME = "result.json"
PAYLOAD_FILENAME = "payload.json"

ERROR_DECODE_FAILED = "DISPLAY_DECODE_FAILED"
ERROR_WINDOW_UNCOVERED = "DISPLAY_WINDOW_UNCOVERED"
ERROR_FRAME_TIME_AMBIGUOUS = "DISPLAY_FRAME_TIME_AMBIGUOUS"
ERROR_TIME_MAPPING_UNSUPPORTED = "DISPLAY_TIME_MAPPING_UNSUPPORTED"
ERROR_BUDGET_EXHAUSTED = "DISPLAY_BUDGET_EXHAUSTED"

#: The frozen per chapter decoded frame budget of ``chapter-display-local-v1``.
CHAPTER_DECODED_FRAMES = 4096


class WorkerError(RuntimeError):
    """Raised for a display failure that maps onto a stable error code."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(detail or code)
        self.code = code
        self.detail = detail
        # The MEASURED counters of the failed attempt travel with the error:
        # the work that was really done is never forgotten.
        self.counters: dict = {}


class _MediaProbeBudget:
    """Cumulative native-open/metadata time, checked at synchronous boundaries.

    Native calls without Python callbacks cannot be interrupted here. The
    independent parent phase watchdog enforces the published active deadline.
    """

    def __init__(self, milliseconds, reporter=None):
        self.limit_ns = min(int(milliseconds), 10000) * 1000000
        self.used_ns = 0
        self.active_ns = None
        self.reporter = reporter

    def check(self):
        elapsed = 0 if self.active_ns is None else time.monotonic_ns() - self.active_ns
        if elapsed < 0 or self.used_ns + elapsed > self.limit_ns:
            raise WorkerError(ERROR_BUDGET_EXHAUSTED, "media probe budget exceeded")

    @contextmanager
    def measure(self):
        self.check()
        self.active_ns = time.monotonic_ns()
        try:
            if self.reporter is not None:
                self.reporter.begin_probe(self.active_ns)
            self.check()
            yield
        finally:
            ended = time.monotonic_ns()
            elapsed = ended - self.active_ns
            self.active_ns = None
            self.used_ns += elapsed
            if self.reporter is not None:
                self.reporter.end_probe(ended)
            if elapsed < 0:
                raise WorkerError(ERROR_BUDGET_EXHAUSTED, "media probe clock is invalid")
            self.check()


def _check_input_dimensions(width, height, limits):
    if type(width) is not int or type(height) is not int or width <= 0 or height <= 0:
        raise WorkerError(ERROR_TIME_MAPPING_UNSUPPORTED, "input dimensions are unavailable")
    if width > min(int(limits.get("inputWidthPx", 7680)), 7680) or height > min(int(limits.get("inputHeightPx", 4320)), 4320):
        raise WorkerError(ERROR_BUDGET_EXHAUSTED, "input dimensions exceed the frozen limit")


def _check_stream_dimensions(stream, limits):
    context = stream.codec_context
    _check_input_dimensions(context.width, context.height, limits)


class CountingSource:
    """Read-only, seekable, byte counting view over the inherited descriptor."""

    def __init__(self, file_descriptor: int, byte_limit: int, *, on_boundary=None, on_progress=None):
        # The descriptor is rewound before the first read: the owner that
        # verified the lease may have read it to its end, and a decoder that
        # starts at the current offset would see an empty container.
        try:
            os.lseek(file_descriptor, 0, os.SEEK_SET)
        except OSError as error:
            raise WorkerError(
                ERROR_DECODE_FAILED, "the source descriptor cannot be rewound"
            ) from error
        self._handle = os.fdopen(file_descriptor, "rb", closefd=True)
        self._byte_limit = int(byte_limit)
        self.bytes_read = 0
        self._on_boundary = on_boundary
        self._on_progress = on_progress

    @property
    def name(self) -> str:
        # A path that only resolves to the inherited descriptor.  Container
        # level external references therefore cannot reach a media file.
        return f"/proc/self/fd/{self._handle.fileno()}"

    def read(self, size: int = -1) -> bytes:
        if self._on_boundary is not None:
            self._on_boundary()
        if self.bytes_read >= self._byte_limit:
            raise WorkerError(ERROR_BUDGET_EXHAUSTED, "source byte limit reached")
        if size is None or size < 0:
            size = self._byte_limit - self.bytes_read
        size = min(size, self._byte_limit - self.bytes_read)
        chunk = self._handle.read(size)
        self.bytes_read += len(chunk)
        if self._on_progress is not None:
            self._on_progress(self.bytes_read)
        if self._on_boundary is not None:
            self._on_boundary()
        return chunk

    def seek(self, offset: int, whence: int = os.SEEK_SET) -> int:
        if self._on_boundary is not None:
            self._on_boundary()
        result = self._handle.seek(offset, whence)
        if self._on_boundary is not None:
            self._on_boundary()
        return result

    def tell(self) -> int:
        return self._handle.tell()

    def fileno(self) -> int:
        return self._handle.fileno()

    def close(self) -> None:
        try:
            self._handle.close()
        except OSError:
            pass


def _canonical(value: Fraction) -> dict:
    if value.denominator < 0:
        value = -value
    if value == 0:
        return {"numerator": "0", "denominator": "1"}
    return {"numerator": str(value.numerator), "denominator": str(value.denominator)}


def _timeline_time(decoded_pts: int, time_base: Fraction, origin: Fraction, section_offset: Fraction) -> Fraction:
    return Fraction(decoded_pts, 1) * time_base - origin + section_offset


def _window_bounds(start_ms: int, end_ms: int):
    return Fraction(start_ms, 1000), Fraction(end_ms, 1000)


def _pixels():
    """Return the sealed pixel module.

    Inside the sandbox the module is imported BY PATH (the sandbox root is on
    the path); inside the package it is imported as a sibling.  The by-path
    import is the one that runs in production.
    """

    try:
        import pixels  # noqa: WPS433 - sandbox import by path

        return pixels
    except ImportError:  # pragma: no cover - the package context
        from . import pixels  # type: ignore[no-redef]

        return pixels


def _rotation_of(frame) -> int:
    return _pixels().normalize_rotation(getattr(frame, "rotation", 0))


def _select_frame(candidates, start: Fraction, end: Fraction):
    """Pick the frame closest to the window midpoint, earlier PTS on a tie."""

    midpoint = (start + end) / 2
    best = None
    best_key = None
    for entry in candidates:
        distance = abs(entry["timeline"] - midpoint)
        key = (distance, entry["timeline"], entry["ordinal"])
        if best_key is None or key < best_key:
            best_key = key
            best = entry
    return best


def _seek_to_pts(container, stream, target_pts: Fraction):
    # Floor in stream ticks: int() truncates negative fractions toward zero.
    seek_pts = target_pts.numerator // target_pts.denominator
    try:
        container.seek(seek_pts, backward=True, stream=stream)
    except Exception as error:
        raise WorkerError(
            ERROR_TIME_MAPPING_UNSUPPORTED, "the mapped stream cannot be sought"
        ) from error


def _seek_to_stream_start(container, stream):
    if stream.start_time is None:
        raise WorkerError(
            ERROR_TIME_MAPPING_UNSUPPORTED, "the mapped stream start is unavailable"
        )
    # start_time is already in this stream's ticks, including a negative origin.
    _seek_to_pts(container, stream, Fraction(stream.start_time))


def _decode_window(
    container,
    stream,
    request,
    origin,
    section_offset,
    time_base,
    limits,
    counters,
    decode_ordinal,
    window_started_at,
    chapter_counters=None,
    on_progress=None,
):
    """Decode one chapter window and return ``(selected, next_ordinal)``."""

    start_ms = int(request["startMs"])
    end_ms = int(request["endMs"])
    start, end = _window_bounds(start_ms, end_ms)

    selected = None
    seen_pts = {}
    ordinal = decode_ordinal
    reached_end = False
    overshoot = False
    first = True
    if chapter_counters is None:
        chapter_counters = {"decodedFrames": 0}

    for frame in container.decode(stream):
        counters["decodedFrames"] += 1
        chapter_counters["decodedFrames"] += 1
        if on_progress is not None:
            on_progress()
        _check_input_dimensions(frame.width, frame.height, limits)
        if counters["decodedFrames"] > int(limits["totalDecodedFrames"]):
            raise WorkerError(ERROR_BUDGET_EXHAUSTED, "decoded frame budget exceeded")
        # The per chapter frame budget counts EVERY decoded frame, including
        # the preroll and the discarded ones.
        if chapter_counters["decodedFrames"] > int(limits.get("chapterDecodedFrames", CHAPTER_DECODED_FRAMES)):
            raise WorkerError(
                ERROR_BUDGET_EXHAUSTED, "chapter decoded frame budget exceeded"
            )
        # The chapter deadline is checked on EVERY decoded frame: a long
        # preroll must not be able to skip it.
        if (time.monotonic() - window_started_at) * 1000.0 > float(limits["chapterDecodeMilliseconds"]):
            raise WorkerError(ERROR_BUDGET_EXHAUSTED, "chapter decode deadline exceeded")
        if frame.pts is None:
            raise WorkerError(ERROR_TIME_MAPPING_UNSUPPORTED, "frame without presentation timestamp")
        timeline = _timeline_time(int(frame.pts), time_base, origin, section_offset)
        if first:
            first = False
            if timeline > start:
                overshoot = True
                break
        if timeline < start:
            continue
        if timeline >= end:
            reached_end = True
            break
        pixels = frame.reformat(format="rgb24").to_ndarray()
        digest = hashlib.sha256(pixels.tobytes()).hexdigest()
        entry = {
            "pts": int(frame.pts),
            "timeline": timeline,
            "ordinal": ordinal,
            "pixels": pixels,
            "digest": digest,
            "rotation": _rotation_of(frame),
            "width": frame.width,
            "height": frame.height,
        }
        previous = seen_pts.get(int(frame.pts))
        if previous is not None:
            if previous["digest"] != digest:
                raise WorkerError(
                    ERROR_FRAME_TIME_AMBIGUOUS,
                    "two different frames share one presentation timestamp",
                )
            # The same presentation timestamp with the same pixels is
            # deduplicated: the minimum ordinal wins.
            continue
        # Keep one midpoint winner; duplicate detection must retain no RGB.
        seen_pts[int(frame.pts)] = {"digest": digest}
        selected = _select_frame((entry,) if selected is None else (selected, entry), start, end)
        ordinal += 1

    if overshoot:
        # The seek landed after the window start: the selection would be
        # incomplete, so the caller must decode from the stream start.
        return None, decode_ordinal
    if selected is None:
        raise WorkerError(ERROR_WINDOW_UNCOVERED, "no frame inside the chapter window")
    counters["decodeAttempts"] += 1
    return selected, ordinal


def _probe_case(payload: dict) -> dict:
    """Run one controlled negative control inside the sandbox.

    The cases exist so the capability proof can *measure* the boundary
    instead of asserting it: they try to break the sandbox and report what
    the kernel did.
    """

    case = str(payload.get("probeCase") or "")
    if case == "cpu":
        import resource

        soft, hard = resource.getrlimit(resource.RLIMIT_CPU)
        started_cpu = time.process_time_ns()
        started_wall = time.monotonic_ns()
        root = str(payload.get("outputDir") or "/work/out")
        target = os.path.join(root, "cpu-probe.json")
        temporary = target + ".tmp"
        previous_second = None
        while True:
            cpu = time.process_time_ns()
            second = cpu // 1000000000
            if second != previous_second:
                # Fixed negative control telemetry, not another time budget.
                # Atomic snapshots survive a kernel kill without fake totals.
                snapshot = {
                    "cpuSoftSeconds": soft, "cpuHardSeconds": hard,
                    "startedCpuNs": started_cpu, "startedWallNs": started_wall,
                    "cpuNs": cpu, "wallNs": time.monotonic_ns(),
                }
                with open(temporary, "x", encoding="ascii") as handle:
                    json.dump(snapshot, handle, separators=(",", ":"))
                os.replace(temporary, target)
                previous_second = second
    if case == "hold":
        seconds = float(payload.get("probeHoldSeconds") or 1.0)
        time.sleep(seconds)
        return {"probeCase": "hold", "heldSeconds": seconds}
    if case == "memory":
        limit = int(payload.get("limits", {}).get("addressSpaceBytes") or (1 << 30))
        target = limit + (128 * 1024 * 1024)
        try:
            block = bytearray(target)
            block[0] = 1
            return {"probeCase": "memory", "allocationRefused": False, "requestedBytes": target}
        except MemoryError:
            return {"probeCase": "memory", "allocationRefused": True}
        except Exception as error:  # pragma: no cover - defensive
            return {"probeCase": "memory", "allocationRefused": True, "error": type(error).__name__}
    if case == "fileSize":
        target = os.path.join(str(payload.get("outputDir") or "/work/out"), "oversized.bin")
        try:
            with open(target, "wb") as handle:
                handle.write(b"\x00" * (16 * 1024 * 1024))
            size = os.path.getsize(target)
            return {"probeCase": "fileSize", "writeRefused": False, "size": size}
        except OSError as error:
            return {"probeCase": "fileSize", "writeRefused": True, "errno": error.errno}
    if case == "descriptors":
        return {"probeCase": "descriptors"}
    return {"probeCase": case or "none"}


def _probe(payload: dict) -> dict:
    """Measure the real isolation boundaries from inside the sandbox."""

    import resource as resource_module

    result = {"pid": os.getpid()}
    import sys as _sys

    result["sysPath"] = list(_sys.path)
    result["sysPrefix"] = _sys.prefix
    result["sysExecutable"] = _sys.executable
    try:
        import socket

        socket.socket()
        result["socketCreated"] = True
    except OSError as error:
        result["socketCreated"] = False
        result["socketErrno"] = error.errno
    for label, path in (("etcReadable", "/etc/passwd"), ("mntReadable", "/mnt"), ("rootReadable", "/root")):
        try:
            with open(path, "rb") as handle:
                handle.read(1)
            result[label] = True
        except OSError:
            result[label] = False
    try:
        with open("/proc/self/limits", "r", encoding="utf-8") as handle:
            limits_text = handle.read()
        result["addressSpaceLimit"] = _limit_value(limits_text, "Max address space")
        result["fileSizeLimit"] = _limit_value(limits_text, "Max file size")
        result["openFilesLimit"] = _limit_value(limits_text, "Max open files")
    except OSError:
        result["limitsReadable"] = False
    try:
        result["pidNamespaceInitPid"] = int(open("/proc/1/stat", "r", encoding="utf-8").read().split()[0])
    except (OSError, ValueError, IndexError):
        result["pidNamespaceInitPid"] = None
    try:
        directory = os.open("/proc/self/fd", os.O_RDONLY)
        try:
            names = [int(name) for name in os.listdir(directory) if name.isdigit()]
        finally:
            os.close(directory)
        targets = {}
        for name in names:
            if name == directory:
                continue
            try:
                targets[name] = os.readlink("/proc/self/fd/" + str(name))
            except OSError:
                # The descriptor was closed while the directory was read; it is
                # a transient of the measurement itself, not an inherited one.
                continue
        result["inheritedDescriptors"] = sorted(targets)
        result["descriptorTargets"] = {str(name): targets[name] for name in sorted(targets)}
    except OSError:
        result["inheritedDescriptors"] = None
    result["case"] = _probe_case(payload)
    external_paths = list(payload.get("probeExternalPaths") or [])
    if external_paths:
        try:
            with open(external_paths[0], "rb") as handle:
                handle.read(1)
            result["externalMediaOpened"] = True
        except OSError as error:
            result["externalMediaOpened"] = False
            result["externalMediaErrno"] = error.errno
    try:
        import av

        result["decoderVersion"] = av.__version__
    except Exception as error:  # pragma: no cover - defensive
        result["decoderVersion"] = None
        result["decoderError"] = type(error).__name__
        result["decoderErrorDetail"] = str(error)[:300]
    try:
        import PIL

        result["pillowVersion"] = PIL.__version__
    except Exception:  # pragma: no cover - defensive
        result["pillowVersion"] = None
    try:
        import numpy

        result["numpyVersion"] = numpy.__version__
    except Exception:  # pragma: no cover - defensive
        result["numpyVersion"] = None
    result["cpuSecondsLimit"] = resource_module.getrlimit(resource_module.RLIMIT_CPU)[0]
    return result


def _limit_value(text: str, label: str):
    """Return the soft limit of a ``/proc/self/limits`` row.

    A row is ``Limit  Soft Limit  Hard Limit  Units``; the label itself may
    contain spaces, so the soft limit is the third field from the end.
    """

    for line in text.splitlines():
        if line.startswith(label):
            parts = line.split()
            if len(parts) >= 3:
                return parts[-3]
    return None


def run(payload: dict) -> dict:
    import av  # noqa: WPS433 - sealed decoder library

    limits = payload["limits"]
    origin = Fraction(
        int(payload["timeline"]["origin"]["numerator"]),
        int(payload["timeline"]["origin"]["denominator"]),
    )
    section_offset = Fraction(
        int(payload["timeline"]["sectionOffset"]["numerator"]),
        int(payload["timeline"]["sectionOffset"]["denominator"]),
    )
    counters = {
        "sourceBorrowAttempts": 1,
        "decodeAttempts": 0,
        "decodedFrames": 0,
        "inputBytesRead": 0,
        "pngCount": 0,
        "pngBytes": 0,
    }
    started = time.monotonic()
    source = None
    container = None
    phase = None
    try:
        output_dir = payload["outputDir"]
        os.makedirs(output_dir, exist_ok=True)
        phase = PhaseWriter(os.path.dirname(output_dir), payload.get("phaseToken"), len(payload["requests"]), counters)
        probe = _MediaProbeBudget(limits.get("probeMilliseconds", 10000), reporter=phase)

        def record_read(count):
            counters["inputBytesRead"] = count
            phase.checkpoint()

        source = CountingSource(
            int(payload["sourceFd"]), int(limits.get("inputBytesRead", 8589934592)),
            on_boundary=probe.check, on_progress=record_read,
        )
        try:
            source_size = os.fstat(source.fileno()).st_size
        except OSError as error:
            raise WorkerError(ERROR_DECODE_FAILED, "the source descriptor is unusable") from error
        if source_size > int(limits.get("sourceBytes", 2147483648)):
            raise WorkerError(ERROR_BUDGET_EXHAUSTED, "the source exceeds the source byte limit")
        with probe.measure():
            container = av.open(source, format=payload.get("containerFormat"))
            streams = list(container.streams.video)
            if not streams:
                raise WorkerError(ERROR_TIME_MAPPING_UNSUPPORTED, "no video stream")
            stream_index = int(payload["timeline"]["streamIndex"])
            if stream_index < 0 or stream_index >= len(streams):
                raise WorkerError(ERROR_TIME_MAPPING_UNSUPPORTED, "mapped video stream is absent")
            stream = streams[stream_index]
            codec_context = stream.codec_context
            _check_stream_dimensions(stream, limits)
            time_base = Fraction(stream.time_base.numerator, stream.time_base.denominator)
            pixels = _pixels()
            # Media metadata must pass before any selected pixels are converted.
            try:
                colour_profile = pixels.verify_sdr_colour(
                    colorspace=getattr(codec_context, "colorspace", None),
                    color_primaries=getattr(codec_context, "color_primaries", None),
                    color_trc=getattr(codec_context, "color_trc", None),
                    color_range=getattr(codec_context, "color_range", None),
                )
            except pixels.PixelTransformError as error:
                raise WorkerError(
                    ERROR_TIME_MAPPING_UNSUPPORTED, "the stream colour is not verified: {0}".format(error)
                ) from error
            sample_aspect_ratio = getattr(stream, "sample_aspect_ratio", None)

        requests = sorted(
            payload["requests"], key=lambda item: (int(item["startMs"]), int(item["endMs"]))
        )
        results = []
        decode_ordinal = 0
        negative_stream_start = stream.start_time is not None and stream.start_time < 0
        for request in requests:
            chapter_started_ns = time.monotonic_ns()
            window_started_at = chapter_started_ns / 1000000000
            phase.begin_chapter(chapter_started_ns)
            chapter_counters = {"decodedFrames": 0}
            selected = None
            for attempt in (0, 1):
                if negative_stream_start:
                    # Matroska can expose real negative PTS yet refuse every
                    # negative timestamp seek. Scan its actual beginning, not
                    # timestamp zero. Reopen only this same borrowed source;
                    # byte/frame/deadline budgets remain cumulative.
                    if results or attempt:
                        with probe.measure():
                            container.close()
                            source.seek(0, os.SEEK_SET)
                            container = av.open(source, format=payload.get("containerFormat"))
                            stream = list(container.streams.video)[stream_index]
                            _check_stream_dimensions(stream, limits)
                            if Fraction(stream.time_base) != time_base:
                                raise WorkerError(
                                    ERROR_TIME_MAPPING_UNSUPPORTED, "the mapped stream time base changed"
                                )
                elif attempt == 0:
                    target_pts = (Fraction(int(request["startMs"]), 1000) + origin - section_offset) / time_base
                    try:
                        _seek_to_pts(container, stream, target_pts)
                    except WorkerError:
                        _seek_to_stream_start(container, stream)
                else:
                    _seek_to_stream_start(container, stream)
                selected, decode_ordinal = _decode_window(
                    container,
                    stream,
                    request,
                    origin,
                    section_offset,
                    time_base,
                    limits,
                    counters,
                    decode_ordinal,
                    window_started_at,
                    chapter_counters,
                    on_progress=phase.checkpoint,
                )
                if selected is not None:
                    break
            if selected is None:
                raise WorkerError(ERROR_WINDOW_UNCOVERED, "no frame inside the chapter window")

            # The sealed transform is applied to the SELECTED frame: the
            # published pixels are the transformed ones, and the pixel hash
            # is over their raw RGB24 rows.
            try:
                transformed, output_width, output_height = pixels.transform_frame_rgb24(
                    selected["pixels"],
                    int(selected["width"]),
                    int(selected["height"]),
                    int(selected["rotation"]),
                    sample_aspect_ratio,
                )
            except pixels.PixelTransformError as error:
                raise WorkerError(
                    ERROR_DECODE_FAILED, "the frame cannot be transformed: {0}".format(error)
                ) from error
            png_bytes = pixels.encode_png(transformed, output_width, output_height)
            if len(png_bytes) > int(limits["pngBytes"]):
                raise WorkerError(ERROR_BUDGET_EXHAUSTED, "png exceeds the byte limit")
            filename = "frame-{0:02d}.png".format(int(request["chapterIndex"]))
            with open(os.path.join(output_dir, filename), "wb") as handle:
                handle.write(png_bytes)
            counters["pngCount"] += 1
            counters["pngBytes"] += len(png_bytes)
            results.append(
                {
                    "chapterIndex": int(request["chapterIndex"]),
                    "frameId": request.get("frameId"),
                    "decodedPts": str(selected["pts"]),
                    "decodeOrdinal": int(selected["ordinal"]),
                    "streamIndex": stream_index,
                    "timeBase": _canonical(time_base),
                    "timelineTime": _canonical(selected["timeline"]),
                    "pngFilename": filename,
                    "pngSha256": hashlib.sha256(png_bytes).hexdigest(),
                    "pixelSha256": pixels.pixel_sha256(transformed),
                    "byteLength": len(png_bytes),
                    "widthPx": int(output_width),
                    "heightPx": int(output_height),
                    "rotationDegrees": int(selected["rotation"]),
                    "colourProfile": colour_profile,
                }
            )
            phase.end_chapter(time.monotonic_ns())
        elapsed_ms = int((time.monotonic() - started) * 1000)
        counters["inputBytesRead"] = source.bytes_read if source is not None else 0
        return {
            "status": "ok",
            "frames": results,
            "counters": counters,
            "elapsedMs": elapsed_ms,
            "streamTimeBase": _canonical(time_base),
            "decoderVersion": av.__version__,
        }
    except WorkerError as error:
        # The MEASURED counters travel with the failure.
        counters["inputBytesRead"] = source.bytes_read if source is not None else 0
        error.counters = dict(counters)
        raise
    except PhaseError as error:
        failure = WorkerError(ERROR_DECODE_FAILED, str(error))
        counters["inputBytesRead"] = source.bytes_read if source is not None else 0
        failure.counters = dict(counters)
        raise failure from error
    finally:
        try:
            if phase is not None:
                phase.close_active()
        finally:
            try:
                if container is not None:
                    container.close()
            except Exception:
                pass
            finally:
                if source is not None:
                    source.close()
                if phase is not None:
                    phase.finish()


def main() -> int:
    work_dir = os.environ.get("NAVIA_DISPLAY_WORK_DIR", "/work")
    payload_path = os.path.join(work_dir, PAYLOAD_FILENAME)
    result_path = os.path.join(work_dir, RESULT_FILENAME)
    try:
        with open(payload_path, "r", encoding="utf-8") as handle:
            payload = json.load(handle)
        if payload.get("mode") == "probe":
            result = {"status": "ok", "probe": _probe(payload), "counters": {}, "frames": []}
        else:
            result = run(payload)
    except WorkerError as error:
        result = {
            "status": "error",
            "errorCode": error.code,
            "detail": error.detail,
            "counters": dict(getattr(error, "counters", {}) or {}),
        }
    except MemoryError:
        result = {"status": "error", "errorCode": ERROR_DECODE_FAILED, "detail": "memory limit"}
    except Exception as error:  # pragma: no cover - defensive
        result = {
            "status": "error",
            "errorCode": ERROR_DECODE_FAILED,
            "detail": "{0}: {1}".format(type(error).__name__, error),
        }
    try:
        with open(result_path, "w", encoding="utf-8") as handle:
            json.dump(result, handle, ensure_ascii=False, sort_keys=True)
    except OSError:
        return 3
    return 0 if result.get("status") == "ok" else 4


if __name__ == "__main__":
    sys.exit(main())
