"""Parent watchdog proof; injected native children are not isolation proof.

The real-media case separately exercises the actual namespace/mounted helper.
No capability failure is skipped. Frozen native cases take 10 and 30 seconds.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import time

import pytest

from display_fixtures import build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import isolation
from navia_runtime.modules.media_companion.display_representation import phase_watchdog as phase
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox, DecodeWindow, SandboxError, SandboxLimits, SandboxOutcome,
)

TOKEN = "a" * 32


def document(**updates):
    value = dict(schemaVersion=phase.SCHEMA, token=TOKEN, sequence=1,
                 updatedNs=100, probeSpans=[], activeProbeNs=None,
                 chapterSpans=[], activeChapterNs=None,
                 counters=dict.fromkeys(phase.COUNTERS, 0), finished=False)
    value.update(updates)
    return value


def reader(tmp_path, probe_ns=10, chapter_ns=30):
    return phase.PhaseReader(tmp_path, TOKEN, 1, probe_ns=probe_ns, chapter_ns=chapter_ns)


def test_probe_reopen_cumulative_exact_and_one_over(tmp_path):
    monitor = reader(tmp_path)
    monitor.accept(document(probeSpans=[[1, 7], [10, 14]]), 100)
    with pytest.raises(phase.PhaseTimeout):
        monitor.accept(document(sequence=2, probeSpans=[[1, 7], [10, 14], [20, 21]]), 100)


def test_chapter_deadline_survives_probe_reopen(tmp_path):
    monitor = reader(tmp_path, probe_ns=1000)
    monitor.accept(document(updatedNs=11, activeChapterNs=10), 11)
    monitor.accept(document(sequence=2, updatedNs=25, activeChapterNs=10,
                            probeSpans=[[12, 20]], activeProbeNs=24), 25)
    assert monitor.deadline_ns() == 40
    monitor.check(39)
    with pytest.raises(phase.PhaseTimeout):
        monitor.check(40)


@pytest.mark.parametrize("change", [
    {"sequence": 0}, {"token": "b" * 32}, {"activeChapterNs": 11},
    {"unexpected": True}, {"counters": {}},
])
def test_invalid_or_regressing_phase_cannot_clear_latched_deadline(tmp_path, change):
    monitor = reader(tmp_path)
    monitor.accept(document(updatedNs=11, activeChapterNs=10), 11)
    changed = document(sequence=2, updatedNs=12, activeChapterNs=10)
    changed.update(change)
    with pytest.raises(phase.PhaseError):
        monitor.accept(changed, 12)
    assert monitor.deadline_ns() == 40


def test_completed_late_phase_is_detected_between_polls(tmp_path):
    monitor = reader(tmp_path)
    with pytest.raises(phase.PhaseTimeout):
        monitor.accept(document(chapterSpans=[[1, 32]], finished=True), 100)


@pytest.mark.parametrize("fault", ["missing", "unfinished", "counter", "omitted"])
def test_final_reply_requires_matching_finished_snapshot(tmp_path, fault):
    writer = phase.PhaseWriter(tmp_path, TOKEN, 1, dict.fromkeys(phase.COUNTERS, 0))
    writer.begin_probe(time.monotonic_ns())
    writer.end_probe(time.monotonic_ns())
    if fault != "omitted":
        writer.begin_chapter(time.monotonic_ns())
        writer.end_chapter(time.monotonic_ns())
    if fault != "unfinished":
        writer.finish()
    if fault == "missing":
        (tmp_path / phase.FILENAME).unlink()
    counts = dict(writer.counters)
    if fault == "counter":
        counts["inputBytesRead"] += 1
    with pytest.raises(phase.PhaseError):
        reader(tmp_path, 10**10, 30 * 10**9).finalize(counts, success=True, now_ns=time.monotonic_ns())


@pytest.mark.parametrize("fault", ["symlink", "hardlink", "fifo", "permissions", "duplicate", "oversize"])
def test_phase_artifact_safety(tmp_path, fault):
    path = tmp_path / phase.FILENAME
    if fault == "fifo":
        os.mkfifo(path, 0o600)
    else:
        path.write_text(json.dumps(document()), encoding="ascii")
        path.chmod(0o600)
        if fault == "symlink":
            target = tmp_path / "outside"
            path.rename(target)
            path.symlink_to(target)
        elif fault == "hardlink":
            os.link(path, tmp_path / "alias")
        elif fault == "permissions":
            path.chmod(0o644)
        elif fault == "duplicate":
            path.write_text('{"sequence":1,"sequence":2}', encoding="ascii")
        elif fault == "oversize":
            with path.open("r+b") as handle:
                handle.truncate(phase.METADATA_BYTES + 1)
    with pytest.raises(phase.PhaseError):
        reader(tmp_path).refresh(time.monotonic_ns())


NATIVE_CHILD = r'''
import ctypes,json,os,sys,time
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from phase_watchdog import PhaseWriter,COUNTERS,FILENAME
root=Path(sys.argv[2]); mode=sys.argv[3]
payload=json.loads((root/'payload.json').read_text())
counts=dict.fromkeys(COUNTERS,0)
counts.update(sourceBorrowAttempts=1,decodeAttempts=1)
counts['inputBytesRead']=len(os.read(payload['sourceFd'],4))
writer=PhaseWriter(root,payload['phaseToken'],1,counts)
writer.begin_probe(time.monotonic_ns())
if mode in ('chapter','reopen','invalid'):
    writer.end_probe(time.monotonic_ns())
    writer.begin_chapter(time.monotonic_ns())
    counts['decodedFrames']=1
    writer.checkpoint()
if mode=='reopen':
    writer.begin_probe(time.monotonic_ns())
(root/'native-entered').write_text('entered')
if mode=='invalid':
    (root/FILENAME).write_text('{}')
ctypes.CDLL(None).sleep(60)
(root/'native-returned').write_text('returned')
'''


@pytest.mark.parametrize("mode,probe_ms,chapter_ms,total_ms,reserve_ms", [
    ("probe", 100, 30000, 10000, 100),
    ("chapter", 10000, 100, 10000, 100),
    ("reopen", 10000, 100, 10000, 100),
    ("invalid", 10000, 30000, 10000, 100),
    ("probe", 10000, 30000, 1000, 200),
    ("probe", 10000, 30000, 120000, 5000),
    ("chapter", 10000, 30000, 120000, 5000),
])
def test_actual_native_block_killed_before_return_and_reaped(
    tmp_path, monkeypatch, mode, probe_ms, chapter_ms, total_ms, reserve_ms,
):
    sandbox = DecodeSandbox(work_root=tmp_path / "work", venv_lib_dir=tmp_path / "lib",
                            limits=SandboxLimits(probe_milliseconds=probe_ms,
                                                 chapter_decode_milliseconds=chapter_ms),
                            timeout_ms=total_ms, cleanup_reserved_milliseconds=reserve_ms)
    source = tmp_path / "source"
    source.write_bytes(b"owned bytes")
    original_popen = subprocess.Popen
    original_cleanup = sandbox._cleanup_owned_root
    children, observations = [], []

    def launch(command, **kwargs):
        assert "preexec_fn" not in kwargs
        child = original_popen([sys.executable, "-I", "-c", NATIVE_CHILD,
                                str(isolation._package_dir()), str(sandbox.owned_scratch), mode], **kwargs)
        children.append(child)
        return child

    def cleanup(root):
        child = children[0]
        observations.append(((root / "native-entered").exists(),
                             (root / "native-returned").exists(), child.poll(),
                             child.stdout.closed, child.stderr.closed))
        original_cleanup(root)

    monkeypatch.setattr(isolation.subprocess, "Popen", launch)
    monkeypatch.setattr(sandbox, "_cleanup_owned_root", cleanup)
    started = time.monotonic()
    outcome = sandbox.decode(source_path=source, windows=[DecodeWindow(0, 0, 200)], timeline={})
    elapsed = time.monotonic() - started
    assert not outcome.ok
    assert outcome.error_code == ("DISPLAY_DECODE_FAILED" if mode == "invalid" else "DISPLAY_BUDGET_EXHAUSTED")
    assert outcome.counters_complete is False
    # Invalid metadata may beat the parent's first valid read; no count is
    # invented when no checkpoint was independently confirmed.
    if mode != "invalid" or outcome.counters:
        assert outcome.counters["inputBytesRead"] == 4
    if mode != "invalid":
        assert outcome.counters["decodedFrames"] == (0 if mode == "probe" else 1)
    assert observations[0][0] and not observations[0][1]
    assert observations[0][2] is not None and all(observations[0][3:])
    assert sandbox.cleanup_complete and not sandbox.owned_scratch.exists()
    # Scheduling tolerance is test-only; the native call itself lasts 60s.
    bound = min((total_ms - reserve_ms) / 1000,
                probe_ms / 1000 if mode == "probe" else chapter_ms / 1000)
    assert elapsed < bound + 5


def test_outcome_and_error_are_unattested_by_default():
    assert SandboxOutcome(status="ok").counters_complete is False
    assert SandboxError("DISPLAY_DECODE_FAILED", "unvalidated").counters_complete is False


def test_real_namespace_media_final_snapshot_matches_reply(tmp_path):
    clip = build_lossless_clip(tmp_path / "clip", frame_count=3, fps=10)
    timeline = {"kind": "affine-v1", "streamIndex": 0,
                "origin": {"numerator": "0", "denominator": "1"},
                "sectionOffset": {"numerator": "0", "denominator": "1"},
                "sourceDuration": {"numerator": "3", "denominator": "10"},
                "mappingReceiptSha256": "0" * 64}
    outcome = DecodeSandbox(work_root=tmp_path / "work").decode(
        source_path=Path(clip["path"]), windows=[DecodeWindow(0, 0, 200)],
        timeline=timeline, output_dir=tmp_path / "out")
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert outcome.counters_complete is True
    assert outcome.counters["inputBytesRead"] > 0
    assert outcome.counters["decodedFrames"] > 0
    assert len(outcome.frames) == 1
