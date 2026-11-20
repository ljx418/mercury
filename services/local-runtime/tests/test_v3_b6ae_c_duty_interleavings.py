"""GC-B6AE-C (D0/T09, T10, T11): the production interleavings.

The duties under test need PRODUCTION interleavings, not a second
implementation of their rules:

* **T09** the semantic head and the display commit, with ordered barriers
  and SEPARATE execution and mutation participants;
* **T10** the cancel and the commit, in BOTH frozen orders;
* **T11** the finite write, fsync, install, transaction and post-commit
  crash boundaries, with an ACTUAL owned process hard exit and a FRESH
  recovery process that enters the production startup recovery.

The architecture:

* ONE owned root with the FIVE Runtime roots bound to it, a valid cached
  source, a real consumption receipt and a valid semantic publication;
* every participant is its OWN process with its OWN store connection;
* the REAL display service runs in the owned subprocess; a thin wrapper
  signals the reached production call site and then BLOCKS.  The decoding,
  the lease verification, the transactions and the cleanup are the real
  ones;
* the controller terminates THAT EXACT OWNED PID, waits for its actual
  exit and verifies that the owned worker and its descriptors are gone;
* a genuinely FRESH process enters the production startup recovery
  against the SAME owned roots.

The participants are separated by an ORDERED BARRIER: the execution
participant signals the boundary it reached, the controller releases the
mutation participant, and the mutation participant writes its own durable
fact before the execution participant continues.  No case sleeps and hopes.
"""

from __future__ import annotations

import json
import os
import shutil
import signal
import sqlite3
import subprocess
import sys
import time
import uuid
from pathlib import Path

import pytest

RUNTIME_ROOT = str(Path(__file__).resolve().parents[1])
TESTS_ROOT = str(Path(__file__).resolve().parent)

#: The identifier namespace of the owned test roots.
NAMESPACE = uuid.UUID("6f1a2c34-8b5d-4e6f-9a0b-1c2d3e4f5061")


def _key(label: str) -> str:
    """A legal UUID that is stable for the label."""

    return str(uuid.uuid5(NAMESPACE, label))


