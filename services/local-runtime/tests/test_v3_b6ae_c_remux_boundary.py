"""Owned pre-mux wrapper boundaries; real FFmpeg cases run only when scheduled."""

from __future__ import annotations

import fcntl
import json
import os
import select
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from display_fixtures import build_h264_clip, require_ffmpeg
from navia_runtime.modules.media_companion.acquisition import remux_observer as wrapper
from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline
from navia_runtime.modules.media_companion.task_store import process_start_token


_MEMFDS = []


@pytest.fixture(autouse=True)
def close_owned_proof_descriptors(monkeypatch):
    owned = []
    monkeypatch.setattr(sys.modules[__name__], "_MEMFDS", owned)
    yield
    for descriptor, device, inode in owned:
        try:
            actual = os.fstat(descriptor)
            if (actual.st_dev, actual.st_ino) == (device, inode):
                os.close(descriptor)
        except OSError:
            pass


def _read_facts(descriptor):
    assert os.fstat(descriptor).st_size <= wrapper.MAXIMUM_FACT_BYTES
    return os.pread(descriptor, wrapper.MAXIMUM_FACT_BYTES + 1, 0)


def _arguments(video, audio, output):
    inputs = ["-i", str(video)]
    maps = ["-map", "0:v:0"]
    if audio is not None:
        inputs += ["-i", str(audio)]
        maps += ["-map", "1:a:0"]
    return ["-nostdin", "-y", "-loglevel", "error", *inputs, "-c", "copy", *maps,
            "-movflags", "+faststart", str(output)]


def _config(root, executable, media_root):
    root.mkdir(mode=0o700, parents=True)
    path = root / "config.json"
    descriptor = os.memfd_create("navia-acquisition-proof", os.MFD_CLOEXEC)
    metadata = os.fstat(descriptor)
    _MEMFDS.append((descriptor, metadata.st_dev, metadata.st_ino))
    path.write_text(json.dumps({
        "executable": str(executable), "mediaRoot": str(media_root),
        "factsOwnerPid": os.getpid(), "factsOwnerStart": process_start_token(os.getpid()),
        "factsDescriptor": descriptor,
    }), encoding="utf-8")
    path.chmod(0o600)
    return path, descriptor


def _run(command):
    completed = subprocess.run(command, capture_output=True, timeout=30, close_fds=True)
    assert completed.returncode == 0, completed.stderr[-2000:]
    return completed


def _run_wrapper(config, arguments):
    runtime = str(Path(__file__).resolve().parents[1])
    return _run([
        sys.executable, "-I", "-c",
        "import sys; sys.path.insert(0, sys.argv[1]); "
        "from navia_runtime.modules.media_companion.acquisition.remux_observer import main; "
        "raise SystemExit(main(sys.argv[2], sys.argv[3:]))",
        runtime, str(config), *arguments,
    ])


@pytest.fixture(scope="module")
def media(tmp_path_factory):
    root = tmp_path_factory.mktemp("remux-boundary-media")
    ffmpeg = Path(require_ffmpeg()).resolve()
    video = Path(build_h264_clip(root, frame_count=6, fps=10)["path"])
    tones = []
    for frequency in (440, 880):
        audio = root / f"tone-{frequency}.m4a"
        _run([str(ffmpeg), "-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i",
              f"sine=frequency={frequency}:sample_rate=48000:duration=0.6",
              "-c:a", "aac", "-b:a", "64k", str(audio)])
        tones.append(audio)
    unsupported = root / "mpeg4.mp4"
    _run([str(ffmpeg), "-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i",
          "color=size=64x48:rate=10:duration=0.6", "-c:v", "mpeg4", str(unsupported)])
    return SimpleNamespace(root=root, ffmpeg=ffmpeg, video=video, audio=tones[0],
                           alternate_audio=tones[1], unsupported=unsupported)


