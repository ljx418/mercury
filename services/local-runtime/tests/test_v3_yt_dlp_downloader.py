from __future__ import annotations

import hashlib
import json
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
from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import (
    _Order6PhaseFacts, _Order6SelectionStage, _order6_phase_facts,
)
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


@pytest.fixture
def order6_transport_owner(tmp_path, request):
    from dataclasses import replace
    from time import monotonic

    import binding_acquisition_fixture as fixture
    from navia_runtime.modules.media_companion.acquisition.coordinator import (
        MediaAcquisitionCoordinator, MediaAcquisitionRequest,
    )
    from navia_runtime.modules.media_companion.processing_handoff import ProcessingHandoffOwner
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    identity = replace(IDENTITY, media_id="BV11fixture", playback_unit_id="123", part_id="p1")
    mode = getattr(request, "param", None)
    if mode == "diagnostic":
        tmp_path.chmod(0o700)
        identity = replace(identity, media_id="BV1qM9fB8Eb2")
    sandbox = TaskArtifactSandbox(tmp_path / "tasks")
    if mode in {"frozen-tool", "diagnostic"}:
        from test_v3_b6ae_c_selected_download import TOOL, catalog

        yt, yt_hash = TOOL, catalog.YT_DLP_EXPECTED_SHA256
        identity = replace(identity, part_count=2, duration_seconds=2.0)
    else:
        yt, yt_hash = binary(tmp_path / "yt-dlp", b"frozen-yt-dlp")
    ff, ff_hash = binary(tmp_path / "ffmpeg", b"frozen-ffmpeg")
    source_identity = f"portal:bilibili:{identity.media_id}:{identity.playback_unit_id}:p1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    pinned = fixture.compose_pinned_access_owner(
        TASK_ID, root=tmp_path, authority_epoch=store.source_authority_epoch,
    )
    coordinator = MediaAcquisitionCoordinator(
        sandbox, authority_store=store, access_owner=pinned.owner,
        adapter_policies={"bilibili": ("bilibili-media-consent/v1", 2)},
    )
    coordinator.create(MediaAcquisitionRequest(
        TASK_ID, source_identity, "bilibili", identity.media_id, identity.playback_unit_id,
        identity.part_id, "bilibili-media-consent/v1", 2,
    ))
    owner = ProcessingHandoffOwner(store=store, leases=pinned.leases, access=pinned.owner)
    subject = YtDlpMediaDownloader(
        sandbox, yt_dlp=yt, yt_dlp_sha256=yt_hash, ffmpeg=ff, ffmpeg_sha256=ff_hash,
        access_owner=pinned.owner, handoff_owner=owner,
        source_producer_identity_resolver=coordinator.get,
    )
    access = pinned.owner.select(task_id=TASK_ID, adapter_id="bilibili", lease_id=pinned.lease_id)
    return subject, pinned, coordinator, dict(
        task_id=TASK_ID, identity=identity, expected_format_ids=("80",),
        access=access, work_deadline=monotonic() + 15,
    )


def _run_order6_fixture(subject, coordinator, args):
    return coordinator._diagnose_order6_transport(
        **args, downloader=subject, handoff_owner=subject._handoff_owner,
    )


@pytest.mark.parametrize("case", [
    "before_candidate", "first_rail_failure", "complete", "missing", "duplicate",
    "duplicate_key", "extra_field", "not_compact", "bool_count", "out_of_range",
    "media_before_permit", "permit_not_sent", "candidate_contradicts_parent",
    "second_rail_without_first_completion", "incomplete_success", "wrong_terminal",
    "non_receipt_diagnostic_after_marker",
])
def test_order6_child_facts_require_strict_receipt_and_consistent_parent_stage(case):
    stage, pin = _Order6SelectionStage.PERMIT_SENT, ("80",)
    facts = {"schemaVersion": "navia-order6-transport-facts/internal-v1",
             "candidateSubmitted": True, "permitAccepted": True,
             "metadataSends": 2, "mediaSends": 1, "railsCompleted": 0}
    terminal = "http_failed"
    if case == "before_candidate":
        stage, pin = _Order6SelectionStage.NO_CANDIDATE, None
        facts.update(candidateSubmitted=False, permitAccepted=False, mediaSends=0)
    elif case == "complete":
        facts["railsCompleted"] = 1
        terminal = "complete"
    elif case == "extra_field":
        facts["identity"] = "not allowed"
    elif case == "bool_count":
        facts["mediaSends"] = True
    elif case == "out_of_range":
        facts["metadataSends"] = 33
    elif case == "media_before_permit":
        facts["permitAccepted"] = False
    elif case == "permit_not_sent":
        stage, pin = _Order6SelectionStage.VERIFIED_PERMIT_NOT_SENT, None
    elif case == "candidate_contradicts_parent":
        stage, pin = _Order6SelectionStage.CANDIDATE_VALIDATED, None
        facts.update(candidateSubmitted=False, permitAccepted=False, mediaSends=0)
    elif case == "second_rail_without_first_completion":
        pin, facts["mediaSends"] = ("80", "30216"), 2
    elif case == "incomplete_success":
        terminal = "complete"
    body = json.dumps(facts, separators=(",", ":"))
    if case == "duplicate_key":
        body = body[:-1] + ',"mediaSends":1}'
    if case == "not_compact":
        body = " " + body
    line = "NAVIA_ORDER6_FACTS:" + body + "\n"
    marker = "selection_refused" if case == "wrong_terminal" else terminal
    stdout = ("" if case == "missing" else line * (2 if case == "duplicate" else 1))
    stdout += f"NAVIA_ORDER6_TRANSPORT:{marker}\n"
    if case == "non_receipt_diagnostic_after_marker":
        stdout += "FIXTURE_ORDER6_COUNTS:{}\n"
    observed = _order6_phase_facts(stdout, terminal,
                                   SimpleNamespace(stage=stage, permitted_ids=pin))
    expected = {
        "before_candidate": _Order6PhaseFacts(False, False, 2, 0, 0),
        "first_rail_failure": _Order6PhaseFacts(True, True, 2, 1, 0),
        "non_receipt_diagnostic_after_marker": _Order6PhaseFacts(True, True, 2, 1, 0),
        "complete": _Order6PhaseFacts(True, True, 2, 1, 1),
    }
    assert observed == expected.get(case)


