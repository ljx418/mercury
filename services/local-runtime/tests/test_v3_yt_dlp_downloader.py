from __future__ import annotations

import hashlib
import stat
import subprocess
import sys
import wave
from pathlib import Path
from types import SimpleNamespace

import pytest

from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
from navia_runtime.modules.media_companion.acquisition.coordinator import MediaAcquisitionError
from navia_runtime.modules.media_companion.acquisition.downloaders import YtDlpMediaDownloader
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache


TASK_ID = "media_task_33333333333333333333333333333333"
IDENTITY = MediaIdentity("bilibili", "BV1ZpYd66ELP", "41828944992", "1", 1, 1, 792)
CREDENTIALS = [{
    "name": "SESSDATA", "value": "secret-value", "domain": ".bilibili.com", "secure": True,
    "expirationDate": 2000000000,
}]


def binary(path: Path, data: bytes) -> tuple[Path, str]:
    path.write_bytes(data)
    path.chmod(0o700)
    return path, hashlib.sha256(data).hexdigest()


def downloader(tmp_path: Path):
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    yt, yt_hash = binary(tmp_path / "yt-dlp", b"frozen-yt-dlp")
    ff, ff_hash = binary(tmp_path / "ffmpeg", b"frozen-ffmpeg")
    return sandbox, YtDlpMediaDownloader(sandbox, yt_dlp=yt, yt_dlp_sha256=yt_hash, ffmpeg=ff, ffmpeg_sha256=ff_hash)


def test_downloader_uses_closed_argv_real_task_files_and_publishes_hash(tmp_path: Path):
    sandbox, subject = downloader(tmp_path)
    commands = []

    def fake_run(command, *, capture_text=False, timeout=None, stop_event=None):
        # The production passes the optional keywords of the owned process
        # lifecycle.  This higher-level unit double keeps its byte, argv and
        # cleanup oracles; it is never a cancellation proof.
        commands.append(command)
        if "--output" in command:
            template = command[command.index("--output") + 1]
            Path(template.replace("%(ext)s", "webm")).write_bytes(b"real-downloaded-media")
        else:
            with wave.open(str(command[-1]), "wb") as writer:
                writer.setnchannels(1)
                writer.setsampwidth(2)
                writer.setframerate(16000)
                writer.writeframes(b"\x00\x00" * 16000)

    subject._run = fake_run
    result = subject.acquire_audio(TASK_ID, IDENTITY, CREDENTIALS)
    assert result.sample_rate_hz == 16000 and result.channels == 1
    assert result.identity.duration_seconds == 1
    published = sandbox.private_path(TASK_ID, result.artifact)
    assert result.artifact.sha256 == hashlib.sha256(published.read_bytes()).hexdigest()
    with wave.open(str(published), "rb") as reader:
        assert (reader.getframerate(), reader.getnchannels(), reader.getsampwidth(), reader.getnframes()) == (16000, 1, 2, 16000)
    assert stat.S_IMODE(published.stat().st_mode) == 0o600
    yt_command, ffmpeg_command = commands
    assert "--ignore-config" in yt_command and "--no-plugin-dirs" in yt_command and "--no-update" in yt_command
    assert "--no-playlist" in yt_command and "--exec" not in yt_command
    assert yt_command[yt_command.index("--max-filesize") + 1] == str(sandbox.maximum_audio_bytes)
    assert yt_command[-1] == "https://www.bilibili.com/video/BV1ZpYd66ELP?p=1"
    assert "file,pipe,crypto,data" in ffmpeg_command
    assert ffmpeg_command[ffmpeg_command.index("-fs") + 1] == str(sandbox.maximum_audio_bytes)
    assert "secret-value" not in " ".join(yt_command + ffmpeg_command)
    task_dir = published.parent
    assert not any(path.name.startswith(".stage_") for path in task_dir.iterdir())


def test_tool_hash_mismatch_and_cookie_injection_fail_before_subprocess(tmp_path: Path):
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    yt, _ = binary(tmp_path / "yt-dlp", b"yt")
    ff, ff_hash = binary(tmp_path / "ffmpeg", b"ff")
    with pytest.raises(MediaAcquisitionError) as raised:
        YtDlpMediaDownloader(sandbox, yt_dlp=yt, yt_dlp_sha256="0" * 64, ffmpeg=ff, ffmpeg_sha256=ff_hash)
    assert raised.value.code == "V3_MEDIA_RUNTIME_OFFLINE"

    subject = YtDlpMediaDownloader(
        sandbox, yt_dlp=yt, yt_dlp_sha256=hashlib.sha256(b"yt").hexdigest(),
        ffmpeg=ff, ffmpeg_sha256=ff_hash,
    )
    subject._run = lambda command, **kwargs: pytest.fail("subprocess must not start")
    bad = [CREDENTIALS[0] | {"value": "secret;--exec"}]
    with pytest.raises(MediaAcquisitionError) as raised:
        subject.acquire_audio(TASK_ID, IDENTITY, bad)
    assert raised.value.code == "V3_MEDIA_LEASE_REQUIRED"
    assert not any(path.name.startswith(".stage_") for path in (tmp_path / "tasks").rglob("*"))