def _resume(document):
    initial, completed = document["initialBudget"], document["completedBudget"]
    assert initial["sequence"] == 1 and completed["sequence"] == 2
    assert completed["startedNanoseconds"] == initial["startedNanoseconds"]
    assert completed["proofId"] == initial["proofId"]
    assert completed["readBytes"] > initial["readBytes"]
    assert initial["readBytes"] == 0
    assert initial["limits"]["input_bytes_read"] == 4 * 1024**3
    assert initial["limits"]["metadata_bytes"] == 16 * 1024**2
    budget = timeline.import_observation_budget(initial, expected_state=initial)
    return timeline.merge_observation_budget(budget, completed)


def test_real_ffmpeg_observes_selected_video_and_audio_before_mux(media, tmp_path):
    output = media.root / "positive.mp4"
    config, facts = _config(tmp_path / "private", media.ffmpeg, media.root)
    arguments = _arguments(media.video, media.audio, output)
    _run_wrapper(config, arguments)
    assert output.is_file()
    document = json.loads(_read_facts(facts))
    assert set(document) == {"schemaVersion", "inputObservation", "inputAudioObservation",
                             "configuration", "initialBudget", "completedBudget"}
    assert document["inputAudioObservation"] is not None
    budget = _resume(document)
    source = timeline.deserialize_mapping_observation(document["inputObservation"], _budget=budget)
    target = timeline.observe_container(output, _budget=budget)
    timeline.compare_observations(source, target, _budget=budget)
    audio = timeline.deserialize_audio_observation(document["inputAudioObservation"], _budget=budget)
    actual_audio = timeline.observe_audio_container(output, stream_index=0, _budget=budget)
    timeline.compare_audio_observations(
        audio, actual_audio, input_video_origin=source.input_origin,
        output_video_origin=target.output_origin, _budget=budget,
    )
    assert str(media.root) not in json.dumps(document)
    assert document["configuration"]["argumentShape"].count("<input:0>") == 1
    assert document["configuration"]["argumentShape"].count("<input:1>") == 1
    assert document["configuration"]["codec"] == "copy"
    assert "reencode" not in document["configuration"]


def test_facts_are_complete_before_the_actual_ffmpeg_execution(media, tmp_path, monkeypatch):
    output = media.root / "pre-exec-order.mp4"
    config, facts = _config(tmp_path / "private", media.ffmpeg, media.root)
    arguments = _arguments(media.video, media.audio, output)
    calls = []
    opened = []
    open_facts = wrapper._open_facts

    def track_open(document):
        descriptor = open_facts(document)
        assert fcntl.fcntl(descriptor, fcntl.F_GETFD) & fcntl.FD_CLOEXEC
        opened.append(descriptor)
        return descriptor

    def execute(executable, argv):
        assert executable == str(media.ffmpeg)
        assert argv == [str(media.ffmpeg), *arguments]
        assert not output.exists()
        assert len(opened) == 1
        with pytest.raises(OSError):
            os.fstat(opened[0])
        document = json.loads(_read_facts(facts))
        assert document["inputObservation"] and document["inputAudioObservation"]
        _resume(document)
        calls.append(argv)
        _run(argv)  # Real FFmpeg, with only exec/replacement return semantics doubled.

    monkeypatch.setattr(wrapper.os, "execv", execute)
    monkeypatch.setattr(wrapper, "_open_facts", track_open)
    assert wrapper.main(str(config), arguments) == 78
    assert len(calls) == 1 and output.is_file()


@pytest.mark.parametrize("change", ["substitute", "delay", "reencode"])
def test_actual_selected_audio_transform_is_rejected(media, change):
    output = media.root / f"audio-{change}.mp4"
    document = wrapper.observe_merge_inputs(
        _arguments(media.video, media.audio, output), media_root=media.root
    )
    if change == "substitute":
        arguments = _arguments(media.video, media.alternate_audio, output)
    else:
        arguments = _arguments(media.video, media.audio, output)
        if change == "delay":
            second_input = arguments.index("-i", arguments.index("-i") + 1)
            arguments[second_input:second_input] = ["-itsoffset", "0.25"]
        else:
            arguments[-1:-1] = ["-c:a", "aac", "-b:a", "32k"]
    _run([str(media.ffmpeg), *arguments])
    budget = _resume(document)
    video = timeline.deserialize_mapping_observation(document["inputObservation"], _budget=budget)
    before = timeline.deserialize_audio_observation(document["inputAudioObservation"], _budget=budget)
    with pytest.raises(timeline.TimelineProvenanceError):
        output_video = timeline.observe_container(output, _budget=budget)
        after = timeline.observe_audio_container(output, stream_index=0, _budget=budget)
        timeline.compare_audio_observations(
            before, after, input_video_origin=video.input_origin,
            output_video_origin=output_video.output_origin, _budget=budget,
        )


