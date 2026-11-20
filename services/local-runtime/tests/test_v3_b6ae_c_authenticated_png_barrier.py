"""Original T13: real authenticated buffered PNG read vs generation deletion.

The service lease ends before socket delivery by design. Events surround the
actual read/final lease check, not a fake stream or an extended response lease.
"""

from __future__ import annotations

import hashlib
import threading

import pytest

from test_v3_b6ae_c_terminal_display_delete import display_body, ready_display  # noqa: F401


@pytest.mark.parametrize("order", ["revoke-before-read-return", "read-before-revoke"])
def test_authenticated_png_response_and_generation_delete_are_ordered(ready_display, monkeypatch, order):
    owned = ready_display
    service, store, task_id = owned.service, owned.store, owned.task_id
    operation = service.request(task_id, display_body(owned))
    operation = service.execute(task_id, operation["operationId"])
    assert operation["state"] == "committed"
    generation = operation["displayGenerationId"]
    manifest = service.display_generation(task_id, generation)
    frame = manifest["frames"][0]
    directory = owned.private_root / "display-generations" / task_id / generation
    original_png = (directory / "frames" / (frame["frameId"] + ".png")).read_bytes()
    url = f"/v2/media/tasks/{task_id}/display-generations/{generation}/frames/{frame['frameId']}"
    semantic = store.semantic_generation(task_id, store.head(task_id)["semanticGenerationId"])
    derivative = owned.private_root / semantic["relativePath"]
    original_derivative = derivative.read_bytes()
    unrelated = owned.root / "unrelated" / "keep.bin"
    unrelated.parent.mkdir()
    unrelated.write_bytes(b"owned unrelated bytes")
    charged = owned.accountant.task_usage(task_id)
    assert owned.client.get(url).status_code == 401

    if order == "read-before-revoke":
        response = owned.client.get(url, headers=owned.headers)
        assert response.status_code == 200
        assert response.content == original_png
        assert hashlib.sha256(response.content).hexdigest() == frame["pngSha256"]
        assert response.headers["cache-control"] == "private, no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["etag"] == '"' + frame["pngSha256"] + '"'
        assert store.active_read_leases(task_id) == []
        # The already buffered response needs no live reader lease during send.
        assert service.delete_display_generation(task_id, generation)["deleted"] is True
        assert response.content == original_png
    else:
        read_held, release_read = threading.Event(), threading.Event()
        revoke_waiting, reader_closed, delete_done = (
            threading.Event(), threading.Event(), threading.Event(),
        )
        observed, failures = {}, []
        real_read = service._read_frame_bytes
        real_close = store.close_read_lease
        real_wait = store.await_readers_closed

        def held_read(read_task, read_generation, frame_id):
            payload = real_read(read_task, read_generation, frame_id)
            assert payload == original_png
            leases = store.active_read_leases(task_id)
            assert len(leases) == 1
            observed["lease_id"] = leases[0]["lease_id"]
            assert leases[0]["generation_id"] == generation
            read_held.set()
            assert release_read.wait(15), "test did not release the actual PNG read"
            return payload

        def close(lease_id):
            real_close(lease_id)
            if lease_id == observed.get("lease_id"):
                reader_closed.set()

        def wait(read_task, **kwargs):
            assert kwargs["generation_id"] == generation
            assert store.generation_readers_revoked(task_id, generation)
            assert not reader_closed.is_set()
            revoke_waiting.set()
            return real_wait(read_task, **kwargs)

        monkeypatch.setattr(service, "_read_frame_bytes", held_read)
        monkeypatch.setattr(store, "close_read_lease", close)
        monkeypatch.setattr(store, "await_readers_closed", wait)

        def read_request():
            try:
                observed["response"] = owned.client.get(url, headers=owned.headers)
            except BaseException as error:
                failures.append(error)

        def delete():
            try:
                observed["delete"] = service.delete_display_generation(task_id, generation)
                observed["closed_at_ack"] = reader_closed.is_set()
            except BaseException as error:
                failures.append(error)
            finally:
                delete_done.set()

        reader = threading.Thread(target=read_request, name="t13-authenticated-png")
        deleter = threading.Thread(target=delete, name="t13-owned-generation-delete")
        try:
            reader.start()
            assert read_held.wait(20), failures
            deleter.start()
            assert revoke_waiting.wait(15), failures
            assert not reader_closed.is_set() and not delete_done.is_set()
            assert directory.is_dir()
            assert owned.accountant.task_usage(task_id) == charged
            release_read.set()
            reader.join(20)
            deleter.join(20)
            assert not reader.is_alive() and not deleter.is_alive()
            assert failures == []
            response = observed["response"]
            assert response.status_code == 410, response.text
            assert response.json()["error"]["code"] == "DISPLAY_REVOKED"
            assert response.headers["content-type"].startswith("application/json")
            assert not response.content.startswith(b"\x89PNG")
            assert observed["delete"]["deleted"] is True
            assert observed["closed_at_ack"] is True
            assert store.read_lease_state(observed["lease_id"])["state"] == "closed"
        finally:
            release_read.set()
            reader.join(20)
            if deleter.ident is not None:
                deleter.join(20)
            assert not reader.is_alive() and not deleter.is_alive()

    assert not directory.exists()
    assert owned.accountant.task_usage(task_id) < charged
    assert derivative.read_bytes() == original_derivative
    assert unrelated.read_bytes() == b"owned unrelated bytes"
    assert store.active_read_leases(task_id) == []
    after = owned.client.get(url, headers=owned.headers)
    assert after.status_code == 410 and after.json()["error"]["code"] == "DISPLAY_REVOKED"