def test_publish_private_temp_rejects_external_and_empty_files(tmp_path: Path):
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    empty = sandbox.create_private_temp(TASK_ID, suffix=".wav")
    with pytest.raises(Exception):
        sandbox.publish_private_temp(TASK_ID, "audio", empty)
    external = tmp_path / ".stage_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.wav"
    external.write_bytes(b"x")
    with pytest.raises(Exception):
        sandbox.publish_private_temp(TASK_ID, "audio", external)


def test_failed_download_removes_partial_staging_file(tmp_path: Path):
    sandbox, subject = downloader(tmp_path)

    def fail_after_partial(command, *, capture_text=False, timeout=None, stop_event=None):
        template = command[command.index("--output") + 1]
        Path(template.replace("%(ext)s", "part")).write_bytes(b"partial-secret-media")
        raise subprocess.CalledProcessError(1, command)

    subject._run = fail_after_partial
    with pytest.raises(MediaAcquisitionError) as raised:
        subject.acquire_audio(TASK_ID, IDENTITY, CREDENTIALS)
    assert raised.value.code == "V3_MEDIA_PLATFORM_REJECTED"
    assert not any(path.name.startswith(".stage_") for path in (tmp_path / "tasks").rglob("*"))


def test_cached_route_downloads_video_once_for_audio_and_frames(tmp_path: Path):
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    yt, yt_hash = binary(tmp_path / "yt-dlp", b"frozen-yt-dlp")
    ff, ff_hash = binary(tmp_path / "ffmpeg", b"frozen-ffmpeg")
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    subject = YtDlpMediaDownloader(
        sandbox, yt_dlp=yt, yt_dlp_sha256=yt_hash, ffmpeg=ff, ffmpeg_sha256=ff_hash,
        media_cache=cache,
    )
    commands = []

    def fake_run(command, *, capture_text=False, timeout=None, stop_event=None):
        # The production passes the optional timeout and stop keywords even
        # when they are None: the boundary accepts them without changing the
        # real mux, PCM, cache and byte oracles.
        commands.append(command)
        if command[0] == str(yt):
            Path(command[command.index("--output") + 1]).write_bytes(b"complete-low-resolution-video")
            Path(command[command.index("--output") + 1]).chmod(0o600)
        elif command[0].endswith("ffprobe"):
            return SimpleNamespace(stdout="60.0\n")
        else:
            with wave.open(str(command[-1]), "wb") as writer:
                writer.setnchannels(1)
                writer.setsampwidth(2)
                writer.setframerate(16000)
                writer.writeframes(b"\x00\x00" * 16000)
        return SimpleNamespace(stdout="")

    subject._run = fake_run
    audio = subject.acquire_audio(TASK_ID, IDENTITY, CREDENTIALS)
    video, duration_ms = subject.acquire_video(TASK_ID, IDENTITY, CREDENTIALS)
    assert audio.artifact.kind == "audio" and video.kind == "video" and duration_ms == 60_000
    assert sum(command[0] == str(yt) for command in commands) == 1
    assert cache.status()["entryCount"] == 1


# ---------------------------------------------------------------------------
# The real owned process lifecycle.
#
# The child is a REAL process group: the stop is observed before the spawn,
# during the work and before the successful return, and the failure
# terminates or kills the EXACT owned group, drains and reaps it.
# ---------------------------------------------------------------------------


def _owned_slow_child(tmp_path: Path) -> Path:
    script = tmp_path / "owned-slow-child.py"
    script.write_text("import time\ntime.sleep(120)\n", encoding="utf-8")
    return script


def test_a_stop_before_the_spawn_never_starts_a_child(tmp_path: Path):
    """A stopped task refuses BEFORE the physical spawn."""

    from threading import Event

    _sandbox, subject = downloader(tmp_path)
    script = _owned_slow_child(tmp_path)
    children = []
    stop = Event()
    stop.set()

    # The replacement is an INSTANCE attribute: it is NOT bound to the
    # downloader, so its signature carries NO ``self``.
    def spawn(command, *, env, stdin, stdout, stderr, text):
        children.append(command)
        raise AssertionError("the physical spawn must not happen for a stopped task")

    subject._spawn_process = spawn
    with pytest.raises(MediaAcquisitionError) as refused:
        subject._run([sys.executable, str(script)], stop_event=stop)
    assert refused.value.code == "V3_MEDIA_TASK_CANCELLED"
    assert children == []