def test_selected_audio_read_failure_is_not_ignored_as_audio_only(media, tmp_path, monkeypatch):
    config, facts = _config(tmp_path / "private", media.ffmpeg, media.root)
    arguments = _arguments(media.video, media.audio, media.root / "audio-read-fault.mp4")
    calls = []

    def failure(*args, **kwargs):
        raise timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "owned audio fault")

    monkeypatch.setattr(timeline, "observe_audio_container", failure)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    assert wrapper.main(str(config), arguments) == 78  # exec boundary double returned.
    assert calls == [(str(media.ffmpeg), [str(media.ffmpeg), *arguments])]
    assert _read_facts(facts) == wrapper.INVALID_FACTS


@pytest.mark.parametrize("addition", [
    ["-itsoffset", "0.25"], ["-ss", "0.1"], ["-c:a", "aac"],
    ["-filter:a", "anull"], ["-bsf:a", "aac_adtstoasc"], ["-f", "mp4"],
    ["-map", "1:a:0?"], ["-map", "0:0"], ["-map_metadata", "0"],
])
def test_unknown_option_or_selection_cannot_claim_copy_configuration(tmp_path, addition):
    video, audio = tmp_path / "video.mp4", tmp_path / "audio.m4a"
    video.write_bytes(b"owned parser-only input")
    audio.write_bytes(b"owned parser-only input")
    arguments = _arguments(video, audio, tmp_path / "output.mp4")
    arguments[-1:-1] = addition
    with pytest.raises(ValueError):
        wrapper.parse_copy_remux(arguments, media_root=tmp_path)


def test_path_free_configuration_commits_actual_alias_order_maps_and_options(tmp_path):
    video, audio = tmp_path / "video.mp4", tmp_path / "audio.m4a"
    video.write_bytes(b"owned parser-only video")
    audio.write_bytes(b"owned parser-only audio")
    arguments = _arguments(video, audio, tmp_path / "output.mp4")
    _, original = wrapper.parse_copy_remux(arguments, media_root=tmp_path)
    alternate = list(arguments)
    alternate[alternate.index("-loglevel")] = "-v"
    _, alias = wrapper.parse_copy_remux(alternate, media_root=tmp_path)
    assert original != alias
    alternate = list(arguments)
    alternate[alternate.index("0:v:0")] = "1:v:0"
    _, maps = wrapper.parse_copy_remux(alternate, media_root=tmp_path)
    assert original != maps
    alternate = list(arguments)
    start = alternate.index("-movflags")
    del alternate[start:start + 2]
    _, without_faststart = wrapper.parse_copy_remux(alternate, media_root=tmp_path)
    assert original != without_faststart
    alternate = list(arguments)
    alternate[alternate.index(str(video))] = "file:" + str(video)
    _, with_protocol = wrapper.parse_copy_remux(alternate, media_root=tmp_path)
    assert original != with_protocol
    assert str(tmp_path) not in json.dumps([original, alias, maps, without_faststart, with_protocol])