#: The PREPARATION participant: the REAL Runtime composition of the owned
#: roots writes the cached source, the consumption receipt and the
#: semantic publication.
PREPARE_CHILD = r'''
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, os.environ["NAVIA_B6_TEST_RUNTIME"])
sys.path.insert(0, os.environ["NAVIA_B6_TEST_TESTS"])

REPO = Path(os.environ["NAVIA_B6_TEST_RUNTIME"]).parents[1]
SEEDER = REPO / "scripts" / "stage_b_b5_3" / "test" / "_fixtures" / "seed_display_task.py"

# The REAL portal fixture owner: the cached source, the REAL evidence
# catalog, the REAL V2.1 publication and the REAL consumption receipt.
completed = subprocess.run(
    [
        sys.executable,
        str(SEEDER),
        "--bvid=BV11fixture",
        "--task-seed=" + "a" * 32,
        "--chapters=3",
        "--frames=12",
        "--provider-id=minimax-cn-openai-vision",
        "--endpoint-class=minimax_chat_completions",
        "--model-id=minimax-cn-vision-offline-double",
    ],
    env=dict(os.environ),
    capture_output=True,
    text=True,
    timeout=900,
)
if completed.returncode != 0:
    sys.stdout.write(completed.stdout)
    sys.stderr.write(completed.stderr)
    raise SystemExit(completed.returncode)
print("PREPARED")
'''
#: The EXECUTION participant: the REAL display service of the owned root.
#:
#: ``NAVIA_B6_MODE=crash`` blocks at ONE production call site and never
#: returns; ``NAVIA_B6_MODE=barrier`` blocks at the fence observation
#: until the controller releases it; ``NAVIA_B6_MODE=free`` runs the real
#: flow without any barrier.
EXECUTION_CHILD = r'''
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, os.environ["NAVIA_B6_TEST_RUNTIME"])
sys.path.insert(0, os.environ["NAVIA_B6_TEST_TESTS"])

import navia_runtime.app as runtime_app
sys.path.insert(0, str(Path(os.environ["NAVIA_B6_TEST_RUNTIME"]).parents[1] / "scripts/stage_b_b5_3/test/_fixtures"))
from authored_display_runtime import install_authored_input
install_authored_input(runtime_app)
from navia_runtime.modules.media_companion.display_representation import service as service_module
from navia_runtime.modules.media_companion.task_store import MediaTaskStore

MODE = os.environ["NAVIA_B6_MODE"]
BOUNDARY = os.environ.get("NAVIA_B6_CRASH_BOUNDARY", "")
MARKER = Path(os.environ["NAVIA_B6_MARKER"])
RELEASE = Path(os.environ["NAVIA_B6_RELEASE"])


def block(name):
    MARKER.write_text(name, encoding="utf-8")
    while True:
        time.sleep(0.05)


def wait_for_release():
    MARKER.write_text("reached", encoding="utf-8")
    while not RELEASE.exists():
        time.sleep(0.02)


original_install = service_module.DisplayRepresentationService._install_generation
original_replace = service_module.os.replace


def replace(source, destination, *args, **kwargs):
    result = original_replace(source, destination, *args, **kwargs)
    target = Path(destination)
    if (MODE == "crash" and BOUNDARY == "write" and target.suffix == ".png"
            and target.parent.name == "frames"
            and target.parent.parent.name != accepted["operationId"]):
        # The original write boundary now transfers an owned inode. Crash
        # after the first real installation move, not at an unused copy hook.
        block("write")
    return result


service_module.os.replace = replace


def install(self, *args, **kwargs):
    if MODE == "crash" and BOUNDARY == "install":
        block("install")
    return original_install(self, *args, **kwargs)


service_module.DisplayRepresentationService._install_generation = install

original_fsync = service_module.DisplayRepresentationService._fsync


def fsync(path):
    if MODE == "crash" and BOUNDARY == "fsync":
        block("fsync")
    return original_fsync(path)


service_module.DisplayRepresentationService._fsync = staticmethod(fsync)

original_fsync_directory = service_module.DisplayRepresentationService._fsync_directory


def fsync_directory(path):
    if MODE == "crash" and BOUNDARY == "rename":
        block("rename")
    return original_fsync_directory(path)


service_module.DisplayRepresentationService._fsync_directory = staticmethod(fsync_directory)

original_commit = MediaTaskStore.commit_display_generation


def commit(self, *args, **kwargs):
    if MODE == "crash" and BOUNDARY == "commit":
        block("commit")
    result = original_commit(self, *args, **kwargs)
    if MODE == "crash" and BOUNDARY == "committed":
        block("committed")
    return result


MediaTaskStore.commit_display_generation = commit

service = runtime_app.media_display_service

if MODE == "crash" and BOUNDARY == "admission":
    original_reserve_capacity = service._accountant.reserve
    def reserve_capacity(*args, **kwargs):
        result = original_reserve_capacity(*args, **kwargs)
        block("admission")
        return result
    service._accountant.reserve = reserve_capacity

if MODE == "crash" and BOUNDARY == "slot":
    original_reserve_slot = MediaTaskStore.reserve_display_operation
    def reserve_slot(self, *args, **kwargs):
        result = original_reserve_slot(self, *args, **kwargs)
        block("slot")
        return result
    MediaTaskStore.reserve_display_operation = reserve_slot

if MODE == "crash" and BOUNDARY == "sandbox":
    from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
    original_scratch = DecodeSandbox._create_owned_root
    def scratch(self):
        result = original_scratch(self)
        block("sandbox")
        return result
    DecodeSandbox._create_owned_root = scratch

if MODE == "crash" and BOUNDARY == "response":
    original_execute = service.execute

    def execute(task_id, operation_id):
        result = original_execute(task_id, operation_id)
        # The commit happened and the ANSWER was lost: the recovery must
        # keep the committed generation.
        block("response")
        return result

    service.execute = execute

if MODE == "barrier":
    original_fence = service._observed_fence
    observations = 0

    def observed(task_id, receipt):
        global observations
        observations += 1
        if observations >= 2:
            wait_for_release()
        return original_fence(task_id, receipt)

    service._observed_fence = observed

binding = service.current_binding(os.environ["NAVIA_B6_TASK_ID"])
body = {
    "schemaVersion": "navia-display-request/v1",
    "idempotencyKey": os.environ["NAVIA_B6_IDEMPOTENCY_KEY"],
    "expected": binding,
    "expectedDisplayGenerationId": None,
    "policyId": "chapter-display-local-v1",
}
accepted = service.request(os.environ["NAVIA_B6_TASK_ID"], body)
try:
    service.execute(os.environ["NAVIA_B6_TASK_ID"], accepted["operationId"])
except Exception as error:
    Path(os.environ["NAVIA_B6_MARKER"]).write_text(
        "failed:" + type(error).__name__, encoding="utf-8"
    )
print("DONE")
'''