def test_a_stop_during_the_work_terminates_and_reaps_the_owned_child(tmp_path: Path):
    """A stopped task terminates the EXACT owned child and reaps it."""

    import os
    import sys
    from threading import Event, Thread

    _sandbox, subject = downloader(tmp_path)
    script = _owned_slow_child(tmp_path)
    started = Event()
    stop = Event()
    children = []

    # The replacement is an INSTANCE attribute: it is NOT bound to the
    # downloader, so its signature carries NO ``self``.
    def spawn(command, *, env, stdin, stdout, stderr, text):
        process = subprocess.Popen(
            [sys.executable, str(script)],
            shell=False, stdin=stdin, stdout=stdout, stderr=stderr, text=text, env=env,
            start_new_session=True,
        )
        # The OWNED group of the real child is captured at the successful
        # spawn, while its PID identity is still known.  It is the ONLY
        # authority the cleanup uses.
        owned_group = int(process.pid)
        setattr(process, "_navia_owned_process_group", owned_group)
        children.append(process)
        started.set()
        return process

    subject._spawn_process = spawn

    def stopper() -> None:
        assert started.wait(timeout=10)
        stop.set()

    thread = Thread(target=stopper, daemon=True)
    thread.start()
    with pytest.raises(MediaAcquisitionError) as refused:
        subject._run([sys.executable, str(script)], stop_event=stop)
    thread.join(timeout=10)
    assert refused.value.code == "V3_MEDIA_TASK_CANCELLED"
    # An ACTUAL child was launched and the EXACT child was terminated and
    # reaped: it is not a zombie.
    assert len(children) == 1
    assert children[0].poll() is not None
    # The ENTIRE owned group is gone.  The proof uses the RECORDED group id
    # of the spawn: a failed ``getpgid`` of a reaped pid alone would not be
    # that proof.
    owned_group = getattr(children[0], "_navia_owned_process_group")
    assert isinstance(owned_group, int) and owned_group > 0
    try:
        os.killpg(owned_group, 0)
    except ProcessLookupError:
        pass
    else:
        raise AssertionError("the owned process group survived the stop")


def test_a_refused_early_binding_copies_no_credential_and_starts_no_process(tmp_path: Path):
    """The refused early binding refuses BEFORE the credential copy."""

    from navia_runtime.modules.media_companion.processing_handoff import ProcessingHandoffOwner
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    import binding_acquisition_fixture as fixture

    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    sandbox.create(TASK_ID)
    yt, yt_hash = binary(tmp_path / "yt-dlp", b"frozen-yt-dlp")
    ff, ff_hash = binary(tmp_path / "ffmpeg", b"frozen-ffmpeg")
    source_identity = "portal:bilibili:BV1ZpYd66ELP:41828944992:1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili", "bilibili-media-consent/v1", 2,
    )
    pinned = fixture.compose_pinned_access_owner(
        TASK_ID, root=tmp_path, authority_epoch=store.source_authority_epoch,
    )
    owner = ProcessingHandoffOwner(store=store, leases=pinned.leases, access=pinned.owner)
    subject = YtDlpMediaDownloader(
        sandbox, yt_dlp=yt, yt_dlp_sha256=yt_hash, ffmpeg=ff, ffmpeg_sha256=ff_hash,
        access_owner=pinned.owner, handoff_owner=owner,
    )
    context = pinned.owner.select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=pinned.lease_id
    )
    resolved = {"count": 0}
    original_resolve = pinned.owner.resolve

    def counting_resolve(selected):
        resolved["count"] += 1
        return original_resolve(selected)

    pinned.owner.resolve = counting_resolve
    # The REAL registration returns FALSE.
    pinned.owner.register_stop = lambda selected, stop: False
    spawned: list[list[str]] = []

    def spawn(command, *, env, stdin, stdout, stderr, text):
        spawned.append([str(part) for part in command])
        raise AssertionError("no process may start for a refused early binding")

    subject._spawn_process = spawn
    with pytest.raises(MediaAcquisitionError) as refused:
        subject.acquire_audio(TASK_ID, IDENTITY, context)
    assert refused.value.code == "V3_MEDIA_TASK_CANCELLED"
    # ZERO credential resolution, ZERO credential copy and ZERO spawn.
    assert resolved["count"] == 0
    assert spawned == []
