"""Original T19 actual 60 CPU-second exhaustion in the real namespace chain."""

import json
import os
from pathlib import Path
import signal
import subprocess
import time

from navia_runtime.modules.media_companion.display_representation import isolation
from navia_runtime.modules.media_companion.display_representation import sandbox_launcher
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, SandboxLimits


def process_start(pid):
    try:
        stat = Path(f"/proc/{pid}/stat").read_text(encoding="ascii")
    except FileNotFoundError:
        return None
    # comm may contain spaces or parentheses; starttime is field 22.
    return stat.rsplit(")", 1)[1].split()[19]


def sigkill_control(tmp_path):
    """Measure this host's unshare signal masking, not CPU enforcement."""
    full = sandbox_launcher.unshare_command(str(tmp_path / "sandbox-config.json"))
    prefix_end = full.index("--propagation") + 2
    assert full[prefix_end:] == [
        isolation.sys_executable(), "-I",
        str(isolation._package_dir() / "sandbox_bootstrap.py"),
        str(tmp_path / "sandbox-config.json"),
    ]
    command = [*full[:prefix_end], "/bin/sleep", "30"]
    child_pid = child_start = None
    control = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, env=dict(isolation._SANDBOX_ENV),
                               close_fds=True, start_new_session=True)
    try:
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            assert control.poll() is None, "control exited before the owned child was identified"
            children_path = Path(f"/proc/{control.pid}/task/{control.pid}/children")
            pids = children_path.read_text(encoding="ascii").split()
            if pids:
                assert len(pids) == 1
                candidate = int(pids[0])
                token = process_start(candidate)
                try:
                    actual = Path(f"/proc/{candidate}/cmdline").read_bytes().split(b"\x00")
                except FileNotFoundError:
                    continue
                if actual == [b"/bin/sleep", b"30", b""] and token is not None:
                    child_pid, child_start = candidate, token
                    break
            time.sleep(0.01)
        assert child_pid is not None, "owned control namespace child never exec'd sleep"
        assert process_start(child_pid) == child_start
        os.kill(child_pid, signal.SIGKILL)
        stdout, stderr = control.communicate(timeout=10)
        assert process_start(child_pid) != child_start, "control did not reap its exact child"
        assert control.returncode in (-signal.SIGKILL, 128 + signal.SIGKILL, 1)
        if control.returncode == 1:
            assert stdout == b"" and stderr == b"unshare: sigprocmask unblock failed: Invalid argument\n"
        return {"exitCode": control.returncode, "stdoutHex": stdout.hex(), "stderrHex": stderr.hex(),
                "ownedChildPid": child_pid, "ownedChildStart": child_start}
    finally:
        if child_pid is not None and process_start(child_pid) == child_start:
            os.kill(child_pid, signal.SIGKILL)
        if control.poll() is None:
            control.kill()
        control.communicate(timeout=10)
        control.stdout.close()
        control.stderr.close()


def test_actual_frozen_cpu_limit_kills_worker_without_parent_timeout(tmp_path, monkeypatch):
    assert SandboxLimits().cpu_seconds == 60
    # Complete the separate owned OS control before installing the CPU observer.
    control = sigkill_control(tmp_path)
    sandbox = DecodeSandbox(work_root=tmp_path / "work")
    original_spawn = subprocess.Popen
    original_terminate = sandbox._terminate
    original_cleanup = sandbox._cleanup_owned_root
    original_read_outcome = sandbox._read_outcome
    children, parent_terminations, captured = [], [], []
    replies = []

    def observe_spawn(command, **kwargs):
        # Observe the ONE real launcher spawn; do not replace its command,
        # bootstrap, namespaces, resources, environment or descriptor policy.
        assert command[2] == str(isolation._package_dir() / "sandbox_launcher.py")
        assert "preexec_fn" not in kwargs
        child = original_spawn(command, **kwargs)
        children.append(child)
        return child

    def observe_terminate(child):
        parent_terminations.append(child.pid)
        return original_terminate(child)

    def observe_reply(root, exit_code, stdout, stderr):
        replies.append({"exitCode": exit_code, "stdoutHex": stdout.hex(), "stderrHex": stderr.hex()})
        return original_read_outcome(root, exit_code, stdout, stderr)

    def observe_cleanup(root):
        snapshot = json.loads((root / "out" / "cpu-probe.json").read_text(encoding="ascii"))
        child, = children
        captured.append((snapshot, child.poll(), child.stdout.closed, child.stderr.closed,
                         (root / "result.json").exists()))
        # Retain observations outside sandbox scratch before its exact removal.
        descriptor = os.open(tmp_path / "cpu-signal-observations.json", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="ascii") as handle:
            json.dump({"control": control, "cpuReplies": replies, "snapshot": snapshot,
                       "parentTerminations": parent_terminations, "exitCode": child.poll(),
                       "stdoutClosed": child.stdout.closed, "stderrClosed": child.stderr.closed,
                       "resultExists": (root / "result.json").exists()}, handle)
        original_cleanup(root)

    monkeypatch.setattr(isolation.subprocess, "Popen", observe_spawn)
    monkeypatch.setattr(sandbox, "_terminate", observe_terminate)
    monkeypatch.setattr(sandbox, "_cleanup_owned_root", observe_cleanup)
    monkeypatch.setattr(sandbox, "_read_outcome", observe_reply)
    started = time.monotonic()
    outcome = sandbox.probe(probe_case="cpu")
    elapsed = time.monotonic() - started
    assert len(children) == 1 and not parent_terminations
    assert not outcome.ok and outcome.counters_complete is False
    snapshot, exit_code, stdout_closed, stderr_closed, result_exists = captured[0]
    assert snapshot["cpuSoftSeconds"] == snapshot["cpuHardSeconds"] == 60
    # Last confirmed telemetry is a lower bound, never an invented killed total.
    assert snapshot["cpuNs"] >= 59 * 1000000000
    cpu_delta = (snapshot["cpuNs"] - snapshot["startedCpuNs"]) / 1000000000
    wall_delta = (snapshot["wallNs"] - snapshot["startedWallNs"]) / 1000000000
    # Process CPU aggregates all worker threads; it need not be <= wall time.
    # Kernel accounting/termination granularity can also put the last sampled
    # CPU value above 60s. This is measured telemetry, not an exact kill total.
    assert cpu_delta >= 58 and wall_delta > 0
    assert elapsed >= wall_delta and elapsed < 115
    reply, = replies
    # Exit 1 is only a masked-signal inference from the fresh exact SIGKILL
    # control, not a direct kernel signal receipt from the CPU worker.
    masked_sigkill = (exit_code == control["exitCode"] == 1
                      and reply["stderrHex"] == control["stderrHex"] != ""
                      and reply["stdoutHex"] == control["stdoutHex"] == "")
    assert exit_code in (-signal.SIGKILL, 128 + signal.SIGKILL) or masked_sigkill, {
        "control": control, "cpuReply": reply, "snapshot": snapshot,
    }
    assert outcome.exit_code == exit_code
    assert stdout_closed and stderr_closed and not result_exists
    assert sandbox.cleanup_complete and not sandbox.owned_scratch.exists()
    assert children[0].poll() is not None