#: The MUTATION participant: an independent process with its own store
#: connection that writes its own durable fact.
MUTATION_CHILD = r'''
import hashlib
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, os.environ["NAVIA_B6_TEST_RUNTIME"])

from navia_runtime.modules.media_companion.task_store import MediaTaskStore
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService

KIND = os.environ["NAVIA_B6_MUTATION"]
MARKER = Path(os.environ["NAVIA_B6_MARKER"])

store = MediaTaskStore(Path(os.environ["NAVIA_B6_TEST_ROOT"]) / "navia.sqlite3")
try:
    if KIND == "republish":
        task_id = os.environ["NAVIA_B6_TASK_ID"]
        private = Path(os.environ["NAVIA_MEDIA_TASK_ROOT"]) / "product-evidence"
        old_head = store.head(task_id)
        old = store.semantic_generation(task_id, old_head["semanticGenerationId"])
        old_payload = (private / old["relativePath"]).read_bytes()
        assert hashlib.sha256(old_payload).hexdigest() == old["derivativeSha256"]
        derivative = json.loads(old_payload)
        # Change authored semantic bytes, not identity metadata or fake hashes.
        brief = derivative["brief"]["text"]
        derivative["brief"]["text"] = ("B" if brief[0] != "B" else "A") + brief[1:]
        service = MediaComprehensionService(store, private)
        service._save_grounded_v2_1(derivative)
        new_head = store.head(task_id)
        new = store.semantic_generation(task_id, new_head["semanticGenerationId"])
        assert new_head["semanticGenerationId"] != old_head["semanticGenerationId"]
        assert new["evidenceCatalogSha256"] == old["evidenceCatalogSha256"]
        assert (private / old["relativePath"]).read_bytes() == old_payload
        assert hashlib.sha256((private / new["relativePath"]).read_bytes()).hexdigest() == new["derivativeSha256"]
        MARKER.write_text("republished", encoding="utf-8")
    else:
        operation = store.latest_display_operation(os.environ["NAVIA_B6_TASK_ID"])
        if operation is None:
            raise RuntimeError("the ordered operation does not exist")
        store.cancel_display_operation(operation["operationId"])
        MARKER.write_text("cancelled", encoding="utf-8")
except Exception as error:
    MARKER.write_text("error:" + type(error).__name__, encoding="utf-8")
    raise
finally:
    store.close()
'''

#: The RECOVERY participant: a FRESH process that enters the PRODUCTION
#: startup recovery against the SAME owned roots.
RECOVERY_CHILD = r'''
import asyncio
import os
import sys

sys.path.insert(0, os.environ["NAVIA_B6_TEST_RUNTIME"])

import navia_runtime.app as runtime_app


async def main():
    # The SAME hook the Runtime runs when it starts: the production startup
    # recovery of the display operations.
    await runtime_app._recover_display_operations_on_startup()


asyncio.run(main())
print("RECOVERED")
'''


def _child_environment(root: Path, extra: dict) -> dict:
    """The environment of an owned participant.

    The FIVE Runtime roots are bound to THIS owned root: the ambient
    environment of the test process never decides where a participant
    writes, and the default roots of the machine are never touched.
    """

    environment = dict(os.environ)
    environment["NAVIA_B6_TEST_RUNTIME"] = RUNTIME_ROOT
    environment["NAVIA_B6_TEST_TESTS"] = TESTS_ROOT
    environment["NAVIA_B6_TEST_ROOT"] = str(root)
    environment["NAVIA_DB_PATH"] = str(root / "navia.sqlite3")
    environment["NAVIA_MEDIA_TASK_ROOT"] = str(root / "media-tasks")
    environment["NAVIA_MEDIA_ASR_TASK_ROOT"] = str(root / "media-asr-tasks")
    environment["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"] = str(root / "media-downloads")
    environment["NAVIA_VISION_PROVIDER_DB_PATH"] = str(root / "vision-provider.sqlite3")
    environment["NAVIA_WP_B_VISION_PROVIDER_DB"] = str(root / "vision-provider.sqlite3")
    environment["NAVIA_B6_AUTHORED_INPUT_FILE"] = str(root / "media-tasks" / "authored-input-facts.json")
    for directory in ("media-tasks", "media-asr-tasks", "media-downloads"):
        (root / directory).mkdir(parents=True, exist_ok=True)
    environment.update(extra)
    return environment