@pytest.mark.parametrize(("policy", "pin"), [
    (None, None),
    ("unknown/v1", None),
    ("frozen-ingress/v1", ()),
    ("frozen-ingress/v1", ("80",)),
])
def test_order6_selection_handoff_requires_explicit_policy_without_a_static_pin(
    order6_transport_owner, monkeypatch, policy, pin,
):
    subject, pinned, coordinator, args = order6_transport_owner
    args.update(selection_policy=policy, expected_format_ids=pin)
    monkeypatch.setattr(pinned.owner, "resolve", lambda *_: pytest.fail("invalid mode resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("invalid mode spawned"))
    with pytest.raises(MediaAcquisitionError):
        _run_order6_fixture(subject, coordinator, args)
    assert coordinator.get(TASK_ID)["state"] == "created"


@pytest.mark.parametrize("order6_transport_owner", ["frozen-tool"], indirect=True)
@pytest.mark.parametrize("scenario", ["allow", "nonce_mismatch", "revoked_after_replay", "ranking_refused"])
def test_order6_selection_handoff_runs_real_owners_and_wire_boundary(
    order6_transport_owner, monkeypatch, tmp_path, scenario,
):
    from navia_runtime.modules.media_companion.acquisition import selected_download
    from test_v3_b6ae_c_selected_download import PARENT_TRANSPORT_FIXTURE

    subject, pinned, coordinator, args = order6_transport_owner
    args.update(expected_format_ids=None, selection_policy="frozen-ingress/v1")
    wire = tmp_path / "selection-wire.txt"
    spawn, replay = subject._spawn_process, selected_download.verify_order6_selection
    locked = subject._handoff_owner._lock_order6_selection
    children, verified, permits = [], [], []

    def record_replay(tool_path, tool_sha256, identity, proposal):
        try:
            result = replay(tool_path, tool_sha256, identity, proposal)
        except selected_download.Order6SelectionRankingRefused:
            verified.append("ranking_refused")
            raise
        verified.append(result)
        if scenario == "revoked_after_replay":
            pinned.revoke()
        return result

    def record_lock(binding, *, verified_format_ids):
        assert "media" not in wire.read_text(encoding="ascii").splitlines()
        result = locked(binding, verified_format_ids=verified_format_ids)
        permits.append(result)
        return result

    def spawn_fixture(command, **kwargs):
        assert "transport_main" in command[2] and "--expected-format-id" not in " ".join(command)
        authored_args = command[3:]
        if scenario == "nonce_mismatch":
            i = authored_args.index("--selection-nonce") + 1
            authored_args[i] = ("0" if authored_args[i][0] != "0" else "1") + authored_args[i][1:]
        # The real launch helper inherits the production FDs. The fixture
        # changes only the HTTP socket boundary; no permit is synthesized.
        stub = f"_owned_parent_wire_path = {str(wire)!r}\n" + PARENT_TRANSPORT_FIXTURE
        if scenario == "ranking_refused":
            stub = "_owned_parent_case = 'ranking-refused'\n" + stub
        child = spawn([command[0], "-B", "-c", stub, *authored_args], **kwargs)
        children.append(child)
        return child

    monkeypatch.setattr(selected_download, "verify_order6_selection", record_replay)
    monkeypatch.setattr(subject._handoff_owner, "_lock_order6_selection", record_lock)
    monkeypatch.setattr(subject, "_spawn_process", spawn_fixture)
    closed = _run_order6_fixture(subject, coordinator, args)
    result = closed.transport
    assert len(children) == 1 and children[0].poll() is not None
    assert result is not None and result.process == "exit_observed"
    assert result.selection_channel_closed is True and result.local_cleanup_proved
    assert closed.callback_closed and closed.binding_closed and closed.sandbox_removed
    assert coordinator.selected_input(TASK_ID) is None
    observed = wire.read_text(encoding="ascii").splitlines()
    if scenario == "allow":
        assert verified == permits == [("80",)]
        assert observed == ["metadata", "metadata", "media"]
        # The synthetic bytes reach transport, not usable media publication.
        assert result.outcome == "complete" and result.observation == "direct_video_refused"
        assert result.selection_stage is _Order6SelectionStage.PERMIT_SENT
        assert result.phase_facts == _Order6PhaseFacts(True, True, 2, 1, 1)
    else:
        assert permits == [] and observed == ["metadata", "metadata"]
        assert result.outcome in {"selection_exchange_refused", "binding_refused", "cancelled"}
        expected_replay = {"revoked_after_replay": [("80",)], "ranking_refused": ["ranking_refused"]}
        assert verified == expected_replay.get(scenario, [])
        assert result.phase_facts is None
        assert result.selection_stage is {
            "nonce_mismatch": _Order6SelectionStage.FRAME_REJECTED,
            "revoked_after_replay": _Order6SelectionStage.CANDIDATE_VALIDATED,
            "ranking_refused": _Order6SelectionStage.RANKING_REFUSED,
        }[scenario]
        if scenario == "ranking_refused":
            assert result.outcome == "selection_exchange_refused"


@pytest.mark.parametrize("order6_transport_owner", ["frozen-tool"], indirect=True)
@pytest.mark.parametrize("scenario", ["false_complete", "duplicate_frames"])
def test_order6_selection_handoff_does_not_accept_child_exit_as_a_permit(
    order6_transport_owner, monkeypatch, scenario,
):
    from navia_runtime.modules.media_companion.acquisition import selected_download

    subject, _, coordinator, args = order6_transport_owner
    args.update(expected_format_ids=None, selection_policy="frozen-ingress/v1")
    spawn = subject._spawn_process
    children = []

    def spawn_fixture(command, **kwargs):
        if scenario == "false_complete":
            script = (
                "print('NAVIA_ORDER6_FACTS:{"
                '"schemaVersion":"navia-order6-transport-facts/internal-v1",'
                '"candidateSubmitted":true,"permitAccepted":true,'
                '"metadataSends":2,"mediaSends":1,"railsCompleted":1}'
                "'); print('NAVIA_ORDER6_TRANSPORT:complete')"
            )
        else:
            # A duplicate frame is invalid before its JSON fields matter.
            script = (
                "import os, socket, sys; peer = socket.socket(fileno=int(sys.argv[1]));"
                "os.write(peer.fileno(), (bytes((0, 0, 0, 2)) + b'{}') * 2); peer.shutdown(socket.SHUT_WR);"
                "data = peer.recv(64); assert not data"
            )
        endpoint = command[command.index("--selection-fd") + 1]
        child = spawn([command[0], "-B", "-c", script, endpoint], **kwargs)
        children.append(child)
        return child

    monkeypatch.setattr(subject, "_spawn_process", spawn_fixture)
    monkeypatch.setattr(selected_download, "verify_order6_selection", lambda *_: pytest.fail("bad exchange reached owner"))
    closed = _run_order6_fixture(subject, coordinator, args)
    assert len(children) == 1 and children[0].poll() is not None
    assert closed.transport.outcome == "selection_exchange_refused"
    assert closed.transport.observation == "not_entered"
    assert closed.transport.selection_channel_closed is True
    assert closed.transport.phase_facts is None
    assert closed.transport.selection_stage is (
        _Order6SelectionStage.NO_CANDIDATE if scenario == "false_complete"
        else _Order6SelectionStage.FRAME_REJECTED
    )
    assert closed.transport.local_cleanup_proved and closed.sandbox_removed


@pytest.mark.parametrize("order6_transport_owner", ["diagnostic"], indirect=True)
@pytest.mark.parametrize(("case", "phase"), [
    ("wrong_build", "binding_refused"),
    ("claim_false", "admission_refused"),
    ("claim_non_boolean", "admission_refused"),
    ("wrong_lease", "lease_refused"),
])
def test_order6_private_diagnostic_refuses_before_credentials(
    order6_transport_owner, tmp_path, monkeypatch, case, phase,
):
    from navia_runtime.modules.media_companion.acquisition.order6_diagnostic import (
        Order6DiagnosticAdmission, diagnostic_build_sha256, run_order6_diagnostic,
    )

    subject, pinned, coordinator, args = order6_transport_owner
    build = "0" * 64 if case == "wrong_build" else diagnostic_build_sha256(subject)
    lease = "pcl_" + "0" * 32 if case == "wrong_lease" else pinned.lease_id
    admission = Order6DiagnosticAdmission(TASK_ID, args["identity"], tmp_path, args["work_deadline"], build, lease)
    claims = []

    def claim(value):
        claims.append(value)
        return {"claim_false": False, "claim_non_boolean": 1}.get(case, True)

    monkeypatch.setattr(pinned.owner, "resolve", lambda *_: pytest.fail("refused entry resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("refused entry spawned"))
    receipt = run_order6_diagnostic(admission=admission, claim_admission=claim, coordinator=coordinator,
                                    downloader=subject)
    assert receipt == {"schemaVersion": "navia-order6-diagnostic/internal-v1", "phase": phase,
                       "diagnostic": None, "taskCleanupProved": None}
    assert claims == ([] if case == "wrong_build" else [admission])
    assert coordinator.get(TASK_ID)["state"] == "created"


@pytest.mark.parametrize("order6_transport_owner", ["diagnostic"], indirect=True)
@pytest.mark.parametrize("release_fails", [False, True])
def test_order6_private_diagnostic_projects_safe_facts_and_independent_cleanup(
    order6_transport_owner, tmp_path, monkeypatch, release_fails,
):
    from navia_runtime.modules.media_companion.acquisition.order6_diagnostic import (
        Order6DiagnosticAdmission, diagnostic_build_sha256, run_order6_diagnostic,
    )
    from test_v3_b6ae_c_selected_download import PARENT_TRANSPORT_FIXTURE

    subject, pinned, coordinator, args = order6_transport_owner
    admission = Order6DiagnosticAdmission(
        TASK_ID, args["identity"], tmp_path, args["work_deadline"], diagnostic_build_sha256(subject),
        pinned.lease_id,
    )
    wire = tmp_path / "diagnostic-wire.txt"
    spawn = subject._spawn_process
    release = pinned.owner._release_task_lease_credentials
    children, claims = [], []

    def claim(value):
        claims.append(value)
        return True

    def spawn_fixture(command, **kwargs):
        assert "--selection-policy" in command and not any(arg.startswith("--expected-format-id") for arg in command)
        stub = f"_owned_parent_wire_path = {str(wire)!r}\n" + PARENT_TRANSPORT_FIXTURE
        child = spawn([command[0], "-B", "-c", stub, *command[3:]], **kwargs)
        children.append(child)
        return child

    monkeypatch.setattr(subject, "_spawn_process", spawn_fixture)
    if release_fails:
        monkeypatch.setattr(pinned.owner, "_release_task_lease_credentials", lambda _: False)
    try:
        receipt = run_order6_diagnostic(admission=admission, claim_admission=claim, coordinator=coordinator,
                                        downloader=subject)
    finally:
        if release_fails:
            release(args["access"])
    assert claims == [admission] and len(children) == 1 and children[0].poll() == 0
    assert wire.read_text(encoding="ascii").splitlines() == ["metadata", "metadata", "media"]
    assert receipt == {
        "schemaVersion": "navia-order6-diagnostic/internal-v1",
        "phase": "cleanup_incomplete" if release_fails else "direct_observation_unproved",
        "diagnostic": {
            "parentSelection": "permit_sent",
            "requestFacts": {"candidateSubmitted": True, "permitAccepted": True,
                             "metadataSends": 2, "mediaSends": 1, "railsCompleted": 1},
            "transport": "complete", "observation": "direct_video_refused",
            "childExitObserved": True, "leaseCredentialsReleased": not release_fails,
        },
        "taskCleanupProved": not release_fails,
    }
    assert coordinator.selected_input(TASK_ID) is None and subject._handoff_owner.load(TASK_ID) is None
    if not release_fails:
        replay = run_order6_diagnostic(admission=admission, claim_admission=claim, coordinator=coordinator,
                                       downloader=subject)
        assert replay["phase"] == "binding_refused" and claims == [admission] and len(children) == 1


_ORDER6_INHERITED_ASGI_FIXTURE = r'''
import asyncio
import os
from pathlib import Path
import socket
import sys
import time
from threading import Event
from unittest.mock import patch

root, tool, runtime_base, case = sys.argv[1:]
root = Path(root)
qualification = case.startswith("qualification_")
sys.path[:0] = [runtime_base, str(Path(runtime_base) / "tests")]
import httpx
from navia_runtime.modules.media_companion import vision
from navia_runtime.modules.media_companion.acquisition import order6_diagnostic as diag
from navia_runtime.modules.media_companion.vision import provider_settings
from test_v3_media_credential_channel import BILIBILI_METADATA, MARKER_SECRET, make_envelope
from test_v3_b6ae_c_selected_download import PARENT_TRANSPORT_FIXTURE

def no_network(*args, **kwargs):
    raise AssertionError("offline App fixture may not connect")

socket.socket.connect = socket.socket.connect_ex = socket.create_connection = socket.getaddrinfo = no_network
release_stuck = Event()

async def exercise():
    root_stat = root.lstat()
    doc = {
        "schemaVersion": "navia-order6-controller/internal-v1", "kind": "bootstrap",
        "nonce": "1" * 32, "runId": "synthetic_order6", "buildSha256": "0" * 64,
        "taskId": BILIBILI_METADATA["taskId"], "root": str(root), "extensionId": "a" * 32,
        "rootIdentity": {"device": str(root_stat.st_dev), "inode": str(root_stat.st_ino)},
        "listenerIdentity": {"device": "0", "inode": "0"},
        "parent": {"pid": os.getpid(), "start": diag.process_start_token(os.getpid())},
        "deadlineEpochMs": int((time.time() + 30) * 1000),
        "identity": {"bvid": "BV1qM9fB8Eb2", "cid": "123", "partIndex": 1,
                     "partCount": 2, "durationSeconds": 2.0},
    }
    bootstrap = diag._parse_order6_bootstrap(doc, os.getpid())
    try:
        wrong_root = {**doc, "rootIdentity": {**doc["rootIdentity"], "inode": "0"}}
        diag._load_order6_runtime(diag._parse_order6_bootstrap(wrong_root, os.getpid()))
    except ValueError:
        assert "navia_runtime.app" not in sys.modules
    else:
        raise AssertionError("wrong root imported App")
    # This process models an unavailable vault, not a native-vault test.
    # Keep the immutable guard and all store classes/methods unchanged.
    factory = provider_settings.UnavailableSecretStore
    with patch.object(vision, "create_system_secret_store", factory), patch.object(
        provider_settings, "create_system_secret_store", factory,
    ):
        runtime = diag._load_order6_runtime(bootstrap)
    assert type(runtime.vision_secret_store) is provider_settings.UnavailableSecretStore
    coordinator = runtime.media_acquisition_coordinator
    downloader = runtime.build_media_downloader(coordinator.sandbox, yt_dlp_path=Path(tool), strict=True)
    doc["buildSha256"] = diag.diagnostic_build_sha256(downloader)
    bootstrap = diag._parse_order6_bootstrap(doc, os.getpid())
    diag._prepare_order6_task(bootstrap, runtime, downloader)

    wire = root / "synthetic-wire.txt"
    spawn = downloader._spawn_process
    cancel = coordinator.cancel
    launches, claims, cancelled = [], [], []

    def record_cancel(task_id):
        try:
            return cancel(task_id)
        except diag.MediaAcquisitionError as exc:
            cancelled.append(exc.code)
            raise

    def spawn_fixture(command, **kwargs):
        script = ("import time; time.sleep(10)" if case == "disconnect_worker" else
                  f"_owned_parent_wire_path = {str(wire)!r}\n" + PARENT_TRANSPORT_FIXTURE)
        child = spawn([command[0], "-B", "-c", script, *command[3:]], **kwargs)
        launches.append(child)
        return child

    if qualification:
        def forbidden_launch(*args, **kwargs):
            launches.append("unexpected qualification child")
            raise AssertionError("qualification reached physical spawn")
        type(downloader)._spawn_process = forbidden_launch
    else:
        downloader._spawn_process = spawn_fixture
    coordinator.cancel = record_cancel

    def claim(value):
        claims.append(value)
        return True

    first, second = socket.socketpair()
    with first, second:
        first.setblocking(False)
        second.setblocking(False)
        startup_codes = []
        startup = diag._Order6Startup(startup_codes.append, "ready_refused")
        server = asyncio.create_task(diag._serve_order6_claim(
            first, bootstrap, runtime, downloader, claim, qualification=qualification, startup=startup,
        ))
        ready = await diag._read_order6_frame(second, bootstrap.deadline)
        assert ready["kind"] == "ready"
        guarded = diag._Order6CredentialApp(runtime.app, bootstrap)
        transport = httpx.ASGITransport(app=guarded, client=("127.0.0.1", 41000))
        headers = {"Origin": "chrome-extension://" + doc["extensionId"]}
        async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:17861", headers=headers) as client:
            assert (await client.get("/v1/health")).status_code == 404
            assert (await client.post(f"/v1/media/acquisitions/{bootstrap.task_id}/execute")).status_code == 404
            assert (await client.post("/v1/companion/sessions", headers={"Origin": "https://example.invalid"})).status_code == 404
            response = await client.post("/v1/companion/sessions")
            assert response.status_code == 201
            session = response.json()["data"]
            assert ready["runtimeInstanceId"] == session["runtimeInstanceId"] == runtime.companion_session_broker.runtime_instance_id
            response = await client.post("/v1/media/credential-channels", json=BILIBILI_METADATA,
                                         headers={"Authorization": "Bearer " + session["token"]})
            assert response.status_code == 201
            bound = response.json()["data"]
            envelope = make_envelope(bound["channel"])
            envelope.update(issuedAt=bound["channel"]["issuedAt"], expiresAt=bound["channel"]["expiresAt"])
            synthetic = "navia-order6-local-fixture-" + doc["nonce"]
            if case == "qualification_allow":
                envelope["credentials"][0]["value"] = synthetic
            response = await client.post("/v1/media/credential-leases", json=envelope, headers={
                "Authorization": "Navia-Media-Channel " + bound["channelToken"],
            })
            assert response.status_code == 201
            lease = response.json()["data"]["lease"]
            assert (await client.post("/v1/media/credential-leases", json={})).status_code == 409

        request = {**ready, "kind": "claim", "leaseId": lease["leaseId"], "leaseExpiresAt": lease["expiresAt"]}
        await diag._write_order6_frame(second, request, bootstrap.deadline)
        if case == "duplicate":
            await diag._write_order6_frame(second, request, bootstrap.deadline)
        second.shutdown(socket.SHUT_WR)
        if case == "duplicate":
            try:
                await server
            except ValueError:
                assert not claims and not launches
                assert startup_codes == ["ready_sent"]
            else:
                raise AssertionError("duplicate claim was accepted")
            return
        if case == "disconnect_worker":
            while not launches and not server.done() and time.monotonic() < bootstrap.deadline:
                await asyncio.sleep(0.01)
            assert len(launches) == 1 and launches[0].poll() is None
            second.close()
            assert await server is False
            assert startup_codes == ["ready_sent"]
            assert cancelled == ["V3_MEDIA_ACQUISITION_IN_PROGRESS"] and launches[0].poll() is not None
            assert coordinator.get(bootstrap.task_id)["state"] == "cancelled"
            cancel_entered = Event()

            def stuck_cancel():
                cancel_entered.set()
                release_stuck.wait()

            worker = diag._order6_background(release_stuck.wait)
            started = time.monotonic()
            with patch.object(diag, "_ORDER6_CHILD_TEARDOWN_SECONDS", 0.1):
                assert await diag._join_order6_worker(worker, lambda: False, stuck_cancel) is None
            assert cancel_entered.is_set() and not worker.done() and time.monotonic() - started < 1
            return

        result = await diag._read_order6_frame(second, bootstrap.deadline)
        assert await asyncio.get_running_loop().sock_recv(second, 1) == b""
        assert await server is True
        assert startup_codes == ["ready_sent"]
        assert result["kind"] == "result" and result["runtimeInstanceId"] == ready["runtimeInstanceId"]
        assert len(claims) == 1 and claims[0].lease_id == lease["leaseId"]
        if qualification:
            allowed = case == "qualification_allow"
            assert not launches and not wire.exists()
            assert result["receipt"] == {
                "schemaVersion": "navia-order6-qualification/internal-v1",
                "phase": "fixture_consumed" if allowed else "fixture_refused",
                "leaseMatched": True, "fixtureMatched": allowed, "diagnosticReached": allowed,
                "leaseCredentialsReleased": True, "taskCleanupProved": True,
            }
            assert synthetic not in repr(result) and MARKER_SECRET not in repr(result)
            assert session["token"] not in repr(result)
            assert coordinator.get(bootstrap.task_id)["state"] == "cancelled"
            assert coordinator.selected_input(bootstrap.task_id) is None
            return
        assert len(launches) == 1 and launches[0].poll() == 0
        assert wire.read_text(encoding="ascii").splitlines() == ["metadata", "metadata", "media"]
        assert result["receipt"]["phase"] == "direct_observation_unproved"
        assert result["receipt"]["taskCleanupProved"] is True
        assert MARKER_SECRET not in repr(result) and session["token"] not in repr(result)

try:
    asyncio.run(exercise())
finally:
    # A default-executor join would hang here before releasing the fixture.
    release_stuck.set()
'''


@pytest.mark.parametrize("case", ["allow", "duplicate", "disconnect_worker",
                                  "qualification_allow", "qualification_wrong_fixture"])
def test_order6_inherited_adapter_uses_same_app_and_one_claim(tmp_path, case):
    from test_v3_b6ae_c_selected_download import TOOL

    root = tmp_path / "runtime"
    root.mkdir(mode=0o700)
    runtime_base = Path(__file__).resolve().parents[1]
    result = subprocess.run(
        [sys.executable, "-I", "-B", "-c", _ORDER6_INHERITED_ASGI_FIXTURE,
         str(root), str(TOOL), str(runtime_base), case],
        cwd=runtime_base, capture_output=True, text=True, timeout=40,
    )
    assert result.returncode == 0, result.stderr


def test_order6_local_qualification_refuses_unproved_egress_before_app(monkeypatch):
    import asyncio
    from navia_runtime.modules.media_companion.acquisition import order6_diagnostic as diag

    monkeypatch.setattr(diag, "_local_order6_has_no_egress", lambda: False)
    monkeypatch.setattr(diag, "_serve_inherited_order6", lambda *_a, **_k: pytest.fail("unproved namespace dispatched"))
    codes = []
    assert asyncio.run(diag._run_inherited_order6_local_qualification(
        3, 4, yt_dlp_path=Path("/not-opened"), expected_listener_cookie=b"1" * 8,
        verify_bootstrap=lambda _: pytest.fail("unproved namespace inspected bootstrap"),
        claim_qualification=lambda _: pytest.fail("unproved namespace reached qualification"),
        startup_observer=codes.append,
    )) is False
    assert codes == ["confinement_refused"]


@pytest.mark.parametrize(("stdout", "returncode", "error", "expected"), [
    (b"[]\n", 0, None, True),
    (b'[{"type":"local","table":"local","dev":"lo"}]', 0, None, False),
    (b"{}", 0, None, False),
    (b'"[]"', 0, None, False),
    (b"", 0, None, False),
    (b"[]garbage", 0, None, False),
    (b"[]\n", 1, None, False),
    (b"", 0, TimeoutError, False),
    (b"", 0, FileNotFoundError, False),
])
def test_order6_local_qualification_requires_empty_ipv4_rtnetlink_result(
    monkeypatch, stdout, returncode, error, expected,
):
    from navia_runtime.modules.media_companion.acquisition import order6_diagnostic as diag

    status = "NoNewPrivs:\t1\nCapEff:\t0\nCapPrm:\t0\nCapAmb:\t0\n"
    reject_ipv6 = "00000000000000000000000000000000 00 " * 2
    reject_ipv6 += "00000000000000000000000000000000 ffffffff 00000000 00000000 00200200 lo\n"
    proc = {"/proc/self/status": status, "/proc/net/ipv6_route": reject_ipv6}
    monkeypatch.setattr(diag, "Path", lambda path: SimpleNamespace(
        read_text=lambda: proc[path], exists=lambda: path in proc,
    ))
    monkeypatch.setattr(diag, "os", SimpleNamespace(geteuid=lambda: 1000))
    monkeypatch.setattr(diag, "socket", SimpleNamespace(if_nameindex=lambda: [(1, "lo")]))
    calls = []

    def run(command, **kwargs):
        calls.append(command)
        assert kwargs == {
            "stdin": subprocess.DEVNULL, "stdout": subprocess.PIPE, "stderr": subprocess.DEVNULL,
            "env": {"PATH": "/usr/bin:/bin", "LC_ALL": "C"}, "timeout": 1.0, "check": True,
        }
        if error is TimeoutError:
            raise subprocess.TimeoutExpired(command, kwargs["timeout"])
        if error is not None:
            raise error()
        return subprocess.CompletedProcess(command, returncode, stdout)

    monkeypatch.setattr(diag.subprocess, "run", run)
    assert diag._local_order6_has_no_egress() is expected
    assert calls == [["/usr/sbin/ip", "-4", "-j", "route", "show", "table", "all"]]


@pytest.mark.parametrize("refusal", ["peer_refused", "frame_refused", "listener_refused", "binding_refused"])
def test_order6_startup_observer_reports_first_refusal_before_app(monkeypatch, refusal):
    import asyncio
    import os
    import socket
    import struct

    from navia_runtime.modules.media_companion.acquisition import order6_diagnostic as diag

    codes = []
    closed = []

    class Endpoint:
        family = socket.AF_UNIX
        type = socket.SOCK_STREAM

        def __init__(self, *, fileno):
            self.fd = fileno

        def __enter__(self):
            return self

        def __exit__(self, *_):
            closed.append(self.fd)

        def getpeername(self):
            return ""

        def getsockopt(self, *_):
            if self.fd == 3:
                uid = os.getuid() + (1 if refusal == "peer_refused" else 0)
                return struct.pack("3i", os.getppid(), uid, 0)
            return b"1" * 8

        def set_inheritable(self, value):
            assert value is False

        def setblocking(self, value):
            assert value is False

    async def read_frame(*_args):
        if refusal == "frame_refused":
            raise ValueError("mock frame rejection; not part of the observation")
        return {}

    async def exercise():
        # Install the mock after asyncio's own wakeup socket has been created.
        with monkeypatch.context() as patch:
            patch.setattr(diag.socket, "socket", Endpoint)
            patch.setattr(diag, "_read_order6_frame", read_frame)
            patch.setattr(diag, "_parse_order6_bootstrap", lambda *_: object())
            patch.setattr(diag, "_adopt_order6_listener", lambda *_: None)
            patch.setattr(diag, "_load_order6_runtime", lambda *_a, **_k: pytest.fail("refusal imported App"))
            return await diag._serve_inherited_order6(
                3, 4, yt_dlp_path=Path("/not-opened"), verify_bootstrap_listener=lambda *_: False,
                claim_admission=lambda _: pytest.fail("refusal reached claim"),
                expected_listener_cookie=b"2" * 8 if refusal == "listener_refused" else b"1" * 8,
                startup_observer=codes.append,
            )

    assert asyncio.run(exercise()) is False
    assert codes == [refusal]
    assert closed == [4, 3]


@pytest.mark.parametrize("write_fails", [False, True])
def test_order6_startup_observer_requires_ready_write_and_reports_once(monkeypatch, write_fails):
    import asyncio

    from navia_runtime.modules.media_companion.acquisition import order6_diagnostic as diag

    codes = []
    runtime = SimpleNamespace(
        media_acquisition_coordinator=object(),
        companion_session_broker=SimpleNamespace(runtime_instance_id="runtime_" + "1" * 32),
    )

    async def write_frame(_channel, frame, _deadline):
        assert frame["kind"] == "ready" and codes == []
        if write_fails:
            raise OSError("mock ready write failure")

    async def refuse_claim(*_args, **_kwargs):
        assert codes == ["ready_sent"]
        raise ValueError("mock later claim refusal")

    monkeypatch.setattr(diag, "_order6_parent_alive", lambda *_: True)
    monkeypatch.setattr(diag, "_write_order6_frame", write_frame)
    monkeypatch.setattr(diag, "_read_order6_frame", refuse_claim)
    startup = diag._Order6Startup(codes.append, "ready_refused")
    with pytest.raises(OSError if write_fails else ValueError):
        asyncio.run(diag._serve_order6_claim(
            object(), SimpleNamespace(common={}, deadline=1), runtime, object(), lambda _: False, startup=startup,
        ))
    startup.report()
    startup.report()
    assert codes == (["ready_refused"] if write_fails else ["ready_sent"])


def test_order6_transport_requires_formal_binding_not_just_a_stop_event(order6_transport_owner, monkeypatch):
    subject, pinned, _, args = order6_transport_owner
    owner = pinned.owner
    monkeypatch.setattr(owner, "resolve", lambda *_: pytest.fail("unbound task resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("unbound task spawned"))
    result = subject._diagnose_order6_transport(
        **args, stop_event=subject._handoff_owner.stop_event(TASK_ID),
    )
    assert result.outcome == "binding_refused"
    assert result.process == "not_started"


def test_order6_transport_rejects_foreign_source_readback(order6_transport_owner, monkeypatch):
    subject, pinned, coordinator, args = order6_transport_owner
    owner = pinned.owner
    other = {"taskId": TASK_ID, "sourceIdentity": "portal:bilibili:BV22fixture:123:p1",
             "acquisitionRecordId": "synthetic-acquisition"}
    monkeypatch.setattr(subject, "_source_producer_identity_resolver", lambda task_or_id: other)
    monkeypatch.setattr(owner, "resolve", lambda *_: pytest.fail("foreign source resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("foreign source spawned"))
    result = _run_order6_fixture(subject, coordinator, args).transport
    assert result.outcome == "binding_refused"
    assert result.process == "not_started"


def test_order6_transport_refuses_reordered_pin_after_real_binding(order6_transport_owner, monkeypatch):
    subject, pinned, coordinator, args = order6_transport_owner
    owner = pinned.owner
    args["expected_format_ids"] = ("80", "30280")
    launch = subject._diagnose_order6_transport

    def changed_pin(**bound_args):
        # The coordinator/handoff pin is already registered. Only the
        # downstream invocation is drifted, not the admission fixture.
        bound_args["expected_format_ids"] = tuple(reversed(bound_args["expected_format_ids"]))
        return launch(**bound_args)

    monkeypatch.setattr(subject, "_diagnose_order6_transport", changed_pin)
    monkeypatch.setattr(owner, "resolve", lambda *_: pytest.fail("drifted selection resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("drifted selection spawned"))
    closed = _run_order6_fixture(subject, coordinator, args)
    assert closed.transport.outcome == "binding_refused"
    assert closed.transport.process == "not_started"
    assert (closed.callback_closed, closed.binding_closed) == (True, True)


def test_order6_transport_rejects_second_invocation_with_same_pin(order6_transport_owner, monkeypatch):
    from threading import Event, Thread, current_thread

    subject, pinned, coordinator, args = order6_transport_owner
    original_spawn = subject._spawn_process
    original_resolve = pinned.owner.resolve
    first_at_spawn, second_done = Event(), Event()
    launch_thread = current_thread()
    children, contenders, credential_resolutions = [], [], []

    def resolve(access):
        credential_resolutions.append(current_thread())
        return original_resolve(access)

    def spawn(command, **kwargs):
        assert current_thread() is launch_thread and "transport_main" in command[2]
        first_at_spawn.set()
        assert second_done.wait(timeout=5)
        process = original_spawn(
            [sys.executable, "-B", "-c", "print('NAVIA_ORDER6_TRANSPORT:http_failed'); raise SystemExit(1)"],
            **kwargs,
        )
        children.append(process)
        return process

    def duplicate():
        try:
            if first_at_spawn.wait(timeout=5):
                contenders.append(subject._diagnose_order6_transport(
                    **args, stop_event=subject._handoff_owner.stop_event(TASK_ID),
                ))
        finally:
            second_done.set()

    monkeypatch.setattr(pinned.owner, "resolve", resolve)
    monkeypatch.setattr(subject, "_spawn_process", spawn)
    thread = Thread(target=duplicate, daemon=True)
    thread.start()
    try:
        closed = _run_order6_fixture(subject, coordinator, args)
    finally:
        thread.join(timeout=6)
    assert not thread.is_alive()
    assert len(contenders) == 1
    assert (contenders[0].outcome, contenders[0].process) == ("binding_refused", "not_started")
    assert credential_resolutions == [launch_thread]
    assert len(children) == 1 and children[0].returncode == 1
    assert closed.outcome == "closed" and closed.transport.process == "exit_observed"


@pytest.mark.parametrize("descriptor_fault", ["create_failed", "foreign"])
def test_order6_transport_refuses_descriptor_before_credentials_and_spawn(
    order6_transport_owner, monkeypatch, descriptor_fault,
):
    import os

    subject, pinned, coordinator, args = order6_transport_owner
    owner = pinned.owner
    real_create = os.memfd_create

    def descriptor(name, flags):
        if descriptor_fault == "create_failed":
            raise OSError("synthetic descriptor failure")
        return real_create("foreign", flags)

    monkeypatch.setattr(os, "memfd_create", descriptor)
    monkeypatch.setattr(owner, "resolve", lambda *_: pytest.fail("credential reference before descriptor"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("unbound descriptor spawned"))
    result = _run_order6_fixture(subject, coordinator, args).transport
    assert result.outcome == "descriptor_refused"
    assert result.process == "not_started"
    assert result.lease_credentials_released is True
    assert result.sandbox_removed is True
    assert result.descriptor_closed is (None if descriptor_fault == "create_failed" else True)


def test_order6_transport_rejects_cancelled_task_without_spawn(order6_transport_owner, monkeypatch):
    subject, pinned, coordinator, args = order6_transport_owner
    owner = pinned.owner
    coordinator.cancel(TASK_ID)
    monkeypatch.setattr(owner, "resolve", lambda *_: pytest.fail("cancelled task resolved credentials"))
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("cancelled task spawned"))
    with pytest.raises(MediaAcquisitionError):
        _run_order6_fixture(subject, coordinator, args)
    assert coordinator.get(TASK_ID)["state"] == "cancelled"


def test_order6_transport_closes_raw_credential_fd_if_transfer_fails(order6_transport_owner, monkeypatch):
    import errno
    import os

    subject, _, coordinator, args = order6_transport_owner
    fdopen = os.fdopen
    failed = []

    def fail_cookie_transfer(fd, *a, **kw):
        if os.readlink(f"/proc/self/fd/{fd}").endswith("/cookies.txt"):
            failed.append(fd)
            raise OSError("synthetic fd ownership transfer failure")
        return fdopen(fd, *a, **kw)

    monkeypatch.setattr(os, "fdopen", fail_cookie_transfer)
    monkeypatch.setattr(subject, "_spawn_process", lambda *_a, **_k: pytest.fail("partial credential spawned"))
    result = _run_order6_fixture(subject, coordinator, args).transport
    assert len(failed) == 1 and result.outcome == "credential_refused"
    with pytest.raises(OSError) as closed:
        os.fstat(failed[0])
    assert closed.value.errno == errno.EBADF
    assert result.credential_fd_closed is True and result.local_cleanup_proved


def test_order6_transport_v2_observation_requires_physical_single_av(order6_transport_owner, monkeypatch, tmp_path):
    import json
    import os

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance

    subject, _, _, args = order6_transport_owner
    identity = args["identity"]
    source = {
        "schemaVersion": "navia-selected-source/internal-v2",
        "adapterId": "bilibili", "bvid": identity.media_id, "playbackUnit": "123",
        "part": "p1", "partIndex": 1, "selectedFormatIds": ["80"],
        "selectionProfile": "single-container-audio-unknown/v1",
        "selectedDeclaration": {"formatId": "80", "videoCodec": "avc1.64001f",
                                "audioCodec": None, "width": 64, "height": 48, "protocolClass": "direct-http"},
    }
    actual = {"format_id": "80", "vcodec": "avc1.64001f", "acodec": None,
              "width": 64, "height": 48, "protocol": "https"}
    completed = subprocess.CompletedProcess([], 0, "\n".join([
        "NAVIA_FORMATS:[]", "NAVIA_SINGLE:" + json.dumps(actual), "NAVIA_SOURCE_ID:" + json.dumps(source),
        "NAVIA_DOWNLOAD_ID:" + json.dumps(f"{identity.media_id}_p1"),
        "NAVIA_DOWNLOAD_COMPLETE:" + json.dumps(f"{identity.media_id}_p1"),
        "NAVIA_PP:MoveFiles:started", "NAVIA_PP:MoveFiles:finished",
    ]), "")
    destination = tmp_path / "sample.mp4"
    destination.write_bytes(b"owned synthetic unreadable media")
    observed = []

    def actual_observation_boundary(path, **kwargs):
        observed.append(kwargs.get("require_single_av"))
        # An invalid sample never qualifies. Inspect the contract with which
        # the diagnostic called the real physical observer, not stub success.
        return observe_container(path, **kwargs)

    observe_container = timeline_provenance.observe_container
    monkeypatch.setattr(timeline_provenance, "observe_container", actual_observation_boundary)
    fd = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
    try:
        os.fchmod(fd, 0o600)
        info = os.fstat(fd)
        code = subject._order6_observation(
            completed, identity, ("80",), destination, fd, (info.st_dev, info.st_ino),
            "a" * 32, args["work_deadline"],
        )
    finally:
        os.close(fd)
    assert observed == [True]
    assert code == "direct_video_refused"


@pytest.mark.parametrize(("child_code", "observation"), [
    ("http_failed", "not_entered"),
    ("remux_failed", "remux_missing"),
])
def test_order6_transport_keeps_actual_nonzero_child_exit_and_releases_custody(
    order6_transport_owner, monkeypatch, child_code, observation,
):
    subject, _, coordinator, args = order6_transport_owner
    original_spawn = subject._spawn_process
    child = []

    def spawn(command, **kwargs):
        assert "transport_main" in command[2]
        actual = original_spawn(
            [sys.executable, "-B", "-c", f"print('NAVIA_ORDER6_TRANSPORT:{child_code}'); raise SystemExit(1)"],
            **kwargs,
        )
        child.append(actual)
        return actual

    monkeypatch.setattr(subject, "_spawn_process", spawn)
    closed = _run_order6_fixture(subject, coordinator, args)
    result = closed.transport
    assert len(child) == 1 and child[0].returncode == 1
    assert result.outcome == child_code and result.process == "exit_observed"
    assert result.phase_facts is None and result.selection_stage is None
    assert result.observation == observation
    assert result.local_cleanup_proved
    assert all((result.descriptor_closed, result.credential_deleted,
                result.sandbox_removed, result.lease_credentials_released, result.cancellation_channel_closed))
    assert (closed.callback_closed, closed.binding_closed, closed.sandbox_removed) == (True, True, True)
    assert coordinator.get(TASK_ID)["state"] == "cancelled"
    assert coordinator.selected_input(TASK_ID) is None
    assert subject._handoff_owner.load(TASK_ID) is None
    with pytest.raises(MediaAcquisitionError):
        _run_order6_fixture(subject, coordinator, args)
    assert len(child) == 1


@pytest.mark.parametrize("trigger", ["cancel", "revoke"])
def test_order6_transport_cancellation_reaps_actual_owned_child(order6_transport_owner, monkeypatch, trigger):
    from threading import Event, Thread

    subject, pinned, coordinator, args = order6_transport_owner
    original_spawn = subject._spawn_process
    spawned = Event()
    children, cancellation = [], []

    def spawn(command, **kwargs):
        assert "transport_main" in command[2]
        process = original_spawn([sys.executable, "-B", "-c", "import time; time.sleep(30)"], **kwargs)
        children.append(process)
        spawned.set()
        return process

    def cancel():
        if not spawned.wait(timeout=10):
            return
        if trigger == "revoke":
            result = pinned.leases.revoke(pinned.lease_id, pinned.revocation_token)
            cancellation.append(result["state"])
        else:
            try:
                coordinator.cancel(TASK_ID)
            except MediaAcquisitionError as error:
                cancellation.append(error.code)

    monkeypatch.setattr(subject, "_spawn_process", spawn)
    thread = Thread(target=cancel, daemon=True)
    thread.start()
    try:
        closed = _run_order6_fixture(subject, coordinator, args)
    finally:
        thread.join(timeout=12)
    expected = "revoked" if trigger == "revoke" else "V3_MEDIA_ACQUISITION_IN_PROGRESS"
    assert not thread.is_alive() and cancellation == [expected]
    assert len(children) == 1 and children[0].poll() is not None
    assert closed.outcome == "cancelled"
    assert closed.transport.process == "exit_observed"
    assert (closed.callback_closed, closed.binding_closed, closed.sandbox_removed) == (True, True, True)
    assert coordinator.get(TASK_ID)["state"] == "cancelled"


def test_order6_transport_waits_for_taken_revocation_callback_before_retiring(order6_transport_owner, monkeypatch):
    from threading import Event, Thread

    from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import _Order6TransportResult

    subject, pinned, coordinator, args = order6_transport_owner
    handoff = subject._handoff_owner
    task_root = coordinator.sandbox._task_roots[TASK_ID]
    started, taken, closing, allow_signal, done = (Event() for _ in range(5))
    results, errors = [], []
    real_close = handoff.close_order6_transport

    def transport(**kwargs):
        registration = pinned.leases._handoff_stops[pinned.lease_id]
        callback = registration.callback

        def delayed_delivery():
            taken.set()
            assert allow_signal.wait(5)
            callback()

        registration.callback = delayed_delivery
        started.set()
        assert taken.wait(5)
        return _Order6TransportResult(
            "http_failed", process="exit_observed",
            lease_credentials_released=pinned.owner._release_task_lease_credentials(kwargs["access"]),
        )

    def close(binding, *, deadline):
        closing.set()
        return real_close(binding, deadline=deadline)

    def execute():
        try:
            results.append(_run_order6_fixture(subject, coordinator, args))
        except Exception as exc:
            errors.append(exc)
        finally:
            done.set()

    def revoke():
        if started.wait(5):
            pinned.revoke()

    monkeypatch.setattr(subject, "_diagnose_order6_transport", transport)
    monkeypatch.setattr(handoff, "close_order6_transport", close)
    runner, revoker = Thread(target=execute, daemon=True), Thread(target=revoke, daemon=True)
    runner.start()
    revoker.start()
    try:
        assert closing.wait(5)
        assert not done.is_set() and task_root.is_dir()
    finally:
        allow_signal.set()
        runner.join(timeout=6)
        revoker.join(timeout=6)
    assert not runner.is_alive() and not revoker.is_alive() and not errors
    assert len(results) == 1 and results[0].outcome == "cancelled"
    assert results[0].callback_closed and results[0].binding_closed and results[0].sandbox_removed
    assert not task_root.exists()


@pytest.mark.parametrize("failure", ["descriptor", "cookie", "release"])
def test_order6_transport_cleanup_failures_do_not_hide_transport_or_skip_other_owners(
    order6_transport_owner, monkeypatch, failure,
):
    import os

    subject, pinned, coordinator, args = order6_transport_owner
    owner = pinned.owner
    close, unlink, release = os.close, Path.unlink, owner._release_task_lease_credentials
    fds = []

    def close_with_fault(fd):
        try:
            label = os.readlink(f"/proc/self/fd/{fd}")
        except OSError:
            label = ""
        if label == "/memfd:navia-acquisition-proof (deleted)":
            fds.append(fd)
            raise OSError("synthetic descriptor close failure")
        return close(fd)

    def unlink_with_fault(path, *a, **kw):
        if path.name == "cookies.txt":
            raise OSError("synthetic credential removal failure")
        return unlink(path, *a, **kw)

    def completed_with_transport_refusal(command, *, capture_text, stop_event, order6_process):
        credential = Path(command[command.index("--cookies") + 1])
        assert credential.is_file() and stat.S_IMODE(credential.stat().st_mode) == 0o600
        assert "--expected-format-id=80" in command and "transport_main" in command[2]
        assert capture_text and stop_event is subject._handoff_owner.stop_event(TASK_ID)
        order6_process.finality = "exit_observed"
        raise subprocess.CalledProcessError(1, command, output="NAVIA_ORDER6_TRANSPORT:http_failed\n")

    monkeypatch.setattr(subject, "_run", completed_with_transport_refusal)
    if failure == "descriptor":
        monkeypatch.setattr(os, "close", close_with_fault)
    if failure == "cookie":
        monkeypatch.setattr(Path, "unlink", unlink_with_fault)
    if failure == "release":
        monkeypatch.setattr(owner, "_release_task_lease_credentials", lambda *_: False)
    try:
        closed = _run_order6_fixture(subject, coordinator, args)
        result = closed.transport
        assert result.outcome == "http_failed"
        assert result.process == "exit_observed"
        assert result.descriptor_closed is (failure != "descriptor")
        assert result.credential_deleted is (failure != "cookie")
        assert result.lease_credentials_released is (failure != "release")
        assert result.sandbox_removed is True
        assert result.local_cleanup_proved is False
        assert closed.outcome == "cleanup_incomplete"
    finally:
        for fd in fds:
            close(fd)
        if failure == "release":
            release(args["access"])