def test_unknown_legacy_transform_executes_unchanged_and_permanently_poisons_prior_proof(media, tmp_path):
    config, facts = _config(tmp_path / "private", media.ffmpeg, media.root)
    original = _arguments(media.video, media.audio, media.root / "first-transform.mp4")
    _run_wrapper(config, original)
    assert _read_facts(facts).startswith(b"{")
    changed = _arguments(media.video, media.audio, media.root / "unknown-transform.mp4")
    changed[-1:-1] = ["-metadata", "title=owned-legacy-transform"]
    _run_wrapper(config, changed)
    assert (media.root / "unknown-transform.mp4").is_file()
    assert _read_facts(facts) == wrapper.INVALID_FACTS
    _run_wrapper(config, _arguments(media.video, media.audio, media.root / "second-fixup.mp4"))
    assert _read_facts(facts) == wrapper.INVALID_FACTS
    assert sorted(path.name for path in config.parent.iterdir()) == ["config.json"]


def test_unsupported_codec_retains_legacy_ffmpeg_without_observation(media, tmp_path):
    config, facts = _config(tmp_path / "private", media.ffmpeg, media.root)
    output = media.root / "unsupported-copy.mp4"
    _run_wrapper(config, _arguments(media.unsupported, None, output))
    assert output.is_file()
    assert _read_facts(facts) == wrapper.INVALID_FACTS


@pytest.mark.parametrize("change", [
    "key", "duplicate", "relative-executable", "permission", "symlink",
    "owner-type", "fd-type", "start-type", "legacy-facts",
])
def test_private_configuration_substitution_never_dispatches(tmp_path, monkeypatch, change):
    config, _ = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    document = json.loads(config.read_bytes())
    if change == "key":
        document["program"] = "/bin/sh"
    elif change == "relative-executable":
        document["executable"] = "ffmpeg"
    elif change == "owner-type":
        document["factsOwnerPid"] = True
    elif change == "fd-type":
        document["factsDescriptor"] = False
    elif change == "start-type":
        document["factsOwnerStart"] = 1
    elif change == "legacy-facts":
        document["facts"] = str(tmp_path / "forbidden-durable-observation.json")
    if change in {"key", "relative-executable", "owner-type", "fd-type", "start-type", "legacy-facts"}:
        config.write_text(json.dumps(document))
    elif change == "duplicate":
        config.write_text(config.read_text()[:-1] + ',"executable":"/bin/sh"}')
    elif change == "permission":
        config.chmod(0o644)
    else:
        link = config.with_name("link.json")
        link.symlink_to(config)
        config = link
    monkeypatch.setattr(wrapper.os, "execv", lambda *args: pytest.fail("invalid private config dispatched"))
    assert wrapper.main(str(config), ["-version"]) == 78


def test_original_budget_read_counter_is_carried_and_cannot_be_refilled(media):
    budget = timeline.start_observation_budget(limits=timeline.ObserverLimits(input_bytes_read=1))
    with pytest.raises(timeline.TimelineProvenanceError):
        wrapper.observe_merge_inputs(
            _arguments(media.video, None, media.root / "read-limit.mp4"), media_root=media.root, _budget=budget
        )
    assert budget.bytes_read == 1


def test_original_deadline_crosses_pre_mux_ffmpeg_gap_and_post_mux(media, monkeypatch):
    document = wrapper.observe_merge_inputs(
        _arguments(media.video, None, media.root / "deadline.mp4"), media_root=media.root
    )
    budget = _resume(document)
    original = budget.started_ns
    monkeypatch.setattr(timeline, "time", SimpleNamespace(
        monotonic_ns=lambda: original + 10000000001,
        monotonic=lambda: original / 1000000000 + 10.000000001,
    ))
    with pytest.raises(timeline.TimelineProvenanceError):
        budget.check()


def test_metadata_limit_is_shared_by_the_observed_transport(media):
    budget = timeline.start_observation_budget(limits=timeline.ObserverLimits(metadata_bytes=1024))
    with pytest.raises(timeline.TimelineProvenanceError):
        wrapper.observe_merge_inputs(
            _arguments(media.video, media.audio, media.root / "metadata-limit.mp4"),
            media_root=media.root, _budget=budget,
        )
    assert budget.limits.metadata_bytes == 1024