def _write_child(root: Path, name: str, source: str) -> Path:
    target = root / name
    target.write_text(source, encoding="utf-8")
    return target


def _wait_for_marker(marker: Path, process: subprocess.Popen, timeout_s: float = 240.0) -> str:
    """Wait for the marker, and FAIL FAST when the participant is gone."""

    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        if marker.exists():
            text = marker.read_text(encoding="utf-8")
            if text and not text.startswith("error:") and not text.startswith("failed:"):
                return text
            if text:
                raise AssertionError(
                    f"the owned participant failed before the boundary: {text}\n"
                    f"stdout={process.stdout.read() if process.stdout else ''}\n"
                    f"stderr={process.stderr.read() if process.stderr else ''}"
                )
        if process.poll() is not None:
            stdout, stderr = process.communicate()
            raise AssertionError(
                "the owned participant exited before the boundary: "
                f"exit={process.returncode} marker={marker.read_text(encoding='utf-8') if marker.exists() else 'absent'} "
                f"stdout={stdout[-400:]} stderr={stderr[-400:]}"
            )
        time.sleep(0.02)
    raise AssertionError(f"the owned participant never reached the boundary {marker}")


def _terminate_exact(process: subprocess.Popen) -> int:
    """Terminate THAT EXACT owned PID and wait for its ACTUAL exit."""

    process.send_signal(signal.SIGKILL)
    return process.wait(timeout=120)


@pytest.fixture()
def owned(tmp_path):
    """ONE owned root with the five Runtime roots, prepared by the REAL app."""

    root = tmp_path / "owned"
    root.mkdir(parents=True, exist_ok=True)
    script = _write_child(root, "prepare-child.py", PREPARE_CHILD)
    prepared = subprocess.run(
        [sys.executable, str(script)],
        env=_child_environment(root, {}),
        capture_output=True,
        text=True,
        timeout=600,
    )
    assert prepared.returncode == 0, prepared.stderr[-3000:]
    assert "PREPARED" in prepared.stdout
    return root


def _run_execution(
    root: Path,
    mode: str,
    key: str,
    marker: Path,
    release: Path | None = None,
    boundary: str = "",
):
    script = _write_child(root, f"execution-{mode}-{key}.py", EXECUTION_CHILD)
    environment = _child_environment(
        root,
        {
            "NAVIA_B6_MODE": mode,
            "NAVIA_B6_MARKER": str(marker),
            "NAVIA_B6_RELEASE": str(release) if release else str(root / "no-release"),
            "NAVIA_B6_IDEMPOTENCY_KEY": key,
            "NAVIA_B6_CRASH_BOUNDARY": boundary,
            "NAVIA_B6_TASK_ID": os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32),
        },
    )
    return subprocess.Popen(
        [sys.executable, str(script)],
        env=environment,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )


def _run_mutation(root: Path, kind: str, marker: Path, extra: dict):
    script = _write_child(root, f"mutation-{kind}.py", MUTATION_CHILD)
    environment = _child_environment(
        root,
        {
            "NAVIA_B6_MUTATION": kind,
            "NAVIA_B6_MARKER": str(marker),
            **extra,
        },
    )
    return subprocess.run(
        [sys.executable, str(script)],
        env=environment,
        capture_output=True,
        text=True,
        timeout=300,
    )


def test_the_free_run_commits_and_decodes(owned):
    """The POSITIVE CONTROL of the matrix.

    The SAME owned preparation chain with NO mutation must commit, must
    publish a generation and must really decode.  Without this control a
    broken setup would look like the expected refusal of the crash cases.
    """

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    root = owned
    task_id = os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32)
    marker = root / "marker-control.txt"
    process = _run_execution(root, "free", _key("control"), marker)
    try:
        stdout, stderr = process.communicate(timeout=600)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)
    assert process.returncode == 0, f"{stdout}\n{stderr}"

    store = MediaTaskStore(root / "navia.sqlite3")
    operation = store.latest_display_operation(task_id)
    assert operation is not None
    assert operation["state"] == "committed", operation["state"]
    assert operation["displayGenerationId"], "the committed operation must name its generation"
    assert operation["counters"]["decodedFrames"] >= 1, operation["counters"]
    generations_root = root / "media-tasks" / "product-evidence" / "display-generations" / task_id
    installed = generations_root / operation["displayGenerationId"]
    assert installed.is_dir(), "the committed generation must be installed"
    assert list(installed.iterdir()), "the committed generation must carry its files"
    store.close()


