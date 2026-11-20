"""Original T10: authenticated operation DELETE on a genuinely ready task.

Authored seeder, Runtime authentication, source proof and decoder are real.
Only ordered observation hooks are injected. Legacy outline POST is unchanged.
Authored after freeze release; no execution result is asserted by this file.
"""

from __future__ import annotations

import importlib.util
import json
import os
from pathlib import Path
import signal
import sys
import threading
import time
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient

from navia_runtime import app as runtime_app
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError, DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, process_start_token


@pytest.fixture
def ready_display(tmp_path, monkeypatch):
    """Use the existing complete seeder, not DisplayComposition's created task."""
    seeder_path = (Path(__file__).resolve().parents[3]
                   / "scripts/stage_b_b5_3/test/_fixtures/seed_display_task.py")
    spec = importlib.util.spec_from_file_location("terminal_display_authored_seed", seeder_path)
    seeder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(seeder)
    paths = {
        "NAVIA_DB_PATH": tmp_path / "runtime.sqlite3",
        "NAVIA_MEDIA_TASK_ROOT": tmp_path / "media-tasks",
        "NAVIA_MEDIA_ASR_TASK_ROOT": tmp_path / "asr-tasks",
        "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": tmp_path / "cache",
        "NAVIA_VISION_PROVIDER_DB_PATH": tmp_path / "unused-provider.sqlite3",
    }
    with monkeypatch.context() as seed_patch:
        for name, value in paths.items():
            seed_patch.setenv(name, str(value))
        seed_patch.setattr(sys, "argv", [str(seeder_path), "--bvid=BV11fixture",
            "--provider-id=minimax-cn-openai-vision",
            "--endpoint-class=minimax_chat_completions",
            "--model-id=minimax-cn-vision-offline-double"])
        assert seeder.main() == 0
    facts = json.loads((paths["NAVIA_MEDIA_TASK_ROOT"] / "authored-input-facts.json").read_bytes())
    task_id, source_identity = facts["taskId"], facts["sourceIdentity"]
    store = MediaTaskStore(paths["NAVIA_DB_PATH"])
    cache = MediaDownloadCache(paths["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"], store.db_path)
    private = paths["NAVIA_MEDIA_TASK_ROOT"] / "product-evidence"
    accountant = DisplayStorageAccountant(paths["NAVIA_MEDIA_TASK_ROOT"])
    generation = lambda _task: facts["dependencyGeneration"]
    authority = MediaInputAuthority(task_store=store, private_root=private,
                                    generation_resolver=generation)
    service = DisplayRepresentationService(
        store=store, accountant=accountant, private_root=private, cache=cache,
        input_authority=authority,
        comprehension=MediaComprehensionService(store, private, storage_accountant=accountant),
        dependency_generation_resolver=generation,
    )
    assert store.get(task_id)["state"] == "ready"
    assert service.current_binding(task_id) is not None
    extension = "d" * 32
    origin = "chrome-extension://" + extension
    monkeypatch.setenv("NAVIA_LOCAL_FILES_EXTENSION_ID", extension)
    monkeypatch.setattr(runtime_app, "media_display_service", service)
    monkeypatch.setattr(runtime_app, "media_outline_task_store", store)
    runtime_app.companion_session_broker.clear()
    client = TestClient(runtime_app.app)
    session = client.post("/v1/companion/sessions", headers={"Origin": origin})
    assert session.status_code == 201
    token = session.json()["data"]["token"]
    owned = SimpleNamespace(
        root=tmp_path, store=store, service=service, cache=cache,
        accountant=accountant, private_root=private, task_id=task_id,
        source_identity=source_identity, client=client,
        headers={"Origin": origin, "Authorization": "Bearer " + token},
    )
    try:
        yield owned
    finally:
        client.close()
        cache._conn.close()
        store.close()


def display_body(owned):
    return {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": str(uuid.uuid4()),
        "expected": owned.service.current_binding(owned.task_id),
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }


@pytest.mark.parametrize("phase", ["reserved", "running", "committed"])
def test_authenticated_display_delete_on_terminal_ready_task(ready_display, monkeypatch, phase):
    owned = ready_display
    service, store, task_id = owned.service, owned.store, owned.task_id
    original_task = store.get(task_id)
    semantic = store.semantic_generation(task_id, store.head(task_id)["semanticGenerationId"])
    derivative_path = owned.private_root / semantic["relativePath"]
    derivative_bytes = derivative_path.read_bytes()
    baseline = owned.accountant.usage()
    operation = service.request(task_id, display_body(owned))
    operation_id = operation["operationId"]
    url = f"/v2/media/tasks/{task_id}/display-operations/{operation_id}"

    # Old POST retains its terminal-task semantics, including an active display.
    old_post = owned.client.post(f"/v1/media/outline-tasks/{task_id}/cancel",
        headers=owned.headers, json={"expectedRevision": original_task["revision"]})
    assert old_post.status_code == 200
    assert old_post.json()["data"]["task"] == original_task
    assert store.display_operation(operation_id)["state"] == "reserved"
    assert owned.client.delete(url).status_code == 401
    foreign = owned.client.delete(
        f"/v2/media/tasks/media_task_{'f' * 32}/display-operations/{operation_id}",
        headers=owned.headers)
    assert foreign.status_code == 404
    assert store.display_operation(operation_id)["state"] == "reserved"

    result, failures = {}, []
    worker_ready, release_poll = threading.Event(), threading.Event()
    executor = None
    sandbox = None
    original_cancel = None

    def execute():
        try:
            result["operation"] = service.execute(task_id, operation_id)
        except DisplayOperationError as error:
            result["error"] = error
        except BaseException as error:
            failures.append(error)

    if phase == "running":
        # Reuse the existing /proc observation helpers, not a second worker owner.
        from test_v3_b6ae_c_lifecycle import (
            _owned_source_processes, _owned_process_state, _source_inode_fds,
        )
        entry = owned.cache.lookup_exact(owned.source_identity)
        metadata = (owned.cache.root / entry["filename"]).stat()
        inode = (metadata.st_dev, metadata.st_ino)
        sandbox = service._sandbox_factory()
        assert type(sandbox) is DecodeSandbox
        monkeypatch.setattr(service, "_sandbox_factory", lambda: sandbox)
        original_poll, original_cancel = sandbox._cancel_requested, sandbox.cancel
        armed = True

        def ordered_poll():
            nonlocal armed
            if armed and sandbox.running:
                deadline = time.monotonic() + 15
                while time.monotonic() < deadline:
                    process = sandbox._process
                    assert process is not None and process.poll() is None
                    for pid in _owned_source_processes(process.pid):
                        token = process_start_token(pid)
                        if token is None:
                            continue
                        try:
                            arguments = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
                        except OSError:
                            continue
                        if b"/dp/worker.py" not in arguments:
                            continue
                        os.kill(pid, signal.SIGSTOP)
                        while _owned_process_state(pid, token) not in {"T", "t"}:
                            assert time.monotonic() < deadline
                            threading.Event().wait(0.001)
                        assert _source_inode_fds(pid, inode)
                        result["worker"] = (pid, token)
                        armed = False
                        worker_ready.set()
                        assert release_poll.wait(15)
                        return original_poll()
                    threading.Event().wait(0.001)
                raise AssertionError("actual owned decoder did not reach its exec barrier")
            return original_poll()

        def observe_cancel():
            stopped = original_cancel()
            if worker_ready.is_set():
                result["closed_at_cancel"] = not sandbox.running
                release_poll.set()
            return stopped

        monkeypatch.setattr(sandbox, "_cancel_requested", ordered_poll)
        monkeypatch.setattr(sandbox, "cancel", observe_cancel)
        executor = threading.Thread(target=execute, name="t10-real-display-execute")

    try:
        if executor is not None:
            executor.start()
            assert worker_ready.wait(20), failures
            assert sandbox.running
            assert store.display_operation(operation_id)["state"] == "decoding"
            leases = owned.cache.active_leases(owned.source_identity)
            assert len(leases) == 1 and leases[0].operation_id == operation_id
            result["source_lease"] = leases[0]
        elif phase == "committed":
            execute()
            assert failures == []
            assert result["operation"]["state"] == "committed"

        before_delete = service.operation(task_id, operation_id)
        before_events = store.display_events(operation_id)
        response = owned.client.delete(url, headers=owned.headers)
        assert response.status_code == 200, response.text
        deleted = response.json()["data"]["operation"]
        if executor is not None:
            executor.join(20)
            assert not executor.is_alive()
        assert failures == []
        assert store.get(task_id) == original_task
        assert derivative_path.read_bytes() == derivative_bytes
        assert owned.cache.active_leases(owned.source_identity) == []
        assert store.latest_display_operation(task_id)["operationId"] == operation_id
        if phase == "committed":
            assert deleted == before_delete
            assert store.display_events(operation_id) == before_events
            assert store.head(task_id)["displayGenerationId"] == deleted["displayGenerationId"]
            assert service.display_generation(task_id, deleted["displayGenerationId"])
        else:
            assert deleted["state"] == "cancelled", deleted
            assert deleted["cleanupState"] == "complete"
            assert store.head(task_id)["displayGenerationId"] is None
            assert not any(e["event"] == "pngPublished" for e in store.display_events(operation_id))
            assert owned.accountant.usage()["toolRootReservedBytes"] == baseline["toolRootReservedBytes"]
            assert owned.accountant.usage()["toolRootBytes"] == baseline["toolRootBytes"]
            assert not (owned.private_root / "display-generations" / task_id / operation_id).exists()
            if phase == "running":
                assert result["closed_at_cancel"] and sandbox.cleanup_complete
                assert not sandbox.running and not sandbox.owned_scratch.exists()
                pid, token = result["worker"]
                assert _owned_process_state(pid, token) in {None, "Z"}
                assert _source_inode_fds(pid, inode) == []
                assert result["source_lease"].released is True
                assert isinstance(result.get("error"), DisplayOperationError)
        # Duplicate DELETE reads the durable terminal result, never retries work.
        replay = owned.client.delete(url, headers=owned.headers)
        assert replay.status_code == 200
        assert replay.json()["data"]["operation"] == deleted
        with pytest.raises(DisplayOperationError) as conflict:
            service.request(task_id, display_body(owned))
        assert conflict.value.status == 409
        assert conflict.value.code == "DISPLAY_OPERATION_CONFLICT"
        assert store.latest_display_operation(task_id)["operationId"] == operation_id
        legacy_replay = owned.client.post(f"/v1/media/outline-tasks/{task_id}/cancel",
            headers=owned.headers, json={"expectedRevision": original_task["revision"]})
        assert legacy_replay.status_code == 200
        assert legacy_replay.json()["data"]["task"] == original_task
        assert service.operation(task_id, operation_id) == deleted
    finally:
        release_poll.set()
        if original_cancel is not None:
            original_cancel()
        if executor is not None and executor.ident is not None:
            executor.join(20)
            assert not executor.is_alive(), "test execution owner did not close"
