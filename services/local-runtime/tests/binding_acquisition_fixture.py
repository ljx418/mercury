"""The owned synthetic fixture of the GC-B6B binding diagnosis (BD01..BD06).

This module is the ONLY new support file of the reviewed tests-only packet
``docs/active/project/design/gc-b6b-binding-diagnosis/`` and of its
consolidated corrective
``docs/active/project/design/gc-b6b-binding-diagnosis-corrective-review.md``.

WHAT IS REAL HERE
    The task, the store, the source authority, the media cache and its
    lease, the acquisition coordinator, the real ``YtDlpMediaDownloader``
    cache/get/finalize/consumption chain, the real pinned yt-dlp download,
    the real FFmpeg merge and the real remux observer, the real WAV
    extraction and staging, the real transcript service and its durable
    consumption, the real materializer, the real synthesis service and its
    semantic-generation publication, and the real display workspace service
    and route.

WHAT IS DOUBLED (and only this)
    * the external portal/download transport: the authored video/audio pair
      is served to the REAL pinned yt-dlp, merged by the REAL FFmpeg and
      observed by the REAL remux observer;
    * the authored subtitle HTTP content;
    * the ASR model availability delegate and its factory/load/inference
      (the substitute consumes the REAL staged WAV);
    * the final vision-caption Provider HTTP transport;
    * the final comprehension Provider HTTP transport;
    * the OCR recognition engine inside the real ``LocalOcrAdapter``.

WHAT IS NEVER DOUBLED
    No source receipt, no audio consumption receipt, no mapping receipt, no
    pending proof, no cache binding, no semantic head, no binding and no
    workspace document is ever authored here: those are produced by their
    real production owners.  No model readiness and no model accuracy is
    claimed by this fixture.

THE GUARDS ARE REAL
    Every participating interpreter installs a fail-closed socket guard and
    an OS-credential guard BEFORE any application, helper or downloader
    import.  An unknown transport input REFUSES: it never falls back to the
    real network.  The guards are PROVED by calling a representative
    forbidden boundary and observing the refusal.

THE OWNED ROOTS
    Every mutable root is created, owned and bound BEFORE the application
    is imported: the five Runtime roots, the two ASR model roots and the
    managed-tool root.  Every inherited alias that could point outside them
    is scrubbed.
"""

from __future__ import annotations

import ast
import hashlib
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import threading
import time
import types
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Mapping

RUNTIME_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = RUNTIME_ROOT.parent.parent

#: The five mutable Runtime roots.  Two of them are DATABASE FILES: only
#: their parent directory is created and the file name is supplied.
OWNED_FILE_ROOTS = (
    "NAVIA_DB_PATH",
    "NAVIA_VISION_PROVIDER_DB_PATH",
)

#: The three mutable Runtime roots that are DIRECTORIES.
OWNED_DIRECTORY_ROOTS = (
    "NAVIA_MEDIA_TASK_ROOT",
    "NAVIA_MEDIA_ASR_TASK_ROOT",
    "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT",
)

#: The two ASR model roots.
ASR_MODEL_ROOTS = (
    "NAVIA_ASR_ROOT",
    "NAVIA_BUNDLED_ASR_ROOT",
)

#: The managed-tool root.
TOOL_ROOT_VARIABLE = "NAVIA_MEDIA_TOOL_ROOT"

#: The inherited aliases that could make an owner resolve a path OUTSIDE
#: the owned roots.  They are removed before the application is imported.
SCRUBBED_ALIASES = (
    "XDG_CACHE_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "NAVIA_ASR_TASK_ROOT",
    "NAVIA_LOCAL_FILES_TOKEN",
    "NAVIA_LOCAL_FILES_EXTENSION_ID",
    "NAVIA_BILIBILI_COOKIE_FILE",
    "NAVIA_MEDIA_FFMPEG_PATH",
    "NAVIA_MEDIA_FFPROBE_PATH",
    "NAVIA_MEDIA_YT_DLP_PATH",
)

#: The INDEPENDENT expected production source of the selected module.
#: The values are the REVIEWED binding of the controller: they are never
#: refreshed from the current source and they are never measured at
#: runtime.
EXPECTED_SELECTED_MODULE_RELATIVE_PATH = (
    "navia_runtime/modules/media_companion/acquisition/selected_download.py"
)
EXPECTED_SELECTED_MODULE_SHA256 = (
    "69bb6b4062ea51dbaacd078ac472bb83a69553a4f86c39985372c0ac601e9a3f"
)

#: The QUALIFIED expected binding of the operator guard.  The guard source
#: is the ``sitecustomize.py`` of the guard root and the values are the
#: REVIEWED binding of the controller: they are never refreshed from the
#: current source and they are never measured at runtime.
EXPECTED_GUARD_RELATIVE_PATH = "sitecustomize.py"
EXPECTED_GUARD_SHA256 = (
    "25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e"
)
EXPECTED_GUARD_VERSION = "codex-operational-v2"

#: The BOUNDED names of the environment that the owned child reports.  It
#: is a fixture allowlist and never an ambient environment dump.
REPORTED_ENVIRONMENT_NAMES = (
    "HOME", "PATH", "PYTHONNOUSERSITE", "PYTHONPATH", "XDG_CONFIG_HOME",
)


#: The inherited aliases that name a PATH: every one of them must resolve
#: inside the owned roots.  The other scrubbed aliases carry values, not
#: paths, and the fixture replaces them with authored synthetic values.
SCRUBBED_PATH_ALIASES = (
    "XDG_CACHE_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "NAVIA_ASR_TASK_ROOT",
    "NAVIA_BILIBILI_COOKIE_FILE",
)

#: The authored synthetic session values.  They are ordinary isolated
#: inputs for the real authentication owner and they never leave the
#: guarded local process.
SYNTHETIC_MASTER_TOKEN = "synthetic-b6b-master-token-" + "7" * 32
SYNTHETIC_EXTENSION_ID = "b" * 32
SYNTHETIC_PROVIDER_KEY = "synthetic-local-provider-key-" + "3" * 24

#: The authored synthetic source identity of the fixture.
FIXTURE_BVID = "BV11binding"
FIXTURE_PLAYBACK_UNIT = "41828944992"
FIXTURE_PART = "p1"
FIXTURE_SOURCE_IDENTITY = (
    f"portal:bilibili:{FIXTURE_BVID}:{FIXTURE_PLAYBACK_UNIT}:{FIXTURE_PART}"
)

#: The SECOND authored synthetic source.  It is a different source with its
#: own task, its own acquisition and its own cache entry; it exists so
#: that the different-task/source path is exercised through the REAL
#: acquisition, cache and visual owners.
OTHER_BVID = "BV11binding2"
OTHER_PLAYBACK_UNIT = "41828944993"
OTHER_SOURCE_IDENTITY = (
    f"portal:bilibili:{OTHER_BVID}:{OTHER_PLAYBACK_UNIT}:{FIXTURE_PART}"
)

#: The duration of the authored synthetic media, in seconds.  The authored
#: transcript and the authored subtitle cover the SAME span so that the
#: evidence catalog of both routes has the same shape.
AUTHORED_MEDIA_SECONDS = 30

#: The authored transcript segments of the model-free ASR substitute.  They
#: are spaced over the authored media and their texts are synthetic.
AUTHORED_TRANSCRIPT_SEGMENTS = (
    ("00:00:00,000", "00:00:04,500", "本段字幕说明合成夹具视频开头的背景与目标。"),
    ("00:00:05,000", "00:00:09,500", "本段字幕说明合成夹具视频采用的结构与方法。"),
    ("00:00:10,000", "00:00:14,500", "本段字幕说明合成夹具视频中间部分的展开过程。"),
    ("00:00:15,000", "00:00:19,500", "本段字幕说明合成夹具视频给出的关键观察与限制。"),
    ("00:00:20,000", "00:00:24,500", "本段字幕说明合成夹具视频的结论与适用范围。"),
    ("00:00:25,000", "00:00:29,500", "本段字幕说明合成夹具视频结尾的总结与提醒。"),
)

#: The authored SRT of the model-free ASR substitute.
AUTHORED_TRANSCRIPT_SRT = "\n\n".join(
    f"{index}\n{start} --> {end}\n{text}"
    for index, (start, end, text) in enumerate(AUTHORED_TRANSCRIPT_SEGMENTS, start=1)
)

#: The authored subtitle body of the primary route.  It is the JSON body
#: that the REAL subtitle resolver consumes.
AUTHORED_SUBTITLE_BODY = {
    "body": [
        {"from": 0.0, "to": 4.5, "content": "本段字幕说明合成夹具视频开头的背景与目标。"},
        {"from": 5.0, "to": 9.5, "content": "本段字幕说明合成夹具视频采用的结构与方法。"},
        {"from": 10.0, "to": 14.5, "content": "本段字幕说明合成夹具视频中间部分的展开过程。"},
        {"from": 15.0, "to": 19.5, "content": "本段字幕说明合成夹具视频给出的关键观察与限制。"},
        {"from": 20.0, "to": 24.5, "content": "本段字幕说明合成夹具视频的结论与适用范围。"},
        {"from": 25.0, "to": 29.5, "content": "本段字幕说明合成夹具视频结尾的总结与提醒。"},
    ]
}

#: The authored OCR observation of the local recognition engine.
AUTHORED_OCR_TEXT = "合成夹具画面中的文字观察"

#: The error codes that may be retained in an observation.  Every other
#: value is dropped: an observation carries a code, never a message.
_CODE_PATTERN = re.compile(r"^[A-Z][A-Z0-9_]{3,63}$")


def safe_code(value: object) -> str | None:
    """Return the code when it is an allowlisted shape, else None."""

    if isinstance(value, str) and _CODE_PATTERN.fullmatch(value):
        return value
    return None


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def prepare_owned_roots(base: Path, *, prefix: str = "b6b-binding") -> dict[str, str]:
    """Create the owned roots and return the environment that binds them.

    A root that names a DATABASE FILE gets an owned parent directory and
    the file name; a root that names a directory gets the directory itself.
    """

    root = Path(base)
    root.mkdir(parents=True, exist_ok=True)
    environment: dict[str, str] = {}

    for name in OWNED_FILE_ROOTS:
        parent = root / f"{prefix}-{name.lower()}-parent"
        parent.mkdir(parents=True, exist_ok=True)
        file_name = "navia.sqlite3" if name == "NAVIA_DB_PATH" else "vision-provider.sqlite3"
        environment[name] = str(parent / file_name)

    for name in OWNED_DIRECTORY_ROOTS + ASR_MODEL_ROOTS:
        target = root / f"{prefix}-{name.lower()}"
        target.mkdir(parents=True, exist_ok=True)
        environment[name] = str(target)

    tool_root = root / f"{prefix}-media-tool-root"
    tool_root.mkdir(parents=True, exist_ok=True)
    environment[TOOL_ROOT_VARIABLE] = str(tool_root)

    # The owned HOME, cache and temporary locations: a backend that would
    # otherwise resolve outside the fixture resolves inside it.
    for name, variable in (("home", "HOME"), ("cache", "XDG_CACHE_HOME"), ("tmp", "TMPDIR")):
        target = root / f"{prefix}-{name}"
        target.mkdir(parents=True, exist_ok=True)
        environment[variable] = str(target)

    # The synthetic session values.
    environment["NAVIA_LOCAL_FILES_TOKEN"] = SYNTHETIC_MASTER_TOKEN
    environment["NAVIA_LOCAL_FILES_EXTENSION_ID"] = SYNTHETIC_EXTENSION_ID
    cookie = root / f"{prefix}-synthetic-cookie.txt"
    cookie.write_text(
        "# Netscape HTTP Cookie File\n"
        ".bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tsynthetic-local-value\n",
        encoding="utf-8",
    )
    cookie.chmod(0o600)
    environment["NAVIA_BILIBILI_COOKIE_FILE"] = str(cookie)
    return environment


def scrubbed_environment(base: dict[str, str], owned: dict[str, str]) -> dict[str, str]:
    """The child environment: the owned roots and NOTHING inherited."""

    environment = {key: value for key, value in base.items() if key not in SCRUBBED_ALIASES}
    environment.update(owned)
    return environment


def install_external_guards() -> list[str]:
    """Install the REAL fail-closed guards before any composition.

    The socket guard rejects every outbound connection attempt and the
    OS-credential guard rejects every access to a native credential store.
    Both guards REJECT: neither of them only records a name.
    """

    import socket
    import subprocess

    from navia_runtime.modules.media_companion.vision import provider_settings

    installed: list[str] = []

    def refuse_network(*args, **kwargs):
        raise AssertionError("the owned fixture may not open an external socket")

    socket.create_connection = refuse_network
    socket.getaddrinfo = refuse_network
    socket.socket.connect = refuse_network
    socket.socket.connect_ex = refuse_network
    installed.append("external-socket-guard")

    # The refusal is at the NATIVE BOUNDARY, not at the class: a store that
    # is constructed WITHOUT an injected double reaches the operating system
    # and is refused, while a store that carries an EXPLICIT test double
    # never reaches the operating system and stays usable.  A blanket
    # constructor refusal would silently break those legitimate offline
    # cases.
    native_runner = subprocess.run

    keyring_store = getattr(provider_settings, "KeyringSecretStore", None)
    if keyring_store is not None:
        # Each store captures ITS OWN initializer: a shared closure would
        # call the other store's constructor.
        keyring_original_init = keyring_store.__init__

        def guarded_keyring_init(self, keyring_module=None):
            if keyring_module is None:
                raise AssertionError("the owned fixture may not reach an OS credential store")
            return keyring_original_init(self, keyring_module)

        keyring_store.__init__ = guarded_keyring_init

    windows_store = getattr(provider_settings, "WindowsCredentialVaultSecretStore", None)
    if windows_store is not None:
        windows_original_init = windows_store.__init__

        def guarded_windows_init(self, executable=None, runner=native_runner):
            if runner is native_runner or executable is None:
                raise AssertionError("the owned fixture may not reach an OS credential store")
            return windows_original_init(self, executable, runner)

        windows_store.__init__ = guarded_windows_init
    installed.append("os-credential-store-guard")
    return installed


@contextmanager
def external_guard_scope():
    """The ONE narrow shared scope of the EXTERNAL guard.

    It captures the ACTUAL six ENTRY objects (the four socket entries and
    the two native store constructors), installs the REAL refusals, proves
    them and restores the ENTRY objects in REVERSE order in a finally, also
    when the setup or the body fails.

    The restored objects are the ACTUAL ones that were in place: the
    existing operator guard is never replaced by an assumed unprotected
    original.  The CHILD-only guards stay with their owned process
    lifetime.
    """

    import socket

    from navia_runtime.modules.media_companion.vision import provider_settings

    entries: list[tuple[object, str, object]] = []
    for container, name in (
        (socket, "create_connection"),
        (socket, "getaddrinfo"),
        (socket.socket, "connect"),
        (socket.socket, "connect_ex"),
    ):
        entries.append((container, name, getattr(container, name)))
    for name in ("KeyringSecretStore", "WindowsCredentialVaultSecretStore"):
        store = getattr(provider_settings, name, None)
        if store is not None:
            entries.append((store, "__init__", store.__init__))
    try:
        guards = install_external_guards()
        probes = probe_external_guards()
        # The REAL refusals are proved inside the scope.
        assert probes.get("networkCallRefused") is True, probes
        assert probes.get("osCredentialCallRefused") is True, probes
        yield {"guards": guards, "probes": probes, "entries": list(entries)}
    finally:
        for container, name, original in reversed(entries):
            setattr(container, name, original)


def probe_external_guards() -> dict[str, bool]:
    """Prove that representative forbidden calls are REFUSED.

    The probe calls the guarded boundary itself.  A refused call performs
    no DNS lookup, no connection and no OS-credential access.
    """

    import socket

    from navia_runtime.modules.media_companion.vision import provider_settings

    network_refused = False
    try:
        socket.create_connection(("navia-owned.invalid", 443), timeout=1)
    except AssertionError:
        network_refused = True
    except Exception:
        network_refused = False
    secret_refused = False
    try:
        provider_settings.KeyringSecretStore()
    except AssertionError:
        secret_refused = True
    except Exception:
        secret_refused = False
    return {
        "networkCallRefused": network_refused,
        "osCredentialCallRefused": secret_refused,
    }


def materialize_pinned_tool(tool_root: Path) -> dict[str, object]:
    """Materialize the ALREADY INSTALLED pinned downloader in the owned root.

    Only the pinned executable bytes that are already installed are copied,
    read only, and their hash and size are verified against the frozen
    catalog.  A fresh normal active manifest is written.  No job state is
    copied, no download is made and no upgrade is performed.
    """

    from navia_runtime.modules.media_companion.dependencies import catalog

    managed_root = REPO_ROOT / ".navia" / "managed-tools"
    source = (
        managed_root
        / "versions"
        / "yt-dlp"
        / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256
        / "yt-dlp"
    )
    if not source.is_file():
        raise RuntimeError("the pinned downloader is not installed: capability BLOCKED")
    observed = _sha256_file(source)
    if observed != catalog.YT_DLP_EXPECTED_SHA256:
        raise RuntimeError("the installed downloader does not match the frozen catalog")
    if source.stat().st_size != catalog.YT_DLP_EXPECTED_BYTES:
        raise RuntimeError("the installed downloader has an unexpected size")
    version_dir = (
        Path(tool_root)
        / "versions"
        / "yt-dlp"
        / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256
    )
    version_dir.mkdir(parents=True, exist_ok=True)
    target = version_dir / "yt-dlp"
    shutil.copyfile(source, target)
    target.chmod(0o700)
    if _sha256_file(target) != catalog.YT_DLP_EXPECTED_SHA256:
        raise RuntimeError("the materialized downloader does not match the frozen catalog")
    manifest = {
        "schemaVersion": "v3-media-dependency-active-manifest/v1",
        "dependencyId": "yt-dlp",
        "version": catalog.YT_DLP_VERSION,
        "sha256": catalog.YT_DLP_EXPECTED_SHA256,
        "byteLength": catalog.YT_DLP_EXPECTED_BYTES,
        "verifiedAt": "2026-11-08T00:00:00.000Z",
    }
    (Path(tool_root) / "active.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return {
        "dependencyId": "yt-dlp",
        "version": catalog.YT_DLP_VERSION,
        "sha256": catalog.YT_DLP_EXPECTED_SHA256,
        "byteLength": catalog.YT_DLP_EXPECTED_BYTES,
    }


def build_owned_media(
    work: Path, *, ambiguous_streams: bool = False, unsupported_video: bool = False,
) -> dict[str, str]:
    """Author the synthetic video/audio pair with the real local FFmpeg."""

    from display_fixtures import require_ffmpeg

    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    video = work / "owned-video.mp4"
    audio = work / "owned-audio.m4a"
    ffmpeg = require_ffmpeg()
    subprocess.run(
        [ffmpeg, "-nostdin", "-v", "error", "-y", "-f", "lavfi",
         "-i", f"testsrc2=size=64x48:rate=10:duration={AUTHORED_MEDIA_SECONDS}", "-an",
         "-c:v", "mpeg4" if unsupported_video else "libx264",
         "-pix_fmt", "yuv420p", "-threads", "1", str(video)],
        check=True, capture_output=True, timeout=300,
    )
    # The audio track starts AFTER the video: the proved audio to movie
    # offset is therefore a REAL NONZERO origin, not a synthetic zero.
    subprocess.run(
        [ffmpeg, "-nostdin", "-v", "error", "-y", "-f", "lavfi",
         "-i", f"sine=frequency=440:duration={AUTHORED_MEDIA_SECONDS}",
         "-vn", "-c:a", "aac", "-threads", "1", str(audio)],
        check=True, capture_output=True, timeout=300,
    )
    # The REAL single container: ONE progressive file that carries BOTH the
    # video and the audio streams, produced by the REAL local FFmpeg.
    container = work / "owned-container.mp4"
    if ambiguous_streams:
        # The AMBIGUOUS container: the SAME real media with a SECOND real
        # audio stream.  The stream count is genuinely ambiguous and the
        # strict single-container eligibility must refuse it.
        second_audio = work / "owned-audio-2.m4a"
        subprocess.run(
            [ffmpeg, "-nostdin", "-v", "error", "-y", "-f", "lavfi",
             "-i", "sine=frequency=660:duration=" + str(AUTHORED_MEDIA_SECONDS),
             "-vn", "-c:a", "aac", "-threads", "1", str(second_audio)],
            check=True, capture_output=True, timeout=300,
        )
        subprocess.run(
            [ffmpeg, "-nostdin", "-v", "error", "-y", "-i", str(video), "-i", str(audio),
             "-i", str(second_audio), "-map", "0:v:0", "-map", "1:a:0", "-map", "2:a:0",
             "-c:v", "copy", "-c:a", "aac", "-threads", "1", "-shortest", str(container)],
            check=True, capture_output=True, timeout=300,
        )
    else:
        subprocess.run(
            [ffmpeg, "-nostdin", "-v", "error", "-y", "-i", str(video), "-i", str(audio),
             "-c:v", "copy", "-c:a", "aac", "-threads", "1", "-shortest", str(container)],
            check=True, capture_output=True, timeout=300,
        )
    for path in (video, audio, container):
        if not path.is_file() or path.stat().st_size <= 0:
            raise RuntimeError("the authored synthetic media was not created")
    return {"video": str(video), "audio": str(audio), "container": str(container)}


#: The GUARDED transport bootstrap of the OFFLINE download double.
#:
#: It runs in the SAME guarded child as the CAPTURED production command
#: and it is passed to the interpreter as an EXPLICIT ``-c`` bootstrap: no
#: second ``sitecustomize`` is installed and the qualified guard keeps the
#: startup.
#:
#: The three layers stay SEPARATE and are recorded separately: the OWNER
#: command and its environment, the DELIBERATE instrumentation delta of
#: this bootstrap and the ACTUAL guarded environment and working directory
#: of the child.
#:
#: The SELECTED route executes the CAPTURED entry string UNCHANGED with
#: the captured argv.  The DIRECT route runs the ACTUAL archive through
#: ``runpy`` with the LOGICAL argv of the captured archive command: the
#: physical executable of the direct command is NOT preserved and no claim
#: of an equivalent physical launch is made.
DOWNLOAD_TRANSPORT_BOOTSTRAP = r'''
# The GUARDED transport bootstrap of the OFFLINE download double.
import atexit, hashlib, io, json, os, runpy, socket, sys
from pathlib import Path


def refuse_network(*args, **kwargs):
    raise AssertionError("the owned transport boundary may not open an external socket")


socket.create_connection = refuse_network
socket.getaddrinfo = refuse_network
socket.socket.connect = refuse_network
socket.socket.connect_ex = refuse_network

_MODE = os.environ.get("NAVIA_B6_FIXTURE_MODE", "")
_ENTRY = os.environ.get("NAVIA_B6_FIXTURE_ENTRY", "")
_ARGV = json.loads(os.environ.get("NAVIA_B6_FIXTURE_ARGV", "[]"))
_RUNTIME_ROOT = os.environ.get("NAVIA_B6_FIXTURE_RUNTIME_ROOT", "")
_ARCHIVE = os.environ.get("NAVIA_B6_FIXTURE_ARCHIVE", "")
_ARCHIVE_BYTES = int(os.environ.get("NAVIA_B6_FIXTURE_ARCHIVE_BYTES", "0") or 0)
_ARCHIVE_SHA256 = os.environ.get("NAVIA_B6_FIXTURE_ARCHIVE_SHA256", "")
_CAPTURED_EXECUTABLE = os.environ.get("NAVIA_B6_FIXTURE_CAPTURED_EXECUTABLE", "")
#: The BOUNDED names of the environment that this child reports.  It is
#: a fixture allowlist and never an ambient environment dump.
_REPORTED_ENVIRONMENT_NAMES = (
    "HOME", "PATH", "PYTHONNOUSERSITE", "PYTHONPATH", "XDG_CONFIG_HOME",
    "NAVIA_B6_FIXTURE_MODE", "NAVIA_B6_FIXTURE_ENTRY",
    "NAVIA_B6_FIXTURE_ARGV", "NAVIA_B6_FIXTURE_RUNTIME_ROOT",
    "NAVIA_B6_FIXTURE_ARCHIVE", "NAVIA_B6_FIXTURE_ARCHIVE_BYTES",
    "NAVIA_B6_FIXTURE_ARCHIVE_SHA256", "NAVIA_B6_FIXTURE_CAPTURED_EXECUTABLE",
    "NAVIA_B6_FIXTURE_INVOCATION", "NAVIA_B6_FIXTURE_PROBES",
    "NAVIA_B6_FIXTURE_FACTS",
)
_INVOCATION_PATH = os.environ.get("NAVIA_B6_FIXTURE_INVOCATION", "")
_PROBES_PATH = os.environ.get("NAVIA_B6_FIXTURE_PROBES", "")
_FACTS_PATH = os.environ.get("NAVIA_B6_FIXTURE_FACTS", "")

invocation = json.loads(Path(_INVOCATION_PATH).read_text(encoding="utf-8")) if _INVOCATION_PATH else {}
portal = invocation.get("portal") or {}
media = invocation.get("media") or {}

# The COLD absence of every yt_dlp module: it is OBSERVED before any
# preload and it is never manufactured by clearing a cache.
preload_yt_dlp_modules = sorted(
    name for name in sys.modules
    if name == "yt_dlp" or name.startswith("yt_dlp.")
)

transport = {
    "installed": False,
    "loaderInvoked": False,
    "archiveOrigin": None,
    "archiveSha256": None,
    "verification": "not_verified",
    "selectedModuleOrigin": None,
    "selectedModuleSha256": None,
    "expectedSelectedModuleOrigin": None,
    "expectedSelectedModuleSha256": None,
}


def media_bytes(name):
    return Path(media[name]).read_bytes()


#: The REAL answers of THIS child: the portal documents it really read and
#: the media representations it really served.
answered_documents = []
answered_media = []
#: The ACTUAL served media VARIANTS: the identity of the representation
#: that the owned transport really answered.  It is the authored format
#: id and never a URL, a path or a byte.
served_variants = []
#: The ACTUAL digest of the bytes that every served variant really
#: answered.  It proves that two variants are two different media and it
#: never retains a path, a URL or a content.
served_variant_digests = {}


def answer(url):
    variants = portal.get("mediaVideoVariants") or {}
    for variant in sorted(variants):
        entry = variants[variant]
        if url.startswith(entry["url"]):
            answered_media.append("video")
            served_variants.append(variant)
            payload = media_bytes(entry["media"])
            served_variant_digests[variant] = hashlib.sha256(payload).hexdigest()
            return payload, "video/mp4"
    if url.startswith(portal["mediaVideoUrl"]):
        answered_media.append("video")
        return media_bytes("video"), "video/mp4"
    if url.startswith(portal["mediaAudioUrl"]):
        answered_media.append("audio")
        return media_bytes("audio"), "audio/mp4"
    progressive = portal.get("mediaProgressiveUrl")
    if progressive and url.startswith(progressive):
        answered_media.append("container")
        return media_bytes("container"), "video/mp4"
    for key in ("identity", "nav", "playurl", "pagelist", "subtitles", "comments"):
        marker = portal["routes"].get(key)
        if marker and marker in url:
            answered_documents.append(key)
            return json.dumps(portal["documents"][key]).encode("utf-8"), "application/json"
    if portal["webpageMarker"] in url:
        return portal["webpage"].encode("utf-8"), "text/html"
    return None


def install_transport_double(common):
    """Replace ONLY the authored external transport.

    The tool entry, its hooks and its profile are never altered: only the
    network boundary of the VERIFIED archive is answered by the fixture.
    """

    def send(self, request):
        answered = answer(request.url)
        if answered is None:
            # An UNKNOWN transport input REFUSES.  It never falls back to
            # the real network.
            raise AssertionError("the owned transport boundary refuses an unknown URL")
        payload, content_type = answered
        return common.Response(
            io.BytesIO(payload),
            request.url,
            {"Content-Type": content_type, "Content-Length": str(len(payload))},
        )

    common.RequestDirector.send = send
    transport["installed"] = True


def verified_archive_facts(module):
    """The ACTUAL archive origin and digest of the loaded tool."""

    loader = getattr(module, "__loader__", None)
    origin = getattr(loader, "archive", None)
    transport["archiveOrigin"] = str(origin) if origin else None
    if origin:
        try:
            transport["archiveSha256"] = hashlib.sha256(Path(origin).read_bytes()).hexdigest()
        except OSError:
            transport["archiveSha256"] = None
    if _ARCHIVE_SHA256 and transport["archiveSha256"] not in (None, _ARCHIVE_SHA256):
        raise AssertionError("the loaded archive does not match the frozen identity")
    transport["verification"] = "archive_and_origin_verified"


def verify_owned_archive():
    """The FROZEN bytes and digest of the OWNED archive."""

    data = Path(_ARCHIVE).read_bytes()
    if _ARCHIVE_BYTES and len(data) != _ARCHIVE_BYTES:
        raise AssertionError("the owned archive does not carry the frozen size")
    digest = hashlib.sha256(data).hexdigest()
    if _ARCHIVE_SHA256 and digest != _ARCHIVE_SHA256:
        raise AssertionError("the owned archive does not carry the frozen digest")
    return digest


def _expected_selected_module():
    """The INDEPENDENT expected production source of the selected module.

    The relative path and the digest are the REVIEWED binding that the
    invocation carries: they are never measured from the current source and
    they are never refreshed.
    """

    relative = str(invocation.get("expectedSelectedModulePath") or "")
    digest = str(invocation.get("expectedSelectedModuleSha256") or "")
    if not relative or not digest:
        raise AssertionError("the invocation carries no expected selected-module binding")
    return Path(_RUNTIME_ROOT) / relative, digest


def _verify_qualified_guard():
    """The ALREADY-LOADED guard MUST be the QUALIFIED expected one.

    The expected source path, digest and version are the REVIEWED binding
    that the invocation carries.  A missing, a different or a mismatched
    guard REFUSES the route: the guard is never replaced, never reloaded
    and never trusted because it merely exists.
    """

    expected_path = str(invocation.get("expectedGuardPath") or "")
    if not expected_path:
        return
    module = sys.modules.get("sitecustomize")
    if module is None:
        raise AssertionError("the qualified guard is not loaded")
    source = getattr(module, "__file__", None)
    if not isinstance(source, str) or Path(source).resolve() != Path(expected_path).resolve():
        raise AssertionError("the loaded guard source does not match the qualified binding")
    digest = hashlib.sha256(Path(source).read_bytes()).hexdigest()
    if digest != str(invocation.get("expectedGuardSha256") or ""):
        raise AssertionError("the loaded guard source does not match the qualified digest")
    if getattr(module, "GUARD_VERSION", None) != str(invocation.get("expectedGuardVersion") or ""):
        raise AssertionError("the loaded guard does not carry the qualified version")
    finder = getattr(module, "_GuardFinder", None)
    active = False
    for entry in sys.meta_path:
        if type(entry) is finder:
            active = True
            break
    if not active:
        raise AssertionError("the qualified guard has no genuine active finder")


def _guard_facts():
    """The ALREADY-LOADED qualified guard of THIS child.

    The guard is never imported, never reloaded and never replaced: its
    version, its source path, its source digest and its genuine active
    finder are read from the module that the guard itself installed.
    """

    module = sys.modules.get("sitecustomize")
    facts = {
        "guardLoaded": module is not None,
        "guardVersion": None,
        "guardSourcePath": None,
        "guardSourceSha256": None,
        "guardFinderActive": False,
    }
    if module is None:
        return facts
    facts["guardVersion"] = getattr(module, "GUARD_VERSION", None)
    source = getattr(module, "__file__", None)
    facts["guardSourcePath"] = source
    if isinstance(source, str) and source:
        try:
            facts["guardSourceSha256"] = hashlib.sha256(
                Path(source).read_bytes()
            ).hexdigest()
        except OSError:
            facts["guardSourceSha256"] = None
    for entry in sys.meta_path:
        entry_type = type(entry)
        if getattr(entry_type, "__module__", None) != module.__name__:
            continue
        if entry_type is getattr(module, "_GuardFinder", None):
            facts["guardFinderActive"] = True
            break
    return facts


def run_selected():
    """The CAPTURED entry string executes UNCHANGED in THIS child."""

    if not _RUNTIME_ROOT or repr(_RUNTIME_ROOT) not in _ENTRY:
        raise AssertionError("the captured entry does not carry the trusted runtime root")
    sys.path.insert(0, _RUNTIME_ROOT)
    from navia_runtime.modules.media_companion.acquisition import selected_download

    # The PRE-IMPORTED production module: it is resolved through the
    # CAPTURED entry's OWN trusted runtime-root semantics and it is bound
    # with its ACTUAL origin and digest.  The module was pre-imported by
    # this bootstrap and no cold initialization is claimed.
    # The INDEPENDENT expected production source: the module file of the
    # trusted runtime root with the REVIEWED digest.  The module's OWN
    # claim about itself is never the authority.
    expected_source, expected_digest = _expected_selected_module()
    origin = getattr(selected_download, "__file__", None)
    if not origin or Path(origin).resolve() != expected_source.resolve():
        raise AssertionError("the selected module does not come from the expected production source")
    actual_digest = hashlib.sha256(expected_source.read_bytes()).hexdigest()
    if actual_digest != expected_digest:
        raise AssertionError("the selected module does not carry the expected digest")
    transport["selectedModuleOrigin"] = str(expected_source)
    transport["selectedModuleSha256"] = actual_digest
    transport["expectedSelectedModuleOrigin"] = str(expected_source)
    transport["expectedSelectedModuleSha256"] = expected_digest
    original = selected_download.load_verified_tool

    def loader(*args, **kwargs):
        # EVERY yt_dlp module must be ABSENT IMMEDIATELY before the
        # ORIGINAL loader entry: no cache is cleared and no fixture tool
        # path is inserted to manufacture the absence.
        present = sorted(
            name for name in sys.modules
            if name == "yt_dlp" or name.startswith("yt_dlp.")
        )
        if present:
            raise AssertionError("a yt_dlp module exists before the original loader entry")
        # The ORIGINAL loader runs ONCE and its failure propagates UNCHANGED.
        tool, hooks = original(*args, **kwargs)
        # The authored transport replaces the network ONLY AFTER the real
        # archive, origin and hooks verification succeeded.
        import yt_dlp.networking.common as common
        verified_archive_facts(common)
        install_transport_double(common)
        transport["loaderInvoked"] = True
        # The IDENTICAL tool and hooks are returned.
        return tool, hooks

    selected_download.load_verified_tool = loader
    sys.argv = ["-c"] + list(_ARGV)
    exec(
        compile(_ENTRY, "<captured-production-entry>", "exec"),
        {"__name__": "__main__", "__builtins__": __builtins__},
    )


def run_direct():
    """The ACTUAL archive runs as the tool entry in THIS child."""

    transport["archiveSha256"] = verify_owned_archive()
    transport["verification"] = "frozen_bytes_and_digest_verified"
    # The EXECUTED archive is the CAPTURED direct executable and not only
    # an archive that carries the frozen bytes.
    if _CAPTURED_EXECUTABLE and Path(_ARCHIVE).resolve() != Path(
        _CAPTURED_EXECUTABLE
    ).resolve():
        raise AssertionError("the executed archive is not the captured direct executable")
    # EVERY yt_dlp module must be ABSENT immediately before the preload:
    # the route REFUSES a nonempty set instead of merely reporting it.
    present = sorted(
        name for name in sys.modules
        if name == "yt_dlp" or name.startswith("yt_dlp.")
    )
    if present:
        raise AssertionError("a yt_dlp module exists before the archive preload")
    # The ONLY tool-path addition: the VERIFIED archive itself.
    sys.path.insert(0, _ARCHIVE)
    import yt_dlp
    import yt_dlp.networking.common as common

    # The ACTUAL module archive origins are validated: every loaded yt_dlp
    # module comes from the verified archive.
    for name, module in tuple(sys.modules.items()):
        if name != "yt_dlp" and not name.startswith("yt_dlp."):
            continue
        loader = getattr(module, "__loader__", None)
        origin = getattr(loader, "archive", None)
        if not origin or Path(origin).resolve() != Path(_ARCHIVE).resolve():
            raise AssertionError("a loaded yt_dlp module has a foreign code origin")
    verified_archive_facts(common)
    install_transport_double(common)
    # The LOGICAL argv of the archive entry: the captured archive path and
    # the captured tail.  The physical executable of the direct command is
    # NOT preserved and no equivalence is claimed.
    sys.argv = [_ARCHIVE] + list(_ARGV)
    runpy.run_path(_ARCHIVE, run_name="__main__")


# Definitions must exist before admission or the live-child readiness signal.
_verify_qualified_guard()
native_requests = []
native_audit_errors = 0
native_audit_overflow = 0


def observe_native_request(event, arguments):
    global native_audit_errors, native_audit_overflow
    if event != "subprocess.Popen":
        return
    try:
        executable, argv, cwd, environment = arguments
        if not isinstance(executable, str):
            raise ValueError("non-text native executable")
        if len(native_requests) >= 32:
            native_audit_overflow += 1
            return
        if not isinstance(argv, (list, tuple, str)):
            raise ValueError("unknown native argument representation")
        if not isinstance(argv, str) and not all(isinstance(item, str) for item in argv):
            raise ValueError("non-text native argument")
        effective = os.environ if environment is None else environment
        row = {
            "event": event, "executable": executable,
            "argumentRepresentation": type(argv).__name__,
            "argv": argv if isinstance(argv, str) else list(argv),
            "suppliedCwd": cwd,
            "effectiveCwd": os.getcwd() if cwd is None else os.path.abspath(cwd),
            "environmentWasExplicit": environment is not None,
            "environmentValues": {name: effective[name] for name in _REPORTED_ENVIRONMENT_NAMES
                                  if name in effective},
            "launchRequestOnly": True,
        }
        if len(json.dumps(row).encode("utf-8")) > 32768:
            native_audit_overflow += 1
            return
        native_requests.append(row)
    except Exception:
        # This passive test audit must never change the launch decision.
        native_audit_errors += 1


if invocation.get("nativeObservation") is True:
    sys.addaudithook(observe_native_request)
ready_path = invocation.get("readyPath")
if ready_path:
    Path(ready_path).write_text("ready\n", encoding="utf-8")
wait_for = invocation.get("waitFor")
if wait_for:
    import time
    deadline = time.time() + 180
    while time.time() < deadline and not Path(wait_for).exists():
        time.sleep(0.05)

probes = {"networkCallRefused": False, "unknownUrlRefused": False}
try:
    socket.create_connection(("navia-owned.invalid", 443), timeout=1)
except AssertionError:
    probes["networkCallRefused"] = True


def write_facts():
    """The ACTUAL facts of THIS child, written at its OWN exit."""

    if transport["installed"]:
        try:
            import yt_dlp.networking.common as common
            common.RequestDirector.send(None, common.Request("https://owned.invalid/unknown-transport-input"))
        except AssertionError:
            probes["unknownUrlRefused"] = True
        except Exception:
            pass
    try:
        Path(_PROBES_PATH).write_text(json.dumps(probes), encoding="utf-8")
    except OSError:
        pass
    try:
        Path(_FACTS_PATH).write_text(json.dumps({
            "answeredDocuments": answered_documents,
            "answeredMedia": answered_media,
            "servedMediaVariants": served_variants,
            "servedMediaVariantDigests": served_variant_digests,
            "preloadYtDlpModules": preload_yt_dlp_modules,
            "transportInstalled": bool(transport["installed"]),
            "loaderInvoked": bool(transport["loaderInvoked"]),
            "archiveOrigin": transport["archiveOrigin"],
            "archiveSha256": transport["archiveSha256"],
            "verification": transport["verification"],
            "selectedModuleOrigin": transport["selectedModuleOrigin"],
            "selectedModuleSha256": transport["selectedModuleSha256"],
            "expectedSelectedModuleOrigin": transport["expectedSelectedModuleOrigin"],
            "expectedSelectedModuleSha256": transport["expectedSelectedModuleSha256"],
            # The BOUNDED environment of this child: the allowlist only and
            # never an ambient environment dump.
            "environmentKeys": sorted(
                name for name in _REPORTED_ENVIRONMENT_NAMES if name in os.environ
            ),
            # The ACTUAL child instrumentation VALUES: they are read from
            # THIS child and they are never the parent's declaration.
            "environmentValues": {
                name: os.environ.get(name)
                for name in _REPORTED_ENVIRONMENT_NAMES
                if name in os.environ
            },
            "home": os.environ.get("HOME"),
            "xdgConfigHome": os.environ.get("XDG_CONFIG_HOME"),
            "pythonNoUserSite": os.environ.get("PYTHONNOUSERSITE"),
            "path": os.environ.get("PATH"),
            "pythonPath": os.environ.get("PYTHONPATH"),
            "workingDirectory": os.getcwd(),
            "logicalArgv": list(sys.argv),
            # The ALREADY-LOADED qualified guard of this child.
            "guard": _guard_facts(),
            **({"nativeObservation": {
                "pid": os.getpid(), "auditHookRegistered": True,
                "requests": native_requests, "errorCount": native_audit_errors,
                "overflowCount": native_audit_overflow,
            }} if invocation.get("nativeObservation") is True else {}),
        }), encoding="utf-8")
    except OSError:
        pass



atexit.register(write_facts)

if _MODE == "selected":
    run_selected()
elif _MODE == "direct":
    run_direct()
else:
    raise AssertionError("the owned transport bootstrap received an unknown mode")
'''
def authored_portal_documents(
    bvid: str = FIXTURE_BVID, playback_unit: str = FIXTURE_PLAYBACK_UNIT,
    single_container: bool = False,
    single_av: bool = False,
    single_av_explicit_none: bool = False,
    unsupported_video: bool = False,
    mixed_representations: bool = False,
    dishonest_video: bool = False,
) -> dict[str, object]:
    """The authored portal metadata of ONE synthetic source.

    Every value is synthetic and describes the OWNED media pair that the
    real local FFmpeg produced.  No real source metadata is used.  The
    documents describe the REQUESTED source, so a second synthetic source
    is served by its own authored metadata.
    """

    initial_state = {
        "videoData": {
            "bvid": bvid,
            "aid": int(playback_unit),
            "title": "Owned synthetic fixture",
            "desc": "Owned synthetic fixture.",
            "pubdate": 1700000000,
            "pic": "https://i0.hdslb.com/bfs/archive/owned.jpg",
            "duration": AUTHORED_MEDIA_SECONDS,
            "rights": {"is_stein_gate": 0},
            "stat": {"view": 1, "like": 1, "reply": 0},
            "pages": [{
                "page": 1, "cid": int(playback_unit), "part": "owned",
                "duration": AUTHORED_MEDIA_SECONDS,
            }],
        },
        "upData": {"name": "owned", "mid": 1},
    }
    webpage = (
        "<html><head><script>window.__INITIAL_STATE__="
        + json.dumps(initial_state, ensure_ascii=True, separators=(",", ":"))
        + ";</script></head><body>owned</body></html>"
    )
    progressive_url = f"https://media.bilibili.com/{bvid}/owned-80.mp4"
    # The ACTUAL served media VARIANTS: ONLY the DASH branch offers real
    # video representations and every other branch serves its own single
    # representation.  The map is ALWAYS defined: it is never an unbound
    # name and never a missing common field.
    media_video_variants: dict[str, dict[str, str]] = {}
    if single_av or single_av_explicit_none:
        # The SINGLE audio/video container input.  The authored API response
        # declares ONE video representation and NO audio representation:
        # the pinned extractor then leaves the AUDIO codec genuinely
        # unspecified, which is exactly the PRIVATE profile's eligibility.
        # The owned transport answers that representation with the REAL local
        # FFmpeg container that carries BOTH streams.  The container's own
        # audio is PROVED by the observer, never declared here.
        dash_video = [{
            "id": 80,
            "baseUrl": progressive_url,
            "mimeType": "video/mp4",
            "codecs": "avc1.640028",
            "width": 64, "height": 48, "frameRate": "10",
            "bandwidth": 240000, "size": 4096,
        }]
        dash_audio = []
        if single_av_explicit_none:
            # The EXPLICIT absence: the pinned extractor declares the video's
            # audio codec as the literal none and the profile must NOT
            # accept it.
            dash_audio = [{
                "id": 30280,
                "baseUrl": f"https://media.bilibili.com/{bvid}/audio-30280.m4s",
                "mimeType": "audio/mp4",
                "codecs": "none",
                "bandwidth": 128000, "size": 2048,
            }]
        playurl = {
            "code": 0,
            "data": {
                "timelength": AUTHORED_MEDIA_SECONDS * 1000,
                "duration": AUTHORED_MEDIA_SECONDS,
                "quality": 80,
                "accept_quality": [80],
                "support_formats": [{
                    "quality": 80, "new_description": "owned 480P",
                }],
                "dash": {"video": dash_video, "audio": dash_audio},
            },
        }
    elif single_container:
        # The SINGLE-CONTAINER network input.  The authored transport inputs
        # are CORRECT: the quality lives in play_info.quality and the durl
        # length is in MILLISECONDS, exactly as the pinned extractor reads
        # them.
        playurl = {
            "code": 0,
            "data": {
                "timelength": AUTHORED_MEDIA_SECONDS * 1000,
                "duration": AUTHORED_MEDIA_SECONDS,
                "quality": 80,
                "accept_quality": [80],
                "support_formats": [{
                    "quality": 80, "new_description": "owned 480P",
                }],
                "durl": [{
                    "order": 1,
                    "url": progressive_url,
                    "size": 4096,
                    "length": AUTHORED_MEDIA_SECONDS * 1000,
                }],
            },
        }
    else:
        video_formats = [{
            "id": 80,
            "baseUrl": f"https://media.bilibili.com/{bvid}/video-80.m4s?owned=1",
            "mimeType": "video/mp4",
            "codecs": "avc1.640028",
            "width": 64, "height": 48, "frameRate": "10",
            "bandwidth": 240000, "size": 4096,
        }]
        media_video_variants = {
            "80": {"url": f"https://media.bilibili.com/{bvid}/video-80.m4s", "media": "video"},
        }
        if mixed_representations:
            # The MIXED representations: a PREFERRED but UNSUPPORTED
            # declaration and a supported one.  The ingress must refuse
            # the preferred representation and the supported one is the
            # representation that the owned transport really serves.
            video_formats = [
                {
                    "id": 80,
                    "baseUrl": f"https://media.bilibili.com/{bvid}/video-80.m4s?owned=1",
                    "mimeType": "video/mp4",
                    "codecs": "av01.0.08M.10",
                    "width": 64, "height": 48, "frameRate": "10",
                    "bandwidth": 400000, "size": 4096,
                },
                {
                    "id": 32,
                    "baseUrl": f"https://media.bilibili.com/{bvid}/video-32.m4s?owned=1",
                    "mimeType": "video/mp4",
                    "codecs": "avc1.640028",
                    "width": 64, "height": 48, "frameRate": "10",
                    "bandwidth": 120000, "size": 2048,
                },
            ]
            # The PREFERRED unsupported variant carries the REAL unsupported
            # MPEG-4 bytes and the supported variant carries the REAL
            # supported H.264 bytes: the two representations are two
            # genuinely different media.
            media_video_variants = {
                "80": {"url": f"https://media.bilibili.com/{bvid}/video-80.m4s",
                       "media": "unsupportedVideo"},
                "32": {"url": f"https://media.bilibili.com/{bvid}/video-32.m4s",
                       "media": "video"},
            }
        elif unsupported_video:
            # The UNSUPPORTED declaration: the ingress must refuse it
            # before any media is fetched.
            video_formats[0]["codecs"] = "mp4v.20.9"
        elif dishonest_video:
            # The DISHONEST declaration: the metadata declares a
            # SUPPORTED codec and the real bytes are the unsupported
            # ones.  The ingress admits the declaration and the
            # PHYSICAL owner still refuses the bytes.
            video_formats[0]["codecs"] = "avc1.640028"
        playurl = {
            "code": 0,
            "data": {
                "timelength": AUTHORED_MEDIA_SECONDS * 1000,
                "duration": AUTHORED_MEDIA_SECONDS,
                "accept_quality": [80],
                "support_formats": [{
                    "quality": 80, "new_description": "owned 480P",
                }],
                "dash": {
                    "video": video_formats,
                    "audio": [{
                        "id": 30280,
                        "baseUrl": f"https://media.bilibili.com/{bvid}/audio-30280.m4s?owned=1",
                        "mimeType": "audio/mp4",
                        "codecs": "mp4a.40.2",
                        "bandwidth": 128000, "size": 2048,
                    }],
                },
            },
        }
    return {
        "webpage": webpage,
        "webpageMarker": "www.bilibili.com/video/",
        "mediaVideoUrl": f"https://media.bilibili.com/{bvid}/video-80.m4s",
        "mediaVideoVariants": media_video_variants,
        "mediaAudioUrl": f"https://media.bilibili.com/{bvid}/audio-30280.m4s",
        "mediaProgressiveUrl": progressive_url,
        "routes": {
            "identity": "/x/web-interface/view",
            "nav": "/x/web-interface/nav",
            "playurl": "/x/player/wbi/playurl",
            "pagelist": "/x/player/pagelist",
            "subtitles": "/x/player/wbi/v2",
            "comments": "/x/v2/reply",
        },
        "documents": {
            "identity": {
                "code": 0,
                "data": {
                    "bvid": bvid,
                    "aid": int(playback_unit),
                    "title": "Owned synthetic fixture",
                    "duration": AUTHORED_MEDIA_SECONDS,
                    "pages": [{
                        "page": 1, "cid": int(playback_unit), "part": "owned",
                        "duration": AUTHORED_MEDIA_SECONDS,
                    }],
                },
            },
            "nav": {
                "code": 0,
                "data": {
                    "wbi_img": {
                        "img_url": "https://i0.hdslb.com/bfs/wbi/0123456789abcdef0123456789abcdef.png",
                        "sub_url": "https://i0.hdslb.com/bfs/wbi/fedcba9876543210fedcba9876543210.png",
                    },
                },
            },
            "playurl": playurl,
            "pagelist": {
                "code": 0,
                "data": [{
                    "page": 1, "cid": int(playback_unit), "part": "owned",
                    "duration": AUTHORED_MEDIA_SECONDS,
                }],
            },
            "subtitles": {"code": 0, "data": {"subtitle": {"subtitles": []}}},
            "comments": {"code": 0, "data": {"replies": [], "page": {"count": 0, "num": 1}}},
        },
    }


#: The PRIVATE attempt-local custody of the OWNED resources.  These records
#: are a PRIVATE test contract: they never enter a public schema and they
#: carry no credential, no raw argv, no path and no content.
CUSTODY_SCHEMA_VERSION = "navia-s5-owner-custody/v1"
CUSTODY_SCOPE_VARIABLE = "NAVIA_TEST_S5_CUSTODY_ROOT"
CUSTODY_OWNED_ROOT_VARIABLE = "NAVIA_TEST_S5_OWNED_ROOT"
CUSTODY_ATTEMPT_VARIABLE = "NAVIA_TEST_S5_ATTEMPT_ID"
CUSTODY_RUN_VARIABLE = "NAVIA_TEST_S5_RUN_ID"
CUSTODY_BINDING_VARIABLE = "NAVIA_TEST_S5_INPUT_BINDING_SHA256"
CUSTODY_FILE_NAME = "owner-custody.jsonl"
CUSTODY_STOP_FILE_NAME = "owner-stop.json"
CUSTODY_STOP_ACK_FILE_NAME = "owner-stop-ack.json"
CUSTODY_RESULT_FILE_NAME = "owner-result.json"
CUSTODY_FINAL_FILE_NAME = "owner-final.json"
CUSTODY_STOP_SCHEMA_VERSION = "navia-s5-stop/v1"
CUSTODY_STOP_ACK_SCHEMA_VERSION = "navia-s5-stop-ack/v1"
CUSTODY_FINAL_SCHEMA_VERSION = "navia-s5-final-qualification/v1"

#: The FIXED vocabulary of the custody records.  A value outside it is
#: never written.
CUSTODY_EVENTS = ("scope_opened", "spawned", "terminal", "scope_closed")
CUSTODY_OWNERS = ("scope", "fixture_transport", "downloader_tool")
CUSTODY_CLEANUP_STATES = ("pending", "closed", "failed", "unknown")
CUSTODY_REASONS = (
    "none", "identity_unreadable", "custody_missing", "custody_invalid",
    "cleanup_failed", "forced_before_closeout",
)

#: The ATTEMPT custody of THIS process.  It is opened once by the route and
#: it is closed by the route: a second attempt never reuses it.
_ACTIVE_CUSTODY: "_AttemptCustody | None" = None


class _AttemptCustody:
    """The attempt-local PRIVATE custody of the OWNED resources.

    ONE owner appends and fsyncs the records: the sequence is allocated
    BEFORE the attempted append, a failed append LATCHES the custody as
    failed and it is never repaired into a success.  A missing, a partial
    or an unclosed scope is never an empty closed custody.
    """

    def __init__(self, scope: Path, attempt_id: str, run_id: str, binding_sha256: str) -> None:
        self.scope = scope
        self.attempt_id = attempt_id
        self.run_id = run_id
        self.binding_sha256 = binding_sha256
        self.sequence = 0
        self.failure: str | None = None
        self.births: dict[int, dict[str, object]] = {}
        self.terminals: dict[int, dict[str, object]] = {}
        self.birth_owners: dict[int, str] = {}
        # The births that the production ``_run`` owns and the births that
        # another production owner (the extraction) owns.
        self.birth_driven: dict[int, bool] = {}
        # The ACTUAL cleanup result of every birth: None is a cleanup that
        # succeeded and an exception is a cleanup that failed.
        self.cleanup_results: dict[int, object] = {}
        self.scope_closed = False
        self.path = scope / CUSTODY_FILE_NAME

    def _append(
        self, event: str, owner: str, identity: dict[str, object] | None,
        *, original_exit_code: int | None = None, cleanup_state: str = "pending",
        reason: str = "none",
    ) -> bool:
        if self.failure is not None:
            # A LATCHED failure is never repaired.
            return False
        if event not in CUSTODY_EVENTS or owner not in CUSTODY_OWNERS:
            self.failure = "custody_invalid"
            return False
        if cleanup_state not in CUSTODY_CLEANUP_STATES or reason not in CUSTODY_REASONS:
            self.failure = "custody_invalid"
            return False
        if original_exit_code is not None and type(original_exit_code) is not int:
            self.failure = "custody_invalid"
            return False
        sequence = self.sequence
        self.sequence += 1
        record = {
            "schemaVersion": CUSTODY_SCHEMA_VERSION,
            "attemptId": self.attempt_id,
            "runId": self.run_id,
            "inputBindingSha256": self.binding_sha256,
            "sequence": sequence,
            "event": event,
            "owner": owner,
            "identity": identity,
            "originalExitCode": original_exit_code,
            "cleanupState": cleanup_state,
            "reason": reason,
        }
        try:
            line = json.dumps(record, ensure_ascii=True, separators=(",", ":"), sort_keys=True) + "\n"
            # The FIRST record CREATES the journal exclusively: a reused
            # scope never appends to an existing journal.
            mode = "x" if sequence == 0 else "a"
            with self.path.open(mode, encoding="utf-8") as handle:
                handle.write(line)
                handle.flush()
                os.fsync(handle.fileno())
        except FileExistsError:
            # A REUSED journal is never a fresh scope.
            self.failure = "custody_invalid"
            return False
        except OSError:
            self.failure = "custody_append_failed"
            return False
        return True

    def open_scope(self) -> bool:
        return self._append("scope_opened", "scope", None)

    def spawned(self, identity: dict[str, object], owner: str = "fixture_transport") -> bool:
        pid = identity.get("pid")
        if type(pid) is not int or pid <= 0:
            self.failure = "custody_invalid"
            return False
        if pid in self.births:
            # A DUPLICATE birth is never a second record.
            self.failure = "custody_invalid"
            return False
        self.births[pid] = dict(identity)
        self.birth_owners[pid] = owner
        return self._append("spawned", owner, dict(identity))

    def terminal(self, pid: int, exit_code: int | None, cleanup_state: str, reason: str) -> bool:
        identity = self.births.get(pid)
        if identity is None:
            # A terminal without its birth is never a valid closeout.
            self.failure = "custody_missing"
            return False
        if pid in self.terminals:
            # NO duplicate and NO conflicting terminal.
            self.failure = "custody_invalid"
            return False
        self.terminals[pid] = {
            "cleanupState": cleanup_state, "reason": reason,
            "originalExitCode": exit_code,
        }
        # The terminal carries the OWNER of its birth: it is never the
        # hardcoded transport owner.
        owner = self.birth_owners.get(pid, "fixture_transport")
        return self._append(
            "terminal", owner, dict(identity),
            original_exit_code=exit_code, cleanup_state=cleanup_state, reason=reason,
        )

    def close_scope(self, cleanup_state: str, reason: str) -> bool:
        if self.scope_closed:
            return False
        self.scope_closed = True
        return self._append("scope_closed", "scope", None, cleanup_state=cleanup_state, reason=reason)

    def reconcile(self) -> dict[str, object]:
        """The structural reconciliation of THIS custody."""

        return {
            "recordCount": self.sequence,
            "birthCount": len(self.births),
            "terminalCount": len(self.terminals),
            "unclosedBirths": len([pid for pid in self.births if pid not in self.terminals]),
            "qualifiedTerminals": len(self.qualified_terminals()),
            "scopeClosed": self.scope_closed,
            "failure": self.failure,
        }

    def qualified_terminals(self) -> list[int]:
        """The births whose terminal QUALIFIES a closed resource.

        A terminal qualifies ONLY with a KNOWN canonical start token, a
        REAL integer exit, the closed cleanup state, the none reason and
        the identity of its captured birth.  An unknown or a null
        identity is retained as unknown: it never closes a success.
        """

        qualified: list[int] = []
        for pid, record in self.terminals.items():
            birth = self.births.get(pid) or {}
            if record.get("cleanupState") != "closed" or record.get("reason") != "none":
                continue
            exit_code = record.get("originalExitCode")
            if type(exit_code) is not int:
                continue
            token = birth.get("startToken")
            if type(token) is not str or re.fullmatch(r"[0-9]+", token) is None:
                continue
            if birth.get("pgid") is None or birth.get("pid") is None:
                continue
            qualified.append(pid)
        return sorted(qualified)


def _verified_custody_scope(raw: str) -> Path | None:
    """The VERIFIED attempt scope, or None.

    The scope is used ONLY when it is a real directory that is not a link
    and when every existing ancestor is a real directory that is not a
    link.  A scope that cannot be verified is never used.
    """

    try:
        scope = Path(raw)
    except (TypeError, ValueError):
        return None
    if not scope.is_absolute():
        return None
    cursor = str(scope)
    while True:
        if os.path.islink(cursor) or not os.path.isdir(cursor):
            return None
        parent = os.path.dirname(cursor)
        if parent == cursor:
            break
        cursor = parent
    return scope


def _open_attempt_custody() -> "_AttemptCustody | None":
    """Open the attempt custody of THIS process, when a scope is bound."""

    global _ACTIVE_CUSTODY
    raw_scope = os.environ.get(CUSTODY_SCOPE_VARIABLE)
    if not raw_scope:
        return None
    raw_owned_root = os.environ.get(CUSTODY_OWNED_ROOT_VARIABLE)
    if not raw_owned_root:
        return None
    attempt_id = os.environ.get(CUSTODY_ATTEMPT_VARIABLE) or ""
    run_id = os.environ.get(CUSTODY_RUN_VARIABLE) or ""
    binding_sha256 = os.environ.get(CUSTODY_BINDING_VARIABLE) or ""
    scope = _verified_custody_scope(raw_scope)
    if scope is None:
        return None
    owned_root = _verified_custody_scope(raw_owned_root)
    if owned_root is None:
        return None
    # The scope is INSIDE the bound operator root: an absolute and real
    # path outside the bound root is never admitted merely because it
    # exists.
    if not str(scope).startswith(str(owned_root) + os.sep):
        return None
    if re.fullmatch(r"[A-Za-z0-9_.:-]{1,96}", attempt_id) is None:
        return None
    if re.fullmatch(r"[A-Za-z0-9_.:-]{1,96}", run_id) is None:
        return None
    if re.fullmatch(r"[0-9a-f]{64}", binding_sha256) is None:
        return None
    custody = _AttemptCustody(scope, attempt_id, run_id, binding_sha256)
    custody.open_scope()
    _ACTIVE_CUSTODY = custody
    return custody


def _close_attempt_custody(
    custody: "_AttemptCustody | None", *, cleanup_ok: bool = True,
) -> dict[str, object]:
    """Close the attempt custody and reconcile it.

    The scope is closed ONLY when every actual birth has exactly one real
    terminal closeout and no custody failure is latched.  Otherwise the
    scope records the failure: a missing state is never defaulted to
    closed.
    """

    global _ACTIVE_CUSTODY
    if custody is None:
        return {"bound": False}
    unclosed = [pid for pid in custody.births if pid not in custody.terminals]
    unqualified = [
        pid for pid in custody.terminals if pid not in set(custody.qualified_terminals())
    ]
    stop_state = _ACTIVE_STOP
    thread_joined = stop_state is None or bool(stop_state.get("threadJoined"))
    if custody.failure is not None:
        state = "failed"
        # A latched append failure is a MISSING closeout and an invalid
        # state: it is never repaired into a success.
        reason = "custody_invalid" if custody.failure == "custody_invalid" else "custody_missing"
    elif unclosed:
        # A birth without its terminal closeout: the scope was closed
        # BEFORE the detached owner closed out.
        state = "failed"
        reason = "forced_before_closeout"
    elif unqualified:
        # A FAILED or UNKNOWN terminal never closes a success: it is
        # retained as it is and the scope is failed.
        state = "failed"
        reason = "cleanup_failed"
    elif not cleanup_ok:
        # The EXACT owned work cleanup was not proved: the scope is not
        # closed.
        state = "failed"
        reason = "cleanup_failed"
    elif not thread_joined:
        # The CONTROLLED stop thread did not terminate: the scope is not
        # closed.
        state = "failed"
        reason = "forced_before_closeout"
    else:
        state = "closed"
        reason = "none"
    custody.close_scope(state, reason)
    if custody.failure is not None:
        # The FINAL scope record could not be written: the scope is NOT
        # closed even when its bytes remain readable.
        state = "failed"
        reason = "custody_missing"
    facts = custody.reconcile()
    facts["bound"] = True
    facts["cleanupState"] = state
    facts["reason"] = reason
    _ACTIVE_CUSTODY = None
    return facts


def _kernel_start_token(pid: int) -> str | None:
    """The KERNEL's own start time of ONE pid, or None.

    A null token is UNKNOWN evidence: it never authorizes a signal and it
    never closes a verdict.
    """

    try:
        text = Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
    except OSError:
        return None
    try:
        token = text[text.rindex(")") + 2:].split()[19]
    except (ValueError, IndexError):
        return None
    return token if re.fullmatch(r"[0-9]+", token) else None


def _owned_group_of(process: Any) -> int | None:
    """The OWNED group that the ORIGINAL spawn recorded, or None.

    The DETACHED group is the OWNED group of the production owner: the
    child created its own session and its own group at the spawn, so the
    group is never fetched later from an arbitrary pid.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders import (
        yt_dlp as downloader_module,
    )

    recorded = getattr(process, downloader_module.OWNED_PROCESS_GROUP_ATTRIBUTE, None)
    if isinstance(recorded, int) and recorded > 0:
        return recorded
    return None


def _conservative_owned_group_alive(group: int) -> bool:
    """The PRODUCTION conservative owned-group check.

    An unreadable group is an ALIVE group: it is never an absence and it
    never closes a verdict.  It has its OWN name: the legacy fixture
    helper of the same purpose takes a LIST of pids and treats an
    unreadable group as an absence, so it is never used as a closure
    proof here.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders import (
        yt_dlp as downloader_module,
    )

    return bool(downloader_module.YtDlpMediaDownloader._owned_group_alive(group))


def _run_active(owner: Any) -> bool:
    """Whether the CURRENT spawn happened inside a production ``_run``."""

    return bool(getattr(owner, "_navia_owner_run_active", False))


def _record_downloader_tool_spawn(process: Any, command: object, bufsize: int) -> None:
    """Record the EXACT delegation facts of ONE known downloader-tool spawn.

    The facts are the ACTUAL returned child and the EXACT forwarded
    arguments: fixed enums, a boolean and a number.  No command, no path,
    no environment and no content is retained.
    """

    def stream(value: Any) -> str:
        # A NULL stream of a spawned child is the DEVNULL of the spawn and
        # a real stream is its PIPE.
        return "devnull" if value is None else "pipe"

    arguments = [str(part) for part in command]
    tool = "ffprobe" if arguments and Path(arguments[0]).name == "ffprobe" else "ffmpeg"
    _record(
        "downloader_tool_spawn",
        outcome="delegated",
        tool=tool,
        stdin=stream(getattr(process, "stdin", None)),
        stdout=stream(getattr(process, "stdout", None)),
        stderr=stream(getattr(process, "stderr", None)),
        text=bool(getattr(process, "universal_newlines", False)),
        bufsize=int(bufsize),
    )


def _custody_spawn(
    process: subprocess.Popen, *, owner: str = "fixture_transport",
    run_driven: bool = False,
) -> None:
    """Record the ACTUAL successful spawn of ONE owned resource.

    The DETACHED group is the OWNED group that the ORIGINAL spawn
    recorded and the start token is the KERNEL's own: neither is ever
    fetched later from an arbitrary pid.
    """

    custody = _ACTIVE_CUSTODY
    if custody is None:
        return
    try:
        pid = int(process.pid)
    except (AttributeError, TypeError, ValueError):
        return
    group = _owned_group_of(process)
    custody.spawned({
        "pid": pid,
        "startToken": _kernel_start_token(pid),
        "pgid": int(group) if group is not None else pid,
    }, owner=owner)
    custody.birth_driven[pid] = bool(run_driven)


def _custody_terminal(handle: Any) -> None:
    """Record the terminal fact of ONE owned resource.

    The fact is emitted AFTER the production ``_run``'s REAL cleanup and
    the CONSERVATIVE owned-group check of the production owner decides
    whether the cleanup is closed.  The exit code is the REAL one and it
    is never inferred.  The EXACT terminal is emitted ONCE per birth.
    """

    custody = _ACTIVE_CUSTODY
    if custody is None:
        return
    try:
        pid = int(handle.pid)
    except (AttributeError, TypeError, ValueError):
        return
    identity = custody.births.get(pid)
    if identity is None:
        return
    if pid in custody.terminals:
        # The EXACT terminal happens ONCE per birth: a second observation
        # never rewrites the first one.
        return
    group = identity.get("pgid")
    alive = True
    if type(group) is int and group > 0:
        # The PRODUCTION conservative owner: an unreadable group is an
        # ALIVE group and it is never an absence.
        alive = _conservative_owned_group_alive(group)
    cleanup_failure = custody.cleanup_results.get(pid)
    exit_code = handle.poll()
    if exit_code is not None:
        exit_code = int(exit_code)
    if alive or cleanup_failure is not None:
        # The cleanup FAILED: the resource is not closed and the reason
        # keeps its real name.
        custody.terminal(pid, exit_code, "failed", "cleanup_failed")
        return
    custody.terminal(
        pid, exit_code, "closed", "none",
    )


def _custody_cleanup_observed(process: Any, failure: object) -> None:
    """Record the ACTUAL cleanup result of ONE owned resource.

    The result of the production ``_close_owned_group`` is retained: a
    cleanup that failed never closes the resource and it never rewrites
    the original product return or exception.  A birth that another
    production owner drives is closed HERE, because its cleanup is the
    LAST fact of its life.
    """

    custody = _ACTIVE_CUSTODY
    if custody is None:
        return
    try:
        pid = int(process.pid)
    except (AttributeError, TypeError, ValueError):
        return
    custody.cleanup_results[pid] = failure
    if custody.birth_driven.get(pid):
        # The production ``_run`` owns this birth: its own terminal
        # observation follows the real run result.
        return
    _custody_terminal(process)


#: The CONTROLLED stop state of THIS attempt.  It is the bounded
#: controlled stop of the ACTUAL task and it is never a substitute Event.
_ACTIVE_STOP: dict[str, object] | None = None



def _open_stop_state() -> dict[str, object]:
    """Open the controlled stop state of THIS attempt."""

    global _ACTIVE_STOP
    state: dict[str, object] = {
        "requested": False,
        "stopApplied": False,
        "phase": "before_task",
        "stopPhase": None,
        "eventSet": None,
        "stopReason": None,
        "cancelOutcome": None,
        "callbackRegisteredBeforeExecution": False,
        "threadJoined": False,
        "taskBinding": None,
        "closed": False,
        # The ONE real stop operation is serialized between the control
        # thread and the post-execution branch.
        "lock": threading.Lock(),
    }
    _ACTIVE_STOP = state
    return state


def _stop_request(custody: "_AttemptCustody | None") -> dict[str, object] | None:
    """The Node's stop request of THIS scope, when it is a matching one.

    The request is accepted ONLY when it carries the EXACT keys, the
    EXACT schema and the EXACT attempt, run and input binding of THIS
    scope.  A foreign, a malformed or an unbound request is never a stop.
    """

    if custody is None:
        return None
    from navia_runtime.modules.media_companion.display_representation.contracts import (
        strict_json_loads,
    )
    try:
        # The STRICT duplicate-rejecting owner parses the request: a
        # document with a duplicated key is refused BEFORE its keys are
        # compared and it is never repaired.
        document = strict_json_loads(
            (custody.scope / CUSTODY_STOP_FILE_NAME).read_text(encoding="utf-8"),
        )
    except (OSError, TypeError, ValueError, RecursionError):
        return None
    if not isinstance(document, dict):
        return None
    if set(document) != {
        "schemaVersion", "attemptId", "runId", "inputBindingSha256", "requested",
    }:
        return None
    if document.get("schemaVersion") != CUSTODY_STOP_SCHEMA_VERSION:
        return None
    if (document.get("attemptId") != custody.attempt_id
            or document.get("runId") != custody.run_id
            or document.get("inputBindingSha256") != custody.binding_sha256):
        return None
    return document if document.get("requested") is True else None


def _apply_controlled_stop(
    app_module: Any, coordinator: Any, task_id: str, state: dict[str, object],
) -> None:
    """Apply the REAL controlled stop of the ACTUAL task.

    The REAL coordinator cancel is called and the REAL handoff event is
    read: an HTTP 409 is only an acknowledgement of the in-progress
    control and it is never a cleanup proof.  The DIRECT handoff stop is
    allowed ONLY after an ACTUAL coordinator terminal or cancelled return
    that emitted no stop: it is decided by the real coordinator owner
    state and never by an unreadable event.
    """

    lock = state.get("lock")
    if lock is None:
        # The ONE real stop operation is serialized: a second caller never
        # applies a second stop.
        if state.get("stopApplied"):
            return
        state["stopApplied"] = True
        _apply_controlled_stop_locked(app_module, coordinator, task_id, state)
        return
    with lock:
        if state.get("stopApplied"):
            return
        state["stopApplied"] = True
        _apply_controlled_stop_locked(app_module, coordinator, task_id, state)


def _apply_controlled_stop_locked(
    app_module: Any, coordinator: Any, task_id: str, state: dict[str, object],
) -> None:
    """The ONE real stop operation of THIS attempt."""

    state["requested"] = True
    state["stopPhase"] = state.get("phase")
    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        TERMINAL_STATES,
    )
    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionError,
    )
    returned: object = None
    try:
        returned = coordinator.cancel(task_id)
        state["cancelOutcome"] = "accepted"
    except MediaAcquisitionError as error:
        # A 409 is only an acknowledgement of the in-progress control.
        state["cancelOutcome"] = "refused"
        state["cancelCode"] = safe_code(getattr(error, "code", None))
    except Exception:  # noqa: BLE001 - the outcome is the fact
        state["cancelOutcome"] = "unexpected"
    try:
        stopped = bool(app_module.media_processing_handoff_owner.stopped(task_id))
    except Exception:  # noqa: BLE001 - an unreadable event is unknown
        stopped = None
    # The REAL coordinator owner state of the SAME task.
    coordinator_state = None
    if isinstance(returned, dict):
        coordinator_state = returned.get("state")
    else:
        try:
            task = coordinator.get(task_id)
            coordinator_state = (task or {}).get("state")
        except Exception:  # noqa: BLE001 - an unreadable event is unknown
            coordinator_state = None
    state["coordinatorState"] = coordinator_state
    if stopped is False and coordinator_state in TERMINAL_STATES:
        # The acquisition was already terminal and NO stop was emitted:
        # the SAME owner stops the later processing and the SAME event is
        # read.  An executing 409 without an actual callback delivery
        # never reaches this branch.
        try:
            app_module.media_processing_handoff_owner.request_stop(task_id, "task_cancel")
            stopped = bool(app_module.media_processing_handoff_owner.stopped(task_id))
        except Exception:  # noqa: BLE001 - an unreadable event is unknown
            stopped = None
    state["eventSet"] = stopped
    try:
        state["stopReason"] = app_module.media_processing_handoff_owner.stop_reason(task_id)
    except Exception:  # noqa: BLE001 - an unreadable reason is unknown
        state["stopReason"] = None


def _write_stop_ack(
    custody: "_AttemptCustody | None", state: dict[str, object] | None,
) -> bool:
    """Write the PRIVATE atomic final owner-stop-ack record.

    The keys are EXACT and the values are the ACTUAL ones: the joined
    flag comes from the real thread termination, the event flag from the
    real handoff event and the task binding from the actual owners.
    """

    if custody is None or state is None:
        return False
    phase = state.get("stopPhase") or state.get("phase") or "before_task"
    record = {
        "schemaVersion": CUSTODY_STOP_ACK_SCHEMA_VERSION,
        "attemptId": custody.attempt_id,
        "runId": custody.run_id,
        "inputBindingSha256": custody.binding_sha256,
        "taskBinding": state.get("taskBinding"),
        "phase": phase,
        "callbackRegisteredBeforeExecution": bool(
            state.get("callbackRegisteredBeforeExecution")),
        "stopRequested": bool(state.get("requested")),
        "eventSet": state.get("eventSet"),
        "stopReason": state.get("stopReason"),
        "stopThreadJoined": bool(state.get("threadJoined")),
    }
    path = custody.scope / CUSTODY_STOP_ACK_FILE_NAME
    temporary = path.with_name(path.name + ".partial")
    try:
        with temporary.open("w", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=True, sort_keys=True) + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    except OSError:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
        return False
    return True


def _persist_attempt_result(
    custody: "_AttemptCustody", observations: dict[str, object],
) -> bool:
    """Persist the bounded structural result INTO the custody scope.

    The raw evidence of the attempt stays OUTSIDE the removed work root:
    the persisted result is written before the work root is removed and a
    write failure is a failure.
    """

    path = custody.scope / CUSTODY_RESULT_FILE_NAME
    temporary = path.with_name(path.name + ".partial")
    try:
        with temporary.open("w", encoding="utf-8") as handle:
            handle.write(
                json.dumps(observations, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
            )
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    except (OSError, TypeError, ValueError):
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
        return False
    return True


def _finalize_attempt(
    custody: "_AttemptCustody | None", stop_state: dict[str, object],
    observations: dict[str, object], *, work: Path, case: str,
) -> None:
    """The ATTEMPT finality of THIS route.

    The bounded structural result is persisted INTO the custody scope, the
    EXACT created work root is removed and its absence is proved, the scope
    is closed and reconciled and the FINAL qualification is written AFTER
    every final write.  The qualification reports the ACTUAL cleanup and
    the ACTUAL persistence latch: never an intent.
    """

    facts: dict[str, object] = {"bound": custody is not None, "case": case}
    if custody is None:
        observations["attemptFinality"] = facts
        return
    # 1. The bounded structural result is persisted INTO the scope.
    result_persisted = _persist_attempt_result(custody, observations)
    # 2. The EXACT created work root is removed and its absence is proved.
    #    ONLY the S5 route removes its own work root: the generic callers
    #    keep the roots they created.
    work_removed: bool | None = None
    if case in {"readiness", "readiness-stop"}:
        work_removed = _remove_attempt_work_root(work)
    # 3. The scope is closed and reconciled.
    close_facts = _close_attempt_custody(
        custody, cleanup_ok=work_removed is not False,
    )
    # 4. The atomic stop acknowledgement.
    ack_written = _write_stop_ack(custody, stop_state)
    # 5. The FINAL qualification: it is written AFTER every final write.
    _write_final_qualification(custody, {
        "resultPersisted": result_persisted,
        "workRootRemoved": work_removed,
        "custodyState": close_facts.get("cleanupState"),
        "custodyReason": close_facts.get("reason"),
        "birthCount": close_facts.get("birthCount"),
        "terminalCount": close_facts.get("terminalCount"),
        "qualifiedTerminals": close_facts.get("qualifiedTerminals"),
        "unclosedBirths": close_facts.get("unclosedBirths"),
        "custodyFailure": close_facts.get("failure"),
        "ackWritten": ack_written,
    })
    facts.update(close_facts)
    facts["resultPersisted"] = result_persisted
    facts["workRootRemoved"] = work_removed
    observations["attemptFinality"] = facts
    observations["custody"] = close_facts


def _remove_attempt_work_root(work: Path) -> bool:
    """Remove the EXACT created work root and prove its absence.

    Only the exact root that THIS attempt created is removed and its
    absence is proved.  The raw custody and the persisted result stay
    outside the removed work.
    """

    target = Path(work)
    try:
        if target.exists():
            shutil.rmtree(target)
    except OSError:
        return False
    return not target.exists()


def _write_final_qualification(
    custody: "_AttemptCustody", facts: dict[str, object],
) -> bool:
    """Write the PRIVATE final qualification of THIS attempt.

    The record is written AFTER every final write and it reports the
    ACTUAL cleanup and the ACTUAL persistence latch: a write failure is a
    failure and it is never a success.
    """

    record = {
        "schemaVersion": CUSTODY_FINAL_SCHEMA_VERSION,
        "attemptId": custody.attempt_id,
        "runId": custody.run_id,
        "inputBindingSha256": custody.binding_sha256,
        "resultPersisted": bool(facts.get("resultPersisted")),
        "workRootRemoved": facts.get("workRootRemoved"),
        "custodyState": facts.get("custodyState"),
        "custodyReason": facts.get("custodyReason"),
        "birthCount": int(facts.get("birthCount") or 0),
        "terminalCount": int(facts.get("terminalCount") or 0),
        "qualifiedTerminals": int(facts.get("qualifiedTerminals") or 0),
        "unclosedBirths": int(facts.get("unclosedBirths") or 0),
        "custodyFailure": facts.get("custodyFailure"),
        "ackWritten": bool(facts.get("ackWritten")),
    }
    path = custody.scope / CUSTODY_FINAL_FILE_NAME
    temporary = path.with_name(path.name + ".partial")
    try:
        with temporary.open("w", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=True, sort_keys=True) + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    except OSError:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
        return False
    return True


_ACTIVE_NATIVE_OBSERVATION: dict | None = None


def _classify_native_transport(payload: bytes) -> str:
    from navia_runtime.modules.media_companion.display_representation.contracts import strict_json_loads

    if not payload:
        return "empty"
    if payload == b"INVALID":
        return "invalid_sentinel"
    try:
        strict_json_loads(payload)
    except (TypeError, ValueError, RecursionError):
        return "other"
    return "valid_json"


@contextmanager
def _native_transport_observation(*, owned_root: Path):
    """Observe authored fixture IO only; production inputs/results are unchanged."""

    global _ACTIVE_NATIVE_OBSERVATION
    if _ACTIVE_NATIVE_OBSERVATION is not None:
        raise AssertionError("nested native observation is not supported")
    owned = Path(owned_root)
    metadata = owned.lstat()
    if (not owned.is_absolute() or owned.is_symlink()
            or owned.resolve(strict=True) != owned
            or not stat.S_ISDIR(metadata.st_mode)
            or metadata.st_uid != os.geteuid() or metadata.st_mode & 0o022):
        raise AssertionError("the native observation requires its exact owned root")
    pins = {
        "/usr/bin/ffmpeg": "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41",
        "/usr/bin/ffprobe": "272f6ebc634a63d9c8b4ca68e964119d980f25154e5aa2c35e5487da48e9a58f",
    }
    for name, expected in pins.items():
        if _sha256_file(Path(name)) != expected:
            raise AssertionError("the production native tool identity differs")
    state = {"bindings": {}, "bindingCount": 0, "reads": [], "childReports": [], "errors": 0,
             "overflow": 0, "retainedBytes": 0, "restored": False, "toolPins": pins,
             "ownedRoot": owned, "ownedRootIdentity": (metadata.st_dev, metadata.st_ino)}
    original = os.pread

    def observing_pread(*args, **kwargs):
        value = original(*args, **kwargs)
        try:
            descriptor = args[0]
            binding = state["bindings"].get(descriptor)
            if binding is None:
                return value
            metadata = os.fstat(descriptor)
            if ((metadata.st_dev, metadata.st_ino) != binding
                    or os.readlink(f"/proc/self/fd/{descriptor}")
                    != "/memfd:navia-acquisition-proof (deleted)"):
                state["errors"] += 1
                return value
            if len(state["reads"]) >= 32 or state["retainedBytes"] + len(value) > 64 * 1024**2:
                state["overflow"] += 1
                return value
            # Keep only a bounded reference in this fresh authored-media child.
            # Parsing/hashing happens AFTER the production route/budget finishes.
            state["reads"].append({"payload": value, "requested": args[1], "offset": args[2]})
            state["retainedBytes"] += len(value)
        except Exception:
            state["errors"] += 1
        return value

    _ACTIVE_NATIVE_OBSERVATION = state
    os.pread = observing_pread
    try:
        yield state
    finally:
        if os.pread is not observing_pread:
            state["errors"] += 1
        os.pread = original
        _ACTIVE_NATIVE_OBSERVATION = None
        state["restored"] = os.pread is original


def _bind_native_observation(command: list[str]) -> None:
    state = _ACTIVE_NATIVE_OBSERVATION
    if state is None or "--ffmpeg-location" not in command:
        return
    location = Path(command[command.index("--ffmpeg-location") + 1])
    config_path = location / "config.json"
    if not config_path.exists():
        return
    try:
        from navia_runtime.modules.media_companion.task_store import process_start_token

        owned = state["ownedRoot"]
        root_metadata = owned.lstat()
        if (owned.is_symlink()
                or (root_metadata.st_dev, root_metadata.st_ino) != state["ownedRootIdentity"]):
            raise ValueError("native observation root changed")
        metadata = config_path.lstat()
        if (config_path.is_symlink() or not config_path.resolve(strict=True).is_relative_to(owned)
                or not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != os.geteuid()
                or metadata.st_mode & 0o077 or metadata.st_size > 4096):
            raise ValueError("unexpected native observation configuration")
        config = json.loads(config_path.read_text(encoding="utf-8"))
        legacy = {"executable", "mediaRoot", "factsOwnerPid", "factsOwnerStart", "factsDescriptor"}
        current = legacy | {"invocationId"}
        bounded = current | {"schemaVersion", "audioTimingProfile"}
        if (set(config) not in (legacy, current, bounded)
                or (set(config) == current and (
                    not isinstance(config["invocationId"], str)
                    or re.fullmatch(r"[0-9a-f]{32}", config["invocationId"]) is None))
                or (set(config) == bounded and (
                    not isinstance(config["invocationId"], str)
                    or re.fullmatch(r"[0-9a-f]{32}", config["invocationId"]) is None
                    or config["schemaVersion"] != "navia-remux-config/bounded-audio-v3"
                    or config["audioTimingProfile"] != "bounded-audio-10ms/v3"))
                or config["factsOwnerPid"] != os.getpid()
                or config["factsOwnerStart"] != process_start_token(os.getpid())
                or type(config["factsDescriptor"]) is not int
                or config["executable"] != "/usr/bin/ffmpeg"):
            raise ValueError("native observation owner mismatch")
        descriptor = config["factsDescriptor"]
        metadata = os.fstat(descriptor)
        if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 0
                or metadata.st_uid != os.geteuid() or metadata.st_mode & 0o077
                or os.readlink(f"/proc/self/fd/{descriptor}")
                != "/memfd:navia-acquisition-proof (deleted)"):
            raise ValueError("native observation descriptor mismatch")
        identity = (metadata.st_dev, metadata.st_ino)
        if state["bindings"].get(descriptor) != identity:
            state["bindingCount"] += 1
        state["bindings"][descriptor] = identity
    except Exception:
        # An unavailable observation never changes the actual production call.
        state["errors"] += 1


def _native_observation_facts(state: dict) -> dict:
    return {
        "schemaVersion": "navia-authored-native-observation/v1",
        # The ACTUAL child report of the native observation: a MISSING
        # report is UNKNOWN and it is never a successful zero.
        "childReportPresent": bool(state["childReports"]),
        "launchRequestReports": list(state["childReports"]),
        "descriptorBindingCount": state["bindingCount"],
        "transportReads": [{"requestedBytes": row["requested"], "offset": row["offset"],
                            "receivedBytes": len(row["payload"]),
                            "classification": _classify_native_transport(row["payload"])}
                           for row in state["reads"]],
        "observationErrors": state["errors"], "overflowCount": state["overflow"],
        "preadRestored": state["restored"], "toolPins": dict(state["toolPins"]),
        "launchRequestsProveExecution": False,
    }


def _validated_transport_report(loaded: object) -> dict | None:
    """The ACTUALLY LOADED report of ONE transport child, or None.

    The report is validated BEFORE every list and dict conversion: a
    missing file, a bad JSON, a wrong field type and a malformed entry
    are UNKNOWN and they are never an empty eligible set, never a
    no-media read and never a raised parser error.  The loader evidence
    is the ACTUAL one: the installed transport, the invoked loader, the
    verified archive and the selected module of the expected origin and
    digest.
    """

    if not isinstance(loaded, dict):
        return None
    media = loaded.get("answeredMedia")
    documents = loaded.get("answeredDocuments")
    variants = loaded.get("servedMediaVariants")
    digests = loaded.get("servedMediaVariantDigests")
    guard = loaded.get("guard")
    environment = loaded.get("environmentValues")
    preload = loaded.get("preloadYtDlpModules")
    argv = loaded.get("logicalArgv")
    keys = loaded.get("environmentKeys")
    if not isinstance(media, list) or not all(isinstance(item, str) for item in media):
        return None
    if not isinstance(documents, list) or not all(isinstance(item, str) for item in documents):
        return None
    if not isinstance(variants, list) or not all(isinstance(item, str) for item in variants):
        return None
    if not isinstance(digests, dict):
        return None
    if not all(isinstance(key, str) and isinstance(value, str) for key, value in digests.items()):
        return None
    if not isinstance(guard, dict) or not isinstance(environment, dict):
        return None
    if not isinstance(preload, list) or not isinstance(argv, list) or not isinstance(keys, list):
        return None
    if loaded.get("transportInstalled") is not True:
        return None
    if loaded.get("loaderInvoked") is not True:
        return None
    if loaded.get("verification") not in {
        "archive_and_origin_verified", "frozen_bytes_and_digest_verified",
    }:
        return None
    expected_origin = loaded.get("expectedSelectedModuleOrigin")
    expected_digest = loaded.get("expectedSelectedModuleSha256")
    if not isinstance(expected_origin, str) or not expected_origin:
        return None
    if not isinstance(expected_digest, str) or not expected_digest:
        return None
    if loaded.get("selectedModuleOrigin") != expected_origin:
        return None
    if loaded.get("selectedModuleSha256") != expected_digest:
        return None
    return {
        "factsPresent": True,
        "factsValid": True,
        "answeredDocuments": list(documents),
        "answeredMedia": list(media),
        "servedMediaVariants": list(variants),
        "servedMediaVariantDigests": dict(digests),
        "transportInstalled": True,
        "loaderInvoked": True,
        "preloadYtDlpModules": list(preload),
        "archiveOrigin": loaded.get("archiveOrigin"),
        "archiveSha256": loaded.get("archiveSha256"),
        "verification": loaded.get("verification"),
        "selectedModuleOrigin": loaded.get("selectedModuleOrigin"),
        "selectedModuleSha256": loaded.get("selectedModuleSha256"),
        "expectedSelectedModuleOrigin": expected_origin,
        "expectedSelectedModuleSha256": expected_digest,
        "guard": dict(guard),
        "logicalArgv": list(argv),
        "launchEnvironmentKeys": list(keys),
        "launchEnvironmentValues": dict(environment),
        "launchHome": loaded.get("home"),
        "launchXdgConfigHome": loaded.get("xdgConfigHome"),
        "launchPythonNoUserSite": loaded.get("pythonNoUserSite"),
        "launchPath": loaded.get("path"),
        "launchPythonPath": loaded.get("pythonPath"),
        "launchWorkingDirectory": loaded.get("workingDirectory"),
    }


class _OwnedTransportProcess:
    """A thin delegating handle of the REAL owned transport child.

    It carries the REAL pid, the REAL streams, the REAL communicate, the
    REAL signals and the REAL wait of the child it owns.  It is not a second
    lifecycle implementation: it delegates to the child.
    """

    def __init__(
        self,
        process: subprocess.Popen,
        probes: dict[str, bool],
        probes_path: Path,
        on_complete: Any = None,
        arguments: list[str] | None = None,
        facts_path: Path | None = None,
        on_collected: Any = None,
    ) -> None:
        self._process = process
        self._probes = probes
        self._probes_path = probes_path
        self._facts_path = facts_path
        self._on_collected = on_collected
        self._collected = False
        # The COMPLETION observer fires ONCE after the ACTUAL process
        # success.  It never fires on a cancellation or a failure and it
        # never fires before the child answered.
        self._on_complete = on_complete
        self._arguments = list(arguments or [])
        self._completed = False
        # The OWNED group of the real child is captured HERE, at the
        # successful spawn, while its PID identity is still known.
        try:
            setattr(self, "_navia_owned_process_group", int(process.pid))
        except Exception:  # noqa: BLE001 - the ownership is best effort
            pass

    def __getattr__(self, name: str) -> Any:
        return getattr(self._process, name)

    def _collect(self) -> None:
        if self._collected:
            return
        self._collected = True
        try:
            observed = json.loads(self._probes_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            observed = None
        if isinstance(observed, dict):
            for key, value in observed.items():
                self._probes[key] = self._probes.get(key, False) or bool(value)
        # The REAL answered facts of the child: the portal documents it
        # really read, the media representations it really served and the
        # ACTUAL launch facts of the owned process.
        # The ACTUALLY LOADED report: a missing file, a bad JSON, a
        # wrong field type and a malformed entry are UNKNOWN.  The report
        # is never converted into an empty eligible set and a malformed
        # value never raises.
        facts = {
            "factsPresent": False, "factsValid": False,
            "answeredDocuments": [], "answeredMedia": [],
            "servedMediaVariants": [], "servedMediaVariantDigests": {},
            "transportInstalled": False, "loaderInvoked": False,
        }
        loaded = None
        if self._facts_path is not None:
            try:
                loaded = json.loads(self._facts_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                loaded = None
        report = _validated_transport_report(loaded)
        if report is not None:
            native = loaded.get("nativeObservation")
            if _ACTIVE_NATIVE_OBSERVATION is not None and isinstance(native, dict):
                if native.get("pid") != self._process.pid:
                    _ACTIVE_NATIVE_OBSERVATION["errors"] += 1
                else:
                    _ACTIVE_NATIVE_OBSERVATION["childReports"].append(native)
            facts = report
        if callable(self._on_collected):
            self._on_collected(facts)

    def _complete(self, code: int) -> None:
        if self._completed or code != 0:
            return
        self._completed = True
        if callable(self._on_complete):
            self._on_complete(self._arguments)

    def wait(self, timeout: float | None = None) -> int:
        code = int(self._process.wait(timeout=timeout))
        self._collect()
        self._complete(code)
        return code

    def communicate(self, input: Any = None, timeout: float | None = None) -> tuple[Any, Any]:
        stdout, stderr = self._process.communicate(input=input, timeout=timeout)
        self._collect()
        self._complete(int(self._process.returncode or 0))
        return stdout, stderr

    def poll(self) -> int | None:
        code = self._process.poll()
        if code is not None:
            self._collect()
        return code

    def __enter__(self) -> "_OwnedTransportProcess":
        self._process.__enter__()
        return self

    def __exit__(self, *exc_info: Any) -> Any:
        return self._process.__exit__(*exc_info)


def network_media_outcome(facts: dict) -> str:
    """The outcome class of the ACTUAL network answers of ONE transport.

    A MISSING, a MALFORMED or an UNINSTALLED child report is UNKNOWN and
    it is never a zero: an absent observation is never an empty eligible
    set and never a no-media read.
    """

    if not facts.get("factsValid") or not facts.get("transportInstalled"):
        return "unknown"
    if facts.get("loaderInvoked") is not True:
        return "unknown"
    if facts.get("verification") not in {
        "archive_and_origin_verified", "frozen_bytes_and_digest_verified",
    }:
        return "unknown"
    if facts.get("selectedModuleOrigin") != facts.get("expectedSelectedModuleOrigin"):
        return "unknown"
    media = sorted({str(item) for item in (facts.get("answeredMedia") or [])})
    if media == ["audio", "video"]:
        return "separate_audio_video"
    if media == ["container"]:
        return "single_audio_container"
    if not media:
        return "no_media_read"
    return "mixed_representations"


def _observe_network_answer(facts: dict) -> None:
    """Observe what the owned transport REALLY answered.

    The KIND of the network answer is the boundary's OWN answer: the
    separate video and audio representations, the ONE container or NO media
    at all.  It is never a label of the case and never a label of the
    transport mode: a refusal that precedes the media read answers NO
    media, and that absence is the fact.
    """

    media = sorted({str(item) for item in (facts.get("answeredMedia") or [])})
    documents = sorted({str(item) for item in (facts.get("answeredDocuments") or [])})
    outcome = network_media_outcome(facts)
    _record("network_media", outcome=outcome, answeredMedia=media)
    # The ACTUAL served VARIANTS: the identity of every representation that
    # the owned transport really answered.  It is the authored format id
    # and never a URL, a path or a byte.
    digests = dict(facts.get("servedMediaVariantDigests") or {})
    for variant in sorted({str(item) for item in (facts.get("servedMediaVariants") or [])}):
        _record("network_media_variant", outcome=variant,
                contentSha256=str(digests.get(variant) or ""))
    # The METADATA boundary that was really entered: the portal documents
    # the child really read.
    _record(
        "network_metadata",
        outcome="answered" if (documents and facts.get("factsValid")) else (
            "not_answered" if facts.get("factsValid") else "unknown"
        ),
        answeredDocuments=documents,
    )
    # The ACTUAL launch facts of the owned download child: the environment
    # it really received and the working directory it really ran in.  They
    # are the CHILD's own report and they are the proof that the
    # production launch conditions reached the selected-download
    # composition.
    _record(
        "download_launch",
        environmentKeys=list(facts.get("launchEnvironmentKeys") or []),
        environmentValues=dict(facts.get("launchEnvironmentValues") or {}),
        home=facts.get("launchHome"),
        xdgConfigHome=facts.get("launchXdgConfigHome"),
        pythonNoUserSite=facts.get("launchPythonNoUserSite"),
        path=facts.get("launchPath"),
        pythonPath=facts.get("launchPythonPath"),
        workingDirectory=facts.get("launchWorkingDirectory"),
        # The ACTUAL facts of the INNER child: the pre-load absence, the
        # post-load archive origin and digest and the verification that
        # preceded the transport installation.  A wrapper-only report is
        # never sufficient.
        preloadYtDlpModules=list(facts.get("preloadYtDlpModules") or []),
        transportInstalled=bool(facts.get("transportInstalled")),
        loaderInvoked=bool(facts.get("loaderInvoked")),
        archiveOrigin=facts.get("archiveOrigin"),
        archiveSha256=facts.get("archiveSha256"),
        verification=facts.get("verification"),
        # The PRE-IMPORTED production module and the LOGICAL argv of the
        # child: they are the child's own facts and they are never the
        # captured command.
        selectedModuleOrigin=facts.get("selectedModuleOrigin"),
        selectedModuleSha256=facts.get("selectedModuleSha256"),
        expectedSelectedModuleOrigin=facts.get("expectedSelectedModuleOrigin"),
        expectedSelectedModuleSha256=facts.get("expectedSelectedModuleSha256"),
        guard=dict(facts.get("guard") or {}),
        logicalArgv=list(facts.get("logicalArgv") or []),
    )


def _frozen_tool_sha256() -> str:
    """The FROZEN digest of the pinned downloader of the product.

    The offline double verifies the archive it actually loaded against
    this digest: a foreign archive is refused and it never answers the
    network.
    """

    from navia_runtime.modules.media_companion.dependencies import catalog

    return catalog.YT_DLP_EXPECTED_SHA256


def _frozen_tool_bytes() -> int:
    """The FROZEN size of the pinned downloader of the product.

    The offline double verifies the OWNED archive against the frozen bytes
    and the frozen digest before it is ever preloaded.
    """

    from navia_runtime.modules.media_companion.dependencies import catalog

    return int(catalog.YT_DLP_EXPECTED_BYTES)


def _expected_guard_path() -> str:
    """The QUALIFIED expected source path of the operator guard.

    It is the ``sitecustomize.py`` of the guard root and it is empty when
    the guard is not active at all.
    """

    guard_root = os.environ.get(OPERATOR_GUARD_ROOT_VARIABLE)
    if not guard_root:
        return ""
    return str(Path(guard_root) / EXPECTED_GUARD_RELATIVE_PATH)

# ---------------------------------------------------------------------------
# The BOUNDED observation of ONE download invocation.
#
# The observation is a DIAGNOSTIC.  It never changes the product, it never
# proves a cause and it never replaces the owner's own refusal.  Every
# fact is a bounded scalar, a closed enum or an explicit UNKNOWN, and a
# missing observation is never a zero, a false or a success.
# ---------------------------------------------------------------------------

#: The EXACT schema version of the bounded download observation.
OBSERVATION_SCHEMA_VERSION = "navia-t107-bounded-observation/internal-v6"

#: The EXACT key set of ONE bounded observation record.
OBSERVATION_KEYS = (
    "schemaVersion", "observer", "census", "cutoff", "cleanup", "invocation", "descriptor",
    "selection", "transport", "failure", "returnCode",
)

#: The EXACT key set of ONE cleanup section.
OBSERVATION_CLEANUP_KEYS = ("state", "restored", "trace", "wrapper")

#: The EXACT key set of ONE independent cleanup fact.
OBSERVATION_CLEANUP_FACT_KEYS = ("state", "restored")

#: The EXACT closed vocabulary of ONE cleanup fact.
OBSERVATION_CLEANUP_STATES = (
    "not_installed", "installed", "restored", "failed", "unknown",
)

#: The EXACT closed vocabulary of the observed failure boundary.
OBSERVATION_BOUNDARIES = (
    "none", "completed", "refusal_import", "transport_fact_import",
    "selection_formats", "selection_version", "selection_profile",
    "postprocessor_mode", "timeline_import", "contracts_import",
    "fstat_create", "fstat", "transform_consistency", "size_limit", "pread",
    "parse", "binding", "transport_fact", "observation_refused",
    "schema_condition", "observation_invalid", "budget_import",
    "budget_encode", "progressive_transform", "budget_check", "unknown",
)

#: The EXACT closed vocabulary of the observed exception family.
OBSERVATION_FAMILIES = ("none", "attribute", "os", "timeline", "value", "other")

#: The EXACT closed vocabulary of the refused observation reasons.
OBSERVATION_REFUSALS = (
    "none", "prior_trace", "mismatch", "sample_limit", "setup_failed",
)

#: The EXACT closed vocabulary of the selected-source version.
OBSERVATION_VERSIONS = (
    "not_observed", "navia-selected-source/internal-v1",
    "navia-selected-source/internal-v2", "other",
)

#: The EXACT closed vocabulary of the postprocessor mode.
OBSERVATION_MODES = ("not_observed", "identity", "affine_remux", "absent")

#: The EXACT closed vocabulary of the observed descriptor state.
OBSERVATION_DESCRIPTOR_STATES = ("not_observed", "failed", "bound", "unbound")

#: The EXACT closed vocabulary of the observer state.
OBSERVATION_OBSERVER_STATES = (
    "not_observed", "observed", "refused", "failed", "unknown",
)

#: The EXACT closed vocabulary of the FIRST absorbing disable reason of
#: the private observer.  It is latched at the ACTUAL setter and it is
#: never overwritten by a later normal return, another fault or a healthy
#: independent cleanup.
OBSERVATION_DISABLE_REASONS = (
    "none", "event_limit", "sample_limit", "callback_fault", "gettrace_fault",
    "trace_restore_fault", "owner_unbound", "invocation_mismatch",
    "wrapper_mismatch", "setup_fault", "prior_trace", "install_fault", "census_limit",
)

#: The EXACT closed vocabulary of the trace callback lifecycle phase.  It
#: is NOT a proof of a normal product return: the actual returned status
#: stays separate existing evidence.
OBSERVATION_PHASES = (
    "before_binding", "bound", "return_event", "after_return_event",
)

#: The EXACT bound of the EVENTS of ONE invocation.  The bound counts EVERY
#: event that the observer handles, not only the registered lines: an
#: overflow is an explicit unknown and it never becomes an observed success.
OBSERVATION_EVENT_LIMIT = 65536

#: The EXACT bound of the REDUCED transitions of ONE invocation.
OBSERVATION_SAMPLE_LIMIT = 4096

# Experimental measurement only; never a replacement primary acceptance bound.
OBSERVATION_CENSUS_LIMIT = 1048576
OBSERVATION_CENSUS_STATES = ("not_started", "refused", "complete", "truncated", "fault")
OBSERVATION_CENSUS_CATEGORIES = ("bound_target", "foreign_call", "other")
OBSERVATION_CENSUS_FAILURES = OBSERVATION_DISABLE_REASONS + ("hook_mismatch",)

#: The EXACT registered sites of the observed production.
#:
#: Every spec is STRUCTURAL: an AST kind, an assignment target, a call
#: path, an argument shape, a branch shape, a raise message and an
#: EXPECTED MULTIPLICITY.  The resolver never matches a text fragment, it
#: never overwrites a duplicate and it refuses a missing, an ambiguous or
#: an unexpected site as an observation setup failure.
OBSERVATION_SITE_SPECS = (
    {
        "name": "completed", "kind": "assign", "target": "completed",
        "callee": "self._run", "count": 1, "output": "completed",
    },
    {
        "name": "refusal_import", "kind": "importfrom",
        "level": 3, "module": "source_producer_diagnostics",
        "names": (
            "REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED",
            "REFUSAL_PENDING_PROOF_OBSERVATION_INVALID",
            "REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT",
            "REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH",
            "REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED",
        ),
        "count": 1, "output": None,
    },
    {
        "name": "transport_fact_import", "kind": "importfrom",
        "level": 3, "module": "source_producer_diagnostics",
        "names": ("default_transport_fact", "transport_read_fact"),
        "count": 1, "output": None,
    },
    {
        "name": "selection_formats", "kind": "assign", "target": "formats",
        "callee": "self._selected_format_documents", "count": 1, "output": "formats",
    },
    {
        "name": "selection_version", "kind": "assign", "target": "version",
        "callee": "self._selected_source_version", "count": 1, "output": "version",
    },
    {
        "name": "selection_profile", "kind": "assign", "target": "profile",
        "callee": "self._selected_source_profile", "count": 1, "output": "profile",
    },
    {
        "name": "postprocessor_mode", "kind": "assign", "target": "processing_mode",
        "callee": "self._postprocessor_mode", "count": 1, "output": "processing_mode",
    },
    {
        "name": "timeline_import", "kind": "importfrom",
        "level": 2, "module": "timeline_provenance",
        "names": (
            "observe_container", "serialize_mapping_observation",
            "start_observation_budget", "export_observation_budget",
            "import_completed_observation_budget",
        ),
        "count": 1, "output": None,
    },
    {
        "name": "contracts_import", "kind": "importfrom",
        "level": 3, "module": "display_representation.contracts",
        "names": ("strict_json_loads",), "count": 1, "output": None,
    },
    {
        "name": "fstat_create", "kind": "assign", "target": "owned",
        "callee": "os.fstat",
        "arguments": (("name", "observation_descriptor"),),
        "count": 1, "output": "owned",
    },
    {
        "name": "fstat", "kind": "assign", "target": "metadata",
        "callee": "os.fstat",
        "arguments": (("name", "observation_descriptor"),),
        "count": 1, "output": "metadata",
    },
    {
        "name": "transform_consistency", "kind": "raise",
        "message": "the observed transform disagrees with the completed postprocessor chain",
        "count": 1, "output": None,
    },
    {
        "name": "size_limit", "kind": "raise",
        "message": "oversized observation", "count": 1, "output": None,
    },
    {
        "name": "pread", "kind": "assign", "target": "payload",
        "callee": "os.pread",
        "arguments": (
            ("name", "observation_descriptor"), ("name", "metadata_size"), ("const", 0),
        ),
        "count": 1, "output": "payload",
    },
    {
        "name": "parse", "kind": "assign", "target": "transport",
        "callee": "strict_json_loads", "arguments": (("name", "payload"),),
        "count": 1, "output": "transport",
    },
    {
        "name": "binding", "kind": "assign", "target": "descriptor_bound",
        "callee": "_observation_descriptor_is_bound",
        "arguments": (
            ("name", "observation_descriptor"),
            ("name", "observation_descriptor_identity"), ("name", "metadata"),
        ),
        "count": 1, "output": "descriptor_bound",
    },
    {
        "name": "transport_fact", "kind": "assign", "target": "fact",
        "callee": "transport_read_fact", "count": 1, "output": "fact",
    },
    {
        "name": "observation_refused", "kind": "raise",
        "message": "the current wrapper observation was refused",
        "count": 1, "output": None,
    },
    {
        "name": "schema_condition", "kind": "if", "count": 1, "output": None,
        "condition": {
            "call": "set", "target": "transport", "op": "!=",
            "members": (
                "schemaVersion", "inputObservation", "inputAudioObservation",
                "configuration", "initialBudget", "completedBudget",
            ),
        },
    },
    {
        "name": "observation_invalid", "kind": "raise",
        "message": "invalid observation", "count": 1, "output": None,
    },
    {
        "name": "budget_import", "kind": "assign", "target": "budget",
        "callee": "import_completed_observation_budget", "count": 1, "output": "budget",
    },
    {
        "name": "budget_encode", "kind": "expr", "callee": "budget.encode",
        "count": 2, "output": None,
    },
    {
        "name": "progressive_transform", "kind": "raise",
        "message": "an unobserved transform cannot become a progressive identity",
        "count": 2, "output": None,
    },
    {
        "name": "budget_check", "kind": "expr", "callee": "budget.check",
        "count": 1, "output": None,
    },
)

#: The EXACT closed vocabulary of the OWNER's own refusal classification.
#: It is a SEPARATE bounded fact: it never overwrites the exact location
#: and it is never inferred from a message.
OBSERVATION_OWNER_REFUSALS = (
    "none", "pending_proof_observation_absent",
    "pending_proof_observation_source_mismatch",
    "pending_proof_observation_postprocessor_absent",
    "pending_proof_observation_invalid",
    "pending_proof_observation_transform_unproved",
    "pending_proof_observation_budget_exhausted",
)

#: The SHORT claim of ONE observation.  It is held only while the claim is
#: taken or released: the product work NEVER runs under the lock.
_OBSERVATION_CLAIM_LOCK = threading.Lock()
_OBSERVATION_CLAIMS: dict[str, dict] = {}


def _observation_cleanup_fact() -> dict:
    """ONE independent cleanup fact.  It starts UNKNOWN."""

    return {"state": "not_installed", "restored": None}


def _observation_latch_reason(record: dict, reason: str) -> None:
    """Latch the FIRST absorbing disable reason of ONE record.

    The reason is latched AT THE ACTUAL SETTER, before the frame, the
    pending operation and the disabled flag are cleared, and the FIRST
    non-none reason is never overwritten by a later normal return, another
    fault or a healthy independent cleanup.
    """

    observer = record.get("observer")
    if not isinstance(observer, dict):
        return
    if observer.get("disableReason") == "none":
        observer["disableReason"] = reason


def _observation_record() -> dict:
    """A NEW bounded observation record.

    Every fact starts UNKNOWN: a missing observation is never a zero, a
    false, a success or an absence.
    """

    return {
        "schemaVersion": OBSERVATION_SCHEMA_VERSION,
        "observer": {
            "state": "not_observed", "samples": 0, "sampleLimit": OBSERVATION_SAMPLE_LIMIT,
            "mismatch": False,
            # The BOUNDED attribution of the private observer: the counted
            # events, the ACTUAL applied event bound, the FIRST absorbing
            # disable reason and the trace callback lifecycle phase.
            "events": 0, "eventLimit": OBSERVATION_EVENT_LIMIT,
            "disableReason": "none", "phase": "before_binding",
        },
        "census": {
            "enabled": False, "state": "not_started", "limit": OBSERVATION_CENSUS_LIMIT,
            "events": 0, "categories": dict.fromkeys(OBSERVATION_CENSUS_CATEGORIES, 0),
            "entryPhases": dict.fromkeys(OBSERVATION_PHASES, 0), "lastSite": "none",
            "targetReturnEventSeen": False, "hookDetached": False, "hookRestored": False,
            "claimReleased": False, "wrapperRestored": False, "failure": "none",
            "exposure": "none",
        },
        "cutoff": {
            "state": "not_required", "events": 0, "failure": "none",
            "exposure": "none", "claimReleased": False,
        },
        "cleanup": {
            "state": "not_installed", "restored": None,
            "trace": _observation_cleanup_fact(), "wrapper": _observation_cleanup_fact(),
        },
        "invocation": {"bound": False, "count": 0},
        "descriptor": {
            "state": "not_observed", "regularFile": None, "size": None,
            "identityMatch": None,
        },
        "selection": {"version": "not_observed", "postprocessorMode": "not_observed"},
        "transport": {
            "fstatEntered": False, "preadEntered": False, "preadRequested": None,
            "preadReturned": None, "preadFailed": False, "parseEntered": False,
            "parsed": None,
        },
        "failure": {
            "boundary": "none", "family": "none", "ownerRefusal": "none",
            "entered": False, "completed": False,
        },
        "returnCode": None,
    }


def _observation_cleanup_settle(record: dict) -> None:
    """Settle the aggregate cleanup from the TWO independent facts.

    The trace restoration and the wrapper restoration are INDEPENDENT: a
    failed or an unknown one is never healed by a later successful one.
    The aggregate is restored ONLY when BOTH are proved.
    """

    cleanup = record.get("cleanup")
    census = record.get("census")
    if isinstance(census, dict) and census.get("enabled") is True:
        wrapper = cleanup.get("wrapper", {}) if isinstance(cleanup, dict) else {}
        census["wrapperRestored"] = wrapper.get("state") in ("restored", "not_installed")
        if wrapper.get("state") == "failed":
            census["state"] = "fault"
            if census["failure"] == "none":
                census["failure"] = "wrapper_mismatch"
        if (census["state"] == "not_started" and census["events"] > 0
                and census["failure"] == "none" and census["targetReturnEventSeen"]
                and census["hookDetached"] and census["hookRestored"]
                and census["claimReleased"] and census["wrapperRestored"]
                and record["invocation"] == {"bound": True, "count": 1}
                and type(record["invocation"]["count"]) is int):
            census["state"] = "complete"
    if not isinstance(cleanup, dict):
        return
    facts = [cleanup.get("trace"), cleanup.get("wrapper")]
    if not all(isinstance(fact, dict) for fact in facts):
        return
    if any(fact.get("state") == "failed" for fact in facts):
        cleanup["state"] = "failed"
        cleanup["restored"] = False
        return
    if all(fact.get("state") == "not_installed" for fact in facts):
        cleanup["state"] = "not_installed"
        cleanup["restored"] = None
        return
    if all(fact.get("state") in ("restored", "not_installed") for fact in facts):
        cleanup["state"] = "restored"
        cleanup["restored"] = True
        return
    cleanup["state"] = "unknown"
    cleanup["restored"] = None


def _observation_restore_wrapper(observation_handle: dict) -> None:
    """Restore ONLY the wrapper that THIS route installed.

    A FOREIGN hook is NEVER replaced: the mismatch is recorded, the
    observation is unusable and the wrapper cleanup is failed.  The trace
    restoration is an INDEPENDENT fact and it is never healed here.

    The lookup of the CURRENT hook is DEFENDED: a diagnostic cleanup
    never raises, it never overrides the product and it never prevents
    the route's own stop cleanup.
    """

    downloader = observation_handle.get("downloader")
    record = observation_handle.get("record")
    if downloader is None or not isinstance(record, dict):
        return
    installed = observation_handle.get("installedMethod")
    try:
        current = downloader.YtDlpMediaDownloader._download_video_file
    except Exception:  # noqa: BLE001 - the lookup fault is an explicit refusal
        current = None
    if installed is not None and current is not installed:
        _observation_latch_reason(record, "wrapper_mismatch")
        record["cleanup"]["wrapper"]["state"] = "failed"
        record["cleanup"]["wrapper"]["restored"] = False
        record["observer"]["state"] = "unknown"
        record["observer"]["mismatch"] = True
    else:
        try:
            downloader.YtDlpMediaDownloader._download_video_file = (
                observation_handle["original"]
            )
            observation_handle["installed"] = False
            record["cleanup"]["wrapper"]["state"] = "restored"
            record["cleanup"]["wrapper"]["restored"] = True
        except Exception:  # noqa: BLE001 - a restore failure is explicit
            record["cleanup"]["wrapper"]["state"] = "failed"
            record["cleanup"]["wrapper"]["restored"] = False
    try:
        _observation_cleanup_settle(record)
    except Exception:  # noqa: BLE001 - a cleanup fault is never fatal
        pass


def _observation_dotted(node: Any) -> str | None:
    """The dotted path of ONE call target."""

    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        prefix = _observation_dotted(node.value)
        return None if prefix is None else f"{prefix}.{node.attr}"
    return None


def _observation_argument_shape(argument: Any) -> tuple:
    """The STRUCTURAL shape of ONE call argument."""

    if isinstance(argument, ast.Name):
        return ("name", argument.id)
    if isinstance(argument, ast.Constant):
        return ("const", argument.value)
    if isinstance(argument, ast.Subscript):
        return ("subscript", _observation_dotted(argument.value))
    if isinstance(argument, ast.Starred):
        return ("star",)
    return ("other",)


def _observation_arguments_match(call: ast.Call, expected: tuple | None) -> bool:
    """The EXACT argument shapes of ONE call."""

    if expected is None:
        return True
    if len(call.args) != len(expected):
        return False
    for actual, wanted in zip(call.args, expected):
        if wanted == ("any",):
            continue
        if _observation_argument_shape(actual) != wanted:
            return False
    return True


def _observation_condition_matches(test: Any, condition: dict) -> bool:
    """The EXACT branch shape of ONE condition."""

    if isinstance(test, ast.BoolOp):
        test = test.values[0]
    if not isinstance(test, ast.Compare) or len(test.ops) != 1:
        return False
    if not isinstance(test.ops[0], ast.NotEq):
        return False
    left = test.left
    if not isinstance(left, ast.Call) or _observation_dotted(left.func) != condition["call"]:
        return False
    if len(left.args) != 1 or not isinstance(left.args[0], ast.Name):
        return False
    if left.args[0].id != condition["target"]:
        return False
    comparator = test.comparators[0]
    if not isinstance(comparator, (ast.Set, ast.List, ast.Tuple)):
        return False
    members = tuple(
        element.value for element in comparator.elts
        if isinstance(element, ast.Constant) and isinstance(element.value, str)
    )
    return members == tuple(condition["members"])


def _observation_statement_matches(node: Any, spec: dict) -> bool:
    """The EXACT structural match of ONE statement against ONE spec."""

    kind = spec["kind"]
    if kind == "assign":
        if not isinstance(node, ast.Assign) or len(node.targets) != 1:
            return False
        target = node.targets[0]
        if not isinstance(target, ast.Name) or target.id != spec["target"]:
            return False
        if not isinstance(node.value, ast.Call):
            return False
        if _observation_dotted(node.value.func) != spec["callee"]:
            return False
        return _observation_arguments_match(node.value, spec.get("arguments"))
    if kind == "expr":
        if not isinstance(node, ast.Expr) or not isinstance(node.value, ast.Call):
            return False
        if _observation_dotted(node.value.func) != spec["callee"]:
            return False
        return _observation_arguments_match(node.value, spec.get("arguments"))
    if kind == "raise":
        if not isinstance(node, ast.Raise) or not isinstance(node.exc, ast.Call):
            return False
        if not node.exc.args:
            return False
        first = node.exc.args[0]
        if not isinstance(first, ast.Constant) or not isinstance(first.value, str):
            return False
        return first.value == spec["message"]
    if kind == "if":
        if not isinstance(node, ast.If):
            return False
        return _observation_condition_matches(node.test, spec["condition"])
    if kind == "importfrom":
        if not isinstance(node, ast.ImportFrom):
            return False
        if node.level != spec["level"] or node.module != spec["module"]:
            return False
        return tuple(alias.name for alias in node.names) == tuple(spec["names"])
    return False


def _observation_resolve(
    source_text: str, function_name: str,
    specs: tuple = OBSERVATION_SITE_SPECS,
) -> dict:
    """Resolve the EXACT sites of ONE function from ITS OWN source.

    Every registered site must be present EXACTLY as often as its
    expected multiplicity: a missing, a duplicated or an ambiguous site is
    an observation setup failure and it never binds a different statement.
    """

    tree = ast.parse(source_text)
    function = None
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.name == function_name:
            function = node
            break
    if function is None:
        raise ValueError("the observed production method is absent")
    statements = [node for node in ast.walk(function) if isinstance(node, ast.stmt)]
    sites: list[dict] = []
    for spec in specs:
        matches = [node for node in statements if _observation_statement_matches(node, spec)]
        if len(matches) != spec["count"]:
            raise ValueError(
                f"the observation site {spec['name']} resolved {len(matches)} times"
            )
        for node in matches:
            sites.append({
                "name": spec["name"],
                "start": node.lineno,
                "end": node.end_lineno or node.lineno,
                "output": spec.get("output"),
            })
    starts = [site["start"] for site in sites]
    if len(set(starts)) != len(starts):
        raise ValueError("the observation sites are ambiguous")
    core = {"fstat", "pread", "parse", "binding"}
    core_lines = {site["start"] for site in sites if site["name"] in core}
    owner = None
    handler_ranges: list[tuple[int, int]] = []
    for node in ast.walk(function):
        if not isinstance(node, ast.Try):
            continue
        inner = {child.lineno for child in ast.walk(node) if isinstance(child, ast.stmt)}
        for handler in node.handlers:
            last = handler.body[-1]
            handler_ranges.append((handler.lineno, last.end_lineno or last.lineno))
            if not (
                isinstance(handler.type, ast.Name) and handler.type.id == "Exception"
                and handler.name == "error"
            ):
                continue
            if core_lines and core_lines <= inner:
                if owner is not None:
                    raise ValueError("the outer owner handler is ambiguous")
                owner = handler
    if owner is None:
        raise ValueError("the outer observation except of the production is absent")
    entry = owner.body[0]
    last = owner.body[-1]
    return {
        "sites": sites,
        "owner": {
            "clause": owner.lineno,
            "entry": entry.lineno,
            "exit": last.end_lineno or last.lineno,
        },
        "handlerRanges": handler_ranges,
    }


def _observation_resolve_sites(downloader_module: Any) -> dict:
    """Resolve the EXACT sites of the HELD production method."""

    path = Path(str(getattr(downloader_module, "__file__", ""))).resolve()
    source = path.read_text(encoding="utf-8")
    return _observation_resolve(source, "_download_video_file")


def _observation_family(downloader_module: Any, error: BaseException) -> str:
    """The OWNER's own exception family, reduced to a closed enum."""

    try:
        family = downloader_module._observation_exception_family(error)
    except Exception:  # noqa: BLE001 - an observation failure is never fatal
        return "other"
    return family if family in OBSERVATION_FAMILIES else "other"


def _observation_boundary(error: BaseException, bound_frame: Any, sites: list) -> str:
    """The EXACT location of the caught refusal, as a closed enum.

    The PINNED production frame of the traceback wins and its immutable
    tb_lineno is mapped to the registered site span.  A foreign or an
    unmapped origin stays unknown: the OWNER's own refusal remains a
    separate bounded fact and it never overwrites the location.  The
    traceback is read once and released: it is never persisted.
    """

    line = None
    try:
        trace = error.__traceback__
        while trace is not None:
            if trace.tb_frame is bound_frame:
                line = trace.tb_lineno
                break
            trace = trace.tb_next
    except Exception:  # noqa: BLE001 - an observation failure is never fatal
        line = None
    if line is None:
        return "unknown"
    containing = [site for site in sites if site["start"] <= line <= site["end"]]
    if containing:
        # The MOST SPECIFIC site wins: a raise inside a branch is the
        # raise and never the branch that contains it.
        return min(
            containing, key=lambda site: (site["end"] - site["start"], site["start"]),
        )["name"]
    return "unknown"


def _observation_in_handler(state: dict, line: int) -> bool:
    """Whether the control is inside ONE handler of the production."""

    for start, end in state["handlerRanges"]:
        if start <= line <= end:
            return True
    return False


def _observation_enter(state: dict, site: dict, scope: dict) -> None:
    """The ENTERED transition of ONE pinned production site."""

    transport = state["record"]["transport"]
    name = site["name"]
    if name == "fstat":
        transport["fstatEntered"] = True
    elif name == "pread":
        # The READ is really entered: the requested size is the size of
        # THIS read and the observed size alone never sets it.
        transport["preadEntered"] = True
        size = scope.get("metadata_size")
        if isinstance(size, int) and not isinstance(size, bool) and size >= 0:
            transport["preadRequested"] = size
    elif name == "parse":
        transport["parseEntered"] = True


def _observation_complete(state: dict, site: dict, scope: dict) -> None:
    """The COMPLETED transition of ONE pinned production site.

    The completion is decided by the CONTROL: the statement really
    completed and its own output local is read once.  A local that
    merely pre-exists never completes an operation.
    """

    record = state["record"]
    output = site["output"]
    if output is None or output not in scope:
        return
    value = scope[output]
    name = site["name"]
    if name == "completed":
        code = getattr(value, "returncode", None)
        if isinstance(code, int) and not isinstance(code, bool):
            record["returnCode"] = code
    elif name == "selection_version":
        record["selection"]["version"] = (
            value if value in OBSERVATION_VERSIONS else "other"
        )
    elif name == "postprocessor_mode":
        record["selection"]["postprocessorMode"] = (
            value if value in OBSERVATION_MODES else "absent"
        )
    elif name in ("fstat", "fstat_create"):
        descriptor = record["descriptor"]
        size = getattr(value, "st_size", None)
        mode = getattr(value, "st_mode", None)
        if isinstance(size, int) and not isinstance(size, bool) and size >= 0:
            descriptor["size"] = size
        descriptor["regularFile"] = bool(stat.S_ISREG(mode)) if mode is not None else None
    elif name == "pread":
        if isinstance(value, (bytes, bytearray)):
            record["transport"]["preadReturned"] = len(value)
    elif name == "parse":
        # A SUCCESSFUL parse is a parse: the parsed value is never
        # inspected and a later schema validation never changes it.
        record["transport"]["parsed"] = True
    elif name == "binding":
        if isinstance(value, bool):
            record["descriptor"]["identityMatch"] = value
            record["descriptor"]["state"] = "bound" if value else "unbound"


def _observation_fail_site(state: dict, site: dict) -> None:
    """The FAILED transition of ONE entered production site.

    Only the failure facts are reduced: the operation never completes
    later from a stale local.
    """

    record = state["record"]
    name = site["name"]
    if name == "parse":
        record["transport"]["parsed"] = False
    elif name == "pread":
        record["transport"]["preadFailed"] = True
    elif name in ("fstat", "fstat_create"):
        record["descriptor"]["state"] = "failed"


def _observation_owner_entry(state: dict, scope: dict) -> None:
    """The ENTRY of the OWNER's own outer handler.

    The except HEADER runs before the error binding, so the failure is
    inspected ONCE at the first executable body statement of the handler
    where the error is really bound.  A recovered inner catch never
    reaches this point and it is never selected.
    """

    record = state["record"]
    failure = record["failure"]
    pending = state["pending"]
    if pending is not None:
        pending["failed"] = True
        state["pending"] = None
        _observation_fail_site(state, pending["site"])
    if failure["entered"]:
        return
    error = scope.get("error")
    if error is None:
        # The error is NOT bound: the failure stays unknown and the
        # diagnostic is unusable.
        record["observer"]["state"] = "unknown"
        return
    failure["entered"] = True
    failure["completed"] = False
    failure["family"] = _observation_family(state["downloader"], error)
    failure["boundary"] = _observation_boundary(
        error, state["frame"], state["sites"],
    )


def _observation_owner_exit(state: dict, scope: dict) -> None:
    """The EXIT of the OWNER's own outer handler.

    The owner's own classification is complete only here: the refusal is
    a SEPARATE bounded fact and it never overwrites the exact boundary.
    """

    failure = state["record"]["failure"]
    if not failure["entered"] or failure["completed"]:
        return
    refusal = scope.get("observation_failure")
    if isinstance(refusal, str) and refusal in OBSERVATION_OWNER_REFUSALS:
        failure["ownerRefusal"] = refusal
    failure["completed"] = True


def _observation_line(state: dict, frame: Any) -> None:
    """The LINE transition of the bound frame.

    The ORDER is exact: a PREVIOUS pending operation is completed only
    when the control really left its own statement span, the OWNER's
    handler entry and exit are handled when the event really reaches
    them, and a new site is armed only when no operation is pending.
    """

    record = state["record"]
    scope = frame.f_locals
    line = frame.f_lineno
    owner = state["owner"]
    if state["ownerActive"] and not (owner["clause"] <= line <= owner["exit"]):
        _observation_owner_exit(state, scope)
        state["ownerActive"] = False
    if not state["ownerEntered"] and line == owner["entry"]:
        state["ownerEntered"] = True
        state["ownerActive"] = True
        _observation_owner_entry(state, scope)
        return
    pending = state["pending"]
    if pending is not None:
        site = pending["site"]
        if _observation_in_handler(state, line):
            # The control entered ONE handler: the pending operation was
            # interrupted by an exception and it FAILED.  It never
            # completes later from a stale local.
            pending["failed"] = True
            state["pending"] = None
            _observation_fail_site(state, site)
        elif not (site["start"] <= line <= site["end"]):
            state["pending"] = None
            if pending["failed"]:
                _observation_fail_site(state, site)
            else:
                _observation_complete(state, site, scope)
    site = state["siteByStart"].get(line)
    if site is not None and state["pending"] is None:
        state["samples"] += 1
        if state["samples"] > state["sampleLimit"]:
            _observation_disable(state, "sample_limit")
            return
        record["observer"]["samples"] = state["samples"]
        state["pending"] = {"site": site, "failed": False}
        _observation_enter(state, site, scope)


def _observation_exception(state: dict, frame: Any, arg: Any) -> None:
    """The EXCEPTION transition of the bound frame.

    The entered operation FAILED: only the failure facts are reduced and
    the operation never completes later from a stale local.
    """

    pending = state["pending"]
    if pending is not None:
        pending["failed"] = True
        state["pending"] = None
        _observation_fail_site(state, pending["site"])


def _observation_return(state: dict, frame: Any, arg: Any) -> None:
    """The RETURN transition of the bound frame.

    A normal completion settles the pending operation and a failed
    cleanup never becomes healthy because of it.
    """

    scope = frame.f_locals
    if state["ownerActive"]:
        _observation_owner_exit(state, scope)
        state["ownerActive"] = False
    pending = state["pending"]
    if pending is not None:
        state["pending"] = None
        if pending["failed"]:
            _observation_fail_site(state, pending["site"])
        else:
            _observation_complete(state, pending["site"], scope)
    state["frame"] = None


def _observation_invalidate(state: dict, reason: str) -> None:
    """The shared diagnostic evidence is IRREVERSIBLY invalidated."""

    record = state["record"]
    _observation_latch_reason(record, reason)
    record["observer"]["state"] = "unknown"
    record["observer"]["mismatch"] = True
    state["disabled"] = True
    state["pending"] = None
    state["frame"] = None
    if state["censusEnabled"]:
        _observation_census_fault(state, reason)
        if state["traceInstalled"]:
            if state["pid"] == os.getpid() and state["thread"] == threading.get_ident():
                _observation_census_detach(state)
            else:
                # The owner must detach its own thread-local hook in finally.
                state["record"]["census"]["exposure"] = "outer_guard_only"
    elif state["traceInstalled"]:
        _observation_primary_cutoff(state)


def _observation_disable(state: dict, reason: str) -> None:
    """The observation is PERMANENTLY disabled and unusable."""

    record = state["record"]
    _observation_latch_reason(record, reason)
    if record["observer"]["state"] not in ("refused", "failed"):
        record["observer"]["state"] = "unknown"
    state["disabled"] = True
    state["pending"] = None
    state["frame"] = None
    if (not state["censusEnabled"] and state["traceInstalled"]
            and reason in ("event_limit", "sample_limit", "callback_fault")):
        _observation_primary_cutoff(state)


def _observation_claim(state: dict, claim_key: str) -> bool:
    """Take the SHORT claim of ONE target task.

    The claim lock is held only while the claim is taken or released: the
    product work NEVER runs under the lock.
    """

    with _OBSERVATION_CLAIM_LOCK:
        if claim_key in _OBSERVATION_CLAIMS:
            return False
        _OBSERVATION_CLAIMS[claim_key] = state
    return True


def _observation_release_claim(state: dict, claim_key: str) -> None:
    """Release the claim of ONE target task."""

    with _OBSERVATION_CLAIM_LOCK:
        if _OBSERVATION_CLAIMS.get(claim_key) is state:
            del _OBSERVATION_CLAIMS[claim_key]


def _observation_census_fault(state: dict, reason: str) -> None:
    census = state["record"]["census"]
    if census["failure"] == "none":
        census["failure"] = reason
    census["state"] = "fault"
    state["censusTerminal"] = True
    state["censusFrame"] = None


def _observation_detach_owned_trace(state: dict) -> str:
    """The shared owner-thread identity/query/set/query primitive."""

    if state["pid"] != os.getpid() or state["thread"] != threading.get_ident():
        return "hook_mismatch"
    try:
        current = sys.gettrace()
    except Exception:  # noqa: BLE001 - querying ownership itself can fail
        return "gettrace_fault"
    try:
        if current is state["trace"]:
            sys.settrace(state["previousTrace"])
            if sys.gettrace() is not state["previousTrace"]:
                return "hook_mismatch"
        elif current is not state["previousTrace"]:
            return "hook_mismatch"
        elif not state["hookDetached"] and state["traceInstalled"]:
            # Disappearance of an installed hook is not our successful detach.
            return "hook_mismatch"
        state["hookDetached"] = True
        return "none"
    except Exception:  # noqa: BLE001 - never replace the product result
        return "trace_restore_fault"


def _observation_primary_cutoff(state: dict) -> None:
    cutoff = state["record"]["cutoff"]
    if cutoff["state"] != "not_required":
        return
    cutoff["events"] = state["record"]["observer"]["events"]
    reason = _observation_detach_owned_trace(state)
    if reason == "none":
        cutoff["state"] = "detached"
    else:
        cutoff.update(state="failed", failure=reason, exposure="outer_guard_only")
        state["record"]["cleanup"]["trace"].update(state="failed", restored=False)
    state["frame"] = None
    state["pending"] = None


def _observation_census_detach(state: dict) -> bool:
    census = state["record"]["census"]
    reason = _observation_detach_owned_trace(state)
    if reason != "none":
        _observation_census_fault(state, reason)
        census["exposure"] = "outer_guard_only"
        state["record"]["cleanup"]["trace"].update(state="failed", restored=False)
        return False
    census["hookDetached"] = True
    census["hookRestored"] = True
    return True


def _observation_census_entry(state: dict, frame: Any, event: str) -> None:
    """Charge once at callback ENTRY, before binding or primary disable checks."""

    census = state["record"]["census"]
    bound = frame is state["censusFrame"]
    category = "bound_target" if bound else "foreign_call" if event == "call" else "other"
    phase = "return_event" if bound and event == "return" else state["censusPhase"]
    census["events"] += 1
    census["categories"][category] += 1
    census["entryPhases"][phase] += 1
    if (event == "call" and frame.f_code is state["code"]
            and state["censusFrame"] is not None and not bound
            and frame.f_locals.get("task_id") == state["taskId"]):
        _observation_invalidate(state, "invocation_mismatch")
        return
    if bound:
        site = state["siteByStart"].get(frame.f_lineno)
        if site is not None:
            census["lastSite"] = site["name"]
        if event == "return":
            census["targetReturnEventSeen"] = True
            state["censusFrame"] = None
            state["censusPhase"] = "after_return_event"
    if census["events"] > census["limit"]:
        census["state"] = "truncated"
        census["failure"] = "census_limit"
        state["censusTerminal"] = True
        state["censusFrame"] = None
        _observation_disable(state, "census_limit")
        _observation_census_detach(state)


def _observation_trace(state: dict) -> Any:
    """The THREAD-LOCAL trace of ONE exact invocation.

    The trace stays inside the invoking thread, it counts EVERY event it
    handles and it never changes the product.
    """

    def trace(frame: Any, event: str, arg: Any) -> Any:
        if state["censusTerminal"]:
            return None
        try:
            if state["censusEnabled"]:
                _observation_census_entry(state, frame, event)
                if state["censusTerminal"]:
                    return None
            if state["disabled"]:
                return trace if frame is state["censusFrame"] else None
            state["events"] += 1
            observer = state["record"]["observer"]
            if state["events"] > state["eventLimit"]:
                # The event bound is EXCEEDED: the counted events
                # SATURATE at the bound plus one and they never grow
                # again because the observation is permanently disabled.
                observer["events"] = state["eventLimit"] + 1
                _observation_disable(state, "event_limit")
                return trace if frame is state["censusFrame"] else None
            observer["events"] = state["events"]
            if event == "call":
                return _observation_call(state, frame)
            if frame is not state["frame"]:
                return None
            if event == "line":
                _observation_line(state, frame)
            elif event == "exception":
                _observation_exception(state, frame, arg)
            elif event == "return":
                # The callback LIFECYCLE only: the exact bound return
                # event is entered and the callback completed after it.
                # It is NOT a proof of a normal product return.
                observer["phase"] = "return_event"
                _observation_return(state, frame, arg)
                observer["phase"] = "after_return_event"
            return trace
        except Exception:  # noqa: BLE001 - an observation never fails the owner
            _observation_disable(state, "callback_fault")
            if state["censusEnabled"]:
                _observation_census_fault(state, "callback_fault")
                _observation_census_detach(state)
            return None

    return trace


def _observation_call(state: dict, frame: Any) -> Any:
    """The CALL transition of the bound production method.

    An UNRELATED task is delegated unchanged and it never contaminates the
    target record.  A foreign frame, a foreign process, a foreign thread
    and a SECOND, a reentrant or a concurrent target call irreversibly
    invalidate the shared diagnostic evidence.
    """

    if frame.f_code is not state["code"]:
        return None
    scope = frame.f_locals
    if scope.get("task_id") != state["taskId"]:
        return None
    if scope.get("self") is not state["instance"]:
        _observation_invalidate(state, "invocation_mismatch")
        return None
    if (
        state["pid"] is None
        or os.getpid() != state["pid"]
        or state["pid"] != state["installPid"]
        or threading.get_ident() != state["thread"]
    ):
        _observation_invalidate(state, "invocation_mismatch")
        return None
    if state["frame"] is not None:
        _observation_invalidate(state, "invocation_mismatch")
        return None
    state["frame"] = frame
    state["bound"] = True
    state["record"]["observer"]["phase"] = "bound"
    state["record"]["invocation"]["bound"] = True
    state["record"]["observer"]["state"] = "observed"
    if state["censusEnabled"]:
        state["censusFrame"] = frame
        state["censusPhase"] = "bound"
    return state["trace"]


def _observation_state(
    *, code: Any, resolved: dict | None, downloader_module: Any, task_id: str,
    record: dict, event_limit: int, sample_limit: int, census_enabled: bool = False,
) -> dict:
    """The PRIVATE state of ONE observation invocation."""

    sites = [] if resolved is None else list(resolved["sites"])
    state = {
        "record": record,
        "downloader": downloader_module,
        "code": code,
        "sites": sites,
        "siteByStart": {site["start"]: site for site in sites},
        "owner": {} if resolved is None else dict(resolved["owner"]),
        "handlerRanges": [] if resolved is None else list(resolved["handlerRanges"]),
        "taskId": task_id,
        "instance": None,
        # The ACTUAL identity of the invocation is NOT known at the
        # installation: the route installs the observation on one thread
        # and the download really runs on another one.  The identity is
        # bound by the FIRST ACTUAL matching invocation.
        "installPid": os.getpid(),
        "pid": None,
        "thread": None,
        "token": None,
        "pending": None,
        "samples": 0,
        "sampleLimit": sample_limit,
        "events": 0,
        "eventLimit": event_limit,
        "frame": None,
        "bound": False,
        "disabled": False,
        "ownerEntered": False,
        "ownerActive": False,
        "trace": None,
        "censusEnabled": census_enabled,
        "censusTerminal": False,
        "censusFrame": None,
        "censusPhase": "before_binding",
        "previousTrace": None,
        "traceInstalled": False,
        "hookDetached": False,
    }
    state["trace"] = _observation_trace(state)
    return state


def install_observation_engine(
    target: Any, resolved: dict | None, *, task_id: str, record: dict,
    downloader_module: Any = None,
    event_limit: int = OBSERVATION_EVENT_LIMIT,
    sample_limit: int = OBSERVATION_SAMPLE_LIMIT,
    census_enabled: bool = False,
    census_limit: int = OBSERVATION_CENSUS_LIMIT,
) -> Any:
    """Build the DELEGATING observation of ONE invocation.

    The wrapper DELEGATES to the ACTUAL target exactly once: the result,
    the arguments, the ordering and the raised exception of the product
    are unchanged.  A prior trace REFUSES the observation and it is never
    disabled.  Every hook failure is explicit, it latches the diagnostic
    as unusable and it never blocks the product.

    The DISCLOSED overhead is one Python level callback per traced event
    of the INVOKING thread while the observation is installed.  The clock,
    the budgets, the ordering, the arguments and the output of the
    product are never changed and the observation never performs a
    second read, a second parse or a second native action.
    """

    code = getattr(target, "__code__", None)
    if type(census_enabled) is not bool or type(census_limit) is not int or not 1 <= census_limit <= OBSERVATION_CENSUS_LIMIT:
        raise ValueError("invalid experimental census configuration")
    record["census"]["enabled"] = census_enabled
    record["census"]["limit"] = census_limit
    # The ACTUAL applied bounds are RECORDED: a synthetic fault override
    # is never presented as the default bound.
    record["observer"]["eventLimit"] = event_limit
    record["observer"]["sampleLimit"] = sample_limit
    state = _observation_state(
        code=code, resolved=resolved, downloader_module=downloader_module,
        task_id=task_id, record=record, event_limit=event_limit,
        sample_limit=sample_limit, census_enabled=census_enabled,
    )
    claim_key = f"{os.getpid()}|{task_id}"

    def observed_download(self: Any, *args: Any, **kwargs: Any) -> Any:
        called_task = kwargs.get("task_id")
        if called_task is not None and called_task != state["taskId"]:
            # An UNRELATED task is delegated unchanged: it never claims,
            # never counts and it never contaminates the target record.
            return target(self, *args, **kwargs)
        if resolved is None:
            if census_enabled:
                _observation_census_fault(state, "setup_fault")
            return target(self, *args, **kwargs)
        if census_enabled or record["cutoff"]["state"] != "not_required":
            # Registration and the first claim are one short transaction. A
            # disabled primary must not hide a live census or cutoff-owner call.
            with _OBSERVATION_CLAIM_LOCK:
                active = _OBSERVATION_CLAIMS.get(claim_key) is state
                delegate = state["disabled"] and not active
                admitted = False
                if not delegate:
                    record["invocation"]["count"] += 1
                    admitted = record["invocation"]["count"] == 1 and claim_key not in _OBSERVATION_CLAIMS
                    if admitted:
                        _OBSERVATION_CLAIMS[claim_key] = state
            if delegate:
                return target(self, *args, **kwargs)
            if not admitted:
                _observation_invalidate(state, "invocation_mismatch")
                return target(self, *args, **kwargs)
        else:
            if state["disabled"]:
                return target(self, *args, **kwargs)
            record["invocation"]["count"] += 1
            if record["invocation"]["count"] > 1 or not _observation_claim(state, claim_key):
                _observation_invalidate(state, "invocation_mismatch")
                return target(self, *args, **kwargs)
        # The FIRST ACTUAL matching invocation binds the ACTUAL identity:
        # the process, the thread, the instance and the token of the
        # INVOKING thread.  The route installs the observation on one
        # thread and the real download runs on another one, so the
        # installing thread is never the bound one.
        state["pid"] = os.getpid()
        state["thread"] = threading.get_ident()
        state["instance"] = self
        state["token"] = os.urandom(8).hex()
        try:
            if state["disabled"]:
                return target(self, *args, **kwargs)
            try:
                previous = sys.gettrace()
            except Exception:  # noqa: BLE001 - a hook failure never blocks the product
                _observation_disable(state, "gettrace_fault")
                if census_enabled:
                    _observation_census_fault(state, "gettrace_fault")
                return target(self, *args, **kwargs)
            if previous is not None:
                # A PRIOR tracing policy is REFUSED and never disabled: the
                # observation stays REFUSED and the product runs unchanged.
                _observation_latch_reason(record, "prior_trace")
                record["observer"]["state"] = "refused"
                if census_enabled:
                    record["census"]["state"] = "refused"
                    record["census"]["failure"] = "prior_trace"
                record["cleanup"]["trace"]["state"] = "not_installed"
                _observation_cleanup_settle(record)
                return target(self, *args, **kwargs)
            try:
                state["previousTrace"] = previous
                sys.settrace(state["trace"])
                state["traceInstalled"] = True
            except Exception:  # noqa: BLE001 - a hook failure never blocks the product
                _observation_latch_reason(record, "install_fault")
                record["observer"]["state"] = "failed"
                record["cleanup"]["trace"]["state"] = "failed"
                record["cleanup"]["trace"]["restored"] = False
                if census_enabled:
                    _observation_census_fault(state, "install_fault")
                    _observation_census_detach(state)
                _observation_cleanup_settle(record)
                return target(self, *args, **kwargs)
            record["cleanup"]["trace"]["state"] = "installed"
            try:
                return target(self, *args, **kwargs)
            finally:
                if not state["bound"]:
                    # The OWNER was never bound by the callback: the
                    # observation saw nothing and it is unusable.
                    _observation_disable(state, "owner_unbound")
                # The trace restoration is INDEPENDENT of the wrapper
                # restoration: a failed one is never healed by the other.
                state["frame"] = None
                state["pending"] = None
                try:
                    if census_enabled:
                        if not _observation_census_detach(state):
                            raise RuntimeError("owned trace restoration unproved")
                    else:
                        reason = _observation_detach_owned_trace(state)
                        if reason != "none":
                            cutoff = record["cutoff"]
                            if cutoff["state"] != "failed":
                                cutoff.update(state="failed", events=record["observer"]["events"],
                                              failure=reason, exposure="outer_guard_only")
                            raise RuntimeError("owned trace restoration unproved")
                    if record["cleanup"]["trace"]["state"] != "failed":
                        record["cleanup"]["trace"].update(state="restored", restored=True)
                except Exception:  # noqa: BLE001 - a restore failure is explicit
                    record["cleanup"]["trace"]["state"] = "failed"
                    record["cleanup"]["trace"]["restored"] = False
                    # A FAILED restoration leaves an installed callback
                    # behind: it is disabled and it is NEVER pretended to
                    # be restored.
                    _observation_disable(state, "trace_restore_fault")
                _observation_cleanup_settle(record)
        finally:
            # ONE OUTER finally: the OWNED claim is released and every
            # transient reference is cleared on EVERY path, including the
            # paths that never installed a trace.  The product NEVER runs
            # under the claim lock.
            _observation_release_claim(state, claim_key)
            state["frame"] = None
            state["pending"] = None
            state["instance"] = None
            state["censusFrame"] = None
            if record["cutoff"]["state"] != "not_required":
                with _OBSERVATION_CLAIM_LOCK:
                    record["cutoff"]["claimReleased"] = _OBSERVATION_CLAIMS.get(claim_key) is not state
            if census_enabled:
                with _OBSERVATION_CLAIM_LOCK:
                    record["census"]["claimReleased"] = _OBSERVATION_CLAIMS.get(claim_key) is not state
                if (state["traceInstalled"] and not record["census"]["targetReturnEventSeen"]
                        and not state["censusTerminal"]):
                    _observation_census_fault(state, "owner_unbound")
                _observation_cleanup_settle(record)

    return observed_download


def install_download_observation(
    downloader_module: Any, *, task_id: str, record: dict,
    event_limit: int = OBSERVATION_EVENT_LIMIT,
    sample_limit: int = OBSERVATION_SAMPLE_LIMIT,
    census_enabled: bool = False,
) -> Any:
    """Install the DELEGATING observation of ONE download invocation.

    The observation wraps the ACTUAL ``_download_video_file`` of the HELD
    production and it resolves the observed sites from the production
    source itself.  A resolver failure is an explicit setup failure: the
    product still runs unchanged and the diagnostic is unusable.
    """

    production = downloader_module.YtDlpMediaDownloader._download_video_file
    try:
        resolved = _observation_resolve_sites(downloader_module)
    except Exception:  # noqa: BLE001 - a setup failure never blocks the product
        resolved = None
        _observation_latch_reason(record, "setup_fault")
        record["observer"]["state"] = "failed"
    observed = install_observation_engine(
        production, resolved, task_id=task_id, record=record,
        downloader_module=downloader_module, event_limit=event_limit,
        sample_limit=sample_limit, census_enabled=census_enabled,
    )
    downloader_module.YtDlpMediaDownloader._download_video_file = observed
    return production


def install_download_boundary(
    *,
    work: Path,
    tool_path: Path,
    on_download: object | None = None,
    wait_for: Path | None = None,
    ready_for: Path | None = None,
    single_container: bool = False,
    single_av: bool = False,
    single_av_explicit_none: bool = False,
    ambiguous_streams: bool = False,
    unsupported_video: bool = False,
    mixed_representations: bool = False,
    dishonest_video: bool = False,
) -> dict[str, object]:
    """Double the DOWNLOAD transport of the REAL downloader class.

    The seam is the PHYSICAL SPAWN of the downloader, not its ``_run``: the
    production ``_run`` executes unchanged, it owns the real process group,
    the real deadline and the real stop checks.  Only the child that is
    spawned is the owned transport.

    The PRODUCTION command of ``_download_video_file`` and the PRODUCTION
    command of ``acquire_video_section`` are kept: the same pinned tool,
    the same ``--output``, the same ``--ffmpeg-location`` (the remux
    observer wrapper), the same facts descriptor and the same merge.  Only
    the network transport answers, with the authored media pair.

    GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the CAPTURED production command
    is executed with an EXPLICIT guarded ``-c`` bootstrap in the SAME
    guarded child: the captured executable, the captured entry string
    UNCHANGED, the original argv, the forwarded owner environment and the
    INHERITED working directory.  The argument list is never
    reconstructed, the production entry is never called directly and NO
    second ``sitecustomize`` is installed: the qualified guard keeps the
    startup.  The ONLY addition is the DISCLOSED transport bootstrap,
    which installs the authored transport ONLY AFTER the production
    loader's own archive, origin and hook verification succeeded.  Every
    yt_dlp module must be absent IMMEDIATELY before that loader entry,
    no fixture tool path is inserted, the loader is called exactly once
    with its failure propagated unchanged and the IDENTICAL tool and hooks
    are returned.

    The DIRECT command is the pinned archive: the qualified interpreter
    starts the guarded bootstrap, the OWNED archive is verified against
    the frozen bytes and digest, the cold absence of every yt_dlp module
    is recorded BEFORE the preload, the archive is the ONLY tool-path
    addition, the module origins are validated, the LOGICAL argv is the
    captured archive path with the captured tail and the ACTUAL archive
    runs as the tool entry.  The physical executable of the captured
    command is NOT preserved and no equivalence is claimed.
    An UNKNOWN download command REFUSES: it never falls through to the real
    transport.  The known local ffmpeg and ffprobe calls keep the REAL spawn
    with their original constraints.

    The optional ``on_download`` hook fires when the transport has ANSWERED
    the media.  It exists so that a CONTROLLED clock can place a natural
    expiry exactly between the download and the early handoff commit; it
    performs no work of its own.

    The returned handle carries the CALL COUNTER of the doubled transport:
    it is the call-level evidence of whether a later visual use of the same
    acquisition was served from the cache or triggered a new download.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders import yt_dlp as downloader_module

    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    # The DISHONEST declaration carries the REAL unsupported bytes under a
    # SUPPORTED declaration: the media encoding is the unsupported one in
    # both routes.
    media = build_owned_media(
        work, ambiguous_streams=ambiguous_streams,
        unsupported_video=unsupported_video or dishonest_video,
    )
    if mixed_representations:
        # The SECOND owned authored clip: the preferred unsupported
        # representation carries the REAL unsupported MPEG-4 bytes.  It is
        # a genuinely different media with its own digest and it is never a
        # second label of the supported clip.
        media["unsupportedVideo"] = build_owned_media(
            work / "unsupported-variant", unsupported_video=True)["video"]
    tool_path = Path(tool_path)
    original_spawn = downloader_module.YtDlpMediaDownloader._spawn_process
    original_close_owned_group = downloader_module.YtDlpMediaDownloader._close_owned_group
    counter = {"calls": 0}
    probes = {"networkCallRefused": False, "unknownUrlRefused": False}
    owned_pids: list[int] = []
    # EVERY actual birth of THIS boundary: the owned transports AND the
    # known native tools.  The terminal custody fact of every one of them
    # is emitted after the production _run's real cleanup.
    transports: list[Any] = []

    def observing_close_owned_group(cls, process):
        # The ACTUAL cleanup result of the production owner is retained:
        # it never rewrites the original product return or exception.
        failure = original_close_owned_group(process)
        try:
            _custody_cleanup_observed(process, failure)
        except (OSError, ValueError, AttributeError, KeyError, IndexError):
            # An OBSERVATION failure never fails the owner, but a
            # programming defect of the observation is never hidden here.
            pass
        return failure

    downloader_module.YtDlpMediaDownloader._close_owned_group = classmethod(
        observing_close_owned_group,
    )

    def boundary(self, command, *, env, stdin, stdout, stderr, text, bufsize=-1):
        # The CAPTURED production command: it is executed UNCHANGED and
        # its arguments are never reconstructed.
        captured = [str(part) for part in command]
        arguments = list(captured)
        if "--tool" in arguments:
            mode = "selected"
            arguments = arguments[arguments.index("--tool"):]
            bvid = arguments[arguments.index("--bvid") + 1]
            playback_unit = arguments[arguments.index("--cid") + 1]
        elif arguments and Path(arguments[0]).name == "yt-dlp":
            mode = "direct"
            arguments = arguments[1:]
            bvid = FIXTURE_BVID
            playback_unit = FIXTURE_PLAYBACK_UNIT
        elif arguments and Path(arguments[0]).name in {"ffmpeg", "ffprobe"}:
            # The known local tools keep the REAL spawn with the original
            # constraints: the EXACT arguments are delegated to the
            # ORIGINAL spawn seam and nothing about them changes.
            process = original_spawn(
                self, command, env=env, stdin=stdin, stdout=stdout, stderr=stderr,
                text=text, bufsize=bufsize,
            )
            # The ACTUAL known downloader-tool spawn is a CUSTODY birth:
            # the returned identity and the recorded group are captured at
            # the successful ORIGINAL spawn and never fetched later.
            _custody_spawn(process, owner="downloader_tool", run_driven=_run_active(self))
            _record_downloader_tool_spawn(process, command, bufsize)
            # The native birth is REGISTERED: the per-call sweep of the
            # production _run reaches it as well.
            transports.append(process)
            return process
        else:
            # An UNKNOWN download command refuses: it never falls through to
            # the real transport.
            raise AssertionError("the owned transport boundary refuses an unknown download command")
        counter["calls"] += 1
        invocation = {
            "mode": mode,
            # The CAPTURED production argv of THIS download.
            "args": captured,
            "runtimeRoot": str(RUNTIME_ROOT),
            "toolPath": str(tool_path),
            "toolSha256": _frozen_tool_sha256(),
            # The INDEPENDENT expected production source of the selected
            # module: the reviewed binding of the controller, never a
            # runtime measurement of the current source.
            "expectedSelectedModulePath": EXPECTED_SELECTED_MODULE_RELATIVE_PATH,
            "expectedSelectedModuleSha256": EXPECTED_SELECTED_MODULE_SHA256,
            # The QUALIFIED expected binding of the operator guard and the
            # owned validation root of its disabled allocations.
            "expectedGuardPath": _expected_guard_path(),
            "expectedGuardSha256": EXPECTED_GUARD_SHA256,
            "expectedGuardVersion": EXPECTED_GUARD_VERSION,
            "validationRoot": os.environ.get(OPERATOR_VALIDATION_ROOT_VARIABLE) or "",
            "portal": authored_portal_documents(
                bvid, playback_unit, single_container=single_container,
                single_av=single_av, single_av_explicit_none=single_av_explicit_none,
                unsupported_video=unsupported_video,
                mixed_representations=mixed_representations,
                dishonest_video=dishonest_video,
            ),
            "media": media,
        }
        if _ACTIVE_NATIVE_OBSERVATION is not None:
            invocation["nativeObservation"] = True
            _bind_native_observation(captured)
        if wait_for is not None:
            invocation["waitFor"] = str(wait_for)
        if ready_for is not None:
            invocation["readyPath"] = str(ready_for)
        invocation_path = work / f"invocation-{counter['calls']}.json"
        invocation_path.write_text(json.dumps(invocation), encoding="utf-8")
        probes_path = work / f"invocation-{counter['calls']}.probes.json"
        facts_path = work / f"invocation-{counter['calls']}.facts.json"
        # The THREE layers stay SEPARATE: the OWNER environment of the
        # captured command, the DELIBERATE instrumentation delta of the
        # guarded bootstrap and the ACTUAL guarded environment of the
        # child.  The guard's PYTHONPATH is a GUARD rewrite and the owned
        # HOME and config rewrites of the guard are never the unchanged
        # owner environment.
        child_env = dict(env)
        delta: dict[str, str] = {}
        guard_root = os.environ.get(OPERATOR_GUARD_ROOT_VARIABLE)
        if guard_root:
            child_env["PYTHONPATH"] = guard_root
            delta["PYTHONPATH"] = guard_root
        bootstrap_env = {
            "NAVIA_B6_FIXTURE_MODE": mode,
            # The CAPTURED executable of the command: the direct route
            # binds its executed archive to it.
            "NAVIA_B6_FIXTURE_CAPTURED_EXECUTABLE": captured[0],
            "NAVIA_B6_FIXTURE_INVOCATION": str(invocation_path),
            "NAVIA_B6_FIXTURE_PROBES": str(probes_path),
            "NAVIA_B6_FIXTURE_FACTS": str(facts_path),
        }
        if mode == "selected":
            # The CAPTURED entry string and the CAPTURED argv travel to
            # the bootstrap UNCHANGED and the CAPTURED executable starts
            # it.
            bootstrap_env["NAVIA_B6_FIXTURE_ENTRY"] = captured[2]
            bootstrap_env["NAVIA_B6_FIXTURE_ARGV"] = json.dumps(captured[3:])
            bootstrap_env["NAVIA_B6_FIXTURE_RUNTIME_ROOT"] = str(RUNTIME_ROOT)
            # The OWNED archive of the selected command: the bootstrap
            # verifies its frozen bytes and digest before it is ever
            # preloaded.
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE"] = str(tool_path)
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE_BYTES"] = str(_frozen_tool_bytes())
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE_SHA256"] = _frozen_tool_sha256()
            child = [captured[0], "-c", DOWNLOAD_TRANSPORT_BOOTSTRAP]
        else:
            # The DIRECT command is the pinned archive: the QUALIFIED
            # interpreter starts the guarded bootstrap and the ACTUAL
            # archive runs as the tool entry.  The physical executable of
            # the captured command is NOT preserved and no equivalence is
            # claimed.
            bootstrap_env["NAVIA_B6_FIXTURE_ARGV"] = json.dumps(captured[1:])
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE"] = str(tool_path)
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE_BYTES"] = str(_frozen_tool_bytes())
            bootstrap_env["NAVIA_B6_FIXTURE_ARCHIVE_SHA256"] = _frozen_tool_sha256()
            child = [sys.executable, "-c", DOWNLOAD_TRANSPORT_BOOTSTRAP]
        child_env.update(bootstrap_env)
        delta.update(bootstrap_env)
        # The OWNER command, the OWNER environment and the OWNER working
        # directory are recorded SEPARATELY from the physical bootstrap
        # command and from the child's ACTUAL facts.
        _record(
            "download_owner",
            argv=list(captured),
            environmentKeys=sorted(env),
            environment={key: env[key] for key in sorted(env)},
            workingDirectory=os.getcwd(),
        )
        _record(
            "download_instrumentation",
            bootstrapArgv=list(child),
            deltaKeys=sorted(delta),
            deltaValues={key: delta[key] for key in sorted(delta)},
        )
        process = subprocess.Popen(
            child,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=text,
            bufsize=bufsize,
            # GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the PRODUCTION launch
            # conditions reach the selected-download composition.  The
            # environment of the production owner is FORWARDED as it was
            # received: the child never inherits the test parent's
            # environment.  The working directory is INHERITED exactly
            # like the production spawn and it is never forced.  The
            # DISCLOSED transport bootstrap is the ONLY addition: the
            # guard's PYTHONPATH and the owned bootstrap variables.
            env=child_env,
            start_new_session=True,
        )
        # The COMPLETION observer is wired to the REAL process: it fires
        # once after the actual process success and never on a cancellation
        # or a failure.
        handle = _OwnedTransportProcess(
            process, probes, probes_path, on_complete=on_download, arguments=arguments,
            facts_path=facts_path, on_collected=_observe_network_answer,
        )
        owned_pids.append(int(process.pid))
        transports.append(handle)
        # The ACTUAL successful spawn is a CUSTODY birth: the detached
        # group is captured here and never fetched later.
        _custody_spawn(process, owner="fixture_transport", run_driven=_run_active(self))
        return handle

    downloader_module.YtDlpMediaDownloader._spawn_process = boundary

    # The REAL selected-source observation of the downloader.  The formats
    # document and the single document are the DOWNLOADER's OWN observation
    # of the representations it really selected: they are never a label of
    # this fixture.
    original_run = downloader_module.YtDlpMediaDownloader._run

    def run(self, command, **kwargs):
        # The REAL downloader result and its exception are UNCHANGED: the
        # observation is made after the call and it can never manufacture a
        # failure.
        before = len(transports)
        self._navia_owner_run_active = True
        try:
            completed = original_run(self, command, **kwargs)
        finally:
            self._navia_owner_run_active = False
            # The TERMINAL custody fact is emitted AFTER the production
            # _run's REAL cleanup: the run outcome and the cleanup result
            # are BOTH retained, the EXACT terminal happens ONCE per birth
            # and neither of them rewrites the original product return or
            # exception.
            for handle in transports[before:]:
                try:
                    _custody_terminal(handle)
                except (OSError, ValueError, AttributeError, KeyError, IndexError):
                    # An OBSERVATION failure never fails the owner, but a
                    # programming defect of the observation is never
                    # hidden by this catch.
                    pass
        try:
            stdout = getattr(completed, "stdout", "") or ""
            _record("selected_source", **_selected_source_facts(stdout, command))
        except Exception:  # noqa: BLE001 - an observation never fails the owner
            pass
        return completed

    downloader_module.YtDlpMediaDownloader._run = run
    return {
        "counter": counter,
        "probes": probes,
        "ownedPids": owned_pids,
        # The ACTUAL digests of the OWNED authored clips: two variants are
        # two different media and the digests prove it.  No path, no URL
        # and no content is retained.
        "mediaDigests": {
            key: _sha256_file(Path(path)) for key, path in sorted(media.items())
        },
    }


def _projection_lines(stdout: str, prefix: str) -> list[str]:
    """The bounded raw projection lines of ONE prefix."""

    return [
        line for line in (stdout or "").splitlines()
        if line.startswith(prefix)
    ][:64]


def _projection_parse_class(lines: list[str], prefix: str) -> str:
    """The parse class of the OBSERVED projection.

    ``absent`` never printed, ``duplicate`` printed more than once,
    ``malformed`` printed once and could not be parsed and ``parsed``
    printed once and parsed.  The strict duplicate-rejecting owner is the
    only parser: a projection with a duplicate key is malformed and it is
    never repaired.
    """

    from navia_runtime.modules.media_companion.display_representation.contracts import (
        strict_json_loads,
    )

    if not lines:
        return "absent"
    if len(lines) > 1:
        return "duplicate"
    try:
        strict_json_loads(lines[0][len(prefix):])
    except (TypeError, ValueError, RecursionError):
        return "malformed"
    return "parsed"


def _projection_document(lines: list[str], parse_class: str, prefix: str) -> object | None:
    """The parsed projection document, or None when it is not one."""

    from navia_runtime.modules.media_companion.display_representation.contracts import (
        strict_json_loads,
    )

    if parse_class != "parsed":
        return None
    try:
        return strict_json_loads(lines[0][len(prefix):])
    except (TypeError, ValueError, RecursionError):
        return None


def _command_identity(command: object) -> object | None:
    """The IDENTITY of the ACTUAL selection command, or None.

    The values are the OWN arguments of the real command: the same tuple
    the downloader handed to the selected-source owner.  Nothing is
    guessed and a command that carries no identity has none.
    """

    try:
        arguments = [str(part) for part in command]

        def value(name: str) -> str:
            return arguments[arguments.index(name) + 1]

        from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity

        return MediaIdentity(
            "bilibili", value("--bvid"), value("--cid"), value("--part"),
            int(value("--part-index")), int(value("--part-count")),
            float(value("--duration-seconds")),
        )
    except Exception:  # noqa: BLE001 - a command without an identity has none
        return None


def _selected_source_facts(stdout: str, command: object) -> dict[str, object]:
    """The ACTUAL per-download structural facts of ONE downloader call.

    Every value is a fixed enum, a count or a boolean: no raw stdout, no
    format id, no codec value, no path and no content.  The chosen
    representations and the admission of the selected source are the
    DOWNLOADER's OWN decisions: its real parser and its real
    selected-source owners are called unchanged, so the observation is
    never a local normalization of the projection.

    The facts are PER CALL: a counted summary never hides a zero-length
    projection and an unrelated extraction call is never relabelled as a
    selection.
    """

    from navia_runtime.modules.media_companion.acquisition.downloaders import (
        yt_dlp as downloader_module,
    )

    formats_lines = _projection_lines(stdout, "NAVIA_FORMATS:")
    single_lines = _projection_lines(stdout, "NAVIA_SINGLE:")
    source_lines = _projection_lines(stdout, "NAVIA_SOURCE_ID:")
    formats_parse = _projection_parse_class(formats_lines, "NAVIA_FORMATS:")
    single_parse = _projection_parse_class(single_lines, "NAVIA_SINGLE:")
    source_parse = _projection_parse_class(source_lines, "NAVIA_SOURCE_ID:")
    formats_document = _projection_document(formats_lines, formats_parse, "NAVIA_FORMATS:")
    single_document = _projection_document(single_lines, single_parse, "NAVIA_SINGLE:")

    unparsed = formats_parse in {"malformed", "duplicate"}
    if formats_document is None:
        formats_type = "absent" if formats_parse == "absent" else (
            "unparsed" if unparsed else "not_list")
        formats_count = 0
        formats_list_class = formats_type
    elif isinstance(formats_document, list):
        formats_type = "list"
        formats_count = len(formats_document)
        formats_list_class = (
            "empty" if formats_count == 0 else "single" if formats_count == 1 else "multiple")
    else:
        formats_type = "not_list"
        formats_count = 0
        formats_list_class = "not_list"

    unparsed_single = single_parse in {"malformed", "duplicate"}
    if single_document is None:
        single_type = "absent" if single_parse == "absent" else (
            "unparsed" if unparsed_single else "not_object")
        single_audio_class = single_type
    elif isinstance(single_document, dict):
        single_type = "object"
        if "acodec" not in single_document:
            single_audio_class = "field_absent"
        elif single_document.get("acodec") is None:
            single_audio_class = "null"
        elif single_document.get("acodec") == "none":
            single_audio_class = "explicit_none"
        else:
            single_audio_class = "named"
    else:
        single_type = "not_object"
        single_audio_class = "not_object"

    version = downloader_module.YtDlpMediaDownloader._selected_source_version(stdout)
    if version == "navia-selected-source/internal-v1":
        version_class = "v1"
    elif version == "navia-selected-source/internal-v2":
        version_class = "v2"
    elif version is None:
        version_class = "absent" if source_parse == "absent" else "unparsed"
    else:
        version_class = "unknown"

    # The ACTUAL owner's decision: the chosen representations and the
    # admission of the selected source are never computed here.
    chosen = downloader_module.YtDlpMediaDownloader._selected_format_documents(stdout)
    identity = _command_identity(command)
    admission = "unavailable"
    id_agreement = None
    profile_eligible = None
    if identity is not None:
        if version_class == "v2":
            # The ACTUAL source/part/selected-ID agreement is INDEPENDENT of
            # the profile's OTHER constraints: matching ids with an
            # ineligible profile are a TRUE agreement and never a false
            # one.  An agreement that was not evaluated stays null.
            id_agreement = (
                downloader_module.YtDlpMediaDownloader._selected_source_identity_agrees(
                    stdout, identity, chosen,
                )
            )
            profile_eligible = (
                downloader_module.YtDlpMediaDownloader._selected_source_profile(
                    stdout, identity, chosen,
                ) is not None
            )
            # The ADMISSION of the versioned record is its PROFILE
            # admission: matching ids with an ineligible profile are a
            # REFUSED record and never an admitted one.
            admission = (
                "admitted" if profile_eligible else "refused"
            )
        elif version_class == "v1":
            id_agreement = bool(
                downloader_module.YtDlpMediaDownloader._selected_source_agrees(
                    stdout, identity, chosen,
                )
            )
            admission = "admitted" if id_agreement else "refused"
        else:
            # A document that is not an admitted version is never admitted.
            admission = "refused"

    if chosen is None:
        chosen_branch = "none"
        outcome = (
            "no_selection_projection" if not formats_lines and not single_lines
            else "selection_refused"
        )
        representation_count = 0
        video_count = 0
        audio_count = 0
    else:
        representation_count = len(chosen)
        if formats_type == "list" and formats_count:
            chosen_branch = "formats"
        elif formats_type == "list" and single_lines:
            chosen_branch = "single_sentinel"
        else:
            chosen_branch = "none"
        video_count = sum(
            1 for item in chosen
            if isinstance(item, dict) and _representation_has_codec(item.get("vcodec"))
        )
        audio_count = sum(
            1 for item in chosen
            if isinstance(item, dict) and _representation_has_codec(item.get("acodec"))
        )
        outcome = (
            "separate_representations" if representation_count > 1
            else "single_representation"
        )
    return {
        "outcome": outcome,
        "representationCount": representation_count,
        "videoRepresentations": video_count,
        "audioRepresentations": audio_count,
        "formatsOccurrences": len(formats_lines),
        "formatsParseClass": formats_parse,
        "formatsTypeClass": formats_type,
        "formatsCount": formats_count,
        "formatsListCountClass": formats_list_class,
        "singleOccurrences": len(single_lines),
        "singleParseClass": single_parse,
        "singleTypeClass": single_type,
        "singleAudioFieldClass": single_audio_class,
        "sourceRecordOccurrences": len(source_lines),
        "sourceRecordParseClass": source_parse,
        "sourceRecordVersion": version_class,
        "sourceRecordAdmission": admission,
        "selectedIdAgreement": id_agreement,
        "profileEligible": profile_eligible,
        "chosenBranch": chosen_branch,
    }


def _representation_has_codec(value: object) -> bool:
    """TRUE when a codec names a REAL stream.

    The producer writes ``none`` for a stream the representation does not
    carry: ``none`` is never a stream.
    """

    return isinstance(value, str) and value.strip() not in {"", "none"}


def install_portal_http_boundary(*, subtitles: bool) -> None:
    """Double the PORTAL HTTP transport of the real Bilibili acquirer.

    The identity lookup, the subtitle discovery and the subtitle body are
    answered with the authored documents of the REQUESTED source.  The route
    selection, the artifact write and the transcript projection stay real.
    """

    import httpx

    from navia_runtime.modules.media_companion.acquisition.bilibili import acquirer as acquirer_module

    sources = {
        FIXTURE_BVID: FIXTURE_PLAYBACK_UNIT,
        OTHER_BVID: OTHER_PLAYBACK_UNIT,
    }

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "/x/web-interface/view" in url:
            parameters = request.url.params
            bvid = parameters.get("bvid") or FIXTURE_BVID
            playback_unit = sources.get(bvid, FIXTURE_PLAYBACK_UNIT)
            documents = authored_portal_documents(bvid, playback_unit)
            return httpx.Response(200, json=documents["documents"]["identity"])
        if "/x/player/wbi/v2" in url:
            rows = []
            if subtitles:
                rows = [{
                    "id_str": "1", "lan": "ai-zh", "lan_doc": "中文（自动生成）",
                    "subtitle_url": "//aisubtitle.hdslb.com/bfs/ai_subtitle/owned.json",
                }]
            return httpx.Response(200, json={"code": 0, "data": {"subtitle": {"subtitles": rows}}})
        if "aisubtitle.hdslb.com" in url:
            return httpx.Response(200, json=AUTHORED_SUBTITLE_BODY)
        return httpx.Response(404, json={"code": -404, "message": "owned fixture"})

    original_init = acquirer_module.BilibiliMediaAcquirer.__init__

    def __init__(self, *args, **kwargs):
        kwargs["client"] = httpx.Client(
            transport=httpx.MockTransport(handler), follow_redirects=False,
        )
        original_init(self, *args, **kwargs)

    acquirer_module.BilibiliMediaAcquirer.__init__ = __init__


def install_controlled_clock(service: object, *, start: float = 1000.0) -> dict[str, object]:
    """Replace ONLY the transcript service module's time dependency.

    The process global clock is NOT touched: the threads, the guards and the
    test timeouts keep the real time.  The proxy advances only when the case
    advances it, so a budget is exhausted WITHOUT sleeping for the limit.
    """

    from navia_runtime.modules.media_companion.acquisition import (
        transcript_service as service_module,
    )

    class ControlledClock:
        """A monotonic clock that only moves when the case moves it."""

        def __init__(self) -> None:
            self.now = float(start)

        def monotonic(self) -> float:
            return self.now

        def sleep(self, seconds: float) -> None:
            self.now += float(seconds)

        def advance(self, seconds: float) -> None:
            self.now += float(seconds)

    clock = ControlledClock()
    original = service_module.time
    service_module.time = clock
    return {
        "clock": clock,
        "restore": lambda: setattr(service_module, "time", original),
    }


def observe_lock_held(lock: object, *, timeout: float = 5.0) -> bool:
    """True when ANOTHER thread cannot take the lock: the lock is HELD.

    The observation runs in its OWN thread: a same-thread re-acquire of a
    re-entrant lock ALWAYS succeeds and would prove nothing.  Only the
    thread that actually acquired the lock releases it.  A timeout FAILS:
    an unknown observation is never a positive.
    """

    from threading import Thread

    outcome: dict[str, object] = {"acquired": None}

    def probe() -> None:
        acquired = lock.acquire(blocking=False)
        outcome["acquired"] = acquired
        if acquired:
            lock.release()

    worker = Thread(target=probe, daemon=True)
    worker.start()
    worker.join(timeout=timeout)
    if worker.is_alive() or outcome["acquired"] is None:
        raise AssertionError("the lock observation did not complete")
    return outcome["acquired"] is False


def frozen_pinned_tool_path() -> Path:
    """The FROZEN pinned tool of the product, read only.

    The path is the INSTALLED frozen catalog entry.  It is never a default
    root fallback and the tool hash is never changed.
    """

    from navia_runtime.modules.media_companion.dependencies import catalog

    return (
        REPO_ROOT
        / ".navia"
        / "managed-tools"
        / "versions"
        / "yt-dlp"
        / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256
        / "yt-dlp"
    )


def install_observing_provider(
    service: object,
    *,
    calls: list[str] | None = None,
    lane_holder: object | None = None,
    load_hook: object | None = None,
    transcribe_hook: object | None = None,
    close_hook: object | None = None,
    fail_load: bool = False,
    fail_close: bool = False,
) -> dict[str, object]:
    """Bind the REAL transcript service to an OBSERVING provider.

    The substitute performs the REAL transcription of the REAL staged WAV
    and records what the service ACTUALLY did: the load, the transcribe and
    the close counts, their order, and whether the native lane was still
    HELD while the provider was closed.  The service, its stager, its
    validation, its budget and its cleanup owners are NOT replaced.

    The provider is installed on the class the SERVICE actually
    instantiates and it is restored by the caller.
    """

    import hashlib

    from navia_runtime.modules.media_companion.asr.provider import (
        AsrProviderError,
        RawAsrTranscript,
    )

    record = calls if calls is not None else []
    # The task root of the PROOF stager: the auxiliary proof stages there.
    # The primary stager is NOT read: it owns a different input.
    proof_stager = service._proof_stager or service._stager  # noqa: SLF001
    default_task_root = Path(proof_stager.tasks_root)  # noqa: SLF001 - the real stager owns it

    class ObservingProvider:
        provider_id = "funasr_edge_local"
        loaded = False

        def __init__(self, model_root=None, task_root=None, model_id=None, **kwargs):
            self.model_root = model_root
            # The REAL ASR task root of the service: the substitute reads
            # the staged bytes from it.
            self.task_root = task_root or default_task_root
            self.model_id = model_id or "funasr-sensevoice-small-q8"

        def load(self):
            record.append("load")
            ObservingProvider.loaded = True
            if lane_holder is not None:
                record.append(f"lane-held-at-load:{observe_lock_held(lane_holder)}")
            if load_hook is not None:
                load_hook()
            if fail_load:
                raise AsrProviderError("V3_ASR_PROCESS_FAILED", "owned load failure")

        def transcribe(self, audio, *, timeout, cancel_event):
            record.append("transcribe")
            # The REAL staged WAV is read: the substitute consumes it.  The
            # path comes from the task root THIS provider holds, which is
            # the PROOF stager's root.  The consumed digest is recorded ONLY
            # after the read succeeded.
            path = self.task_root / audio.task_id / audio.relative_path
            payload = path.read_bytes()
            self.consumed_sha256 = hashlib.sha256(payload).hexdigest()
            record.append(f"consumed:{self.consumed_sha256}")
            if transcribe_hook is not None:
                transcribe_hook(path)
            return RawAsrTranscript(
                provider_id=self.provider_id,
                model_id=self.model_id,
                task_id=audio.task_id,
                format="srt",
                text=AUTHORED_TRANSCRIPT_SRT,
                elapsed_seconds=0.1,
                vad_segment_count=len(AUTHORED_TRANSCRIPT_SEGMENTS),
            )

        def close(self):
            record.append("close")
            if lane_holder is not None:
                record.append(f"lane-held-at-close:{observe_lock_held(lane_holder)}")
            if close_hook is not None:
                close_hook()
            if fail_close:
                raise AsrProviderError("V3_ASR_PROCESS_FAILED", "owned close failure")

    return {"provider": ObservingProvider, "calls": record}


class PinnedAccess:
    """A REAL access owner over a REAL pinned selected lease for ONE task.

    The EXISTING interfaces are used: the real channel store issues the
    channel, the real lease store issues the lease and the real access owner
    selects and resolves it.  The lease is pinned to the task, so exactly ONE
    authority is selected and the legacy direct list is never needed.
    """

    def __init__(self, owner, leases, lease_id, revocation_token):
        self.owner = owner
        self.leases = leases
        self.lease_id = lease_id
        self.revocation_token = revocation_token

    def expire(self) -> None:
        """The pinned lease expires NATURALLY."""

        self.leases._expire_lease(self.lease_id)  # noqa: SLF001 - the expiry is the subject

    def revoke(self) -> dict:
        """The ORIGINAL token revokes the pinned lease."""

        return self.leases.revoke(self.lease_id, self.revocation_token)


def compose_pinned_access_owner(
    task_id: str,
    *,
    root: Path,
    adapter_id: str = "bilibili",
    issue_lease: bool = True,
    authority_epoch: Any = None,
) -> PinnedAccess:
    """Compose the REAL access owner and its REAL pinned selected lease.

    With ``issue_lease=False`` the owner holds NO lease and the selection
    fails exactly like a task whose lease is missing.
    """

    from navia_runtime.modules.media_companion.bilibili_policy import (
        BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,
        BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY,
    )
    from navia_runtime.modules.media_companion.credential_transport import (
        CredentialAccessOwner,
        CredentialChannelStore,
        CredentialLeaseStore,
    )
    from navia_runtime.modules.media_companion.portal_settings import (
        MediaPortalSettingsStore,
    )
    from navia_runtime.modules.media_companion.vision.provider_settings import (
        MemorySecretStore,
    )

    transport = BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY
    envelope = BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY
    channels = CredentialChannelStore(policies=(transport,))
    leases = CredentialLeaseStore(policies=(envelope,))
    persistent = MediaPortalSettingsStore(
        root / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    owner = CredentialAccessOwner(
        leases=leases,
        persistent=persistent,
        # The authority epoch is the REAL one of the store that owns the
        # task: a default epoch of zero is a DIFFERENT authority and never
        # a relaxed fence.
        **({"authority_epoch": authority_epoch} if authority_epoch is not None else {}),
    )
    if not issue_lease:
        return PinnedAccess(owner, leases, "", "")
    metadata = {
        "taskId": task_id,
        "adapterId": adapter_id,
        "policyId": transport.policy_id,
        "policyRevision": transport.policy_revision,
        "browserSessionBindingSha256": "2" * 64,
        "credentialNameSetSha256": transport.credential_name_set_sha256,
    }
    _token, channel = channels.issue(metadata, "chrome-extension://" + "b" * 32)
    payload = {
        "schemaVersion": envelope.envelope_schema_version,
        "envelopeId": "pce_" + "9" * 32,
        "channelId": channel["channelId"],
        "taskId": channel["taskId"],
        "adapterId": channel["adapterId"],
        "sessionAdapterId": envelope.session_adapter_id,
        "policyId": channel["policyId"],
        "policyRevision": channel["policyRevision"],
        "browserSessionBindingSha256": channel["browserSessionBindingSha256"],
        "credentialNameSetSha256": channel["credentialNameSetSha256"],
        "issuedAt": channel["issuedAt"],
        "expiresAt": channel["expiresAt"],
        "credentials": [
            {
                "name": "SESSDATA",
                "value": "synthetic-local-value",
                "domain": ".bilibili.com",
                "path": "/",
                "secure": True,
                "httpOnly": True,
                "sameSite": "no_restriction",
                "expirationDate": None,
            }
        ],
    }
    revocation_token, public = leases.issue(channel, payload)
    return PinnedAccess(owner, leases, str(public["leaseId"]), str(revocation_token))


def install_asr_availability_boundary(model_id: str = "funasr-sensevoice-small-q8") -> None:
    """Double the ASR MODEL AVAILABILITY delegate.

    The delegate reports the effective model as available.  This is an
    AUTHORED input: it proves nothing about a real model installation and
    nothing about model accuracy.
    """

    from navia_runtime.modules.media_companion.asr import model_manager

    original_settings = model_manager.AsrModelManager.settings
    original_catalog = model_manager.AsrModelManager.catalog

    def settings(self):
        # The REAL settings shape with the AUTHORED availability of the
        # effective model.  No model file is read and none is claimed.
        document = original_settings(self)
        document["effectiveModelId"] = model_id
        document["fallbackActive"] = False
        document["fallbackReason"] = None
        return document

    def catalog(self):
        document = original_catalog(self)
        for model in document.get("models", []):
            if model.get("modelId") == model_id:
                model["installation"] = {"state": "ready"}
        return document

    def model_path(self, model_id_value, *args, **kwargs):
        if model_id_value == model_id:
            return Path("/owned/model/placeholder-not-read")
        return None

    model_manager.AsrModelManager.settings = settings
    model_manager.AsrModelManager.catalog = catalog
    model_manager.AsrModelManager.model_path = model_path


def install_asr_provider_boundary(default_model_id: str = "funasr-sensevoice-small-q8") -> None:
    """Double the ASR FACTORY/LOAD/INFERENCE boundary.

    The substitute loads no model and transcribes the REAL staged WAV: it
    reads the bytes the real stager wrote and hashes them.
    """

    from navia_runtime.modules.media_companion import asr as asr_package
    from navia_runtime.modules.media_companion.asr import funasr_llamacpp
    from navia_runtime.modules.media_companion.asr.provider import RawAsrTranscript

    class ModelFreeAsrProvider:
        provider_id = "funasr_edge_local"
        loaded = False

        def __init__(self, model_root=None, task_root=None, model_id=None, **kwargs):
            self.model_root = model_root
            self.task_root = task_root
            self.model_id = model_id or default_model_id

        def load(self):
            # No model is loaded and no model file is read.
            ModelFreeAsrProvider.loaded = True

        def transcribe(self, audio, *, timeout, cancel_event):
            path = Path(self.task_root) / audio.task_id / audio.relative_path
            payload = path.read_bytes()
            self.consumed_sha256 = hashlib.sha256(payload).hexdigest()
            return RawAsrTranscript(
                provider_id=self.provider_id, model_id=self.model_id, task_id=audio.task_id,
                format="srt",
                text=AUTHORED_TRANSCRIPT_SRT,
                elapsed_seconds=0.1, vad_segment_count=len(AUTHORED_TRANSCRIPT_SEGMENTS),
            )

        def close(self):
            return None

    funasr_llamacpp.FunAsrLlamaCppProviderAdapter = ModelFreeAsrProvider
    asr_package.FunAsrLlamaCppProviderAdapter = ModelFreeAsrProvider
    return ModelFreeAsrProvider


#: The exact guard version this batch supports.
SUPPORTED_OPERATOR_GUARD_VERSION = "codex-operational-v2"

#: The environment variable through which the independently reviewed private
#: wrapper supplies the expected identity of the guard source.  This batch
#: only CONSUMES the value: it is never generated, signed, set or defaulted
#: here, and computing a digest is NOT source approval.
OPERATOR_GUARD_SOURCE_BINDING_VARIABLE = "NAVIA_VALIDATION_GUARD_SOURCE_SHA256"
OPERATOR_GUARD_ROOT_VARIABLE = "NAVIA_VALIDATION_GUARD_ROOT"

#: The owned VALIDATION root of the qualified wrapper.  The guard's
#: disabled allocations (its HOME and its config roots) belong under THIS
#: root and not under the guard's own source root.
OPERATOR_VALIDATION_ROOT_VARIABLE = "NAVIA_VALIDATION_ROOT"


def _guard_source_digest(module: object) -> str | None:
    """The content identity of the LOADED guard source.

    The path is read at runtime and is NEVER written to the source, to the
    evidence or to any output.
    """

    source = getattr(module, "__file__", None)
    if not isinstance(source, str) or not source:
        return None
    try:
        return _sha256_file(Path(source))
    except OSError:
        return None


def _guard_finder_active(module: object) -> bool:
    """The EXACT active finder of the loaded guard.

    The finder must be an instance of a class DEFINED in the loaded guard
    module and its ``find_spec`` must close over that module's OWN globals.
    A same-name finder class, a version string or a stand-in module is NOT
    the guard.
    """

    name = getattr(module, "__name__", None)
    if not isinstance(name, str) or not name:
        return False
    for entry in sys.meta_path:
        entry_type = type(entry)
        if getattr(entry_type, "__module__", None) != name:
            continue
        # The EXACT finder TYPE of the loaded guard module.
        if entry_type is not getattr(module, "_GuardFinder", None):
            continue
        function = getattr(getattr(entry, "find_spec", None), "__func__", None)
        if function is None:
            continue
        if getattr(function, "__globals__", None) is module.__dict__:
            return True
    return False


def operator_environment() -> Mapping[str, str]:
    """The authority environment of the operator.

    It is READ and never written.  The owner is a function so that a case can
    supply an explicit mapping: an ABSENT key, a NULL value and an EMPTY
    value then stay three DIFFERENT facts instead of one.
    """

    return os.environ


def _canonical_guard_root(value: object) -> Path:
    """The canonical, absolute and non-aliased guard root.

    An empty, relative or aliased root NEVER normalizes into a valid
    authority: it is refused as a ROOT defect and it is never compared with
    the genuine loaded guard source.

    A LEXICAL alias is refused BEFORE the path normalization can erase it:
    the RAW supplied string is compared with its canonical representation, so
    a dot segment, a doubled separator or a trailing separator is a refusal
    and never a silent normalization.  The resolved form is compared as well,
    so a symlink and a ".." detour are refused too.
    """

    if value is None:
        raise RuntimeError(
            "the supplied operator guard root is NULL: the bootstrap refuses immediately"
        )
    if not isinstance(value, str):
        raise RuntimeError(
            "the supplied operator guard root is not a string: the bootstrap refuses immediately"
        )
    if not value:
        raise RuntimeError(
            "the supplied operator guard root is EMPTY: the bootstrap refuses immediately"
        )
    candidate = Path(value)
    if not candidate.is_absolute():
        raise RuntimeError(
            "the supplied operator guard root is not ABSOLUTE: the bootstrap refuses immediately"
        )
    # The RAW string against the canonical representation: a lexical alias is
    # refused before the normalization erases it.
    if str(candidate) != value:
        raise RuntimeError(
            "the supplied operator guard root is not CANONICAL: the bootstrap refuses immediately"
        )
    # The canonical root is its own resolution: a symlink, a ".." segment or
    # any other detour is refused instead of being normalized into an
    # authority that owns nothing.
    try:
        resolved = candidate.resolve()
    except OSError as error:  # pragma: no cover - an unreadable path
        raise RuntimeError(
            "the supplied operator guard root cannot be resolved: the bootstrap refuses immediately"
        ) from error
    if str(resolved) != value:
        raise RuntimeError(
            "the supplied operator guard root is not CANONICAL: the bootstrap refuses immediately"
        )
    return candidate


def operator_bootstrap_state() -> dict[str, object]:
    """The bootstrap state of the operator guard.  NOTHING is imported here.

    * the module, the marker, the expected source binding AND the guard root
      all absent -> the normal factory is preserved and no binding happens;
    * all four present, exact and PROVENANCE-VERIFIED -> the operator mode;
    * ANY partial, missing, empty, malformed or mismatched authority ->
      the caller refuses IMMEDIATELY.

    The expected identity is only CONSUMED from the wrapper-supplied binding:
    it is never generated, signed, set or defaulted here and a computed
    digest is NOT source approval.  The guard is NEVER imported or reloaded
    to activate it, its private source and path are never written here, and
    the native classes, their constructors and their ``storage_kind`` stay
    real.
    """

    environment = operator_environment()
    module = sys.modules.get("sitecustomize")
    marker_present = "NAVIA_VALIDATION_GUARD_ACTIVE" in environment
    marker = environment.get("NAVIA_VALIDATION_GUARD_ACTIVE")
    binding_present = OPERATOR_GUARD_SOURCE_BINDING_VARIABLE in environment
    expected = environment.get(OPERATOR_GUARD_SOURCE_BINDING_VARIABLE)
    # The GUARD ROOT is part of the observed authority: a root on its own is
    # NOT the ordinary mode.
    root_present = OPERATOR_GUARD_ROOT_VARIABLE in environment
    root = environment.get(OPERATOR_GUARD_ROOT_VARIABLE)

    if module is None and not marker_present and not binding_present and not root_present:
        # ALL FOUR absent preserves the ordinary test behaviour.
        return {"state": "absent", "version": None}
    if module is None or not marker_present or not binding_present or not root_present:
        raise RuntimeError(
            "the operator guard authority is PARTIAL: the bootstrap refuses immediately"
        )
    # The ROOT is validated BEFORE it is compared with the loaded source: a
    # null, empty, relative or aliased root is a ROOT defect and it never
    # normalizes into a valid authority.
    canonical_root = _canonical_guard_root(root)
    if not isinstance(marker, str) or not marker:
        raise RuntimeError(
            "the operator guard marker is PRESENT but EMPTY: the bootstrap refuses immediately"
        )
    if not isinstance(expected, str) or not expected:
        raise RuntimeError(
            "the operator guard source binding is PRESENT but EMPTY: the bootstrap refuses immediately"
        )
    if (
        len(expected) != 64
        or expected != expected.lower()
        or any(character not in "0123456789abcdef" for character in expected)
    ):
        raise RuntimeError(
            "the operator guard source binding is MALFORMED: the bootstrap refuses immediately"
        )
    if marker != SUPPORTED_OPERATOR_GUARD_VERSION:
        raise RuntimeError(
            "the operator guard marker does not carry the supported version: the bootstrap refuses immediately"
        )
    # The loaded guard must be a GENUINE module: a stand-in with matching
    # text is not the guard.
    if not isinstance(module, types.ModuleType):
        raise RuntimeError(
            "the loaded operator guard is not a genuine module: the bootstrap refuses immediately"
        )
    version = getattr(module, "GUARD_VERSION", None)
    if version != SUPPORTED_OPERATOR_GUARD_VERSION:
        raise RuntimeError(
            "the loaded operator guard does not carry the supported version: the bootstrap refuses immediately"
        )
    # The ACTUAL source bytes must equal the supplied expected identity.
    digest = _guard_source_digest(module)
    if digest is None or digest != expected:
        raise RuntimeError(
            "the loaded operator guard source does not match the supplied identity: the bootstrap refuses immediately"
        )
    # The supplied canonical root must be the PARENT of the genuine loaded
    # guard source: a root that does not own the loaded source is refused.
    loaded_source = getattr(module, "__file__", None)
    if not isinstance(loaded_source, str) or not loaded_source:
        raise RuntimeError(
            "the loaded operator guard has no source file: the bootstrap refuses immediately"
        )
    if Path(loaded_source).resolve().parent != canonical_root:
        raise RuntimeError(
            "the supplied guard root is not the parent of the loaded guard source: the bootstrap refuses immediately"
        )
    # The EXACT active finder of that module must be installed.
    if not _guard_finder_active(module):
        raise RuntimeError(
            "the loaded operator guard has no matching active finder: the bootstrap refuses immediately"
        )
    return {"state": "verified", "version": version}


#: The private protocol method of the operator guard.  It declares the
#: PENDING INTENT of ONE owned child to listen on a loopback address; the
#: owned kernel LISTEN, the PID start, the run marker and the file
#: descriptor proof stay mandatory before any socket delegate is allowed.
#: It is never implemented, emulated, faked or approved here.
OPERATOR_LISTENER_DECLARATION_METHOD = "declare_validation_listener"


def declare_owned_validation_listener(process: object, address: tuple[str, int]) -> bool:
    """Declare ONE owned child's pending listener to the operator guard.

    The ordinary mode is a NO-OP: without the operator authority there is no
    guard to notify and the child keeps its ordinary behaviour.

    In the verified mode the guard is ALREADY loaded and proven: the
    declaration method must be the guard's OWN method (its function globals
    ARE the guard module's globals) and the owned process class must DECLARE
    that very method.  A process class without the class declaration method
    REFUSES: the comparison is never skipped.  The guard is never created,
    imported, reloaded or self-approved here, and a partial authority
    refuses inside the bootstrap state before this bridge reaches any method.
    """

    state = operator_bootstrap_state()
    if state.get("state") != "verified":
        # Fully absent: the ordinary mode.  A partial authority has already
        # refused inside the bootstrap state.
        return False
    module = sys.modules.get("sitecustomize")
    if module is None:
        raise RuntimeError(
            "the loaded operator guard is unavailable: the listener declaration refuses"
        )
    method = getattr(process, OPERATOR_LISTENER_DECLARATION_METHOD, None)
    if method is None or not callable(method):
        raise RuntimeError(
            "the owned child carries no operator listener declaration: the declaration refuses"
        )
    function = getattr(method, "__func__", method)
    if getattr(function, "__globals__", None) is not module.__dict__:
        raise RuntimeError(
            "the listener declaration is not the genuine loaded guard's method: the declaration refuses"
        )
    class_attribute = getattr(type(process), OPERATOR_LISTENER_DECLARATION_METHOD, None)
    if class_attribute is None:
        raise RuntimeError(
            "the owned child's process class declares no listener declaration method: the declaration refuses"
        )
    class_function = getattr(class_attribute, "__func__", class_attribute)
    if class_function is not function:
        raise RuntimeError(
            "the owned child's process class does not carry the guard's declaration: the declaration refuses"
        )
    method((str(address[0]), int(address[1])))
    return True


def fresh_memory_secret_store():
    """A fresh ORDINARY memory secret store.

    The native classes, their constructors and their ``storage_kind`` are not
    replaced, the native access is never retried and no operating system
    proof is faked.
    """

    from navia_runtime.modules.media_companion.vision.provider_settings import (
        MemorySecretStore,
    )

    return MemorySecretStore()


def bind_memory_secret_factories() -> list[tuple[object, str, object]]:
    """Bind BOTH vision secret factory exports to a fresh ordinary store.

    The returned stack holds the ENTRY objects and restores them in reverse.
    """

    from navia_runtime.modules.media_companion import vision as vision_package
    from navia_runtime.modules.media_companion.vision import provider_settings

    entries: list[tuple[object, str, object]] = []
    for container, name in (
        (provider_settings, "create_system_secret_store"),
        (vision_package, "create_system_secret_store"),
    ):
        entries.append((container, name, getattr(container, name)))
        setattr(container, name, fresh_memory_secret_store)
    return entries


def restore_owned_entries(entries: list[tuple[object, str, object]]) -> None:
    """Restore the ENTRY objects in REVERSE order."""

    for container, name, original in reversed(entries):
        setattr(container, name, original)


class OwnedDoublesNotQuiescent(RuntimeError):
    """The owned work of the fixture is still live: the doubles stay."""


def _service_threads(application: object) -> dict[str, object]:
    """The transcript threads that exist for ONE application."""

    service = getattr(application, "media_transcript_service", None)
    threads = getattr(service, "_threads", None)
    return dict(threads) if isinstance(threads, dict) else {}


def settle_owned_threads(
    application: object,
    entry_threads: dict[str, object],
    *,
    timeout: float = 30.0,
    cancel_timeout: float = 30.0,
) -> list[str]:
    """Wait for the work THIS fixture started.

    Only the threads this fixture started are joined: the ENTRY threads of a
    previous application are not owned here.  The liveness is checked AFTER
    every bounded wait, a still live owned task is cancelled through the
    EXISTING owner and the wait is bounded again, and the still live tasks
    are RETURNED so that the caller refuses to restore the doubles and
    never continues silently.
    """

    service = getattr(application, "media_transcript_service", None)
    threads = getattr(service, "_threads", None)
    if not isinstance(threads, dict):
        return []
    owned = {
        task_id: thread
        for task_id, thread in threads.items()
        if thread is not entry_threads.get(task_id)
    }
    still_live: list[str] = []
    for task_id, thread in owned.items():
        try:
            thread.join(timeout=timeout)
        except RuntimeError:
            continue
        if thread.is_alive():
            still_live.append(task_id)
    if not still_live:
        return []
    cancel = getattr(service, "cancel", None)
    if callable(cancel):
        for task_id in still_live:
            try:
                cancel(task_id)
            except Exception:
                continue
    for task_id in list(still_live):
        thread = owned[task_id]
        try:
            thread.join(timeout=cancel_timeout)
        except RuntimeError:
            continue
        if not thread.is_alive():
            still_live.remove(task_id)
    return still_live


def _restore_new_application_aliases(application: object) -> None:
    """Only an app FIRST IMPORTED during the setup may carry fake aliases.

    The captured fake aliases are restored from the app's REAL import source:
    the ``media_companion.asr`` PACKAGE and the ``media_companion.vision``
    PACKAGE, which are the modules the application itself imports from.  The
    DEFINING submodules are not the app's import source.  An ALREADY loaded
    application keeps its exact ENTRY aliases and is never overwritten here.
    """

    if application is None:
        return
    from navia_runtime.modules.media_companion import asr as asr_package
    from navia_runtime.modules.media_companion import vision as vision_package

    real_provider = getattr(asr_package, "FunAsrLlamaCppProviderAdapter", None)
    if getattr(application, "FunAsrLlamaCppProviderAdapter", None) is not real_provider:
        application.FunAsrLlamaCppProviderAdapter = real_provider
    real_factory = getattr(vision_package, "create_system_secret_store", None)
    if getattr(application, "create_system_secret_store", None) is not real_factory:
        application.create_system_secret_store = real_factory


class OwnedDoublesBoundary:
    """The REAL setup and teardown of the owned doubles.

    The ENTRY objects are snapshotted before any double is installed and
    they are restored in REVERSE order, including when the setup fails.
    Only the work THIS fixture started is joined, and a still live owned
    task ABORTS the execution BEFORE the doubles are restored.
    """

    def __init__(self) -> None:
        self.entries: list[tuple[object, str, object]] = []
        self.application: object | None = None
        self.app_was_loaded = False
        self.entry_threads: dict[str, object] = {}
        self.substitute: object | None = None
        self.released = False

    def setup(self) -> object:
        """Install the owned doubles and return the application."""

        self.entries = snapshot_owned_entries()
        existing = sys.modules.get("navia_runtime.app")
        self.app_was_loaded = existing is not None
        self.entry_threads = _service_threads(existing)
        install_asr_availability_boundary()
        self.substitute = install_asr_provider_boundary()
        install_memory_secret_backend()
        install_owned_ocr_engine()
        import navia_runtime.app as application
        self.application = application
        if self.substitute is not None:
            # An ALREADY loaded application needs the SAME fake ASR alias.
            application.FunAsrLlamaCppProviderAdapter = self.substitute
        return application

    def teardown(self, *, timeout: float = 30.0, cancel_timeout: float = 30.0) -> None:
        """The REAL teardown of the owned doubles."""

        still_live = settle_owned_threads(
            self.application, self.entry_threads, timeout=timeout, cancel_timeout=cancel_timeout
        )
        if still_live:
            # The owned work is STILL live: the doubles are NOT restored and
            # the caller aborts the execution BEFORE anything else runs.
            raise OwnedDoublesNotQuiescent(
                "the owned ASR work is still live: the owned doubles are not restored"
            )
        restore_owned_entries(self.entries)
        self.released = True
        if not self.app_was_loaded:
            # Only an app FIRST IMPORTED during THIS setup may carry the
            # captured fake aliases.
            _restore_new_application_aliases(self.application)


def snapshot_owned_entries() -> list[tuple[object, str, object]]:
    """The ENTRY objects of the owned doubles, in INSTALLATION order.

    ``sys.modules`` is INSPECTED and never imported: no eager application
    import happens here.  The stack is restored in reverse order, so the
    LAST installed entry is the FIRST restored one.
    """

    entries: list[tuple[object, str, object]] = []
    from navia_runtime.modules.media_companion.asr import model_manager

    for name in ("settings", "catalog", "model_path"):
        entries.append(
            (model_manager.AsrModelManager, name, getattr(model_manager.AsrModelManager, name))
        )
    from navia_runtime.modules.media_companion import asr as asr_package
    from navia_runtime.modules.media_companion.asr import funasr_llamacpp

    entries.append(
        (
            funasr_llamacpp,
            "FunAsrLlamaCppProviderAdapter",
            funasr_llamacpp.FunAsrLlamaCppProviderAdapter,
        )
    )
    entries.append(
        (
            asr_package,
            "FunAsrLlamaCppProviderAdapter",
            asr_package.FunAsrLlamaCppProviderAdapter,
        )
    )
    from navia_runtime.modules.media_companion import vision as vision_package
    from navia_runtime.modules.media_companion.vision import provider_settings

    entries.append(
        (
            provider_settings,
            "create_system_secret_store",
            provider_settings.create_system_secret_store,
        )
    )
    entries.append(
        (
            vision_package,
            "create_system_secret_store",
            vision_package.create_system_secret_store,
        )
    )
    from navia_runtime.modules.media_companion.vision import ocr

    entries.append((ocr.LocalOcrAdapter, "__init__", ocr.LocalOcrAdapter.__init__))
    application = sys.modules.get("navia_runtime.app")
    if application is not None:
        entries.append(
            (
                application,
                "FunAsrLlamaCppProviderAdapter",
                application.FunAsrLlamaCppProviderAdapter,
            )
        )
    return entries


def install_memory_secret_backend() -> None:
    """Bind the Provider owners to an in-memory test secret backend.

    The backend holds ONE authored synthetic key.  It is an ordinary
    isolated input for the real Provider owners: it is not a credential of
    any Provider and the OS secret store is never read.
    """

    from navia_runtime.modules.media_companion import vision as vision_package
    from navia_runtime.modules.media_companion.vision import provider_settings

    class OwnedMemorySecretStore(provider_settings.MemorySecretStore):
        storage_kind = "memory_test_only"

    # The application imports the factory by name from the PACKAGE, so the
    # owned backend is bound in BOTH the defining module and the package.
    provider_settings.create_system_secret_store = lambda: OwnedMemorySecretStore()
    vision_package.create_system_secret_store = lambda: OwnedMemorySecretStore()


def install_provider_http_boundary(*, responder) -> None:
    """Double the FINAL Provider HTTP transport.

    The request construction, the governed dispatch, the parsing, the
    evidence and the publication owners stay real: only the transport
    answers.
    """

    import httpx
    from starlette.testclient import TestClient, _TestClientTransport
    from navia_runtime.modules.media_companion.vision.provider_settings import MINIMAX_CN_API_BASE

    original_post = httpx.Client.post
    endpoint = MINIMAX_CN_API_BASE.rstrip("/") + "/chat/completions"
    maximum_request_bytes = 1024 * 1024

    def unique_object(pairs):
        value = {}
        for key, item in pairs:
            if key in value:
                raise ValueError("duplicate object member")
            value[key] = item
        return value

    def reject_constant(_value):
        raise ValueError("non-finite JSON number")

    def post(self, url, *args, **kwargs):
        if isinstance(self, TestClient):
            base = self.base_url
            target = self.base_url.join(url)
            if (type(self._transport) is not _TestClientTransport
                    or base.scheme != "http" or base.host != "testserver"
                    or base.port not in (None, 80) or base.path not in ("", "/")
                    or base.query or base.fragment or base.username or base.password
                    or target.scheme != "http" or target.host != "testserver"
                    or target.port not in (None, 80) or target.username or target.password):
                raise AssertionError("the fixture refused a foreign in-process destination")
            return original_post(self, url, *args, **kwargs)
        if (str(url) != endpoint or args or not callable(responder)
                or "data" in kwargs or "files" in kwargs
                or ("json" in kwargs) == ("content" in kwargs)):
            raise AssertionError("the fixture refused an unknown Provider request")
        try:
            if "content" in kwargs:
                raw = kwargs["content"]
                if not isinstance(raw, (bytes, bytearray)) or not 0 < len(raw) <= maximum_request_bytes:
                    raise ValueError("unexpected request bytes")
                payload = json.loads(
                    raw.decode("utf-8"), object_pairs_hook=unique_object,
                    parse_constant=reject_constant,
                )
            else:
                payload = kwargs["json"]
                raw = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
                if len(raw) > maximum_request_bytes:
                    raise ValueError("request too large")
            if not isinstance(payload, dict):
                raise ValueError("request is not an object")
        except (ValueError, TypeError, UnicodeError, RecursionError):
            raise AssertionError("the fixture refused an invalid bounded request object") from None
        response = responder(str(url), payload)
        if (not isinstance(response, tuple) or len(response) != 2
                or type(response[0]) is not int or not 100 <= response[0] <= 599
                or not isinstance(response[1], dict)):
            raise AssertionError("the fixture responder did not recognize the request")
        status, body = response
        return httpx.Response(
            status_code=status,
            json=body,
            request=httpx.Request("POST", str(url)),
        )

    httpx.Client.post = post


def install_ocr_engine_boundary(engine) -> None:
    """Plug the OCR recognition engine into the real ``LocalOcrAdapter``.

    The engine factory is an INSTANCE field of the adapter, so the engine
    is injected through the adapter's own constructor interface.  The real
    ``observe`` path, the real PNG read and the real binding stay real.
    """

    from navia_runtime.modules.media_companion.vision import ocr

    original_init = ocr.LocalOcrAdapter.__init__

    def __init__(self, *args, **kwargs):
        kwargs["engine_factory"] = lambda: engine
        original_init(self, *args, **kwargs)

    ocr.LocalOcrAdapter.__init__ = __init__


def install_owned_ocr_engine():
    """Install the owned recognition engine inside the REAL adapter.

    The REAL adapter owns the PNG read, the dependency verification, the
    block normalization and the observation digest: only the recognition
    engine itself is doubled.  The engine answers ONE authored block whose
    bounding box lies inside the real frame.
    """

    from types import SimpleNamespace

    import numpy as np

    class OwnedOcrEngine:
        def __call__(self, image):
            height, width = image.shape[0], image.shape[1]
            box = np.asarray(
                [[1.0, 1.0], [width - 2.0, 1.0], [width - 2.0, height - 2.0], [1.0, height - 2.0]],
                dtype=float,
            )
            return SimpleNamespace(boxes=[box], txts=[AUTHORED_OCR_TEXT], scores=[0.99])

    engine = OwnedOcrEngine()
    install_ocr_engine_boundary(engine)
    return engine


#: The KNOWN fixed refusal codes of the acquisition proof owner.  Only
#: these are an EXPECTED refusal; every other exception is an unknown
#: error whose CLASS is kept, never its text.
KNOWN_PROVENANCE_REFUSAL_CODES = frozenset({
    "DISPLAY_TIME_MAPPING_UNSUPPORTED",
})

#: The DELEGATING observation of the real owners.  Every spy calls the
#: real owner through and records only the structural outcome: a produced
#: result, an explicit refusal or an exception class.  A cause is NEVER
#: inferred from an ordered list.
OWNER_OUTCOMES: dict[str, list[dict[str, object]]] = {}


def _record(event: str, **facts: object) -> None:
    OWNER_OUTCOMES.setdefault(event, []).append(dict(facts))


def run_production_launch_composition(tmp_path, owner) -> dict[str, object]:
    """The ACTUAL production launch boundary of ONE owned child.

    The REAL production ``_run`` executes a benign owned child and the
    child reports its OWN environment and its OWN working directory.  The
    owner-bound environment, the child's ACTUAL report and the difference
    between them are all recorded: nothing is inferred from a spy, the
    test parent environment is never inherited silently and an unmodified
    native environment is never claimed.
    """

    script = Path(tmp_path) / "launch-boundary-probe.py"
    guard_definition = next(
        node for node in ast.parse(DOWNLOAD_TRANSPORT_BOOTSTRAP).body
        if isinstance(node, ast.FunctionDef) and node.name == "_guard_facts"
    )
    guard_source = ast.get_source_segment(DOWNLOAD_TRANSPORT_BOOTSTRAP, guard_definition)
    if guard_source is None:
        raise AssertionError("the shared guard observation must have source")
    script.write_text(
        "import hashlib, json, os, sys\nfrom pathlib import Path\n"
        + guard_source + "\n"
        + "names = ('HOME', 'PATH', 'PYTHONNOUSERSITE', 'PYTHONPATH', 'XDG_CONFIG_HOME')\n"
        + "print(json.dumps({'env': {k: os.environ[k] for k in names if k in os.environ}, "
        + "'cwd': os.getcwd(), 'guard': _guard_facts()}), flush=True)\n",
        encoding="utf-8",
    )
    completed = owner._run([sys.executable, str(script)], capture_text=True)
    reported = json.loads(completed.stdout.strip().splitlines()[-1])
    child_env = reported.get("env")
    child_cwd = reported.get("cwd")
    if not isinstance(child_env, dict) or not isinstance(child_cwd, str):
        raise AssertionError("the owned child must report its own environment")
    # The owner-bound environment of the production launch: it is the
    # environment the production owner hands to EVERY child.
    owner_env = {
        "PATH": os.environ.get("PATH", ""), "HOME": "",
        "XDG_CONFIG_HOME": "", "PYTHONNOUSERSITE": "1",
    }
    differences = sorted(
        key for key in set(owner_env) | set(child_env)
        if owner_env.get(key) != child_env.get(key)
    )
    return {
        "ownerBoundEnvironment": owner_env,
        "childReportedEnvironment": dict(child_env),
        "childReportedGuard": reported.get("guard"),
        "childReportedWorkingDirectory": child_cwd,
        "parentWorkingDirectory": os.getcwd(),
        "environmentDifferences": differences,
        "inheritedParentHome": os.environ.get("HOME"),
    }


def owner_outcome_summary() -> dict[str, dict[str, int]]:
    """The counted outcome classes of every observed owner."""

    summary: dict[str, dict[str, int]] = {}
    for event, rows in OWNER_OUTCOMES.items():
        counts: dict[str, int] = {}
        for row in rows:
            outcome = str(row.get("outcome") or "unknown")
            counts[outcome] = counts.get(outcome, 0) + 1
        summary[event] = counts
    return summary


def owner_selection_calls() -> list[dict[str, object]]:
    """The PER-CALL selection facts of the real downloader.

    The counted summary never hides a zero-length projection: every call
    keeps its own structural facts, so an unrelated extraction call and a
    refused selection stay two different facts.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("selected_source", [])]


def owner_served_media_variants() -> list[dict[str, object]]:
    """The PER-VARIANT facts of the media that the transport really served.

    The facts are the authored variant identity and the digest of the
    bytes that this variant really answered.  No path, no URL and no
    content is retained.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("network_media_variant", [])]


def _served_rows_delta(before: list, after: list) -> list:
    """The served rows that the SECOND phase really added.

    The rows are compared by their own identity: a row that was really
    served again is a NEW row and it is never hidden by an equal one.
    """

    remaining = list(before)
    added = []
    for row in after:
        if row in remaining:
            remaining.remove(row)
        else:
            added.append(dict(row))
    return added


def _owner_outcome_delta(before: dict, after: dict) -> dict:
    """The counted owner outcome classes that the SECOND phase added."""

    delta: dict[str, dict[str, int]] = {}
    for event, counts in after.items():
        previous = before.get(event) or {}
        added = {
            outcome: number - previous.get(outcome, 0)
            for outcome, number in counts.items()
            if number - previous.get(outcome, 0) > 0
        }
        if added:
            delta[event] = added
    return delta


def owner_downloader_tool_spawns() -> list[dict[str, object]]:
    """The PER-CALL delegation facts of the known downloader-tool spawns.

    The facts are the ACTUAL returned child and the EXACT forwarded
    arguments of every known ffmpeg/ffprobe spawn: fixed enums, a boolean
    and a number.  No command, no path and no content is retained.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("downloader_tool_spawn", [])]


def owner_download_launch_facts() -> list[dict[str, object]]:
    """The ACTUAL launch facts of every owned download child.

    They are the CHILD's OWN report of the environment it received and of
    the working directory it really ran in: the production launch
    conditions of the selected-download composition are proved by the
    child itself and never by an unrelated benign probe.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("download_launch", [])]


def owner_download_command_facts() -> list[dict[str, object]]:
    """The OWNER command, environment and working directory of each download.

    They are the facts of the CAPTURED production command: they are
    recorded separately from the physical bootstrap command and from the
    child's ACTUAL guarded facts.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("download_owner", [])]


def owner_download_instrumentation_facts() -> list[dict[str, object]]:
    """The DELIBERATE instrumentation delta of each download.

    The physical bootstrap command and the names of the added environment
    variables are recorded separately: the guard's PYTHONPATH rewrite and
    the owned HOME and config rewrites are never the unchanged owner
    environment.
    """

    return [dict(row) for row in OWNER_OUTCOMES.get("download_instrumentation", [])]


def install_owner_observation() -> None:
    """Install the DELEGATING observation of the real proof owners.

    The observation never replaces an owner and never changes its result:
    it records what the owner did.  An absent result, an explicit refusal
    and an unknown observation stay three DISTINCT facts.
    """

    from navia_runtime.modules.media_companion.acquisition import proof_context
    from navia_runtime.modules.media_companion import input_authority as input_authority_module
    from navia_runtime.modules.media_companion.display_representation import service as display_service_module

    original_finalize = proof_context.finalize_acquisition_proof

    def finalize(*args, **kwargs):
        try:
            result = original_finalize(*args, **kwargs)
        except Exception as error:
            code = getattr(error, "code", None)
            if isinstance(code, str) and code in KNOWN_PROVENANCE_REFUSAL_CODES:
                # The KNOWN fixed refusal of this owner: the class and the
                # code are kept, never the exception text.
                _record(
                    "proof_finalization",
                    outcome="refused",
                    code=code,
                    errorClass=type(error).__name__,
                )
            else:
                _record(
                    "proof_finalization",
                    outcome="unknown_error",
                    code=safe_code(code),
                    errorClass=type(error).__name__,
                )
            raise
        _record("proof_finalization", outcome="produced", code=None, errorClass=None)
        return result

    proof_context.finalize_acquisition_proof = finalize

    original_consumption = input_authority_module.MediaInputAuthority.record_portal_consumption

    def record_portal_consumption(self, *args, **kwargs):
        result = original_consumption(self, *args, **kwargs)
        _record("portal_consumption", outcome="projected" if result is not None else "refused")
        return result

    input_authority_module.MediaInputAuthority.record_portal_consumption = record_portal_consumption

    original_mapping = input_authority_module.MediaInputAuthority.load_mapping_receipt

    def load_mapping_receipt(self, *args, **kwargs):
        result = original_mapping(self, *args, **kwargs)
        _record("mapping_receipt", outcome="present" if result is not None else "absent")
        return result

    input_authority_module.MediaInputAuthority.load_mapping_receipt = load_mapping_receipt

    original_source = input_authority_module.MediaInputAuthority.load_source_consumption

    def load_source_consumption(self, *args, **kwargs):
        result = original_source(self, *args, **kwargs)
        _record("source_consumption", outcome="present" if result is not None else "absent")
        return result

    input_authority_module.MediaInputAuthority.load_source_consumption = load_source_consumption

    # The REAL binding decision is ONE owner call: the workspace and the
    # ordinary reader both reach it.  The observation is made THERE, once
    # per real decision, and it never duplicates a count.
    original_binding = display_service_module.DisplayRepresentationService._binding_decision

    def _binding_decision(self, *args, **kwargs):
        result = original_binding(self, *args, **kwargs)
        # The owner returns a TUPLE: the binding, the branch and the
        # structural facts.  The observation adapts it honestly: the
        # binding is the first element and it is never manufactured.
        binding = result[0] if isinstance(result, tuple) and len(result) == 3 else None
        _record("current_binding", outcome="present" if binding is not None else "absent")
        return result

    display_service_module.DisplayRepresentationService._binding_decision = _binding_decision


def _authored_chapter_sections(evidence: list[dict[str, object]]) -> list[dict[str, object]]:
    """The authored chunk sections of one evidence group."""

    ids = [str(item["evidenceId"]) for item in evidence]
    picked = ids[:3] if len(ids) >= 3 else ids
    return [{
        "title": "合成夹具章节标题",
        "thesis": "合成夹具章节的核心结论说明。",
        "keyPoints": ["合成夹具关键点一", "合成夹具关键点二"],
        "evidenceIds": picked,
        "evidenceNote": "",
    }]


def authored_candidate(evidence_index: list[dict[str, object]]) -> dict[str, object]:
    """The authored grounded candidate of the synthetic catalog.

    The candidate is derived from the REAL evidence index of the request:
    its evidence ids are the ids of the current catalog, its chapters cover
    the whole evidence span in time order and it is never a copy of a
    subtitle sentence.
    """

    if not evidence_index:
        raise RuntimeError("the owned candidate needs a non-empty evidence index")
    # The chapters are built in TIME order over the REAL evidence index:
    # the catalog order is not necessarily the temporal order, and the
    # frozen temporal contract requires strictly increasing chapter starts.
    ordered = sorted(
        enumerate(evidence_index),
        key=lambda pair: (int(pair[1].get("startMs") or 0), pair[0]),
    )
    ids = [str(item["evidenceId"]) for _, item in ordered]
    # One chapter per DISTINCT evidence start: the frozen temporal contract
    # requires strictly increasing chapter starts, so two evidences of the
    # same instant belong to the SAME chapter.
    groups: list[list[str]] = []
    previous_start: int | None = None
    for _, item in ordered:
        start = int(item.get("startMs") or 0)
        if previous_start is None or start != previous_start:
            groups.append([])
            previous_start = start
        groups[-1].append(str(item["evidenceId"]))
    groups = [group for group in groups if group]
    if len(groups) < 2:
        groups = [ids[:1], ids[1:]] if len(ids) > 1 else groups
    relations = ("opening", "continuation", "conclusion")
    chapters = []
    for index, group in enumerate(groups):
        chapters.append({
            "title": f"合成夹具第{index + 1}章节标题",
            "thesis": "合成夹具章节的结论与适用范围的说明文字。",
            "evidenceIds": group,
            "relationToPrevious": relations[min(index, len(relations) - 1)],
        })
    return {
        "brief": {
            "text": "合成夹具视频完整讲述了背景、方法、展开过程与结论，并给出适用范围与限制。",
            "evidenceIds": [ids[0], ids[len(ids) // 2], ids[-1]],
        },
        "claims": [
            {"text": "合成夹具视频的第一条可核验核心表达。", "evidenceIds": [ids[0]]},
            {"text": "合成夹具视频的第二条可核验核心表达。", "evidenceIds": [ids[-1]]},
        ],
        "chapters": chapters,
        "unresolvedEvidenceConflict": False,
    }


def provider_responder(url: str, body):
    """The ANSWER of the doubled final Provider HTTP transport.

    The comprehension request is answered with an authored, schema-valid
    candidate; the vision-caption request is answered with an authored
    caption.  No Provider and no network are involved.
    """

    if "/chat/completions" not in url:
        return None
    payload = body if isinstance(body, dict) else {}
    messages = payload.get("messages") if isinstance(payload.get("messages"), list) else []
    user = None
    for message in reversed(messages):
        if isinstance(message, dict) and message.get("role") == "user":
            user = message.get("content")
            break
    if isinstance(user, list):
        # The vision-caption route: the message content is the multimodal
        # content list of the REAL frame request.
        content: object = {"caption": "合成夹具画面中可见的物体与布局描述。"}
    else:
        request: dict[str, object] = {}
        if isinstance(user, str):
            try:
                parsed = json.loads(user)
            except (TypeError, ValueError):
                parsed = {}
            if isinstance(parsed, dict):
                request = parsed
        task = request.get("task")
        if task == "extract_grounded_chapter_candidates":
            evidence = request.get("evidence") if isinstance(request.get("evidence"), list) else []
            content = {
                "summary": "合成夹具分块内容的一句话概括说明。",
                "sections": _authored_chapter_sections(evidence),
            }
        elif isinstance(request.get("evidenceIndex"), list):
            content = authored_candidate(request["evidenceIndex"])
        else:
            content = {"caption": "合成夹具画面中可见的物体与布局描述。"}
    if isinstance(payload.get("tools"), list):
        # The strict structured route of the REAL adapter: the answer is ONE
        # tool call whose arguments carry the whole frozen contract.
        return 200, {
            "model": payload.get("model"),
            "choices": [{
                "message": {
                    "role": "assistant",
                    "tool_calls": [{
                        "id": "call_owned_contract",
                        "type": "function",
                        "function": {
                            "name": "submit_navia_grounded_contract",
                            "arguments": json.dumps(content, ensure_ascii=False),
                        },
                    }],
                },
                "finish_reason": "tool_calls",
            }],
            "usage": {"prompt_tokens": 100, "completion_tokens": 100, "total_tokens": 200},
        }
    return 200, {
        "model": payload.get("model"),
        "choices": [{"message": {"role": "assistant", "content": json.dumps(content, ensure_ascii=False)}, "finish_reason": "stop"}],
        "usage": {"prompt_tokens": 100, "completion_tokens": 100, "total_tokens": 200},
    }


def _lease_for_task(client, headers, origin, *, task_id: str) -> dict:
    """Issue the REAL credential channel and lease of ONE task."""

    metadata = {
        "taskId": task_id,
        "adapterId": "bilibili",
        "policyId": "bilibili-media-consent/v1",
        "policyRevision": 2,
        "browserSessionBindingSha256": "2" * 64,
        "credentialNameSetSha256": "67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
    }
    channel_response = client.post("/v1/media/credential-channels", json=metadata, headers=headers)
    if channel_response.status_code != 201:
        return {"channelStatus": channel_response.status_code, "lease": None}
    channel_token = channel_response.json()["data"]["channelToken"]
    channel = channel_response.json()["data"]["channel"]
    envelope = {
        "schemaVersion": "BilibiliCredentialEnvelope/v1",
        "envelopeId": "pce_" + ("6" if task_id.endswith("b" * 32) else "7") * 32,
        "channelId": channel["channelId"],
        "taskId": channel["taskId"],
        "adapterId": channel["adapterId"],
        "sessionAdapterId": "bilibili-cookie-session",
        "policyId": channel["policyId"],
        "policyRevision": channel["policyRevision"],
        "browserSessionBindingSha256": channel["browserSessionBindingSha256"],
        "credentialNameSetSha256": channel["credentialNameSetSha256"],
        "issuedAt": channel["issuedAt"],
        "expiresAt": channel["expiresAt"],
        "credentials": [{
            "name": "SESSDATA",
            "value": "synthetic-local-value",
            "domain": ".bilibili.com",
            "path": "/",
            "secure": True,
            "httpOnly": True,
            "sameSite": "no_restriction",
            "expirationDate": None,
        }],
    }
    lease_response = client.post(
        "/v1/media/credential-leases",
        json=envelope,
        headers={"Origin": origin, "Authorization": f"Navia-Media-Channel {channel_token}"},
    )
    if lease_response.status_code != 201:
        return {"channelStatus": 201, "leaseStatus": lease_response.status_code, "lease": None}
    return {
        "channelStatus": 201,
        "leaseStatus": 201,
        "lease": lease_response.json()["data"]["lease"],
    }


def _semantic_artifact_digest(app, task_id: str, generation_id: str | None) -> str | None:
    """Re-read the ACTUAL immutable semantic artifact bytes of ONE generation.

    The path is the production's own reference: the durable row's relative
    path resolved by the production owner.  No directory is searched and no
    artifact is written.  Only the digest is observed.
    """

    if not generation_id:
        return None
    try:
        record = app.media_outline_task_store.semantic_generation(task_id, generation_id)
    except Exception:
        return None
    if not isinstance(record, dict):
        return None
    relative = record.get("relativePath")
    if not isinstance(relative, str):
        return None
    try:
        path = app.media_comprehension_service._semantic_owned_path(relative)
        return _sha256_file(path)
    except Exception:
        return None


def _source_consumption_digests(private_root: Path, task_id: str) -> dict[str, str]:
    """The digests of the REAL source consumption documents of ONE task.

    The documents are the durable source lifetime of the task.  Only their
    digests are observed: no receipt byte is read into an observation.
    """

    directory = Path(private_root) / "source-consumption" / task_id
    if not directory.is_dir():
        return {}
    return {path.name: _sha256_file(path) for path in sorted(directory.glob("*.json"))}


def _semantic_chapter_timestamps(app, task_id: str) -> list[int]:
    """The chapter times of the IMMUTABLE published semantic generation."""

    try:
        head = app.media_outline_task_store.head(task_id)
        generation_id = (head or {}).get("semanticGenerationId")
        if not generation_id:
            return []
        record = app.media_outline_task_store.semantic_generation(task_id, generation_id)
        relative = (record or {}).get("relativePath")
        if not isinstance(relative, str):
            return []
        path = Path(app.media_comprehension_service._private_root) / relative
        derivative = json.loads(path.read_text(encoding="utf-8"))
        return [
            int(chapter.get("startMs") or 0)
            for chapter in (derivative.get("chapters") or [])
            if isinstance(chapter, dict)
        ]
    except Exception:
        return []


def _cache_facts(cache, source_identity: str, *, task_id: str, context: dict | None) -> dict:
    """The structural cache facts of ONE source identity."""

    entry = cache.lookup_exact(source_identity)
    facts = {
        "entryPresent": entry is not None,
        "entryGeneration": (entry or {}).get("cacheEntryGeneration"),
        "contentSha256": (entry or {}).get("contentSha256"),
        "byteLength": (entry or {}).get("byteLength"),
        "createdAt": (entry or {}).get("createdAt"),
        "expiresAt": (entry or {}).get("expiresAt"),
        "proofForOwnTask": None,
        "proofAcquisitionRecordId": None,
    }
    if context is not None and entry is not None:
        proof = cache.acquisition_provenance(
            source_identity,
            task_id=task_id,
            acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=context["dependencyGeneration"],
            consent_revision=context["consentRevision"],
            content_sha256=entry["contentSha256"],
            cache_entry_generation=entry["cacheEntryGeneration"],
            byte_length=entry["byteLength"],
        )
        facts["proofForOwnTask"] = proof is not None
        facts["proofAcquisitionRecordId"] = (proof or {}).get("acquisitionRecordId")
    return facts


def _drive_sr9(*, work: Path) -> dict:
    """The decisive R1/R9 composition of the P1/P2 repair.

    The REAL primary acquisition, the REAL early handoff, a CONTROLLED
    natural expiry and a NEW visual downloader instance that reuses the
    cache without a credential, a download or another auxiliary ASR.

    The paired refusals are part of the same composition:

    * a task WITHOUT an early handoff never reuses: the new visual step
      needs a credential, and the natural expiry refuses it;
    * a natural expiry that happens BETWEEN the download and the early
      handoff commit aborts the commit and leaves no handoff behind.
    """

    work = Path(work)
    observations: dict[str, object] = {"case": "sr9", "stages": []}
    observations["guards"] = install_external_guards()
    observations["guardProbes"] = probe_external_guards()
    install_owner_observation()
    install_asr_availability_boundary()
    install_asr_provider_boundary()
    install_memory_secret_backend()
    install_provider_http_boundary(responder=provider_responder)
    install_owned_ocr_engine()
    install_portal_http_boundary(subtitles=True)

    from navia_runtime.modules.media_companion.dependencies import catalog

    tool_path = (
        Path(os.environ[TOOL_ROOT_VARIABLE])
        / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )

    # The CONTROLLED clock of the REAL lease store: the lease's own expiry
    # is a controlled fact of this composition.  No sleep, no wall clock.
    clock: dict[str, datetime] = {"now": datetime.now(timezone.utc)}
    phase: dict[str, str] = {"current": "primary"}

    def advance(seconds: int) -> None:
        clock["now"] = clock["now"] + timedelta(seconds=seconds)

    # R1: the temporary credentials container and the temporary cookiefile are
    # observed AT the actual download call, BEFORE the handoff commit.
    download_observations: dict[str, object] = {
        "cookiePathPresent": None,
        "credentialsPresent": None,
    }

    def on_download(arguments) -> None:
        # The ACTUAL production command of this download carries the
        # temporary cookiefile: the observation is taken here, before the
        # commit, and only booleans are kept.
        cookie = None
        if "--cookies" in arguments:
            index = list(arguments).index("--cookies")
            if index + 1 < len(arguments):
                cookie = str(arguments[index + 1])
        download_observations["cookiePath"] = cookie
        download_observations["cookiePathPresent"] = (
            bool(cookie) and Path(cookie).is_file()
        )
        try:
            download_observations["credentialsPresent"] = bool(
                app.media_credential_lease_store.resolve_credentials(
                    lease["leaseId"], task_id
                )
            )
        except Exception:
            download_observations["credentialsPresent"] = None
        # The natural expiry is placed EXACTLY between the download and the
        # early handoff commit.
        if phase["current"] == "expiry_before_commit":
            advance(120)

    boundary = install_download_boundary(
        work=work / "transport", tool_path=tool_path, on_download=on_download
    )
    counter = boundary["counter"]

    import navia_runtime.app as app
    from fastapi.testclient import TestClient

    from navia_runtime.modules.media_companion.acquisition.downloaders import (
        yt_dlp as downloader_module,
    )

    # R1: the REAL commit is wrapped TRANSPARENTLY.  At the boundary where
    # the real commit is about to be DELEGATED, the DYNAMIC facts of the
    # SELECTED context are observed: its LEASE material is empty and the
    # REAL temporary cookiefile of THIS download is gone.  The caller's
    # temporary credentials LIST is a local of the production frame: it is
    # cleared by the PRODUCTION order credentials.clear() ->
    # _release_access() -> _commit_handoff() on the SAME selected context,
    # and that order is a STATIC fact of the production source.  The list
    # itself is NOT captured here and no memory erasure is claimed.  The
    # original commit is then delegated unchanged.
    commit_observations: dict[str, object] = {}
    original_commit_handoff = downloader_module.YtDlpMediaDownloader._commit_handoff

    def observed_commit_handoff(self, *args, **kwargs):
        task = args[0] if args else kwargs.get("task_id")
        observation: dict[str, object] = {"observed": True, "delegated": False}
        try:
            # The DYNAMIC observation at the commit boundary: the LEASE
            # material of the selected context.
            observation["leaseMaterialEmptyAtCommit"] = not bool(
                app.media_credential_lease_store.resolve_credentials(
                    lease["leaseId"], task
                )
            )
        except Exception:
            observation["leaseMaterialEmptyAtCommit"] = None
        cookie = download_observations.get("cookiePath")
        # The DYNAMIC observation at the commit boundary: the REAL temporary
        # cookiefile of THIS download.
        observation["cookiePathAbsent"] = (
            bool(cookie) and not Path(str(cookie)).exists()
        )
        commit_observations.setdefault(str(task), observation)
        if "commit" not in observations:
            observations["commit"] = observation
        result = original_commit_handoff(self, *args, **kwargs)
        observation["delegated"] = True
        return result

    downloader_module.YtDlpMediaDownloader._commit_handoff = observed_commit_handoff

    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity

    lease_store = app.media_credential_lease_store
    channel_store = app.media_credential_channel_store
    original_now = lease_store._now
    original_channel_now = channel_store._now
    # The channel and the lease read the SAME controlled, non-decreasing
    # clock.  A channel that still uses the wall clock would issue an
    # envelope that is already expired for the controlled lease, and the
    # refusal would be a harness artefact instead of the product fact.
    lease_store._now = lambda: clock["now"]
    channel_store._now = lambda: clock["now"]
    try:
        origin = f"chrome-extension://{SYNTHETIC_EXTENSION_ID}"
        client = TestClient(app.app)
        app.companion_session_broker.clear()
        token = app.companion_session_broker.issue(origin)["token"]
        headers = {"Origin": origin, "Authorization": f"Bearer {token}"}

        from navia_runtime.modules.media_companion.vision import provider_settings

        provider_id = provider_settings.MINIMAX_CN_PROVIDER_ID
        app.vision_provider_store.upsert(provider_id, {"apiKey": SYNTHETIC_PROVIDER_KEY})
        app.vision_provider_store.update_test_status(provider_id, {"status": "ok"})
        app.vision_provider_store.select(provider_id)

        # ---- the PRIMARY task: the REAL acquisition and the REAL handoff
        # The task id ends with the OWNED envelope id marker of the fixture,
        # so the SECOND task of this composition receives a DIFFERENT
        # envelope id and no envelope is ever replayed.
        task_id = "media_task_" + "b" * 32
        source_identity = FIXTURE_SOURCE_IDENTITY
        app.media_outline_task_store.reserve_source_authority(
            source_identity, task_id, "bilibili", "bilibili-media-consent/v1", 2,
        )
        outline = client.post(
            "/v1/media/outline-tasks", json={"sourceIdentity": source_identity}, headers=headers
        )
        observations["stages"].append({"stage": "outline-task", "status": outline.status_code})
        if outline.status_code != 201:
            observations["outlineRefusal"] = {"status": outline.status_code}
            return observations
        leased = _lease_for_task(client, headers, origin, task_id=task_id)
        observations["stages"].append({"stage": "credential-channel", "status": leased["channelStatus"]})
        observations["stages"].append({"stage": "credential-lease", "status": leased.get("leaseStatus")})
        if leased.get("lease") is None:
            observations["leaseRefusal"] = {"status": leased.get("leaseStatus")}
            return observations
        lease = leased["lease"]

        body = {
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "adapterId": "bilibili",
            "mediaId": FIXTURE_BVID,
            "playbackUnitId": FIXTURE_PLAYBACK_UNIT,
            "partId": FIXTURE_PART,
            "consentPolicyId": "bilibili-media-consent/v1",
            "consentPolicyRevision": 2,
        }
        created = client.post("/v1/media/acquisitions", json=body, headers=headers)
        observations["stages"].append({"stage": "acquisition-create", "status": created.status_code})
        resolved = client.post("/v1/media/acquisitions/resolve", json=body, headers=headers)
        observations["stages"].append({"stage": "acquisition-resolve", "status": resolved.status_code})
        executed = client.post(f"/v1/media/acquisitions/{task_id}/execute", headers=headers)
        observations["stages"].append({"stage": "acquisition-execute", "status": executed.status_code})
        if executed.status_code != 200:
            payload = executed.json()
            observations["executeRefusal"] = {
                "status": executed.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
            return observations
        outcome = executed.json().get("data") or {}
        observations["acquisition"] = {
            "outcome": outcome.get("outcome"),
            "route": (outcome.get("input") or {}).get("route"),
        }
        deadline = time.monotonic() + 240
        projection_state = None
        while time.monotonic() < deadline:
            projection_state = app.media_transcript_projection_service.get(task_id)
            if projection_state.get("terminal"):
                break
            time.sleep(0.5)
        observations["transcript"] = {
            "state": (projection_state or {}).get("state"),
            "terminal": bool((projection_state or {}).get("terminal")),
            "segmentCount": len((projection_state or {}).get("segments") or []),
        }
        # The pinned tool of THIS task: the identity a NEW downloader uses.
        snapshot = app.media_dependency_manager.leased_snapshot(task_id)
        yt_dlp_path = app.resolve_managed_yt_dlp(snapshot)
        observations["tool"] = {
            "present": bool(yt_dlp_path),
            "snapshotPresent": snapshot is not None,
        }
        if not yt_dlp_path:
            observations["toolRefusal"] = {"code": "V3_MEDIA_RUNTIME_OFFLINE"}
            return observations

        # The VISUAL acquisition: the REAL download, the REAL early handoff
        # and the REAL auxiliary proof.
        downloads_before = counter["calls"]
        materialized = client.post(
            f"/v1/media/outline-tasks/{task_id}/materialize-visual",
            json={"credentialLeaseId": lease["leaseId"]},
            headers=headers,
        )
        observations["stages"].append({"stage": "materialize-visual", "status": materialized.status_code})
        if materialized.status_code != 200:
            payload = materialized.json()
            observations["materializeRefusal"] = {
                "status": materialized.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
            return observations
        observations["downloads"] = {
            "beforeVisual": downloads_before,
            "afterVisual": counter["calls"],
        }
        cache = app.media_download_cache
        # R1: the temporary credential material and the temporary cookiefile
        # are REALLY released after the credential-dependent acquisition.  The
        # observation carries a COUNT and a BOOLEAN only: no credential
        # content and no credential length is persisted.
        cookie_files = sorted(entry.name for entry in Path(cache.root).glob(".cookie_*.txt"))
        material_released = False
        try:
            material_released = not app.media_credential_lease_store.resolve_credentials(
                lease["leaseId"], task_id
            )
        except Exception:
            material_released = False
        observations["release"] = {
            "temporaryCookieFileCount": len(cookie_files),
            "credentialMaterialReleased": material_released,
            "cookiePathPresentAtDownload": download_observations["cookiePathPresent"],
            "cookiePathPresentAfter": bool(cookie_files),
            "credentialsPresentAtDownload": download_observations["credentialsPresent"],
        }
        context = app.media_acquisition_coordinator.acquisition_context(task_id)
        cache_before = _cache_facts(cache, source_identity, task_id=task_id, context=context)
        diagnostic_before = app.media_source_proof_consumer.diagnostics(task_id)
        handoff_before = app.media_outline_task_store.load_processing_handoff(task_id)
        observations["before"] = {
            "cache": cache_before,
            "handoffPresent": handoff_before is not None,
            "handoffState": (handoff_before or {}).get("state"),
            "verifiedLocalInput": (handoff_before or {}).get("verifiedLocalInput"),
            "credentialMaterialReleased": (handoff_before or {}).get("credentialMaterialReleased"),
            "proofAttemptCount": (diagnostic_before or {}).get("attemptCount"),
            "proofOutcome": (diagnostic_before or {}).get("outcome"),
        }

        # The lease expires NATURALLY: the controlled clock crosses the
        # lease's own expiry.
        advance(120)
        expiry: dict[str, object] = {"credentialRefused": False, "code": None}
        try:
            app.media_credential_access_owner.select(
                task_id=task_id, adapter_id="bilibili", lease_id=lease["leaseId"]
            )
        except Exception as error:  # noqa: BLE001 - the refusal is the fact
            expiry["credentialRefused"] = True
            expiry["code"] = safe_code(getattr(error, "code", None))
        observations["expiry"] = expiry

        # A NEW visual downloader instance: the visual step resolves its own
        # downloader from the task's own snapshot.
        app.media_visual_sandbox.create(task_id)
        new_downloader = app.build_media_downloader(
            app.media_visual_sandbox,
            yt_dlp_path=yt_dlp_path,
            strict=True,
            source_proof_consumer=app.media_source_proof_consumer,
        )
        credential_requests = {"count": 0}

        def forbidden_access():
            credential_requests["count"] += 1
            raise AssertionError("the reused visual acquisition resolved a credential")

        identity = MediaIdentity(
            "bilibili", FIXTURE_BVID, FIXTURE_PLAYBACK_UNIT, FIXTURE_PART, 1, 1, 1.0
        )
        reuse: dict[str, object] = {"reused": False}
        downloads_at_reuse = counter["calls"]
        try:
            media, duration_ms = new_downloader.acquire_video(task_id, identity, forbidden_access)
            reuse = {
                "reused": True,
                "durationMs": int(duration_ms),
                "sha256": media.sha256,
                "byteLength": int(media.byte_length),
            }
        except Exception as error:  # noqa: BLE001 - the refusal is the fact
            reuse = {
                "reused": False,
                "code": safe_code(getattr(error, "code", None)),
                "type": type(error).__name__,
            }
        diagnostic_after = app.media_source_proof_consumer.diagnostics(task_id)
        cache_after = _cache_facts(cache, source_identity, task_id=task_id, context=context)
        observations["reuse"] = {
            **reuse,
            "credentialRequests": credential_requests["count"],
            "downloadCallsBefore": downloads_at_reuse,
            "downloadCallsAfter": counter["calls"],
            "proofAttemptCount": (diagnostic_after or {}).get("attemptCount"),
            "cacheEntryGenerationUnchanged": (
                cache_before["entryGeneration"] == cache_after["entryGeneration"]
            ),
            "cacheContentUnchanged": cache_before["contentSha256"] == cache_after["contentSha256"],
            "cacheExpiryUnchanged": cache_before["expiresAt"] == cache_after["expiresAt"],
            "proofIdentityUnchanged": (
                cache_before["proofAcquisitionRecordId"] == cache_after["proofAcquisitionRecordId"]
            ),
        }

        # ---- the paired refusals -----------------------------------------
        other_task = "media_task_" + "c" * 32
        app.media_outline_task_store.reserve_source_authority(
            OTHER_SOURCE_IDENTITY, other_task, "bilibili", "bilibili-media-consent/v1", 2,
        )
        outline = client.post(
            "/v1/media/outline-tasks", json={"sourceIdentity": OTHER_SOURCE_IDENTITY}, headers=headers
        )
        observations["stages"].append({"stage": "other-outline-task", "status": outline.status_code})
        if outline.status_code != 201:
            observations["otherOutlineRefusal"] = {"status": outline.status_code}
            return observations
        other_leased = _lease_for_task(client, headers, origin, task_id=other_task)
        if other_leased.get("lease") is None:
            observations["otherLeaseRefusal"] = {"status": other_leased.get("leaseStatus")}
            return observations
        other_lease = other_leased["lease"]
        other_body = {
            "taskId": other_task,
            "sourceIdentity": OTHER_SOURCE_IDENTITY,
            "adapterId": "bilibili",
            "mediaId": OTHER_BVID,
            "playbackUnitId": OTHER_PLAYBACK_UNIT,
            "partId": FIXTURE_PART,
            "consentPolicyId": "bilibili-media-consent/v1",
            "consentPolicyRevision": 2,
        }
        created = client.post("/v1/media/acquisitions", json=other_body, headers=headers)
        observations["stages"].append({"stage": "other-acquisition-create", "status": created.status_code})
        resolved = client.post("/v1/media/acquisitions/resolve", json=other_body, headers=headers)
        observations["stages"].append({"stage": "other-acquisition-resolve", "status": resolved.status_code})
        executed = client.post(f"/v1/media/acquisitions/{other_task}/execute", headers=headers)
        observations["stages"].append({"stage": "other-acquisition-execute", "status": executed.status_code})
        if executed.status_code != 200:
            payload = executed.json()
            observations["otherExecuteRefusal"] = {
                "status": executed.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
            return observations
        deadline = time.monotonic() + 240
        while time.monotonic() < deadline:
            other_projection = app.media_transcript_projection_service.get(other_task)
            if other_projection.get("terminal"):
                break
            time.sleep(0.5)
        # The natural expiry is placed EXACTLY between the download and the
        # early handoff commit.
        phase["current"] = "expiry_before_commit"
        downloads_before_other = counter["calls"]
        materialized = client.post(
            f"/v1/media/outline-tasks/{other_task}/materialize-visual",
            json={"credentialLeaseId": other_lease["leaseId"]},
            headers=headers,
        )
        phase["current"] = "primary"
        observations["stages"].append(
            {"stage": "other-materialize-visual", "status": materialized.status_code}
        )
        other_handoff = app.media_outline_task_store.load_processing_handoff(other_task)
        observations["expiryBeforeCommit"] = {
            "status": materialized.status_code,
            "code": (
                safe_code((materialized.json().get("error") or {}).get("code"))
                if materialized.status_code != 200
                else None
            ),
            "downloadCalls": counter["calls"] - downloads_before_other,
            "handoffPresent": other_handoff is not None,
        }
        # A task WITHOUT an early handoff never reuses: the new visual step
        # needs a credential, and the expired authority refuses it.
        other_snapshot = app.media_dependency_manager.leased_snapshot(other_task)
        other_tool = app.resolve_managed_yt_dlp(other_snapshot)
        other_requests = {"count": 0}
        other_reuse: dict[str, object] = {"reused": False}
        if other_tool:
            app.media_visual_sandbox.create(other_task)
            other_downloader = app.build_media_downloader(
                app.media_visual_sandbox,
                yt_dlp_path=other_tool,
                strict=True,
                source_proof_consumer=app.media_source_proof_consumer,
            )

            def other_access():
                other_requests["count"] += 1
                return app.media_credential_access_owner.select(
                    task_id=other_task, adapter_id="bilibili", lease_id=other_lease["leaseId"]
                )

            other_identity = MediaIdentity(
                "bilibili", OTHER_BVID, OTHER_PLAYBACK_UNIT, FIXTURE_PART, 1, 1, 1.0
            )
            downloads_before_reuse = counter["calls"]
            try:
                media, duration_ms = other_downloader.acquire_video(
                    other_task, other_identity, other_access
                )
                other_reuse = {"reused": True, "durationMs": int(duration_ms)}
            except Exception as error:  # noqa: BLE001 - the refusal is the fact
                other_reuse = {
                    "reused": False,
                    "code": safe_code(getattr(error, "code", None)),
                    "type": type(error).__name__,
                }
            observations["reuseWithoutHandoff"] = {
                **other_reuse,
                "credentialRequests": other_requests["count"],
                "downloadCallsBefore": downloads_before_reuse,
                "downloadCallsAfter": counter["calls"],
            }
        else:
            # The stage did NOT complete: the key is NOT created, so a case
            # can never read a prefilled value in place of the observation.
            observations["reuseWithoutHandoffRefusal"] = {
                "code": "V3_MEDIA_RUNTIME_OFFLINE"
            }
    finally:
        lease_store._now = original_now
        channel_store._now = original_channel_now
        downloader_module.YtDlpMediaDownloader._commit_handoff = original_commit_handoff
    observations["semanticBindingDiagnostic"] = read_semantic_binding_diagnostic(task_id)
    return observations


def _drive_sr9_asr(*, work: Path, stop_variant: str = "none") -> dict:
    """The decisive R1/R9 composition of the PRIMARY ASR route.

    The REAL primary acquisition downloads the media, releases the
    credential material and hands the verified full video off BEFORE the
    local inference runs.  The controlled clock then crosses the natural
    expiry of the lease and the FIRST visual step of this task is served by
    a NEW downloader instance from the cache: it resolves NO credential,
    downloads nothing and runs NO further ASR.

    The subtitle composition (``_drive_sr9``) keeps its own valid positive
    control.  This case adds the primary acquisition, the real consumption
    and the handoff that exists BEFORE the inference.
    """

    work = Path(work)
    observations: dict[str, object] = {"case": "sr9asr", "stages": []}
    observations["guards"] = install_external_guards()
    observations["guardProbes"] = probe_external_guards()
    install_owner_observation()
    install_asr_availability_boundary()
    install_asr_provider_boundary()
    install_memory_secret_backend()
    install_provider_http_boundary(responder=provider_responder)
    install_owned_ocr_engine()
    # The PRIMARY ASR route: the authored subtitle is NOT available, so the
    # REAL coordinator takes the credentialed media ASR route.
    install_portal_http_boundary(subtitles=False)

    from navia_runtime.modules.media_companion.dependencies import catalog

    tool_path = (
        Path(os.environ[TOOL_ROOT_VARIABLE])
        / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )

    clock: dict[str, datetime] = {"now": datetime.now(timezone.utc)}
    transcribe_observations: list[dict[str, object]] = []

    def advance(seconds: int) -> None:
        clock["now"] = clock["now"] + timedelta(seconds=seconds)

    boundary = install_download_boundary(work=work / "transport", tool_path=tool_path)
    counter = boundary["counter"]

    import navia_runtime.app as app
    from fastapi.testclient import TestClient

    # The REAL ASR substitute records WHEN the inference happened, so the
    # handoff can be compared with the inference it precedes.  The
    # observation is installed at the ACTUAL ML factory delegate: the class
    # that the APPLICATION's provider factory instantiates.  The package
    # symbols are not the call site: the application captured its own
    # reference when it was imported, so a package level replacement never
    # reaches the real transcription.
    base_provider = app.FunAsrLlamaCppProviderAdapter

    class ObservedProvider(base_provider):  # type: ignore[misc, valid-type]
        def transcribe(self, audio, *, timeout, cancel_event):
            # The REAL handoff must ALREADY exist at this call point: the
            # observation READS the durable row of its owner, it never
            # fills one in.
            row = app.media_outline_task_store.load_processing_handoff(audio.task_id)
            # The ACTUAL stop Event of the primary is the OWNER's event: the
            # observation compares the identity, it never replaces it.
            owner_event = app.media_processing_handoff_owner.stop_event(audio.task_id)
            transcribe_observations.append({
                "at": datetime.now(timezone.utc)
                .isoformat(timespec="milliseconds")
                .replace("+00:00", "Z"),
                "handoffPresent": row is not None,
                "handoffHandedOffAt": (row or {}).get("handedOffAt"),
                "verifiedLocalInput": (row or {}).get("verifiedLocalInput"),
                "stopEventIsOwnerEvent": cancel_event is owner_event,
                "stopEventSet": bool(getattr(cancel_event, "is_set", lambda: False)()),
            })
            if stop_variant != "none":
                # The REAL inference waits at the provider barrier.  It stops
                # ONLY when the SAME Event of the owner is set: no model and
                # no real inference is needed at this named boundary.
                from navia_runtime.modules.media_companion.asr.provider import AsrProviderError

                barrier_deadline = time.monotonic() + 120
                while time.monotonic() < barrier_deadline:
                    if cancel_event.is_set():
                        transcribe_observations[-1]["stopObserved"] = True
                        raise AsrProviderError(
                            "V3_ASR_PROCESS_CANCELLED", "The primary was stopped by its owner."
                        )
                    time.sleep(0.05)
                transcribe_observations[-1]["stopObserved"] = False
                raise AsrProviderError(
                    "V3_ASR_PROCESS_TIMEOUT", "The primary barrier reached its deadline."
                )
            return super().transcribe(audio, timeout=timeout, cancel_event=cancel_event)

    app.FunAsrLlamaCppProviderAdapter = ObservedProvider

    if stop_variant == "persistent_disable":
        # The GENUINE persistent authority of the product.  The portal
        # VERIFICATION is the named network boundary and it is the ONLY thing
        # that is doubled: the store, its session, its generation and its
        # stop wiring stay REAL.
        from navia_runtime.modules.media_companion.vision import provider_settings

        app.media_portal_settings_store._verifier = lambda cookies: {"loggedIn": True}
        # The secret backend of the owned store is the owned memory store: the
        # OS secret store is never read.
        app.media_portal_settings_store.secret_store = provider_settings.MemorySecretStore()
        app.media_portal_settings_store.save(
            "# Netscape HTTP Cookie File\n"
            f".bilibili.com\tTRUE\t/\tFALSE\t{int(time.time()) + 3600}\tSESSDATA\tsynthetic-local-value\n"
        )

    lease_store = app.media_credential_lease_store
    channel_store = app.media_credential_channel_store
    original_now = lease_store._now
    original_channel_now = channel_store._now
    # The channel and the lease read the SAME controlled, non-decreasing
    # clock.
    lease_store._now = lambda: clock["now"]
    channel_store._now = lambda: clock["now"]
    # The credential selections of the WHOLE composition are counted: the
    # visual step must not resolve an authority at all.
    access_owner = app.media_credential_access_owner
    original_select = access_owner.select
    credential_selects = {"count": 0}

    def counting_select(**kwargs):
        credential_selects["count"] += 1
        selected = original_select(**kwargs)
        # The REAL selected authority of this acquisition and its generation.
        credential_selects["mode"] = getattr(selected, "mode", None)
        credential_selects["generation"] = getattr(selected, "session_generation", None)
        credential_selects["taskId"] = getattr(selected, "task_id", None)
        return selected

    access_owner.select = counting_select
    try:
        origin = f"chrome-extension://{SYNTHETIC_EXTENSION_ID}"
        client = TestClient(app.app)
        app.companion_session_broker.clear()
        token = app.companion_session_broker.issue(origin)["token"]
        headers = {"Origin": origin, "Authorization": f"Bearer {token}"}

        from navia_runtime.modules.media_companion.vision import provider_settings

        provider_id = provider_settings.MINIMAX_CN_PROVIDER_ID
        app.vision_provider_store.upsert(provider_id, {"apiKey": SYNTHETIC_PROVIDER_KEY})
        app.vision_provider_store.update_test_status(provider_id, {"status": "ok"})
        app.vision_provider_store.select(provider_id)

        task_id = "media_task_" + "b" * 32
        source_identity = FIXTURE_SOURCE_IDENTITY
        app.media_outline_task_store.reserve_source_authority(
            source_identity, task_id, "bilibili", "bilibili-media-consent/v1", 2,
        )
        outline = client.post(
            "/v1/media/outline-tasks", json={"sourceIdentity": source_identity}, headers=headers
        )
        observations["stages"].append({"stage": "outline-task", "status": outline.status_code})
        if outline.status_code != 201:
            observations["outlineRefusal"] = {"status": outline.status_code}
            return observations
        # The ORIGINAL revocation token of the REAL lease is observed at the
        # issuance: the stop variants revoke with it and never with a new one.
        issued: dict[str, str] = {}
        original_issue = app.media_credential_lease_store.issue

        def capturing_issue(channel, envelope):
            token, public = original_issue(channel, envelope)
            issued["revocationToken"] = token
            return token, public

        if stop_variant == "persistent_disable":
            # No task lease is issued: the real selector must use the saved
            # persistent authority rather than its preferred temporary lease.
            lease = {}
        else:
            app.media_credential_lease_store.issue = capturing_issue
            leased = _lease_for_task(client, headers, origin, task_id=task_id)
            observations["stages"].append({"stage": "credential-channel", "status": leased["channelStatus"]})
            observations["stages"].append({"stage": "credential-lease", "status": leased.get("leaseStatus")})
            if leased.get("lease") is None:
                observations["leaseRefusal"] = {"status": leased.get("leaseStatus")}
                return observations
            lease = leased["lease"]

        body = {
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "adapterId": "bilibili",
            "mediaId": FIXTURE_BVID,
            "playbackUnitId": FIXTURE_PLAYBACK_UNIT,
            "partId": FIXTURE_PART,
            "consentPolicyId": "bilibili-media-consent/v1",
            "consentPolicyRevision": 2,
        }
        created = client.post("/v1/media/acquisitions", json=body, headers=headers)
        observations["stages"].append({"stage": "acquisition-create", "status": created.status_code})
        resolved = client.post("/v1/media/acquisitions/resolve", json=body, headers=headers)
        observations["stages"].append({"stage": "acquisition-resolve", "status": resolved.status_code})
        executed = client.post(f"/v1/media/acquisitions/{task_id}/execute", headers=headers)
        observations["stages"].append({"stage": "acquisition-execute", "status": executed.status_code})
        if executed.status_code != 200:
            payload = executed.json()
            observations["executeRefusal"] = {
                "status": executed.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
            return observations
        outcome = executed.json().get("data") or {}
        observations["acquisition"] = {
            "outcome": outcome.get("outcome"),
            "route": (outcome.get("input") or {}).get("route"),
        }
        deadline = time.monotonic() + 240
        projection_state = None
        stop_trigger: dict[str, object] = {"variant": stop_variant, "triggered": False, "code": None}
        while time.monotonic() < deadline:
            projection_state = app.media_transcript_projection_service.get(task_id)
            if projection_state.get("terminal"):
                break
            if stop_variant != "none" and not stop_trigger["triggered"] and transcribe_observations:
                # The REAL inference is AT the provider barrier: the actual
                # authority of the task is revoked NOW.
                stop_trigger["triggered"] = True
                try:
                    if stop_variant == "active_revoke":
                        # The ACTIVE lease is revoked with its ORIGINAL token.
                        app.media_credential_lease_store.revoke(
                            lease["leaseId"], issued.get("revocationToken", "")
                        )
                    elif stop_variant == "expiry_revoke":
                        # The lease expires NATURALLY and is then revoked with
                        # the ORIGINAL token.
                        advance(120)
                        app.media_credential_lease_store.revoke(
                            lease["leaseId"], issued.get("revocationToken", "")
                        )
                    elif stop_variant == "persistent_disable":
                        # The CONFIGURED persistent session is disabled: its
                        # generation changes and the bound task stops.
                        app.media_portal_settings_store.set_enabled(False)
                    else:
                        raise AssertionError("an unknown stop variant")
                except Exception as error:  # noqa: BLE001 - the refusal is the fact
                    stop_trigger["code"] = safe_code(getattr(error, "code", None))
            time.sleep(0.5)
        observations["transcript"] = {
            "state": (projection_state or {}).get("state"),
            "terminal": bool((projection_state or {}).get("terminal")),
            "segmentCount": len((projection_state or {}).get("segments") or []),
        }
        observations["stop"] = stop_trigger
        observations["authority"] = {
            "mode": credential_selects.get("mode"),
            "generation": credential_selects.get("generation"),
            "selects": credential_selects.get("count"),
        }
        # The ACTUAL consumer facts: the primary published no private result,
        # no consumption and no success.
        observations["consumer"] = {
            "privateResultPresent": False,
            "consumptionPresent": (
                app.media_transcript_service.private_audio_consumption(task_id) is not None
            ),
            "ownerStopped": app.media_processing_handoff_owner.stopped(task_id),
            "stopReason": app.media_processing_handoff_owner.stop_reason(task_id),
            "transcribeCount": len(transcribe_observations),
            "stopObservedAtBarrier": (
                transcribe_observations[-1].get("stopObserved") if transcribe_observations else None
            ),
        }
        try:
            app.media_transcript_service.private_segments(task_id)
            observations["consumer"]["privateResultPresent"] = True
        except Exception:
            observations["consumer"]["privateResultPresent"] = False
        if stop_variant != "none":
            # The stop variant IS the subject of this case: the later visual
            # step belongs to the positive composition.
            return observations
        # The PRIMARY facts: the real acquisition, the real consumption and
        # the early handoff that exists BEFORE the inference.
        handoff = app.media_outline_task_store.load_processing_handoff(task_id)
        cache = app.media_download_cache
        context = app.media_acquisition_coordinator.acquisition_context(task_id)
        cache_before = _cache_facts(cache, source_identity, task_id=task_id, context=context)
        observations["before"] = {
            "cache": cache_before,
            "handoffPresent": handoff is not None,
            "handoffState": (handoff or {}).get("state"),
            "handoffHandedOffAt": (handoff or {}).get("handedOffAt"),
            "verifiedLocalInput": (handoff or {}).get("verifiedLocalInput"),
            "credentialMaterialReleased": (handoff or {}).get("credentialMaterialReleased"),
            "consumptionPresent": (
                app.media_transcript_service.private_audio_consumption(task_id) is not None
            ),
            "transcribeCount": len(transcribe_observations),
            "inferenceAt": (
                transcribe_observations[-1]["at"] if transcribe_observations else None
            ),
            # The PRIMARY observed the OWNER's actual stop Event.
            "stopEventIsOwnerEvent": (
                transcribe_observations[-1]["stopEventIsOwnerEvent"]
                if transcribe_observations
                else None
            ),
            "stopEventSet": (
                transcribe_observations[-1]["stopEventSet"]
                if transcribe_observations
                else None
            ),
            "handoffPresentAtInference": (
                transcribe_observations[-1]["handoffPresent"]
                if transcribe_observations
                else None
            ),
            "downloadCalls": counter["calls"],
        }
        # R9: a NEW runtime owner (a new store on the SAME durable database)
        # may not revive the old local handle, and the completed consumption
        # stays readable.
        from navia_runtime.modules.media_companion.acquisition.audio_consumption import (
            AudioConsumptionStore,
        )
        from navia_runtime.modules.media_companion.processing_handoff import (
            ProcessingHandoffOwner,
        )
        from navia_runtime.modules.media_companion.task_store import MediaTaskStore

        restarted_store = MediaTaskStore(app.media_outline_task_store.db_path)
        restarted_owner = ProcessingHandoffOwner(
            store=restarted_store,
            leases=app.media_credential_lease_store,
            access=app.media_credential_access_owner,
        )
        restarted_consumptions = AudioConsumptionStore(app.media_audio_stager.tasks_root)
        observations["restart"] = {
            "runtimeOwnerEpochChanged": (
                restarted_store.runtime_owner_epoch()
                != app.media_outline_task_store.runtime_owner_epoch()
            ),
            "localHandleRevived": restarted_owner.load(task_id) is not None,
            "consumptionReadable": restarted_consumptions.load(task_id) is not None,
        }
        # The lease expires NATURALLY before the FIRST visual step.
        advance(120)
        expiry: dict[str, object] = {"credentialRefused": False, "code": None}
        try:
            app.media_credential_access_owner.select(
                task_id=task_id, adapter_id="bilibili", lease_id=lease["leaseId"]
            )
        except Exception as error:  # noqa: BLE001 - the refusal is the fact
            expiry["credentialRefused"] = True
            expiry["code"] = safe_code(getattr(error, "code", None))
        observations["expiry"] = expiry
        # The visual step is measured on its own: the expiry probe above
        # selected an authority on purpose.
        credential_selects["count"] = 0

        # The FIRST visual step of this task: a NEW downloader instance from
        # the task's own snapshot.
        snapshot = app.media_dependency_manager.leased_snapshot(task_id)
        yt_dlp_path = app.resolve_managed_yt_dlp(snapshot)
        observations["tool"] = {
            "present": bool(yt_dlp_path),
            "snapshotPresent": snapshot is not None,
        }
        if not yt_dlp_path:
            observations["toolRefusal"] = {"code": "V3_MEDIA_RUNTIME_OFFLINE"}
            return observations
        downloads_before_visual = counter["calls"]
        transcribes_before_visual = len(transcribe_observations)
        materialized = client.post(
            f"/v1/media/outline-tasks/{task_id}/materialize-visual",
            json={"credentialLeaseId": lease["leaseId"]},
            headers=headers,
        )
        observations["stages"].append({"stage": "materialize-visual", "status": materialized.status_code})
        if materialized.status_code != 200:
            payload = materialized.json()
            observations["materializeRefusal"] = {
                "status": materialized.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
            return observations
        cache_after = _cache_facts(cache, source_identity, task_id=task_id, context=context)
        observations["visual"] = {
            "status": materialized.status_code,
            "downloadCallsBefore": downloads_before_visual,
            "downloadCallsAfter": counter["calls"],
            "noDownload": counter["calls"] == downloads_before_visual,
            "transcribeCountBefore": transcribes_before_visual,
            "transcribeCountAfter": len(transcribe_observations),
            "noFurtherAsr": len(transcribe_observations) == transcribes_before_visual,
            "credentialSelects": credential_selects["count"],
            "cacheEntryGenerationUnchanged": (
                cache_before["entryGeneration"] == cache_after["entryGeneration"]
            ),
            "cacheContentUnchanged": cache_before["contentSha256"] == cache_after["contentSha256"],
            "cacheExpiryUnchanged": cache_before["expiresAt"] == cache_after["expiresAt"],
            "proofIdentityUnchanged": (
                cache_before["proofAcquisitionRecordId"] == cache_after["proofAcquisitionRecordId"]
            ),
            "consumptionPresent": (
                app.media_transcript_service.private_audio_consumption(task_id) is not None
            ),
        }
    finally:
        lease_store._now = original_now
        channel_store._now = original_channel_now
        access_owner.select = original_select
        app.FunAsrLlamaCppProviderAdapter = base_provider
    observations["semanticBindingDiagnostic"] = read_semantic_binding_diagnostic(task_id)
    return observations


def _lease_remaining_seconds(lease: dict[str, object]) -> float:
    """The REMAINING credential-dependent download deadline of ONE lease."""

    expires = lease.get("expiresAt")
    if not isinstance(expires, str) or not expires:
        return 0.0
    try:
        moment = datetime.fromisoformat(expires.replace("Z", "+00:00"))
    except ValueError:
        return 0.0
    if moment.tzinfo is None:
        return 0.0
    return max(0.0, moment.timestamp() - time.time())


def _owned_group_alive(pids: list[int]) -> bool:
    """True when ANY of the recorded owned groups is still alive."""

    for pid in pids:
        try:
            os.killpg(pid, 0)
        except ProcessLookupError:
            continue
        except OSError:
            continue
        return True
    return False


def _drive_acquire_cancel(*, work: Path, stop_trigger_name: str = "cancel") -> dict:
    """The ACTUAL acquisition with a running owned child and a real cancel.

    The owned transport child really RUNS.  The task is cancelled while the
    acquisition is executing: the cancel keeps its existing 409, the stop
    signal reaches the running child, its OWNED group exits and the worker
    owns the cleanup of its cookie and its temporary files.  No handoff and
    no consumption exist.
    """

    work = Path(work)
    observations: dict[str, object] = {"case": "acquire-cancel", "stages": []}
    observations["guards"] = install_external_guards()
    observations["guardProbes"] = probe_external_guards()
    install_owner_observation()
    install_asr_availability_boundary()
    install_asr_provider_boundary()
    install_memory_secret_backend()
    install_provider_http_boundary(responder=provider_responder)
    install_owned_ocr_engine()
    install_portal_http_boundary(subtitles=False)

    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionError,
        MediaAcquisitionRequest,
    )
    from navia_runtime.modules.media_companion.dependencies import catalog

    tool_path = (
        Path(os.environ[TOOL_ROOT_VARIABLE])
        / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )
    work.mkdir(parents=True, exist_ok=True)
    # The owned transport child RUNS until this release file appears and it
    # signals its readiness before it waits.
    release = work / "release-download"
    ready = work / "transport-ready"
    boundary = install_download_boundary(
        work=work / "transport", tool_path=tool_path, wait_for=release, ready_for=ready
    )
    counter = boundary["counter"]

    import navia_runtime.app as app
    from fastapi.testclient import TestClient

    # The SAME controlled clock as the SR9 composition: the channel and the
    # lease read ONE non-decreasing clock and the expiry trigger uses it.
    clock: dict[str, datetime] = {"now": datetime.now(timezone.utc)}

    def advance(seconds: int) -> None:
        clock["now"] = clock["now"] + timedelta(seconds=seconds)

    app.media_credential_lease_store._now = lambda: clock["now"]
    app.media_credential_channel_store._now = lambda: clock["now"]

    origin = f"chrome-extension://{SYNTHETIC_EXTENSION_ID}"
    client = TestClient(app.app)
    app.companion_session_broker.clear()
    token = app.companion_session_broker.issue(origin)["token"]
    headers = {"Origin": origin, "Authorization": f"Bearer {token}"}

    task_id = "media_task_" + "c" * 32
    source_identity = FIXTURE_SOURCE_IDENTITY
    coordinator = app.media_acquisition_coordinator
    coordinator.create(
        MediaAcquisitionRequest(
            task_id=task_id,
            source_identity=source_identity,
            adapter_id="bilibili",
            media_id=FIXTURE_BVID,
            playback_unit_id=FIXTURE_PLAYBACK_UNIT,
            part_id=FIXTURE_PART,
            consent_policy_id="bilibili-media-consent/v1",
            consent_policy_revision=2,
        )
    )
    # The REAL selected authority of the task: a REAL task lease.  Its
    # ORIGINAL revocation token is observed at the issuance.
    issued: dict[str, str] = {}
    original_issue = app.media_credential_lease_store.issue

    def capturing_issue(channel, envelope):
        token, public = original_issue(channel, envelope)
        issued["revocationToken"] = token
        return token, public

    app.media_credential_lease_store.issue = capturing_issue
    leased = _lease_for_task(client, headers, origin, task_id=task_id)
    observations["stages"].append({"stage": "credential-lease", "status": leased.get("leaseStatus")})
    if leased.get("lease") is None:
        observations["leaseRefusal"] = {"status": leased.get("leaseStatus")}
        return observations
    # The ACTUAL lease of THIS invocation: the revoke and the expiry
    # branches below use it and never an undefined name.
    lease = leased["lease"]
    # The SIGNAL-ONLY stop of the task, exactly as the production execute
    # route registers it.
    coordinator.register_stop_signal(
        task_id,
        lambda: app.media_processing_handoff_owner.request_stop(task_id, "task_cancel"),
    )

    outcome: dict[str, object] = {}

    def acquire() -> None:
        try:
            snapshot = app.media_dependency_manager.acquire_snapshot(task_id)
            outcome["result"] = coordinator.acquire_input(
                task_id,
                lease_store=app.media_credential_lease_store,
                acquirers=app.build_media_acquirers(snapshot),
                preserve_expected_failures=True,
            )
        except Exception as error:  # noqa: BLE001 - the failure is the fact
            outcome["error"] = error

    # The REAL bounded credential-dependent download deadline of THIS lease.
    budget = _lease_remaining_seconds(lease)
    observations["downloadBudgetSeconds"] = budget
    started = time.monotonic()
    worker = threading.Thread(target=acquire, daemon=True)
    owned_pids: list[int] = []
    stop_trigger: dict[str, object] = {"trigger": stop_trigger_name, "code": None}
    try:
        worker.start()
        # Readiness and every observation after spawn share the cleanup owner.
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline and not ready.exists():
            time.sleep(0.05)
        observations["childReady"] = ready.exists()
        observations["downloadStarted"] = counter["calls"] > 0
        owned_pids = list(boundary.get("ownedPids") or [])
        if stop_trigger_name == "cancel":
            # The CANCEL of the executing acquisition keeps its existing 409.
            try:
                coordinator.cancel(task_id)
                stop_trigger["refused"] = False
            except MediaAcquisitionError as error:
                stop_trigger["refused"] = True
                stop_trigger["code"] = safe_code(getattr(error, "code", None))
                stop_trigger["status"] = int(getattr(error, "status", 0) or 0)
        elif stop_trigger_name == "revoke":
            # The REAL selected authority is revoked with its ORIGINAL token.
            app.media_credential_lease_store.revoke(
                lease["leaseId"], issued.get("revocationToken", "")
            )
            stop_trigger["refused"] = False
        elif stop_trigger_name == "expiry":
            # The EXPIRY is NOT a post-handoff token revoke: no consumed
            # handoff exists while this child downloads.  The EXISTING
            # bounded credential-dependent download deadline expires on its
            # own and no revoke is invented.
            stop_trigger["refused"] = False
        else:
            raise AssertionError("an unknown stop trigger")
        observations["cancel"] = {
            "refused": bool(stop_trigger.get("refused")),
            "code": stop_trigger.get("code"),
            "status": stop_trigger.get("status"),
        }
        # The transport stays BLOCKED: the stop must terminate the owned group
        # and the worker on its own.  The release file is ONLY the failure and
        # finally fallback.
        group_deadline = time.monotonic() + 90
        while time.monotonic() < group_deadline and owned_pids and _owned_group_alive(owned_pids):
            time.sleep(0.05)
        observations["ownedGroupExited"] = not _owned_group_alive(owned_pids)
        worker.join(timeout=90)
        observations["workerFinished"] = not worker.is_alive()
        failure = outcome.get("error")
        result = outcome.get("result") or {}
        elapsed = time.monotonic() - started
        observations["acquisition"] = {
            "failed": failure is not None,
            "code": safe_code(getattr(failure, "code", None)) if failure is not None else None,
            "elapsedSeconds": round(elapsed, 3),
            "beforeDeadline": elapsed < budget,
            "outcome": result.get("outcome"),
            "inputPresent": result.get("input") is not None,
            "failures": [
                {"route": row["route"], "failureCode": safe_code(row["failureCode"])}
                for row in result.get("failures", [])
            ],
        }
    finally:
        # The FAILURE fallback: the worker is released and the owned group is
        # closed so that the round can finish.  It is never the happy path
        # and the observations that were ALREADY recorded stay untouched, so
        # an emergency release can never make the case pass.
        if worker.is_alive():
            try:
                release.write_text("release\n", encoding="utf-8")
            except OSError:
                pass
            worker.join(timeout=60)
        owned_pids = list(boundary.get("ownedPids") or [])
        if owned_pids and _owned_group_alive(owned_pids):
            for pid in owned_pids:
                try:
                    os.killpg(pid, signal.SIGKILL)
                except (ProcessLookupError, OSError):
                    continue
        if worker.ident is not None:
            worker.join(timeout=10)
        cleanup_deadline = time.monotonic() + 5
        while time.monotonic() < cleanup_deadline and _owned_group_alive(owned_pids):
            time.sleep(0.05)
        # These are fallback facts, never substitutes for pre-fallback oracles.
        observations["fallbackCleanup"] = {
            "workerFinished": not worker.is_alive(),
            "groupGone": not _owned_group_alive(owned_pids),
        }
        if worker.is_alive() or _owned_group_alive(owned_pids):
            raise AssertionError("the owned acquisition worker cleanup did not close")
    # The stop reached the task and the owned group is gone.
    observations["stop"] = {
        "ownerStopped": app.media_processing_handoff_owner.stopped(task_id),
        "stopReason": app.media_processing_handoff_owner.stop_reason(task_id),
    }
    owned_pids = list(boundary.get("ownedPids") or [])
    alive: list[int] = []
    for pid in owned_pids:
        try:
            os.killpg(pid, 0)
        except ProcessLookupError:
            continue
        except OSError:
            continue
        alive.append(pid)
    observations["ownedGroup"] = {"pids": owned_pids, "alive": alive, "gone": not alive}
    # The COOKIE of the selected download and the STAGING of the task are
    # the WORKER's own cleanup: nothing of them survives the failure.
    cache_root = Path(app.media_download_cache.root)
    cookies = sorted(path.name for path in cache_root.glob(".cookie_*")) if cache_root.exists() else []
    observations["cookie"] = {"residualCount": len(cookies)}
    # NO handoff and NO consumption exist.
    observations["handoff"] = {
        "present": app.media_outline_task_store.load_processing_handoff(task_id) is not None
    }
    observations["consumption"] = {
        "present": app.media_transcript_service.private_audio_consumption(task_id) is not None
    }
    # The WORKER owns the cleanup of its cookie and its temporary files.
    sandbox_root = Path(coordinator.sandbox.root)
    staged = sorted(
        path.name for path in sandbox_root.rglob(".stage_*")
    ) if sandbox_root.exists() else []
    observations["staging"] = {"residualCount": len(staged)}
    # The PRIVATE binding diagnostic of the STOPPED task: a stopped
    # acquisition never claims a bound binding.
    observations["semanticBindingDiagnostic"] = read_semantic_binding_diagnostic(task_id)
    return observations


def finalize_owned_child_root(root: Path) -> OSError | None:
    """Remove the EXACT owned child root and PROVE that it is gone.

    The removal is never broadened: only this exact root is touched and no
    other path is ever swept.  A failed removal is RETURNED so that it stays
    observable to the caller, which also asserts the disappearance of the
    root.
    """

    try:
        shutil.rmtree(root)
    except OSError as error:
        return error
    return None


def _source_document_binding(task_id: str) -> dict:
    """The binding of the source document to the ACTUAL cache media.

    The receipt is read from the child's own authority root and the cache
    entry is read from the REAL cache owner.  Both digests are compared
    here; nothing is filled in and nothing is defaulted.
    """

    import navia_runtime.app as app

    owner_root = getattr(app.media_input_authority, "_private_root", None)
    if owner_root is None:
        return {}
    directory = Path(owner_root) / "source-consumption" / task_id
    try:
        receipts = sorted(
            path for path in directory.glob("*.json")
            if not path.name.endswith(".mapping.json")
        )
    except OSError:
        receipts = []
    receipt = None
    if receipts:
        try:
            receipt = json.loads(receipts[-1].read_text(encoding="utf-8"))
        except (OSError, ValueError):
            receipt = None
    identity = receipt.get("sourceIdentity") if isinstance(receipt, dict) else None
    entry = app.media_download_cache.lookup_exact(identity) if identity else None
    return {
        "receiptSourceMediaSha256": receipt.get("sourceMediaSha256") if isinstance(receipt, dict) else None,
        "receiptCacheEntryGeneration": receipt.get("cacheEntryGeneration") if isinstance(receipt, dict) else None,
        "cacheContentSha256": (entry or {}).get("contentSha256"),
        "cacheEntryGeneration": (entry or {}).get("cacheEntryGeneration"),
    }


def _real_owner_tuple(task_id: str) -> dict | None:
    """The REAL owner tuple of THIS acquisition.

    It comes from the acquisition owner's own task: the once-created
    acquisition record and the consumed source identity.  The raw
    identities stay inside this child: only the safe matched facts leave
    it.  An owner identity that cannot be resolved stays unavailable.
    """

    import navia_runtime.app as app
    from navia_runtime.modules.media_companion.source_producer_diagnostics import (
        source_identity_digest,
    )

    try:
        task = app.media_acquisition_coordinator.get(task_id)
    except Exception:  # noqa: BLE001 - an unresolvable owner is absent
        return None
    if not isinstance(task, dict):
        return None
    owner_task = task.get("taskId")
    acquisition = task.get("acquisitionRecordId")
    source = task.get("sourceIdentity")
    if not isinstance(owner_task, str) or owner_task != task_id:
        return None
    if not isinstance(acquisition, str) or not acquisition:
        return None
    if not isinstance(source, str) or not source:
        return None
    return {
        "taskId": owner_task,
        "acquisitionRecordId": acquisition,
        "sourceIdentityDigest": source_identity_digest(source),
    }


def producer_identity_matches(record: object, owner: object) -> bool:
    """TRUE when the producer record IS the owner's tuple.

    Every component is compared UNCONDITIONALLY: a missing or an
    unavailable expected identity is NOT a match and it never disables a
    comparison.  This is the chain reader's own comparison; the REAL chain
    proves its positive and the runner's own consumer proves the same rule
    against a live expectation.
    """

    if not isinstance(record, dict) or not isinstance(owner, dict):
        return False
    for key in ("taskId", "acquisitionRecordId", "sourceIdentityDigest"):
        expected = owner.get(key)
        observed = record.get(key)
        if not isinstance(expected, str) or not expected:
            return False
        if not isinstance(observed, str) or observed != expected:
            return False
    return True


def _producer_identity_matches_get(record: object, owner_task: object) -> bool:
    """TRUE when the GET's owner tuple IS the producer record's tuple.

    The presence of the identifiers is NOT the match: the actual task, the
    actual acquisition record and the actual source digest are compared.
    """

    from navia_runtime.modules.media_companion.source_producer_diagnostics import (
        source_identity_digest,
    )

    if not isinstance(owner_task, dict):
        return False
    acquisition = owner_task.get("acquisitionRecordId")
    source = owner_task.get("sourceIdentity")
    if not isinstance(acquisition, str) or not acquisition:
        return False
    if not isinstance(source, str) or not source:
        return False
    return producer_identity_matches(record, {
        "taskId": owner_task.get("taskId"),
        "acquisitionRecordId": acquisition,
        "sourceIdentityDigest": source_identity_digest(source),
    })


def read_source_producer_diagnostic(task_id: str) -> dict | None:
    """The PRIVATE producer facts of ONE task.

    The record is the OWNER's own record: a missing, foreign, malformed or
    unbound record stays absent and it is never reconstructed.  Before the
    identities are projected away, the ACTUAL task, acquisition and source
    digest of the record are compared with the REAL owner tuple: only an
    exact match is projected.
    """

    from navia_runtime.modules.media_companion.source_producer_diagnostics import (
        read_producer_diagnostic,
    )

    import navia_runtime.app as app

    owner_root = getattr(app.media_input_authority, "_private_root", None)
    if owner_root is None:
        return None
    record = read_producer_diagnostic(owner_root, task_id)
    if record is None:
        return None
    owner = _real_owner_tuple(task_id)
    if owner is None:
        return None
    if not producer_identity_matches(record, owner):
        return None
    projected: dict[str, object] = {
        "schemaVersion": record["schemaVersion"],
        "stages": {stage: dict(record["stages"][stage]) for stage in record["stages"]},
        "binding": {
            "taskIdMatched": True,
            "acquisitionMatched": True,
            "sourceIdentityMatched": True,
        },
    }
    # The CURRENT v5 record carries its OWN observation object: the
    # ACTUAL descriptor state, the ACTUAL phase, the OWNED family and
    # cause and the two boundary counters are RETAINED and never dropped
    # by the projection.  The HISTORICAL v3 record has no observation and
    # it is never given one.
    observation = record.get("observation")
    if isinstance(observation, dict):
        projected["observation"] = dict(observation)
    return projected


def collect_primary_facts(
    *, app, client, headers, task_id, origin, observations, workspace: bool = True,
) -> None:
    """The COMMON collection of the PRIMARY route's real facts.

    The same collection runs at a real early return and at the real
    completion: the ORIGINAL app, client, task and private roots are still
    LIVE, every fact is the ACTUAL one and a missing observation is never
    a zero.
    """

    observations["sourceProducerDiagnostic"] = read_source_producer_diagnostic(task_id)
    observations["downloadLaunch"] = owner_download_launch_facts()
    observations["downloadOwner"] = owner_download_command_facts()
    observations["downloadInstrumentation"] = owner_download_instrumentation_facts()
    observations["sourceDocumentDigests"] = _source_consumption_digests(
        app.media_input_authority._private_root, task_id
    )
    observations["sourceDocumentBinding"] = _source_document_binding(task_id)
    # The REAL existing acquisition GET with the REAL issued session and
    # the EXACT owned origin.
    observations["ownerTupleRoute"] = _owner_tuple_route_facts(
        client, headers, task_id, origin, app
    )
    if workspace:
        # The REAL display workspace route of THIS task: the composition
        # REALLY reached it and an early refusal is never inspected as a
        # missing observation.
        workspace_route = client.get(f"/v2/media/tasks/{task_id}/workspace", headers=headers)
        observations["workspaceReached"] = workspace_route.status_code == 200
        observations["workspaceStatus"] = workspace_route.status_code
        observations["stages"].append({"stage": "workspace", "status": workspace_route.status_code})
        if workspace_route.status_code == 200:
            document = workspace_route.json()["data"]["workspace"]
            binding = document.get("binding")
            observations["workspace"] = {
                "semanticState": document.get("semanticState"),
                "bindingPresent": binding is not None,
                "semanticGenerationId": (binding or {}).get("semanticGenerationId"),
                "displayState": (document.get("display") or {}).get("state"),
            }
        else:
            payload = workspace_route.json()
            observations["workspace"] = {
                "status": workspace_route.status_code,
                "code": safe_code((payload.get("error") or {}).get("code")),
            }
    observations["semanticBindingDiagnostic"] = read_semantic_binding_diagnostic(task_id)
    observations["servedMediaVariants"] = owner_served_media_variants()
    observations["ownerOutcomes"] = owner_outcome_summary()


def _owner_tuple_route_facts(client, headers, task_id, origin, app) -> dict:
    """The REAL answers of the owner acquisition GET of THIS task."""

    owner_route = client.get(f"/v1/media/acquisitions/{task_id}", headers=headers)
    try:
        owner_body = owner_route.json()
    except Exception:  # noqa: BLE001 - a refused body is a refusal
        owner_body = {}
    owner_task = ((owner_body or {}).get("data") or {}).get("task") or {}
    missing_auth = client.get(
        f"/v1/media/acquisitions/{task_id}", headers={"Origin": origin},
    )
    invalid_auth = client.get(
        f"/v1/media/acquisitions/{task_id}",
        headers={"Origin": origin, "Authorization": "Bearer not-a-real-session"},
    )
    foreign_origin = client.get(
        f"/v1/media/acquisitions/{task_id}",
        headers={
            "Origin": "chrome-extension://" + "f" * 32,
            "Authorization": headers.get("Authorization", ""),
        },
    )
    from navia_runtime.modules.media_companion.source_producer_diagnostics import (
        read_producer_diagnostic as _read_producer_record,
    )

    producer_record = _read_producer_record(
        app.media_input_authority._private_root, task_id
    )
    return {
        "authorizedStatus": owner_route.status_code,
        "ownerTaskIdMatched": owner_task.get("taskId") == task_id,
        "ownerAcquisitionRecordIdPresent": bool(owner_task.get("acquisitionRecordId")),
        "ownerSourceIdentityPresent": bool(owner_task.get("sourceIdentity")),
        "producerIdentityMatchedGet": _producer_identity_matches_get(
            producer_record, owner_task
        ),
        "missingAuthStatus": missing_auth.status_code,
        "invalidAuthStatus": invalid_auth.status_code,
        "foreignOriginStatus": foreign_origin.status_code,
        "sourceDocumentPresent": bool(
            _source_consumption_digests(app.media_input_authority._private_root, task_id)
        ),
    }


def read_semantic_binding_diagnostic(task_id: str) -> dict | None:
    """Read the PRIVATE structural diagnostic of ONE binding decision.

    It is the exact task/run-owned record of THIS child: the helper reads
    the CHILD's own private root, it never searches a directory and it never
    reads another task's record.  It returns the STRUCTURAL FACTS of the
    record and never a path.  An absent, foreign or unreadable record stays
    absent.
    """

    if not isinstance(task_id, str) or re.fullmatch(r"media_task_[0-9a-f]{32}", task_id) is None:
        return None
    media_root = os.environ.get("NAVIA_MEDIA_TASK_ROOT")
    if not media_root:
        return None
    private_root = Path(media_root) / "product-evidence"
    target = private_root / "diagnostics" / task_id / "semantic-binding-diagnostic.json"
    # The ACTUAL ownership of the record inside THIS child: every component
    # between the child's own configured private root and the record is a
    # real directory and the record itself is a regular file.  A link is
    # never followed and a foreign root is never read.
    owned = private_root.is_dir() and not private_root.is_symlink()
    if owned:
        current = private_root
        for part in ("diagnostics", task_id):
            current = current / part
            if current.is_symlink() or not current.is_dir():
                owned = False
                break
    if owned and (target.is_symlink() or not target.is_file()):
        owned = False
    if not owned:
        return None
    try:
        record = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(record, dict):
        return None
    # A FOREIGN record is discarded.
    if record.get("taskId") != task_id:
        return None
    return {
        "schemaVersion": record.get("schemaVersion"),
        "bindingBranch": record.get("bindingBranch"),
        "sourceFacts": record.get("sourceFacts"),
        # The wire-level identity of the record.  It is checked against the
        # task of the payload and it never enters the structural facts.
        "taskId": record.get("taskId"),
        # The record was read from THIS child's own configured private root.
        "privateRootOwned": owned,
    }


def child_drive(case: str, *, work: Path) -> dict:
    """The child entry point: a refusal is a RESULT, not a traceback.

    A proven refusal is recorded with its structural code so that the
    diagnosis reports the branch that actually happened.  No message, URL,
    path, credential or response body is retained.
    """

    observations: dict[str, object] = {"case": case, "stages": []}
    # The ATTEMPT custody and the CONTROLLED stop state of THIS route.
    # They exist only when the attempt scope is bound and they are closed
    # by THIS route.
    custody = _open_attempt_custody()
    stop_state = _open_stop_state()
    try:
        if case in {"native-observed-dash", "native-observed-single-av", "native-observed-unsupported",
                    "native-observed-dishonest", "mixed-representations"}:
            with _native_transport_observation(owned_root=Path(work).parent) as native:
                result = _drive_body(
                    "subtitle", work=work, observations=observations,
                    single_av=case == "native-observed-single-av",
                    unsupported_video=case == "native-observed-unsupported",
                    # The DISHONEST declaration: the metadata declares a
                    # supported codec and the real bytes are the
                    # unsupported ones.
                    dishonest_video=case == "native-observed-dishonest",
                    # The MIXED authored representations: a preferred but
                    # unsupported declaration and a supported one.
                    mixed_representations=case == "mixed-representations",
                    # The BOUNDED observation is enabled ONLY for the
                    # declared causal cases: the genuine native DASH
                    # positive and the dishonest-byte exact-t107 refusal.
                    observe_download=case in {
                        "native-observed-dash", "native-observed-dishonest",
                    },
                    census_download=case == "native-observed-dishonest",
                )
            result["nativeObservation"] = _native_observation_facts(native)
        elif case == "sr9":
            result = _drive_sr9(work=work)
        elif case == "sr9asr":
            result = _drive_sr9_asr(work=work)
        elif case == "sr9asr-revoke":
            result = _drive_sr9_asr(work=work, stop_variant="active_revoke")
        elif case == "sr9asr-expiry-revoke":
            result = _drive_sr9_asr(work=work, stop_variant="expiry_revoke")
        elif case == "sr9asr-persistent-disable":
            result = _drive_sr9_asr(work=work, stop_variant="persistent_disable")
        elif case == "acquire-cancel":
            result = _drive_acquire_cancel(work=work, stop_trigger_name="cancel")
        elif case == "acquire-revoke":
            result = _drive_acquire_cancel(work=work, stop_trigger_name="revoke")
        elif case == "acquire-expiry":
            result = _drive_acquire_cancel(work=work, stop_trigger_name="expiry")
        elif case == "single-file":
            # The AUTHORED PROGRESSIVE (durl) network input with CORRECT
            # authored transport inputs.  It runs the PRIMARY route, whose
            # production command really reads the authored PROGRESSIVE
            # metadata: the metadata boundary is entered for real and the
            # media read is never demanded when an earlier refusal precedes
            # it.  This case is an honest NEGATIVE: the pinned extractor
            # declares a progressive representation without a codec, so the
            # selection predicate refuses it.  It is NOT the single
            # audio/video-container positive.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                single_container=True,
            )
        elif case == "readiness":
            # The REAL readiness composition: the ASR availability is NOT
            # authored and the product's own dependency manager decides the
            # current generation from the VERIFIED owned readiness assets.
            # The single audio/video-container positive is NOT claimed here:
            # it is reserved for the actual codec/selection owner decision.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                readiness=True,
            )
        elif case == "readiness-stop":
            # The SAME REAL readiness composition with the EXISTING
            # synthetic transport wait boundary: the owned transport is
            # held until the controlled stop closes it.  It is NOT a
            # normal positive and it never claims one.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                readiness=True, controlled_stop=True,
            )
        elif case == "single-av":
            # The SINGLE audio/video container input: the authored response
            # declares ONE video representation with no audio declaration
            # and the owned transport answers it with the REAL container
            # that carries BOTH streams.  The pinned extractor, the real
            # cache, the real mapping/qualification and the real durable
            # writer consume it.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                single_av=True,
            )
        elif case == "single-av-explicit-none":
            # The EXPLICIT absence: the authored response declares an audio
            # representation whose codec is the literal none.  The PRIVATE
            # profile must NOT accept it and the real proof must refuse.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                single_av_explicit_none=True,
            )
        elif case == "single-av-ambiguous-streams":
            # The AMBIGUOUS streams: the SAME real container with a SECOND
            # real audio stream.  The strict single-container eligibility
            # must refuse it.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                single_av=True, ambiguous_streams=True,
            )
        elif case == "cache-reuse":
            result = _drive_body(
                "subtitle", work=work, observations=observations, matrix="cache-reuse",
            )
        elif case == "cache-refusal":
            result = _drive_body(
                "subtitle", work=work, observations=observations, matrix="cache-refusal",
                observe_download=True,
            )
        elif case == "subtitle-sink":
            # The SAME real composition with the private diagnostic sink
            # BLOCKED from the first decision.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                block_diagnostic_sink=True,
            )
        elif case == "descriptor-create-failed":
            # The SAME real composition with the ACTUAL observation
            # descriptor boundary REFUSED at its CREATE step.  The refusal
            # is the owner's own and it is never authored by the producer.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                descriptor_failure="create",
            )
        elif case == "descriptor-permission-failed":
            # The SAME real composition with the ACTUAL observation
            # descriptor boundary REFUSED at its PERMISSION step.
            result = _drive_body(
                "subtitle", work=work, observations=observations,
                descriptor_failure="permission",
            )
        else:
            result = _drive_body(case, work=work, observations=observations)
    except Exception as error:  # noqa: BLE001 - the diagnosis reports it
        observations["error"] = {
            "type": type(error).__name__,
            "code": safe_code(getattr(error, "code", None)),
        }
        result = observations
    # The structural observations are kept in the OWNED work root: they
    # carry statuses, enums, counts and booleans only, never content.
    try:
        Path(work).mkdir(parents=True, exist_ok=True)
        (Path(work) / f"case-{case}-observations.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
            encoding="utf-8",
        )
    except OSError:
        pass
    # The ATTEMPT finality: the bounded result is persisted INTO the
    # custody scope, the EXACT created work root is removed and its absence
    # is proved, the scope is closed and reconciled, the atomic stop
    # acknowledgement is written and the FINAL qualification is written
    # AFTER every final write.
    stop_state["closed"] = True
    _finalize_attempt(custody, stop_state, observations, work=work, case=case)
    return result


def install_observation_descriptor_failure(kind: str) -> None:
    """Break the ACTUAL observation descriptor boundary of THIS process.

    The refusal is the OWNER's own: the create step and the permission
    step are two different facts of the descriptor boundary and neither of
    them is authored by the producer.  Only the descriptor owner is
    affected: the boundary of the download composition is the ONLY caller
    of these two calls.
    """

    if kind == "create":
        def _refuse_create(*args: object, **kwargs: object) -> int:
            raise OSError("the owned observation descriptor could not be created")

        os.memfd_create = _refuse_create  # type: ignore[assignment]
        return
    if kind == "permission":
        def _refuse_chmod(descriptor: int, mode: int) -> None:
            raise OSError("the owned observation descriptor could not be made private")

        os.fchmod = _refuse_chmod  # type: ignore[assignment]
        return
    raise ValueError("the unknown observation descriptor failure")


def _drive_body(
    case: str, *, work: Path, observations: dict | None = None,
    block_diagnostic_sink: bool = False, matrix: str = "none",
    single_container: bool = False,
    single_av: bool = False,
    single_av_explicit_none: bool = False,
    ambiguous_streams: bool = False,
    unsupported_video: bool = False,
    mixed_representations: bool = False,
    dishonest_video: bool = False,
    observe_download: bool = False,
    census_download: bool = False,
    readiness: bool = False,
    controlled_stop: bool = False,
    descriptor_failure: str | None = None,
    observation_handle: dict | None = None,
) -> dict:
    """Drive the REAL composition and close the controlled stop thread.

    The CONTROLLED stop thread of THIS attempt is closed here: it is
    joined and its REAL termination is the joined flag of the atomic stop
    acknowledgement.  The thread never claims a cleanup.
    """

    if observation_handle is None:
        observation_handle = {}
    try:
        return _drive_body_inner(
            case, work=work, observations=observations,
            block_diagnostic_sink=block_diagnostic_sink, matrix=matrix,
            single_container=single_container, single_av=single_av,
            single_av_explicit_none=single_av_explicit_none,
            ambiguous_streams=ambiguous_streams, readiness=readiness,
            unsupported_video=unsupported_video,
            mixed_representations=mixed_representations,
            dishonest_video=dishonest_video,
            observe_download=observe_download,
            census_download=census_download,
            controlled_stop=controlled_stop,
            descriptor_failure=descriptor_failure,
            observation_handle=observation_handle,
        )
    finally:
        # The ROUTE-OWNED observation handle is RESTORED here: the finally
        # covers every real return of the route, including its early
        # refusals, and the existing stop cleanup is always reached.  Only
        # the wrapper that THIS route installed is restored: a FOREIGN hook
        # is NEVER replaced.  The wrapper restoration and the trace
        # restoration are INDEPENDENT facts and the aggregate cleanup is
        # settled from BOTH of them.
        if observation_handle.get("installed"):
            try:
                _observation_restore_wrapper(observation_handle)
            except Exception:  # noqa: BLE001 - the stop cleanup always runs
                pass
        stop_state = _ACTIVE_STOP
        if stop_state is not None:
            stop_state["closed"] = True
            if stop_state.get("stopPhase") is None:
                # The route has finished: no new work is made and no event
                # delivery is invented.
                stop_state["phase"] = "route_finished"
            thread = stop_state.pop("thread", None)
            if thread is not None:
                thread.join(timeout=5)
                stop_state["threadJoined"] = not thread.is_alive()
            else:
                # NO controlled thread was started: there is nothing to
                # join and the fact is recorded as a joined one.
                stop_state["threadJoined"] = True


def _drive_body_inner(
    case: str, *, work: Path, observations: dict | None = None,
    block_diagnostic_sink: bool = False, matrix: str = "none",
    single_container: bool = False,
    single_av: bool = False,
    single_av_explicit_none: bool = False,
    ambiguous_streams: bool = False,
    unsupported_video: bool = False,
    mixed_representations: bool = False,
    dishonest_video: bool = False,
    observe_download: bool = False,
    census_download: bool = False,
    observation_handle: dict | None = None,
    readiness: bool = False,
    controlled_stop: bool = False,
    descriptor_failure: str | None = None,
) -> dict:
    """Drive the REAL application composition in this FRESH process.

    ``block_diagnostic_sink`` BLOCKS the private diagnostic sink of the
    display service before the FIRST binding decision: the record can never
    be written and the product result must stay exactly the same.

    ``readiness`` is the REAL readiness composition: the ASR availability
    is NOT authored, the ASR root is the VERIFIED owned readiness assets
    and the product's own dependency manager decides the generation.  The
    native model inference stays doubled at its established external
    boundary and it is never presented as a proof of real native model
    readiness.

    ``descriptor_failure`` breaks the ACTUAL observation descriptor
    boundary of THIS process: the create step and the permission step are
    two different owner refusals and neither of them is authored by the
    producer.
    """

    work = Path(work)
    if observations is None:
        observations = {"case": case, "stages": []}
    observations["guards"] = install_external_guards()
    observations["guardProbes"] = probe_external_guards()
    install_owner_observation()
    if descriptor_failure is not None:
        install_observation_descriptor_failure(descriptor_failure)
    if readiness:
        # The REAL readiness composition: the model availability is NOT
        # authored.  The ASR root is the VERIFIED owned readiness assets
        # and the product's own model manager inspects them.
        readiness_root = os.environ.get("NAVIA_TEST_PREFLIGHT_ASR_ROOT")
        if not readiness_root or not Path(readiness_root).is_dir():
            raise RuntimeError(
                "the real readiness composition requires the verified owned readiness assets"
            )
        os.environ["NAVIA_ASR_ROOT"] = str(Path(readiness_root).resolve())
        observations["readiness"] = {
            "asrAvailabilityAuthored": False,
            "asrRoot": str(Path(readiness_root).resolve()),
        }
    else:
        install_asr_availability_boundary()
    install_asr_provider_boundary()
    install_memory_secret_backend()
    install_provider_http_boundary(responder=provider_responder)
    install_owned_ocr_engine()
    install_portal_http_boundary(subtitles=(case != "asr"))
    from navia_runtime.modules.media_companion.dependencies import catalog

    tool_path = (
        Path(os.environ[TOOL_ROOT_VARIABLE])
        / "versions" / "yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp"
    )
    boundary = install_download_boundary(
        work=work / "transport", tool_path=tool_path,
        single_container=single_container,
        single_av=single_av, single_av_explicit_none=single_av_explicit_none,
        ambiguous_streams=ambiguous_streams,
        unsupported_video=unsupported_video,
        mixed_representations=mixed_representations,
        dishonest_video=dishonest_video,
        # The EXISTING synthetic transport wait boundary: the controlled
        # stop route holds the OWNED transport until the REAL stop closes
        # it.  The release never appears: the transport is closed by its
        # own owner.
        wait_for=(work / "transport" / "controlled-stop-release") if controlled_stop else None,
    )
    counter = boundary["counter"]
    probes = boundary["probes"]
    # The ACTUAL digests of the OWNED authored clips: the supported and
    # the unsupported representation are two different media.
    observations["authoredMediaDigests"] = dict(boundary.get("mediaDigests") or {})

    import navia_runtime.app as app
    from fastapi.testclient import TestClient

    # The REAL dependency owner's own states: they are the states the
    # product's dependency manager derived from the INSPECTED assets, never
    # an authored availability.  Only the public identity of each
    # dependency is recorded: no path, no digest and no credential.
    observations["dependencyStates"] = [
        {
            "dependencyId": entry.dependency_id,
            "state": entry.state,
            "failureCode": entry.failure_code,
        }
        for entry in app.media_dependency_manager.dependency_states()
    ]

    origin = f"chrome-extension://{SYNTHETIC_EXTENSION_ID}"
    client = TestClient(app.app)
    app.companion_session_broker.clear()
    token = app.companion_session_broker.issue(origin)["token"]
    headers = {"Origin": origin, "Authorization": f"Bearer {token}"}

    # The synthetic Provider metadata of the owned vision Provider store.
    from navia_runtime.modules.media_companion.vision import provider_settings

    provider_id = provider_settings.MINIMAX_CN_PROVIDER_ID
    app.vision_provider_store.upsert(provider_id, {"apiKey": SYNTHETIC_PROVIDER_KEY})
    app.vision_provider_store.update_test_status(provider_id, {"status": "ok"})
    app.vision_provider_store.select(provider_id)

    # The ordinary task and consent inputs.  The receipt, the mapping, the
    # consumption, the head and the binding are NEVER authored here.
    def _collect_primary() -> None:
        """The COMMON collection of the primary route's real facts.

        It runs at a real early return while the ORIGINAL app, client,
        task and private roots are still LIVE: the facts are the ACTUAL
        ones and a missing observation is never a zero.
        """

        collect_primary_facts(
            app=app, client=client, headers=headers, task_id=task_id,
            origin=origin, observations=observations,
        )

    task_id = "media_task_" + "b" * 32
    source_identity = FIXTURE_SOURCE_IDENTITY
    # The BOUNDED observation of the download invocation.  It is enabled
    # ONLY for the explicitly declared causal cases and it is restored in
    # the finally of this route: the default path is unchanged.
    observation_record = None
    if observe_download:
        if observation_handle is None:
            observation_handle = {}
        from navia_runtime.modules.media_companion.acquisition.downloaders import (
            yt_dlp as downloader_module,
        )

        observation_record = _observation_record()
        observation_original = install_download_observation(
            downloader_module, task_id=task_id, record=observation_record,
            census_enabled=census_download,
        )
        observation_handle["original"] = observation_original
        observation_handle["downloader"] = downloader_module
        observation_handle["record"] = observation_record
        observation_handle["installedMethod"] = (
            downloader_module.YtDlpMediaDownloader._download_video_file
        )
        observation_handle["installed"] = True
        observation_handle["record"]["cleanup"]["wrapper"]["state"] = "installed"
        observations["downloadObservation"] = observation_record
    stop_state = _ACTIVE_STOP
    if stop_state is not None and _stop_request(_ACTIVE_CUSTODY) is not None:
        # The stop was requested BEFORE the task creation: the stop is
        # retained, the task is never created and the acquisition is never
        # started.  No task and no event are ever fabricated.
        stop_state["requested"] = True
        stop_state["stopPhase"] = "before_task"
        stop_state["eventSet"] = None
        stop_state["stopReason"] = None
        stop_state["threadJoined"] = True
        observations["stopBeforeTask"] = True
        return observations
    if block_diagnostic_sink:
        # ONLY the display owner's OWN record path is blocked: it is an
        # ordinary DIRECTORY, so the atomic publication of the record cannot
        # succeed.  The shared diagnostics parent, the already-created
        # product-evidence root and the comprehension diagnostics are NOT
        # touched and keep working.
        from navia_runtime.modules.media_companion.display_representation.service import (
            SEMANTIC_BINDING_DIAGNOSTIC_FILENAME,
        )

        blocked = (
            Path(os.environ["NAVIA_MEDIA_TASK_ROOT"])
            / "product-evidence"
            / "diagnostics"
            / task_id
            / SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
        )
        blocked.parent.mkdir(parents=True, exist_ok=True)
        blocked.mkdir(exist_ok=False)
        observations["diagnosticSinkBlocked"] = True
    app.media_outline_task_store.reserve_source_authority(
        source_identity, task_id, "bilibili", "bilibili-media-consent/v1", 2,
    )
    outline = client.post("/v1/media/outline-tasks", json={"sourceIdentity": source_identity}, headers=headers)
    observations["stages"].append({"stage": "outline-task", "status": outline.status_code})
    # The REVISION of the real task BEFORE the producer work: the outline
    # revision moves while the producer's stable binding does not.
    observations["taskRevisionAtOutline"] = (
        app.media_outline_task_store.get(task_id) or {}
    ).get("revision")
    if outline.status_code != 201:
        observations["outlineRefusal"] = {"status": outline.status_code}
        _collect_primary()
        return observations

    leased = _lease_for_task(client, headers, origin, task_id=task_id)
    observations["stages"].append({"stage": "credential-channel", "status": leased["channelStatus"]})
    observations["stages"].append({"stage": "credential-lease", "status": leased.get("leaseStatus")})
    if leased.get("lease") is None:
        observations["leaseRefusal"] = {"status": leased.get("leaseStatus")}
        _collect_primary()
        return observations
    lease = leased["lease"]
    observations["lease"] = {
        "credentialCount": lease.get("credentialCount"),
        "transportMode": lease.get("transportMode"),
        "state": lease.get("state"),
    }

    # The acquisition of the frozen source.
    body = {
        "taskId": task_id,
        "sourceIdentity": source_identity,
        "adapterId": "bilibili",
        "mediaId": FIXTURE_BVID,
        "playbackUnitId": FIXTURE_PLAYBACK_UNIT,
        "partId": FIXTURE_PART,
        "consentPolicyId": "bilibili-media-consent/v1",
        "consentPolicyRevision": 2,
    }
    created = client.post("/v1/media/acquisitions", json=body, headers=headers)
    observations["stages"].append({"stage": "acquisition-create", "status": created.status_code})
    resolved = client.post("/v1/media/acquisitions/resolve", json=body, headers=headers)
    observations["stages"].append({"stage": "acquisition-resolve", "status": resolved.status_code})

    # The REAL coordinator context of THIS acquisition, read BEFORE the
    # execution: the task binding of the acknowledgement is the ACTUAL one
    # and it is never authored.  The same context is read again after the
    # execution and the two are compared by the parent.
    binding_context = app.media_acquisition_coordinator.acquisition_context(task_id)
    stop_state = _ACTIVE_STOP
    if stop_state is not None:
        # The task tuple of the acknowledgement is READ from the REAL
        # coordinator owner of the SAME task.
        try:
            binding_task = app.media_acquisition_coordinator.get(task_id)
        except Exception:  # noqa: BLE001 - an unreadable task is unknown
            binding_task = {}
        stop_state["taskBinding"] = {
            "taskId": task_id,
            "acquisitionRecordId": (binding_context or {}).get("acquisitionRecordId"),
            "sourceIdentity": binding_task.get("sourceIdentity"),
            "dependencyGeneration": (binding_context or {}).get("dependencyGeneration"),
        }

    # The CONTROLLED stop thread of THIS attempt: it is bound to the
    # ACTUAL created task and the ACTUAL acquisition tuple BEFORE the
    # execution.  It consumes the Node's request, it calls the REAL
    # coordinator cancel and it reads the REAL handoff event.  It never
    # claims a cleanup and it never runs store or network work.
    coordinator = app.media_acquisition_coordinator

    def _controlled_stop() -> None:
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            if stop_state.get("closed"):
                return
            if _stop_request(_ACTIVE_CUSTODY) is not None:
                break
            time.sleep(0.05)
        else:
            return
        _apply_controlled_stop(app, coordinator, task_id, stop_state)

    if stop_state is not None:
        stop_thread = threading.Thread(target=_controlled_stop, daemon=True)
        stop_state["thread"] = stop_thread
        stop_thread.start()
        # The REAL registration of the stop signal is OBSERVED: the
        # fixture never seeds a substitute Event and it never records the
        # registration from an intent alone.  The registration happens
        # BEFORE the acquisition starts.
        original_register_stop_signal = coordinator.register_stop_signal

        def observing_register_stop_signal(task, callback):
            original_register_stop_signal(task, callback)
            if task != task_id:
                # A registration of ANOTHER task never overwrites the
                # evidence of THIS task.
                return
            if stop_state.get("callbackRegisteredTask"):
                # The ACTUAL FIRST registration of THIS task is the
                # evidence: it is monotonic and never overwritten.
                return
            stop_state["callbackRegisteredTask"] = True
            stop_state["callbackRegisteredBeforeExecution"] = counter["calls"] == 0

        coordinator.register_stop_signal = observing_register_stop_signal
        stop_state["phase"] = "executing_acquisition"

    # The execution of the acquisition: the REAL coordinator, the REAL
    # downloader chain and the REAL transcript service.  The route takes
    # NO request body: the lease is resolved by the REAL lease owner.
    executed = client.post(f"/v1/media/acquisitions/{task_id}/execute", headers=headers)
    observations["stages"].append({"stage": "acquisition-execute", "status": executed.status_code})
    if stop_state is not None:
        stop_state["phase"] = "after_acquisition"
        if _stop_request(_ACTIVE_CUSTODY) is not None and not stop_state.get("requested"):
            # The stop arrived AFTER the execution: the SAME owner stops
            # the later processing and the SAME event is read.
            _apply_controlled_stop(app, coordinator, task_id, stop_state)
    # The REAL coordinator context of THIS acquisition: the acquisition
    # owner, the once-created acquisition record and the CURRENT verified
    # dependency generation of the product's own resolver.  Only structural
    # facts are recorded and the context is never authored.
    coordinator_context = app.media_acquisition_coordinator.acquisition_context(task_id)
    try:
        coordinator_task = app.media_acquisition_coordinator.get(task_id)
    except Exception:  # noqa: BLE001 - an unreadable task is unknown
        coordinator_task = {}
    observations["coordinatorContext"] = None if coordinator_context is None else {
        "taskId": task_id,
        "acquisitionRecordId": coordinator_context.get("acquisitionRecordId"),
        "consentRevision": coordinator_context.get("consentRevision"),
        "dependencyGeneration": coordinator_context.get("dependencyGeneration"),
        "sourceIdentity": coordinator_task.get("sourceIdentity"),
    }
    if stop_state is not None:
        # The task binding of the acknowledgement was established BEFORE
        # the execution: the context of the SAME task is read again and
        # the difference is retained instead of overwriting the binding.
        stop_state["taskBindingAfter"] = {
            "taskId": task_id,
            "acquisitionRecordId": (coordinator_context or {}).get("acquisitionRecordId"),
            "sourceIdentity": source_identity,
            "dependencyGeneration": (coordinator_context or {}).get("dependencyGeneration"),
        }
        if stop_state.get("eventSet") is None:
            # The ACTUAL event of the SAME task is read even when no stop
            # was requested: the acknowledgement never carries a null
            # event for a task that exists.
            try:
                stop_state["eventSet"] = bool(
                    app.media_processing_handoff_owner.stopped(task_id),
                )
            except Exception:  # noqa: BLE001 - an unreadable event is unknown
                stop_state["eventSet"] = None
    if executed.status_code != 200:
        payload = executed.json()
        observations["executeRefusal"] = {
            "status": executed.status_code,
            "code": safe_code((payload.get("error") or {}).get("code")),
        }
        _collect_primary()
        return observations
    outcome = executed.json().get("data") or {}
    observations["acquisition"] = {
        "outcome": outcome.get("outcome"),
        "route": (outcome.get("input") or {}).get("route"),
        "fallbackReasonCodeCount": len((outcome.get("input") or {}).get("fallbackReasonCodes") or []),
        "transcriptPresent": outcome.get("transcript") is not None,
        "failureCodes": [
            {"route": (item or {}).get("route"), "code": safe_code((item or {}).get("failureCode"))}
            for item in (outcome.get("failures") or [])
        ],
    }

    # The transcript of the REAL transcript service is produced by its own
    # worker: the case waits for the OWN terminal projection, inside a
    # bounded window, and never restarts it.  A terminal projection may be
    # degraded or blocked: only the terminal fact is waited for.
    deadline = time.monotonic() + 240
    projection_state = None
    while time.monotonic() < deadline:
        projection_state = app.media_transcript_projection_service.get(task_id)
        if projection_state.get("terminal"):
            break
        time.sleep(0.5)
    transcript_row = {}
    try:
        transcript_row = app.media_transcript_service.get(task_id)
    except Exception:
        # The primary subtitle route has NO ASR task: the absence of the
        # transcript task is a fact of that route, never an error.
        transcript_row = {}
    observations["transcript"] = {
        "state": projection_state.get("state") if projection_state else None,
        "terminal": bool(projection_state.get("terminal")) if projection_state else False,
        "segmentCount": len(projection_state.get("segments") or []) if projection_state else 0,
        "taskState": transcript_row.get("state"),
        "taskFailureCode": safe_code(transcript_row.get("failureCode")),
        "authorityState": (app.media_outline_task_store.source_authority(source_identity) or {}).get("state"),
        "acquisitionState": app.media_acquisition_coordinator.get(task_id).get("state"),
    }

    # The durable facts of the task.
    task_row = app.media_outline_task_store.get(task_id)
    observations["task"] = {
        "taskId": task_id,
        "state": task_row.get("state"),
        "revision": task_row.get("revision"),
    }

    # ---- BD06 (before): the SAME acquisition's cache and proof ---------
    authority = app.media_input_authority
    cache = app.media_download_cache
    context = app.media_acquisition_coordinator.acquisition_context(task_id)
    cache_before = _cache_facts(cache, source_identity, task_id=task_id, context=context)
    downloads_before = counter["calls"]

    # The VISUAL product materialization: the REAL frame extractor, the
    # REAL local OCR adapter and the REAL governed vision dispatch, with the
    # REAL credential lease of this task.
    materialized = client.post(
        f"/v1/media/outline-tasks/{task_id}/materialize-visual",
        json={"credentialLeaseId": lease["leaseId"]},
        headers=headers,
    )
    observations["stages"].append({"stage": "materialize-visual", "status": materialized.status_code})
    if materialized.status_code != 200:
        payload = materialized.json()
        observations["materializeRefusal"] = {
            "status": materialized.status_code,
            "code": safe_code((payload.get("error") or {}).get("code")),
        }
        _collect_primary()
        return observations

    # The IMMUTABLE PRIMARY snapshot: the primary source's own events,
    # counters and served variants AFTER its visual acquisition and
    # BEFORE the deliberately executed OTHER source.  The global totals
    # are reconciled to this phase and to the second source separately.
    observations["primarySnapshot"] = {
        "ownerOutcomes": owner_outcome_summary(),
        "servedMediaVariants": owner_served_media_variants(),
        "downloadCalls": counter["calls"],
    }

    # ---- BD06 (after): the SAME acquisition after the visual use -------
    cache_after = _cache_facts(cache, source_identity, task_id=task_id, context=context)
    downloads_after = counter["calls"]
    observations["cacheComposition"] = {
        "before": cache_before,
        "after": cache_after,
        "downloadCallsBeforeVisual": downloads_before,
        "downloadCallsAfterVisual": downloads_after,
        "visualUseServedFromCache": downloads_after == downloads_before,
        "cacheEntryGenerationUnchanged": cache_before["entryGeneration"] == cache_after["entryGeneration"],
        "cacheContentUnchanged": cache_before["contentSha256"] == cache_after["contentSha256"],
        "cacheExpiryUnchanged": cache_before["expiresAt"] == cache_after["expiresAt"],
        "proofIdentityUnchanged": (
            cache_before["proofAcquisitionRecordId"] == cache_after["proofAcquisitionRecordId"]
        ),
    }

    # ---- The SOURCE PRODUCER matrix: the REAL guarded chain ------------
    # The PRIVATE producer facts of THIS acquisition: the reached stages
    # and their first refusals.  A stage that was never reached stays
    # unreached: it is never a success and never a zero.
    observations["sourceProducerDiagnostic"] = read_source_producer_diagnostic(task_id)
    # The ACTUAL launch facts of the owned download children of THIS
    # composition: the environment and the working directory the children
    # really received.  They are the CHILD's own report and they are the
    # proof that the production launch conditions reached the
    # selected-download composition.
    observations["downloadLaunch"] = owner_download_launch_facts()
    # The OWNER and the INSTRUMENTATION layers are serialized by THIS
    # route child: the three evidence layers of one download originate
    # from the SAME process and they are never read from the pytest
    # parent's globals.
    observations["downloadOwner"] = owner_download_command_facts()
    observations["downloadInstrumentation"] = owner_download_instrumentation_facts()
    # The source document BYTES of THIS child, read from the child's own
    # authority root before any cleanup.
    observations["sourceDocumentDigests"] = _source_consumption_digests(
        app.media_input_authority._private_root, task_id
    )
    # The source document is bound to the ACTUAL cache media: the receipt's
    # source media digest and the cache entry's content digest.
    observations["sourceDocumentBinding"] = _source_document_binding(task_id)
    # The REAL existing acquisition GET with the REAL issued session and
    # the EXACT owned origin.  The route is the OWNER of the acquisition
    # tuple: it answers it whether or not a source document exists.  The
    # refusals are the REAL authenticator's own answers: a missing or an
    # invalid authentication and a FOREIGN origin are refused.
    owner_route = client.get(f"/v1/media/acquisitions/{task_id}", headers=headers)
    try:
        owner_body = owner_route.json()
    except Exception:  # noqa: BLE001 - a refused body is a refusal
        owner_body = {}
    owner_task = ((owner_body or {}).get("data") or {}).get("task") or {}
    missing_auth = client.get(
        f"/v1/media/acquisitions/{task_id}", headers={"Origin": origin},
    )
    invalid_auth = client.get(
        f"/v1/media/acquisitions/{task_id}",
        headers={"Origin": origin, "Authorization": "Bearer not-a-real-session"},
    )
    foreign_origin = client.get(
        f"/v1/media/acquisitions/{task_id}",
        headers={
            "Origin": "chrome-extension://" + "f" * 32,
            "Authorization": headers.get("Authorization", ""),
        },
    )
    from navia_runtime.modules.media_companion.source_producer_diagnostics import (
        read_producer_diagnostic as _read_producer_record,
    )

    producer_record = _read_producer_record(
        app.media_input_authority._private_root, task_id
    )
    observations["ownerTupleRoute"] = {
        "authorizedStatus": owner_route.status_code,
        "ownerTaskIdMatched": owner_task.get("taskId") == task_id,
        "ownerAcquisitionRecordIdPresent": bool(owner_task.get("acquisitionRecordId")),
        "ownerSourceIdentityPresent": bool(owner_task.get("sourceIdentity")),
        # The GET's owner tuple IS the producer record's tuple: the
        # identifiers are present AND they are the same ones.
        "producerIdentityMatchedGet": _producer_identity_matches_get(
            producer_record, owner_task
        ),
        "missingAuthStatus": missing_auth.status_code,
        "invalidAuthStatus": invalid_auth.status_code,
        "foreignOriginStatus": foreign_origin.status_code,
        "sourceDocumentPresent": bool(
            _source_consumption_digests(app.media_input_authority._private_root, task_id)
        ),
    }
    if matrix == "cache-reuse":
        # Exercise proved reuse with and without the original producer trace.
        from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
        from navia_runtime.modules.media_companion.source_producer_diagnostics import (
            producer_diagnostic_path,
        )

        try:
            app.media_visual_sandbox.create(task_id)
        except Exception:  # noqa: BLE001 - the sandbox may already exist
            pass
        reuse_downloader = app.build_media_downloader(
            app.media_visual_sandbox,
            yt_dlp_path=tool_path,
            strict=True,
            source_proof_consumer=app.media_source_proof_consumer,
        )
        credential_requests = {"count": 0}

        def forbidden_access():
            credential_requests["count"] += 1
            raise AssertionError("the reused acquisition resolved a credential")

        identity = MediaIdentity(
            "bilibili", FIXTURE_BVID, FIXTURE_PLAYBACK_UNIT, FIXTURE_PART, 1, 1, 1.0
        )
        private_root = app.media_input_authority._private_root
        trace_path = producer_diagnostic_path(private_root, task_id)

        def trace_digest():
            return _sha256_file(trace_path) if trace_path.exists() else None

        def observe_reuse():
            downloads_before = counter["calls"]
            credentials_before = credential_requests["count"]
            source_digests_before = _source_consumption_digests(private_root, task_id)
            trace_digest_before = trace_digest()
            trace_before = read_source_producer_diagnostic(task_id)
            try:
                reused = reuse_downloader.acquire_video(task_id, identity, forbidden_access)
                reuse = {
                    "reused": reused is not None,
                    "durationMs": int(reused[1]) if reused is not None else None,
                    "error": None,
                }
            except Exception as error:  # noqa: BLE001 - the refusal is the fact
                reuse = {"reused": False, "durationMs": None, "error": type(error).__name__}
            return {
                **reuse,
                "sourceDocumentDigestsBefore": source_digests_before,
                "sourceDocumentDigestsAfter": _source_consumption_digests(private_root, task_id),
                "credentialRequests": credential_requests["count"] - credentials_before,
                "downloadCallsBefore": downloads_before,
                "downloadCallsAfter": counter["calls"],
                "producerDiagnosticDigestBefore": trace_digest_before,
                "producerDiagnosticDigestAfter": trace_digest(),
                "producerDiagnosticBefore": trace_before,
                "producerDiagnosticAfter": read_source_producer_diagnostic(task_id),
            }

        observations["cacheReuse"] = observe_reuse()
        # Remove only the diagnostic in this owned fixture, not the proof.
        trace_path.unlink()
        observations["cacheReuseWithoutProducerDiagnostic"] = observe_reuse()
    elif matrix == "cache-refusal":
        # The REAL cache owner refuses a FOREIGN task and a FOREIGN
        # generation for the SAME entry.  The refusals are observed from the
        # real owner: no seed, no retag and no renewed lifetime.
        refusals: dict[str, object] = {}
        entry = cache.lookup_exact(source_identity)
        if entry is not None and context is not None:
            refusals["foreignTaskRefused"] = cache.acquisition_provenance(
                source_identity, task_id="media_task_" + "0" * 32,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"],
                consent_revision=context["consentRevision"],
                content_sha256=entry["contentSha256"],
                cache_entry_generation=entry["cacheEntryGeneration"],
                byte_length=entry["byteLength"],
            ) is None
            refusals["foreignGenerationRefused"] = cache.acquisition_provenance(
                source_identity, task_id=task_id,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"],
                consent_revision=context["consentRevision"],
                content_sha256=entry["contentSha256"],
                cache_entry_generation="0" * 32,
                byte_length=entry["byteLength"],
            ) is None
            refusals["ownProvenancePresent"] = cache.acquisition_provenance(
                source_identity, task_id=task_id,
                acquisition_record_id=context["acquisitionRecordId"],
                dependency_generation=context["dependencyGeneration"],
                consent_revision=context["consentRevision"],
                content_sha256=entry["contentSha256"],
                cache_entry_generation=entry["cacheEntryGeneration"],
                byte_length=entry["byteLength"],
            ) is not None
        observations["cacheRefusals"] = refusals

    # The semantic publication: the REAL synthesis service.  The revision
    # is re-read AFTER the materialization, because the materializer owns
    # the task's transitions.
    task_row = app.media_outline_task_store.get(task_id)
    observations["task"] = {
        "taskId": task_id,
        "state": task_row.get("state"),
        "revision": task_row.get("revision"),
    }
    synthesize = client.post(
        f"/v1/media/tasks/{task_id}/comprehension/synthesize",
        json={"expectedRevision": task_row.get("revision"), "consent": True, "style": "structured"},
        headers=headers,
    )
    observations["stages"].append({"stage": "synthesize", "status": synthesize.status_code})
    if synthesize.status_code != 200:
        payload = synthesize.json()
        observations["synthesizeRefusal"] = {
            "status": synthesize.status_code,
            "code": safe_code((payload.get("error") or {}).get("code")),
        }
        _collect_primary()
        return observations
    projection = synthesize.json().get("data", {}).get("projection") or {}
    observations["semantic"] = {
        "state": projection.get("state") or projection.get("semanticState"),
        "quality": projection.get("quality"),
    }
    # The published TIMELINE of the semantic generation: the movie-time of
    # the subtitle route and the translated WAV-local time of the primary
    # ASR route.
    observations["projection"] = {
        "momentTimestamps": [
            int(item.get("timestampMs") or 0) for item in (projection.get("moments") or [])
        ],
        "chapterTimestamps": [
            int(item.get("timestampMs") or 0) for item in (projection.get("chapters") or [])
        ],
    }
    # The chapter times of the IMMUTABLE published semantic generation.
    observations["semanticChapters"] = _semantic_chapter_timestamps(app, task_id)
    # R8: the FINAL catalog of the immutable generation.  The catalog is
    # read from the durable store of the product: the compaction buckets of
    # the transcript, the head and the catalog hash of the generation.
    projections = app.media_outline_task_store.get(task_id).get("projections") or {}
    catalog = list(projections.get("evidenceCatalog") or [])
    head_row = app.media_outline_task_store.head(task_id)
    generation = (
        app.media_outline_task_store.semantic_generation(
            task_id, str(head_row.get("semanticGenerationId"))
        )
        if head_row
        else None
    )
    # The PRODUCTION canonical: the buckets are ordered by
    # (start, end, evidenceId) and the hash covers the evidence id, the
    # content digest and both timestamps.
    from navia_runtime.modules.media_companion.outline import (
        canonical_hash as production_canonical_hash,
    )

    ordered = sorted(
        catalog,
        key=lambda item: (
            item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]
        ),
    )
    observations["catalog"] = {
        "itemCount": len(catalog),
        "kinds": sorted({str(item.get("kind")) for item in catalog}),
        "buckets": [
            {
                "kind": item.get("kind"),
                "startMs": item.get("timestampStartMs"),
                "endMs": item.get("timestampEndMs"),
            }
            for item in ordered
        ],
        "transcriptItems": [
            {
                "startMs": item.get("timestampStartMs"),
                "endMs": item.get("timestampEndMs"),
            }
            for item in ordered
            if str(item.get("kind")) == "transcript"
        ],
        "semanticGenerationId": (head_row or {}).get("semanticGenerationId"),
        "catalogSha256": (generation or {}).get("evidenceCatalogSha256"),
        "recomputedCatalogSha256": production_canonical_hash([
            {
                key: item[key]
                for key in (
                    "evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs"
                )
            }
            for item in ordered
        ]),
    }
    # The structural facts of the auxiliary source proof.
    observations["sourceProof"] = {
        "diagnostic": app.media_source_proof_consumer.diagnostics(task_id),
        "audioOriginMs": app.media_input_authority.audio_origin_milliseconds(task_id),
        "audioConsumptionPresent": app.media_transcript_service.private_audio_consumption(task_id)
        is not None,
    }

    # The workspace: the REAL display workspace service and route.  The CALL
    # ORDER of THIS ONE tested source decision is recorded.  The recorder wraps
    # this single read and it is restored in a finally, so the earlier calls of
    # the fixture never pollute the expected sequence and the later reads of
    # the case never keep the wrappers.
    authority_owner = app.media_input_authority
    validation_calls: list[str] = []
    decision_digests: list[str] = []
    originals: dict[str, tuple[bool, object]] = {}
    sink_private_root = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]) / "product-evidence"
    sink_digests_before = _source_consumption_digests(sink_private_root, task_id)

    def _install_recorder() -> None:
        for _name in (
            "source_consumption_decision",
            "load_mapping_receipt",
            "audio_origin_milliseconds",
        ):
            _original = getattr(authority_owner, _name)
            # The instance attribute is REMOVED again on the restore: the
            # owner keeps its own class methods and no residue survives.
            originals[_name] = (_name in authority_owner.__dict__, _original)

            def _recording(task_id, _name=_name, _original=_original):
                validation_calls.append(_name)
                result = _original(task_id)
                if _name == "source_consumption_decision":
                    # The receipt the owner RETURNED is observed by its own
                    # canonical digest: the recorder changes no result.
                    receipt = (
                        result[0] if isinstance(result, tuple) and len(result) == 2 else None
                    )
                    if isinstance(receipt, dict):
                        decision_digests.append(production_canonical_hash(receipt))
                return result

            setattr(authority_owner, _name, _recording)

    def _restore_recorder() -> None:
        for _name, (had_own, _original) in originals.items():
            if had_own:
                setattr(authority_owner, _name, _original)
            else:
                try:
                    delattr(authority_owner, _name)
                except AttributeError:
                    pass
        originals.clear()

    _install_recorder()
    try:
        workspace = client.get(f"/v2/media/tasks/{task_id}/workspace", headers=headers)
    finally:
        _restore_recorder()
    observations["sourceValidationCalls"] = validation_calls
    # The composition REALLY reached the workspace: an early refusal is
    # never inspected as a missing observation.
    observations["workspaceReached"] = workspace.status_code == 200
    observations["workspaceStatus"] = workspace.status_code
    # The receipt the ONE tested decision RETURNED.
    observations["sourceDecisionReceiptSha256"] = (
        decision_digests[0] if decision_digests else None
    )
    # The ORIGINAL observable of the source receipt: the raw record of the
    # child's own private root, read directly and never through the owner.
    receipt_file_digest = None
    try:
        receipt_directory = sink_private_root / "source-consumption" / task_id
        candidates = sorted(
            path for path in receipt_directory.glob("*.json")
            if not path.name.endswith(".mapping.json")
        )
        if candidates:
            receipt_file_digest = production_canonical_hash(
                json.loads(candidates[-1].read_text(encoding="utf-8"))
            )
    except (OSError, ValueError):
        receipt_file_digest = None
    observations["sourceReceiptFileSha256"] = receipt_file_digest
    observations["stages"].append({"stage": "workspace", "status": workspace.status_code})
    if workspace.status_code == 200:
        document = workspace.json()["data"]["workspace"]
        binding = document.get("binding")
        observations["workspace"] = {
            "semanticState": document.get("semanticState"),
            "bindingPresent": binding is not None,
            "semanticGenerationId": (binding or {}).get("semanticGenerationId"),
            "displayState": (document.get("display") or {}).get("state"),
        }
    else:
        payload = workspace.json()
        observations["workspace"] = {
            "status": workspace.status_code,
            "code": safe_code((payload.get("error") or {}).get("code")),
        }
    # The PRIVATE structural diagnostic of THIS binding decision, captured
    # IMMEDIATELY after the REAL positive workspace.  It is the positive
    # observation and never the later corrupted one.
    observations["semanticBindingDiagnostic"] = read_semantic_binding_diagnostic(task_id)
    # The REVISION ADVANCE of the real task and the producer record read
    # AFTER it: the stable owner binding of the producer is not invalidated
    # by the moving outline revision.
    final_task_row = app.media_outline_task_store.get(task_id)
    observations["taskRevisionAfterPublication"] = final_task_row.get("revision")
    observations["sourceProducerDiagnosticAfterPublication"] = (
        read_source_producer_diagnostic(task_id)
    )
    # The RAW cleanup facts of the task: the staging residuals of the
    # coordinator's own sandbox.  The comparison is RELATIVE: a failed
    # diagnostic write must not change the raw cleanup of the task.
    sandbox_root = Path(app.media_acquisition_coordinator.sandbox.root)
    staged = sorted(
        path.name for path in sandbox_root.rglob(".stage_*")
    ) if sandbox_root.exists() else []
    observations["rawCleanup"] = {"stagingResidualCount": len(staged)}
    if block_diagnostic_sink:
        # The BLOCKED sink changed NO product result: the binding is still
        # the real one, the record is absent and the authority's own bytes
        # are unchanged.
        observations["diagnosticSink"] = {
            "recordPresent": observations["semanticBindingDiagnostic"] is not None,
            "bindingPresent": (observations.get("workspace") or {}).get("bindingPresent"),
            "semanticState": (observations.get("workspace") or {}).get("semanticState"),
            "sourceReceiptBytesUnchanged": (
                sink_digests_before == _source_consumption_digests(sink_private_root, task_id)
            ),
        }
        # The ORIGINAL refusal of an unknown task under the failed sink: it
        # is unchanged and the failed write raises nothing.
        try:
            unknown = app.media_display_service.current_binding("media_task_" + "0" * 32)
            observations["diagnosticSink"]["unknownTaskRefused"] = unknown is None
            observations["diagnosticSink"]["unknownTaskRaised"] = False
        except Exception as error:  # noqa: BLE001 - the refusal is the fact
            observations["diagnosticSink"]["unknownTaskRefused"] = False
            observations["diagnosticSink"]["unknownTaskRaised"] = True
            observations["diagnosticSink"]["unknownTaskType"] = type(error).__name__
    # ---- The direct-owner facts of the binding chain (BD04) ------------
    # Every fact is read from the REAL owner: the task store's head, the
    # input authority's mapping/consumption/audio owners and the display
    # service's binding owner.  Nothing is inferred from an error message.
    authority = app.media_input_authority
    cache = app.media_download_cache
    context = app.media_acquisition_coordinator.acquisition_context(task_id)
    head = app.media_outline_task_store.head(task_id)
    chain = {
        "semanticHeadPresent": head is not None,
        "semanticGenerationPresent": bool((head or {}).get("semanticGenerationId")),
        "mappingReceiptPresent": authority.load_mapping_receipt(task_id) is not None,
        "sourceConsumptionPresent": authority.load_source_consumption(task_id) is not None,
        "audioOriginPresent": authority.audio_origin_milliseconds(task_id) is not None,
    }
    observations["bindingChain"] = chain
    observations["ownerOutcomes"] = owner_outcome_summary()

    # ---- BD06: the DIFFERENT task and source through the REAL owners ---
    # The other source is exercised BEFORE any destructive mutation: its
    # own task, its own lease, its own REAL acquisition, its own download,
    # its own cache entry and its own REAL visual materialization.
    other_before = {
        "ownerOutcomes": owner_outcome_summary(),
        "servedMediaVariants": owner_served_media_variants(),
        "downloadCalls": counter["calls"],
    }
    other = _drive_other_source(app, client, headers, origin, counter)
    observations["otherSource"] = other
    other_after = {
        "ownerOutcomes": owner_outcome_summary(),
        "servedMediaVariants": owner_served_media_variants(),
        "downloadCalls": counter["calls"],
    }
    # The INDEPENDENTLY OBSERVED second-source delta: the served rows, the
    # owner event classes and the counter difference AROUND the real call.
    # The global totals are reconciled to the primary phase and to this
    # delta and neither of them is invented.
    observations["otherSourceDelta"] = {
        "servedMediaVariants": _served_rows_delta(
            other_before["servedMediaVariants"], other_after["servedMediaVariants"]
        ),
        "ownerEventDelta": _owner_outcome_delta(
            other_before["ownerOutcomes"], other_after["ownerOutcomes"]
        ),
        "downloadCalls": other_after["downloadCalls"] - other_before["downloadCalls"],
    }

    # The FIRST source's cache and proof after the other source ran: an old
    # proof may not be retagged and no raw lifetime may be extended.
    cache_final = _cache_facts(cache, source_identity, task_id=task_id, context=context)
    observations["cacheComposition"]["controlAfterOtherSource"] = cache_final
    observations["cacheComposition"]["controlCacheUnchangedAfterOtherSource"] = (
        cache_final["entryGeneration"] == cache_after["entryGeneration"]
        and cache_final["contentSha256"] == cache_after["contentSha256"]
        and cache_final["expiresAt"] == cache_after["expiresAt"]
        and cache_final["proofAcquisitionRecordId"] == cache_after["proofAcquisitionRecordId"]
    )

    # ---- The FRESH control workspace, BEFORE any destructive mutation ---
    fresh = client.get(f"/v2/media/tasks/{task_id}/workspace", headers=headers)
    if fresh.status_code == 200:
        document = fresh.json()["data"]["workspace"]
        binding = document.get("binding")
        observations["controlWorkspaceBeforeMutations"] = {
            "semanticState": document.get("semanticState"),
            "bindingPresent": binding is not None,
            "semanticGenerationId": (binding or {}).get("semanticGenerationId"),
        }
    else:
        observations["controlWorkspaceBeforeMutations"] = {"status": fresh.status_code}

    # ---- The focused EXTRACTION refusal (the real mutation) -----------
    # The extraction record of the REAL acquisition is corrupted in ONE
    # field: its own source media digest no longer matches the source
    # receipt of this task.  The record stays a legitimate record of
    # ANOTHER source generation and the REAL owners must classify it as an
    # INVALID EXTRACTION and never as an invalid consumption.  The corrupted
    # proof is NOT restored and NOT forged.
    extraction_mutation: dict[str, object] = {"mutated": False}
    extraction_path = None
    acquisition_record_id = (
        context.get("acquisitionRecordId") if isinstance(context, dict) else None
    )
    if isinstance(acquisition_record_id, str) and acquisition_record_id:
        extraction_path = (
            Path(os.environ["NAVIA_MEDIA_TASK_ROOT"])
            / "product-evidence"
            / "audio-extraction"
            / task_id
            / f"{acquisition_record_id}.json"
        )
    if extraction_path is not None and extraction_path.is_file():
        from navia_runtime.modules.media_companion.display_representation.contracts import (
            canonical_bytes,
        )

        extraction_record = json.loads(extraction_path.read_text(encoding="utf-8"))
        other_digest = "0" * 64
        if extraction_record.get("sourceMediaSha256") == other_digest:
            other_digest = "1" * 64
        extraction_record["sourceMediaSha256"] = other_digest
        extraction_path.write_bytes(canonical_bytes(extraction_record))
        extraction_mutation["mutated"] = True
        after_extraction = client.get(
            f"/v2/media/tasks/{task_id}/workspace", headers=headers
        )
        extraction_mutation["workspaceStatus"] = after_extraction.status_code
        if after_extraction.status_code == 200:
            document = after_extraction.json()["data"]["workspace"]
            extraction_mutation["semanticState"] = document.get("semanticState")
            extraction_mutation["bindingPresent"] = document.get("binding") is not None
    observations["extractionMutation"] = extraction_mutation
    # The diagnostic of THAT decision is a SEPARATE observation: the
    # positive one and the consumption one are never replaced by it.
    observations["semanticBindingDiagnosticAfterExtractionMutation"] = (
        read_semantic_binding_diagnostic(task_id)
    )

    # ---- BD05: the independent provenance refusals (LAST) --------------
    # The positive precursor is REACHED: the control has its binding and
    # its immutable semantic generation.  Every mutation below is a
    # NEGATIVE corruption observed through the REAL authority or workspace
    # owner; no positive receipt is ever seeded and no destroyed proof is
    # restored or forged.
    head_before = app.media_outline_task_store.head(task_id)
    generation_id_before = (head_before or {}).get("semanticGenerationId")
    generation_before = app.media_outline_task_store.semantic_generation(task_id, generation_id_before)
    artifact_before = _semantic_artifact_digest(app, task_id, generation_id_before)
    receipt_before = authority.load_source_consumption(task_id)
    mapping = authority.load_mapping_receipt(task_id)
    private_root = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]) / "product-evidence"
    receipt_bytes_before = _source_consumption_digests(private_root, task_id)
    consumption_path = (
        Path(os.environ["NAVIA_MEDIA_ASR_TASK_ROOT"]) / ".audio-consumption" / f"{task_id}.json"
    )
    consumption_digest_before = (
        _sha256_file(consumption_path) if consumption_path.is_file() else None
    )

    refusals: dict[str, object] = {}
    if context is not None and mapping is not None:
        wrong_acquisition = authority.record_portal_consumption(
            task_id, source_identity=source_identity, cache=cache, mapping_receipt=mapping,
            acquisition_record_id="0" * 32, dependency_generation=context["dependencyGeneration"],
            consent_revision=context["consentRevision"],
        )
        missing_acquisition = authority.record_portal_consumption(
            task_id, source_identity=source_identity, cache=cache, mapping_receipt=mapping,
            acquisition_record_id=None, dependency_generation=context["dependencyGeneration"],
            consent_revision=context["consentRevision"],
        )
        wrong_source = authority.record_portal_consumption(
            task_id, source_identity=OTHER_SOURCE_IDENTITY, cache=cache, mapping_receipt=mapping,
            acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=context["dependencyGeneration"],
            consent_revision=context["consentRevision"],
        )
        refusals["wrongAcquisitionRefused"] = wrong_acquisition is None
        refusals["missingAcquisitionRefused"] = missing_acquisition is None
        refusals["wrongSourceRefused"] = wrong_source is None

    # The ACTUAL AUDIO CONSUMPTION is corrupted (never authored): the real
    # owner must then refuse the binding.  The corrupted proof is NOT
    # restored and NOT forged.
    audio_consumption_corrupted = False
    workspace_after_corruption: dict[str, object] = {}
    if consumption_path.is_file():
        original_bytes = consumption_path.read_bytes()
        corrupted = bytearray(original_bytes)
        corrupted[-1] = corrupted[-1] ^ 0x01
        consumption_path.write_bytes(bytes(corrupted))
        audio_consumption_corrupted = True
        after = client.get(f"/v2/media/tasks/{task_id}/workspace", headers=headers)
        if after.status_code == 200:
            document = after.json()["data"]["workspace"]
            workspace_after_corruption = {
                "semanticState": document.get("semanticState"),
                "bindingPresent": document.get("binding") is not None,
            }
    head_after = app.media_outline_task_store.head(task_id)
    generation_id_after = (head_after or {}).get("semanticGenerationId")
    generation_after = app.media_outline_task_store.semantic_generation(task_id, generation_id_after)
    artifact_after = _semantic_artifact_digest(app, task_id, generation_id_after)
    observations["provenanceMutations"] = {
        "refusals": refusals,
        "audioConsumptionCorrupted": audio_consumption_corrupted,
        "workspaceAfterAudioCorruption": workspace_after_corruption,
        "headUnchanged": generation_id_before == generation_id_after,
        "authorityEpochUnchanged": (head_before or {}).get("authorityEpoch")
        == (head_after or {}).get("authorityEpoch"),
        "semanticGenerationIdUnchanged": (generation_before or {}).get("generationId")
        == (generation_after or {}).get("generationId"),
        "semanticDerivativeSha256Unchanged": (generation_before or {}).get("derivativeSha256")
        == (generation_after or {}).get("derivativeSha256"),
        "semanticArtifactBytesUnchanged": artifact_before is not None
        and artifact_before == artifact_after,
        "semanticArtifactBytesObserved": artifact_before is not None,
        "sourceReceiptBytesUnchanged": (
            receipt_bytes_before != {}
            and receipt_bytes_before == _source_consumption_digests(private_root, task_id)
        ),
        "audioConsumptionReceiptChanged": (
            consumption_digest_before is not None
            and consumption_digest_before != _sha256_file(consumption_path)
            if consumption_path.is_file() else False
        ),
    }
    observations["ownerOutcomes"] = owner_outcome_summary()
    # The PER-CALL selection facts of the real downloader: the counted
    # summary above never replaces them.
    observations["selectedSourceCalls"] = owner_selection_calls()
    observations["servedMediaVariants"] = owner_served_media_variants()
    # The PER-CALL delegation facts of the known downloader-tool spawns.
    observations["downloaderToolSpawns"] = owner_downloader_tool_spawns()

    observations["boundaryProbes"] = {
        "networkCallRefused": bool(probes.get("networkCallRefused")),
        "unknownUrlRefused": bool(probes.get("unknownUrlRefused")),
        "downloadCalls": counter["calls"],
    }
    # The diagnostic AFTER the deliberate corruption is a SEPARATE
    # observation: the positive one above is never replaced by it.
    observations["semanticBindingDiagnosticAfterMutation"] = read_semantic_binding_diagnostic(task_id)
    return observations


def _drive_other_source(app, client, headers, origin, counter) -> dict:
    """Drive the DIFFERENT synthetic source through the REAL owners.

    The other source gets its own task, its own credential lease, its own
    REAL acquisition, its own download, its own cache entry and its own
    REAL visual materialization.  It never receives the first source's
    receipt.
    """

    other_task = "media_task_" + "c" * 32
    app.media_outline_task_store.reserve_source_authority(
        OTHER_SOURCE_IDENTITY, other_task, "bilibili", "bilibili-media-consent/v1", 2,
    )
    outline = client.post(
        "/v1/media/outline-tasks", json={"sourceIdentity": OTHER_SOURCE_IDENTITY}, headers=headers
    )
    facts: dict[str, object] = {"outlineStatus": outline.status_code}
    if outline.status_code != 201:
        return facts
    leased = _lease_for_task(client, headers, origin, task_id=other_task)
    if leased.get("lease") is None:
        facts["leaseStatus"] = leased.get("leaseStatus")
        return facts
    body = {
        "taskId": other_task,
        "sourceIdentity": OTHER_SOURCE_IDENTITY,
        "adapterId": "bilibili",
        "mediaId": OTHER_BVID,
        "playbackUnitId": OTHER_PLAYBACK_UNIT,
        "partId": FIXTURE_PART,
        "consentPolicyId": "bilibili-media-consent/v1",
        "consentPolicyRevision": 2,
    }
    created = client.post("/v1/media/acquisitions", json=body, headers=headers)
    facts["acquisitionCreateStatus"] = created.status_code
    resolved = client.post("/v1/media/acquisitions/resolve", json=body, headers=headers)
    facts["acquisitionResolveStatus"] = resolved.status_code
    downloads_before = counter["calls"]
    executed = client.post(f"/v1/media/acquisitions/{other_task}/execute", headers=headers)
    facts["acquisitionExecuteStatus"] = executed.status_code
    facts["downloadCallsForOtherSource"] = counter["calls"] - downloads_before
    if executed.status_code != 200:
        payload = executed.json()
        facts["executeRefusalCode"] = safe_code((payload.get("error") or {}).get("code"))
        return facts
    outcome = executed.json().get("data") or {}
    facts["route"] = (outcome.get("input") or {}).get("route")

    deadline = time.monotonic() + 240
    projection = None
    while time.monotonic() < deadline:
        projection = app.media_transcript_projection_service.get(other_task)
        if projection.get("terminal"):
            break
        time.sleep(0.5)
    facts["transcriptTerminal"] = bool((projection or {}).get("terminal"))

    cache = app.media_download_cache
    context = app.media_acquisition_coordinator.acquisition_context(other_task)
    other_facts = _cache_facts(cache, OTHER_SOURCE_IDENTITY, task_id=other_task, context=context)
    downloads_before_visual = counter["calls"]
    materialized = client.post(
        f"/v1/media/outline-tasks/{other_task}/materialize-visual",
        json={"credentialLeaseId": leased["lease"]["leaseId"]},
        headers=headers,
    )
    facts["materializeVisualStatus"] = materialized.status_code
    facts["downloadCallsForOtherVisual"] = counter["calls"] - downloads_before_visual
    facts["cache"] = other_facts
    # The cache facts AFTER the other source's own visual acquisition.
    facts["cacheAfterVisual"] = _cache_facts(
        cache, OTHER_SOURCE_IDENTITY, task_id=other_task, context=context
    )
    workspace = client.get(f"/v2/media/tasks/{other_task}/workspace", headers=headers)
    if workspace.status_code == 200:
        document = workspace.json()["data"]["workspace"]
        facts["semanticState"] = document.get("semanticState")
        facts["bindingPresent"] = document.get("binding") is not None
    return facts