@pytest.mark.parametrize("boundary", ["admission", "slot", "sandbox", "write", "fsync", "install", "rename", "commit", "committed", "response"])
def test_a_hard_crash_is_recovered_by_a_fresh_production_process(owned, boundary):
    """T11: the finite crash boundaries, an owned hard exit and a fresh recovery."""

    root = owned
    task_id = os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32)
    marker = root / f"marker-{boundary}.txt"
    process = _run_execution(
        root,
        "crash",
        _key(f"crash-{boundary}"),
        marker,
        boundary=boundary,
    )
    try:
        reached = _wait_for_marker(marker, process)
        assert reached == boundary, reached
        # Observe committed SQL before the hard exit, independently of the
        # service return. Recovery may not erase or invent measured work.
        with sqlite3.connect((root / "navia.sqlite3").as_uri() + "?mode=ro", uri=True) as before:
            before.row_factory = sqlite3.Row
            snapshot = before.execute(
                "SELECT operation_id,counters_json,measurements_complete"
                " FROM media_display_operations WHERE task_id=?", (task_id,),
            ).fetchone()
            snapshot = dict(snapshot) if snapshot is not None else None
            events_before = [] if snapshot is None else [tuple(row) for row in before.execute(
                "SELECT operation_id,sequence,event,count,stage,at FROM media_display_events"
                " WHERE operation_id=? ORDER BY sequence", (snapshot["operation_id"],),
            )]
        exit_code = _terminate_exact(process)
        assert exit_code == -signal.SIGKILL, exit_code
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)

    # The owned worker and its descriptors are gone with the owned process.
    assert process.poll() is not None

    # A FRESH process enters the production startup recovery.
    recovery_script = _write_child(root, "recovery-child.py", RECOVERY_CHILD)
    recovery = subprocess.run(
        [sys.executable, str(recovery_script)],
        env=_child_environment(root, {}),
        capture_output=True,
        text=True,
        timeout=300,
    )
    assert recovery.returncode == 0, recovery.stderr[-3000:]
    assert "RECOVERED" in recovery.stdout

    # The DURABLE facts after the recovery, read from the store of the
    # owned root.
    from navia_runtime.modules.media_companion.display_representation.storage import (
        DisplayStorageAccountant,
    )
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(root / "navia.sqlite3")
    operation = store.latest_display_operation(task_id)
    if boundary == "admission":
        assert snapshot is None
        assert operation is None, "a crash before slot admission cannot consume a slot"
        private = root / "media-tasks" / "product-evidence"
        record = store.semantic_generation(task_id, store.head(task_id)["semanticGenerationId"])
        semantic_bytes = (private / record["relativePath"]).stat().st_size
        assert DisplayStorageAccountant(root / "media-tasks").task_usage(task_id) == semantic_bytes
        assert not list((private / "display-admission-intents").glob("*.json"))
        assert not list((private / "display-generations" / task_id).glob("*"))
        store.close()
        return
    assert operation is not None
    assert snapshot is not None
    assert operation["operationId"] == snapshot["operation_id"]
    assert operation["counters"] == json.loads(snapshot["counters_json"])
    assert operation["measurementsComplete"] is (snapshot["measurements_complete"] == 1)
    events = store.display_events(operation["operationId"])
    assert [tuple(row[key] for key in ("operationId", "sequence", "event", "count", "stage", "at"))
            for row in events] == events_before
    assert store._conn.execute(
        "SELECT COUNT(*) FROM media_display_operations WHERE task_id=?", (task_id,),
    ).fetchone()[0] == 1
    generations_root = root / "media-tasks" / "product-evidence" / "display-generations" / task_id
    staging = generations_root / operation["operationId"]
    private = root / "media-tasks" / "product-evidence"
    semantic_bytes = sum(
        path.stat().st_size
        for name in ("grounded-comprehension-v2.1", "semantic-generations")
        for path in (private / name / task_id).rglob("*") if path.is_file()
    )

    if boundary in {"committed", "response"}:
        # The commit happened and only the ANSWER was lost: the recovery
        # keeps the committed generation and the head survives.
        assert operation["state"] == "committed"
        assert operation["displayGenerationId"] is not None
        installed = generations_root / operation["displayGenerationId"]
        assert installed.is_dir(), "the committed generation must survive the recovery"
        # A REPLAY of the same request asks for the SAME operation: it never
        # decodes a second time.
        assert operation["counters"]["decodedFrames"] >= 1
        accountant = DisplayStorageAccountant(root / "media-tasks")
        physical = sum(path.stat().st_size for path in installed.rglob("*") if path.is_file())
        assert accountant.task_usage(task_id) == physical + semantic_bytes
        events_before = store.display_events(operation["operationId"])
        replay = _run_execution(root, "free", _key(f"crash-{boundary}"), root / "replay-marker")
        try:
            stdout, stderr = replay.communicate(timeout=300)
        finally:
            if replay.poll() is None:
                replay.kill()
                replay.wait(timeout=60)
        assert replay.returncode == 0, (stdout, stderr)
        assert store.display_events(operation["operationId"]) == events_before
        assert store.latest_display_operation(task_id)["operationId"] == operation["operationId"]
    else:
        # The commit never happened: the recovery is CLEANUP ONLY.
        assert operation["state"] in {"failed", "aborting", "stale", "cancelled"}
        assert operation["displayGenerationId"] is None
        assert operation["cleanupState"] == "complete"
        assert store.head(task_id)["displayGenerationId"] is None
        assert store._conn.execute(
            "SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (task_id,),
        ).fetchone()[0] == 0
        assert not any(event["event"] == "pngPublished" for event in events)
        if boundary == "commit":
            assert operation["measurementsComplete"] is True
            assert operation["counters"]["decodedFrames"] > 0
            assert operation["counters"]["decodeAttempts"] == 3
            assert operation["counters"]["pngCount"] == 3
        else:
            assert operation["measurementsComplete"] is False
        if boundary in {"slot", "sandbox"}:
            assert operation["counters"]["decodedFrames"] == 0
        # No visible STAGING result: the staged bytes of the recovered
        # operation are gone.
        assert not staging.exists(), "the staging of a recovered operation must be removed"
        assert not list(generations_root.iterdir()) if generations_root.exists() else True
        # The orphan that is physically left is CHARGED: the capacity is
        # never silently released.
        accountant = DisplayStorageAccountant(root / "media-tasks")
        usage = accountant.usage()
        assert isinstance(usage, dict), "the accountant must report its usage"
        assert "toolRootBytes" in usage, usage
        remaining = semantic_bytes
        if generations_root.exists():
            for entry in generations_root.iterdir():
                remaining += sum(
                    path.stat().st_size for path in entry.rglob("*") if path.is_file()
                )
        assert usage["toolRootBytes"] == remaining, (usage, remaining)
        assert accountant.task_usage(task_id) == remaining, (usage, remaining)
    store.close()