@pytest.mark.parametrize("field,value", [
    ("readBytes", -1), ("sequence", 1), ("proofId", "0" * 32),
    ("startedNanoseconds", "1"),
])
def test_completed_budget_substitution_cannot_resume(media, field, value):
    document = wrapper.observe_merge_inputs(
        _arguments(media.video, None, media.root / "budget-substitution.mp4"), media_root=media.root
    )
    initial = document["initialBudget"]
    budget = timeline.import_observation_budget(initial, expected_state=initial)
    forged = {**document["completedBudget"], field: value}
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.merge_observation_budget(budget, forged)


@pytest.mark.parametrize("change", ["owner", "start", "descriptor", "name", "disk"])
def test_memfd_validation_never_grants_proof_but_live_owner_retains_legacy_dispatch(tmp_path, monkeypatch, change):
    config, descriptor = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    document = json.loads(config.read_bytes())
    if change == "owner":
        document["factsOwnerPid"] = 2147483646
    elif change == "start":
        document["factsOwnerStart"] = "1"
    elif change == "descriptor":
        document["factsDescriptor"] = 2147483646
    elif change == "name":
        wrong = os.memfd_create("not-the-acquisition-proof", os.MFD_CLOEXEC)
        metadata = os.fstat(wrong)
        _MEMFDS.append((wrong, metadata.st_dev, metadata.st_ino))
        document["factsDescriptor"] = wrong
    else:
        path = tmp_path / "not-a-proof-file"
        path.write_bytes(b"do not overwrite")
        wrong = os.open(path, os.O_RDWR | os.O_CLOEXEC)
        metadata = os.fstat(wrong)
        _MEMFDS.append((wrong, metadata.st_dev, metadata.st_ino))
        document["factsDescriptor"] = wrong
    config.write_text(json.dumps(document))
    calls = []
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    assert wrapper.main(str(config), ["-i", "not-observed"]) == 78
    assert calls == ([] if change in {"owner", "start"} else [
        (sys.executable, [sys.executable, "-i", "not-observed"])
    ])
    assert _read_facts(descriptor) == b""
    if change == "disk":
        assert path.read_bytes() == b"do not overwrite"


@pytest.mark.parametrize("prior", ["json", "invalid", "oversized"])
def test_nonempty_or_oversized_memfd_is_poisoned_without_reobservation(tmp_path, monkeypatch, prior):
    config, descriptor = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    if prior == "oversized":
        os.ftruncate(descriptor, wrapper.MAXIMUM_FACT_BYTES + 1)
    else:
        os.write(descriptor, wrapper.INVALID_FACTS if prior == "invalid" else b'{"old":"ephemeral"}')
    calls = []
    monkeypatch.setattr(wrapper, "observe_merge_inputs", lambda *args, **kwargs: pytest.fail("reused budget"))
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    assert wrapper.main(str(config), ["-i", "owned-legacy-input"]) == 78
    assert calls == [(sys.executable, [sys.executable, "-i", "owned-legacy-input"])]
    assert _read_facts(descriptor) == b"INVALID"
    assert sorted(path.name for path in config.parent.iterdir()) == ["config.json"]


def test_concurrent_memfd_writer_preserves_legacy_dispatch_without_proof(tmp_path, monkeypatch):
    config, descriptor = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
    try:
        calls = []
        monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
        assert wrapper.main(str(config), ["-i", "owned-legacy-input"]) == 78
        assert calls == [(sys.executable, [sys.executable, "-i", "owned-legacy-input"])]
        # Empty transport cannot attest identity; parent's positive PP and
        # direct-HTTP completion classification is a separate required gate.
        assert _read_facts(descriptor) == b""
    finally:
        fcntl.flock(descriptor, fcntl.LOCK_UN)


def test_memfd_is_not_retained_across_actual_exec(tmp_path):
    config, descriptor = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    code = (
        "import json,os; targets=[]; "
        "entries=os.listdir('/proc/self/fd'); "
        "exec(\"for entry in entries:\\n try: targets.append(os.readlink('/proc/self/fd/'+entry))"
        "\\n except OSError: pass\"); print(json.dumps(targets))"
    )
    completed = _run_wrapper(config, ["-c", code])
    assert wrapper.MEMFD_TARGET not in json.loads(completed.stdout)
    assert _read_facts(descriptor) == wrapper.INVALID_FACTS
    assert sorted(path.name for path in config.parent.iterdir()) == ["config.json"]