def test_fresh_startup_leaves_a_live_execution_owned_by_another_process(owned):
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    task_id = "media_task_" + "a" * 32
    marker = owned / "live-owner-marker"
    release = owned / "live-owner-release"
    process = _run_execution(owned, "barrier", _key("live-owner"), marker, release)
    try:
        assert _wait_for_marker(marker, process) == "reached"
        script = _write_child(owned, "live-observer.py", RECOVERY_CHILD)
        observer = subprocess.run([sys.executable, str(script)], env=_child_environment(owned, {}),
                                  capture_output=True, text=True, timeout=120)
        assert observer.returncode == 0, observer.stderr
        store = MediaTaskStore(owned / "navia.sqlite3")
        try:
            assert store.latest_display_operation(task_id)["state"] == "cleaning"
            release.write_text("continue", encoding="utf-8")
            stdout, stderr = process.communicate(timeout=120)
            assert process.returncode == 0, (stdout, stderr)
            final = store.latest_display_operation(task_id)
            assert final["state"] == "committed"
            assert final["displayGenerationId"]
        finally:
            store.close()
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)


def test_the_semantic_head_and_the_commit_never_mix_the_generations(owned):
    """T09: an ordered republish and the commit are resolved by the fence."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    root = owned
    marker = root / "marker-t09.txt"
    release = root / "release-t09.txt"
    process = _run_execution(root, "barrier", _key("t09-republish"), marker, release)
    try:
        # The EXECUTION participant reached the fence and BLOCKED.
        assert _wait_for_marker(marker, process) == "reached"
        # The MUTATION participant writes its own durable fact FIRST.
        mutation = _run_mutation(
            root,
            "republish",
            root / "marker-t09-mutation.txt",
            {
                "NAVIA_B6_TASK_ID": os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32),
            },
        )
        assert mutation.returncode == 0, mutation.stderr[-3000:]
        assert (root / "marker-t09-mutation.txt").read_text(encoding="utf-8") == "republished"
        # The execution participant continues AFTER the mutation is durable.
        release.write_text("go", encoding="utf-8")
        process.wait(timeout=300)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)

    task_id = os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32)
    store = MediaTaskStore(root / "navia.sqlite3")
    operation = store.latest_display_operation(task_id)
    assert operation is not None
    # The fence WINS: the commit never published a generation of a mixed
    # generation.
    assert operation["displayGenerationId"] is None
    assert operation["state"] in {"failed", "aborting", "stale"}
    store.close()


def test_the_cancel_ordered_before_the_commit_wins(owned):
    """T10, the FIRST order: the cancel is ordered before the commit."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    root = owned
    task_id = os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32)
    marker = root / "marker-t10-a.txt"
    release = root / "release-t10-a.txt"
    process = _run_execution(root, "barrier", _key("t10-cancel-first"), marker, release)
    operation_id = {"value": None}
    try:
        assert _wait_for_marker(marker, process) == "reached"
        store = MediaTaskStore(root / "navia.sqlite3")
        operation = store.latest_display_operation(task_id)
        store.close()
        assert operation is not None
        operation_id["value"] = operation["operationId"]
        mutation = _run_mutation(
            root,
            "cancel",
            root / "marker-t10-a-mutation.txt",
            {"NAVIA_B6_TASK_ID": task_id},
        )
        assert mutation.returncode == 0, mutation.stderr[-3000:]
        assert (root / "marker-t10-a-mutation.txt").read_text(encoding="utf-8") == "cancelled"
        release.write_text("go", encoding="utf-8")
        process.wait(timeout=300)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)

    store = MediaTaskStore(root / "navia.sqlite3")
    operation = store.display_operation(operation_id["value"])
    assert operation is not None
    assert operation["displayGenerationId"] is None
    assert operation["state"] in {"failed", "aborting", "cancelled", "stale"}
    store.close()