def test_hard_owner_death_leaves_no_durable_observation_or_reopenable_transport(tmp_path):
    runtime = str(Path(__file__).resolve().parents[1])
    config = tmp_path / "config.json"
    code = r"""
import json, os, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from navia_runtime.modules.media_companion.task_store import process_start_token
descriptor = os.memfd_create('navia-acquisition-proof', os.MFD_CLOEXEC)
os.write(descriptor, b'owned-memory-only-observation')
document = {'executable': sys.executable, 'mediaRoot': sys.argv[2],
            'factsOwnerPid': os.getpid(), 'factsOwnerStart': process_start_token(os.getpid()),
            'factsDescriptor': descriptor}
config = Path(sys.argv[2]) / 'config.json'
config.write_text(json.dumps(document))
config.chmod(0o600)
print('ready', flush=True)
sys.stdin.buffer.read(1)
"""
    owner = subprocess.Popen(
        [sys.executable, "-I", "-c", code, runtime, str(tmp_path)],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, close_fds=True,
    )
    try:
        ready, _, _ = select.select([owner.stdout], [], [], 10)
        assert ready and owner.stdout.readline() == b"ready\n"
        document = wrapper._load_config(str(config))
        owner_path = wrapper._owner_facts_path(document)
        observer = wrapper._open_facts(document)
        try:
            assert os.pread(observer, 100, 0) == b"owned-memory-only-observation"
        finally:
            os.close(observer)  # No second holder when asserting owner-death release.
        owner.kill()
        owner.communicate(timeout=10)
        assert not Path(owner_path).exists()
        with pytest.raises((OSError, ValueError)):
            wrapper._open_facts(document)
        assert sorted(path.name for path in tmp_path.iterdir()) == ["config.json"]
        assert b"owned-memory-only-observation" not in config.read_bytes()
    finally:
        if owner.poll() is None:
            owner.kill()
        owner.communicate(timeout=10)


@pytest.mark.parametrize("fault", [
    "open", "readlink", "stat", "flock", "invalidation-truncate", "invalidation-write", "close",
])
def test_optional_channel_io_fault_dispatches_legacy_exactly_once(tmp_path, monkeypatch, fault):
    config, descriptor = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    prior = b'{"earlier":"ephemeral-not-proof-authority"}'
    if fault.startswith("invalidation"):
        os.write(descriptor, prior)
    calls, opened, closes = [], [], []
    target = f"/proc/{os.getpid()}/fd/{descriptor}"
    real_open, real_readlink, real_stat = os.open, os.readlink, os.stat
    real_truncate, real_pwrite, real_close = os.ftruncate, os.pwrite, os.close
    open_facts = wrapper._open_facts

    def track_open(document):
        result = open_facts(document)
        opened.append(result)
        return result

    def io_failure(*args, **kwargs):
        raise OSError("owned optional channel fault")

    if fault == "open":
        monkeypatch.setattr(wrapper.os, "open", lambda path, *args, **kwargs:
                            io_failure() if str(path) == target else real_open(path, *args, **kwargs))
    elif fault == "readlink":
        monkeypatch.setattr(wrapper.os, "readlink", lambda path, *args, **kwargs:
                            io_failure() if str(path) == target else real_readlink(path, *args, **kwargs))
    elif fault == "stat":
        monkeypatch.setattr(wrapper.os, "stat", lambda path, *args, **kwargs:
                            io_failure() if str(path) == target else real_stat(path, *args, **kwargs))
    elif fault == "flock":
        monkeypatch.setattr(wrapper.fcntl, "flock", io_failure)
    elif fault == "invalidation-truncate":
        monkeypatch.setattr(wrapper.os, "ftruncate", lambda fd, length:
                            io_failure() if fd in opened else real_truncate(fd, length))
    elif fault == "invalidation-write":
        monkeypatch.setattr(wrapper.os, "pwrite", lambda fd, data, offset:
                            io_failure() if fd in opened else real_pwrite(fd, data, offset))
    else:
        def close_then_error(fd):
            real_close(fd)
            if fd in opened:
                closes.append(fd)
                raise OSError("owned post-close error")
        monkeypatch.setattr(wrapper.os, "close", close_then_error)
    monkeypatch.setattr(wrapper, "_open_facts", track_open)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    arguments = ["-i", "owned-legacy-input"]
    assert wrapper.main(str(config), arguments) == 78  # Only the exec boundary returns in this unit.
    assert calls == [(sys.executable, [sys.executable, *arguments])]
    if fault == "invalidation-truncate":
        # Old bytes can survive failed invalidation, not become accepted proof.
        # Parent must reject the extra/missing PP/completion evidence first.
        assert _read_facts(descriptor) == prior
    elif fault == "invalidation-write":
        assert _read_facts(descriptor) == b""
    if fault == "close":
        assert closes == opened and len(closes) == 1