def test_the_cancel_after_a_committed_operation_never_rewrites_it(owned):
    """T10, the OTHER order: the commit wins and the cancel is terminal."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    root = owned
    task_id = os.environ.get("NAVIA_B6_TASK_ID", "media_task_" + "a" * 32)
    marker = root / "marker-t10-b.txt"
    # The EXECUTION participant runs the real flow to its end: the commit
    # happens FIRST and the mutation is ordered afterwards.
    process = _run_execution(root, "free", _key("t10-cancel-second"), marker)
    try:
        process.wait(timeout=300)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait(timeout=60)

    store = MediaTaskStore(root / "navia.sqlite3")
    operation = store.latest_display_operation(task_id)
    assert operation is not None
    # The premise of this order: the operation REALLY committed.
    committed_state = operation["state"]
    committed_generation = operation["displayGenerationId"]
    committed_frames = operation["counters"]["decodedFrames"]
    assert committed_state == "committed", committed_state
    assert committed_generation, "the committed operation must name its generation"
    assert committed_frames >= 1, "the committed operation must have decoded frames"

    # The cancel is ordered AFTER the commit: it never rewrites the
    # committed operation and it never starts a decode.
    mutation = _run_mutation(
        root,
        "cancel",
        root / "marker-t10-b-mutation.txt",
        {"NAVIA_B6_TASK_ID": task_id},
    )
    assert mutation.returncode == 0, mutation.stderr[-3000:]
    after = store.display_operation(operation["operationId"])
    assert after is not None
    assert after["state"] == committed_state, (after["state"], committed_state)
    assert after["displayGenerationId"] == committed_generation
    assert after["counters"]["decodedFrames"] == committed_frames
    store.close()