def test_json_write_failure_invalidates_and_preserves_legacy_dispatch(media, tmp_path, monkeypatch):
    config, descriptor = _config(tmp_path / "private", media.ffmpeg, media.root)
    arguments = _arguments(media.video, None, media.root / "write-failure.mp4")
    calls, writes = [], []
    real_pwrite = os.pwrite

    def fail_json(fd, payload, offset):
        writes.append(bytes(payload))
        if bytes(payload) != wrapper.INVALID_FACTS:
            raise OSError("owned JSON transport write fault")
        return real_pwrite(fd, payload, offset)

    monkeypatch.setattr(wrapper.os, "pwrite", fail_json)
    monkeypatch.setattr(wrapper.os, "execv", lambda executable, argv: calls.append((executable, argv)))
    assert wrapper.main(str(config), arguments) == 78
    assert calls == [(str(media.ffmpeg), [str(media.ffmpeg), *arguments])]
    assert writes[0].startswith(b"{") and writes[-1] == wrapper.INVALID_FACTS
    assert _read_facts(descriptor) == wrapper.INVALID_FACTS


def test_stale_owner_after_optional_io_failure_still_refuses_dispatch(tmp_path, monkeypatch):
    config, _ = _config(tmp_path / "private", Path(sys.executable), tmp_path)
    checks = []

    def validate(document):
        checks.append(True)
        if len(checks) > 1:
            raise ValueError("owned stale-owner boundary")

    def channel_failure(*args):
        raise OSError("owned optional channel fault")

    monkeypatch.setattr(wrapper, "_validate_owner", validate)
    monkeypatch.setattr(wrapper, "_observe_to_transport", channel_failure)
    monkeypatch.setattr(wrapper.os, "execv", lambda *args: pytest.fail("stale owner dispatched"))
    assert wrapper.main(str(config), ["-i", "owned-legacy-input"]) == 78
    assert len(checks) == 2


def test_unreaped_dead_owner_is_not_treated_as_live(monkeypatch):
    start = process_start_token(os.getpid())
    dead_stat = f"{os.getpid()} (owned-boundary) Z " + "0 " * 18 + start
    monkeypatch.setattr(wrapper, "Path", lambda *args: SimpleNamespace(read_text=lambda **kwargs: dead_stat))
    with pytest.raises(ValueError, match="not live"):
        wrapper._validate_owner({"factsOwnerPid": os.getpid(), "factsOwnerStart": start})


def test_nonexecutable_private_configuration_never_dispatches(tmp_path, monkeypatch):
    executable = tmp_path / "not-executable"
    executable.write_bytes(b"owned configuration boundary")
    executable.chmod(0o600)
    config, _ = _config(tmp_path / "private", executable, tmp_path)
    monkeypatch.setattr(wrapper.os, "execv", lambda *args: pytest.fail("nonexecutable dispatch"))
    assert wrapper.main(str(config), ["-version"]) == 78
