from __future__ import annotations

import importlib.util
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from secrets import token_hex
from types import SimpleNamespace

import httpx
import pytest

from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider


_PATH = Path(__file__).resolve().parents[1] / "scripts" / "v3_grounded_synthesis_neutral_child.py"
_SPEC = importlib.util.spec_from_file_location("v3_grounded_synthesis_neutral_child", _PATH)
assert _SPEC and _SPEC.loader
probe = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(probe)


def adapter():
    return MiniMaxGroundedSynthesisProvider({
        "id": "synthetic", "model": "synthetic-model", "baseUrl": "https://synthetic.invalid/v1",
        "apiKey": "synthetic-no-credential",
    })


def reply(content='{"probe":"ok"}', *, finish="stop", message_extra=None, **extra):
    return json.dumps({"choices": [{"finish_reason": finish,
        "message": {"content": content, **(message_extra or {})}}], **extra}).encode()


class ObservedStream(httpx.ByteStream):
    closed = False

    def close(self):
        self.closed = True
        super().close()


def run(status, body, *, response_headers=None):
    model = adapter()
    requests = []
    stream = ObservedStream(body)

    def handle(request):
        requests.append(request)
        if status is None:
            raise httpx.ReadTimeout("not retained", request=request)
        return httpx.Response(status, stream=stream, headers=response_headers)

    client = httpx.Client(transport=httpx.MockTransport(handle), follow_redirects=True)
    result = probe.probe_synthesis_adapter(model, recipient_snapshot(model)["providerConfigSha256"],
        client_factory=lambda: client)
    assert client.is_closed
    assert status is None or stream.closed
    assert len(requests) == 1
    request = requests[0]
    assert request.method == "POST" and str(request.url) == "https://synthetic.invalid/v1/chat/completions"
    assert json.loads(json.loads(request.content)["messages"][-1]["content"]) == {"connectionDiagnostic": True}
    assert request.headers["accept-encoding"] == "identity"
    assert set(result) == {"requestCount", "upstreamHttpStatus", "recipientMatched",
                           "neutralResponseValid", "failureClass"}
    assert result["requestCount"] == 1 and result["upstreamHttpStatus"] == status and result["recipientMatched"]
    return result


@pytest.mark.parametrize("body", [reply(), reply(base_resp={"status_code": 0})])
def test_one_real_synthesis_adapter_send_via_local_transport_accepts_the_neutral_reply(body):
    facts = run(200, body)
    assert facts["neutralResponseValid"] is True and facts["failureClass"] == "none"


@pytest.mark.parametrize(("status", "body", "headers", "reason"), [
    (302, b"", {"location": "https://elsewhere.invalid"}, "upstream_http_refusal"),
    (429, b"private response", None, "upstream_http_refusal"),
    (503, b"private response", None, "upstream_http_refusal"),
    (None, b"", None, "timeout"),
    (200, reply(base_resp={"status_code": 1004}), None, "business_refused"),
    (200, reply(base_resp={"status_code": False}), None, "business_refused"),
    (200, reply(error={"message": "private response"}), None, "business_refused"),
    (200, reply('prefix {"probe":"ok"}'), None, "response_invalid"),
    (200, reply('{"probe":"ok","probe":"ok"}'), None, "response_invalid"),
    (200, reply(finish="length"), None, "response_invalid"),
    (200, reply(finish="content_filter"), None, "response_invalid"),
    (200, reply(finish=None), None, "response_invalid"),
    (200, reply(message_extra={"refusal": "refused"}), None, "response_invalid"),
    (200, b"[" * 5000 + b"0" + b"]" * 5000, None, "response_invalid"),
    (200, b"x" * (probe.MAX_RESPONSE_BYTES + 1), None, "response_too_large"),
    (200, reply(), {"content-encoding": "gzip"}, "response_encoding_refused"),
])
def test_refusals_are_content_free_and_do_not_follow_redirects_or_retry(status, body, headers, reason):
    facts = run(status, body, response_headers=headers)
    assert facts["failureClass"] == reason and facts["neutralResponseValid"] is False


def test_mismatched_recipient_never_even_constructs_the_http_client():
    def forbidden():
        raise AssertionError("must not construct client")

    facts = probe.probe_synthesis_adapter(adapter(), "0" * 64, client_factory=forbidden)
    assert facts == {"requestCount": 0, "upstreamHttpStatus": None, "recipientMatched": False,
                     "neutralResponseValid": False, "failureClass": "recipient_mismatch"}


def test_withdrawn_admission_at_wire_boundary_is_zero_transport_entries():
    model = adapter()

    def forbidden(_request):
        raise AssertionError("withdrawn diagnostic must not reach transport")

    def withdrawn():
        raise ValueError("approval withdrawn")

    facts = probe.probe_synthesis_adapter(model, recipient_snapshot(model)["providerConfigSha256"],
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(forbidden)), before_send=withdrawn)
    assert facts == {"requestCount": 0, "upstreamHttpStatus": None, "recipientMatched": True,
                     "neutralResponseValid": False, "failureClass": "send_boundary_refused"}


def test_actual_child_entry_refuses_without_live_admission():
    root = _PATH.parents[3]
    run = subprocess.run(
        [sys.executable, "-I", "-B", "-c",
         "import runpy,sys;sys.path.insert(0,sys.argv[1]);sys.argv=sys.argv[2:];runpy.run_path(sys.argv[0],run_name='__main__')",
         str(_PATH.parents[1]), str(_PATH), "unrelated", "0" * 64, "/tmp/nonexistent", "/tmp/nonexistent"],
        cwd=root, env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}, input=b"0" * 64 + b"\n",
        capture_output=True, timeout=10, check=False,
    )
    assert run.returncode == 1 and run.stdout == run.stderr == b""


@pytest.mark.parametrize("late_change", [None, "custodian_lost", "authority_withdrawn"])
def test_claim_and_isolated_runtime_paths_precede_credential_resolution(tmp_path, monkeypatch, late_change):
    class FrozenTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 12, 6, 17, 51, tzinfo=timezone.utc)

    root = tmp_path.resolve()
    store = root / ".local/state/navia-hpreview-neutral-attempts"
    store.mkdir(mode=0o700, parents=True)
    owned = Path("/tmp") / f"nnd-{token_hex(3)}"
    owned.mkdir(mode=0o700)
    monkeypatch.setattr(probe, "datetime", FrozenTime)
    monkeypatch.setattr(probe.os, "getsid", lambda _pid: os.getpid())
    monkeypatch.setattr(probe.pwd, "getpwuid", lambda _uid: SimpleNamespace(pw_dir=str(root)))
    monkeypatch.setattr(probe, "_custodian_matches", lambda pid, token, parent: pid == 123 and token == "42")
    try:
        diagnostic = "hpreview-synthesis-neutral-20261206T175000Z"
        relative = f"docs/active/project/design/gc-stage-c-visual-workspace/242-{diagnostic}-plan.json"
        plan_file = root / relative
        plan_file.parent.mkdir(parents=True)
        plan = {"schemaVersion": "navia-hpreview-synthesis-neutral-plan/v1", "diagnosticId": diagnostic,
            "authorizationId": f"authorization-{diagnostic}", "recipientConfigSha256": probe._RECIPIENT,
            "sharedStartNumber": 8, "requestBudget": 1, "retries": 0,
            "notBeforeUtc": "2026-12-06T17:50:00.000Z", "expiresAtUtc": "2026-12-06T17:55:00.000Z",
            "claimStoreIdentity": probe._owned_directory(store)}
        wire = json.dumps(plan).encode()
        plan_file.write_bytes(wire)
        plan_sha = sha256(wire).hexdigest()
        review_relative = relative.removesuffix("-plan.json") + "-review.json"
        review = json.dumps({"schemaVersion": "navia-hpreview-synthesis-neutral-plan-review/v1",
            "result": "READY_FOR_COORDINATOR_ACTIVATION", "independent": True, "diagnosticId": diagnostic,
            "singleSendAndCustodyReviewed": True, "planSha256": plan_sha}).encode()
        (root / review_relative).write_bytes(review)
        review_sha = sha256(review).hexdigest()
        binding = {"diagnosticId": diagnostic, "authorizationId": plan["authorizationId"],
            "planPath": relative, "planSha256": plan_sha, "reviewPath": review_relative, "reviewSha256": review_sha}
        control = {"coordinate": {"state": probe._GATE, "stage": "Stage C"},
            "nextClaudeCodeGate": {"status": probe._GATE, "kind": probe._GATE, "owner": "Codex",
                "diagnosticBudget": probe._BUDGET, "standingRunStartsUsed": 7, "claimStoreIdentity": plan["claimStoreIdentity"]},
            "currentAuthorization": {"runId": "gc-b6b-20261206T165407Z", "consumed": True},
            "standingDiagnosticRetryAuthorization": {"status": "active_until_v3_completion_or_user_cancellation",
                "perOperationRequestBudget": 1, "unboundedRetryAllowed": False},
            "activeDiagnosticAuthorization": {"status": "authorized_unconsumed", "consumed": False, "candidate": False,
                "sameLockedProviderRequired": True, **binding}}
        control_path = root / "docs/active/project/design/v3-execution-control.json"
        control_text = json.dumps(control)
        control_path.write_text(control_text)
        packet = root / probe._PACKET
        packet.mkdir(parents=True)
        packet_bytes = json.dumps({"status": probe._GATE, "coordinate": control["coordinate"],
            "diagnosticBinding": binding, "diagnosticBudget": probe._BUDGET,
            "diagnosticClaimStoreIdentity": plan["claimStoreIdentity"]}).encode()
        packet_sha = sha256(packet_bytes).hexdigest()
        (packet / "stage-control.json").write_bytes(packet_bytes)
        manifest = f"{packet_sha}  stage-control.json\n".encode()
        (packet / "PAYLOAD_MANIFEST.sha256").write_bytes(manifest)
        (owned / "owner.json").write_text(json.dumps({"diagnosticId": diagnostic, "planSha256": plan_sha,
            "reviewSha256": review_sha, "packetSha256": packet_sha, "packetManifestSha256": sha256(manifest).hexdigest(),
            "parentPid": os.getppid(), "providerMetadataSha256": sha256(b"").hexdigest(),
            "custodianPid": 123, "custodianToken": "42"}))
        (packet / "stage-control.json").write_bytes(packet_bytes + b" ")
        with pytest.raises(probe._Refused):
            probe._admit_child(root, relative, plan_sha, owned, store)
        (packet / "stage-control.json").write_bytes(packet_bytes)
        slot = sha256(b"route_a_standing_window_20261206-neutral-start-8").hexdigest()
        with pytest.raises(FileNotFoundError):
            probe._admit_child(root, relative, plan_sha, owned, store)
        assert not (store / f"{slot}.wire").exists()
        (store / f"{slot}.attempt").write_text(json.dumps({"schemaVersion": "navia-preview-attempt/v1",
            "runSha256": slot, "authorizationSha256": sha256(plan["authorizationId"].encode()).hexdigest(),
            "planSha256": plan_sha, "deleteByUtc": plan["expiresAtUtc"]}))
        (owned / "runtime").mkdir()
        (owned / "runtime/vision-providers.sqlite3").touch()
        for key, suffix in {
            "NAVIA_DB_PATH": "runtime/navia.sqlite3", "NAVIA_VISION_PROVIDER_DB_PATH": "runtime/vision-providers.sqlite3",
            "NAVIA_MEDIA_TASK_ROOT": "media-tasks", "NAVIA_MEDIA_ASR_TASK_ROOT": "asr-tasks",
            "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": "media-cache", "HOME": "home", "TMPDIR": "tmp",
            "XDG_CACHE_HOME": "cache", "XDG_CONFIG_HOME": "config", "XDG_DATA_HOME": "data",
        }.items():
            monkeypatch.setenv(key, str(owned / suffix))
        monkeypatch.setenv("NAVIA_DB_PATH", str(root / "foreign"))
        with pytest.raises(probe._Refused):
            probe._admit_child(root, relative, plan_sha, owned, store)
        assert not (store / f"{slot}.wire").exists()
        monkeypatch.setenv("NAVIA_DB_PATH", str(owned / "runtime/navia.sqlite3"))
        assert probe._admit_child(root, relative, plan_sha, owned, store) == (plan, 180.0)
        with pytest.raises(FileExistsError):
            probe._admit_child(root, relative, plan_sha, owned, store)
        (packet / "stage-control.json").write_bytes(packet_bytes + b" ")
        with pytest.raises(probe._Refused):
            probe._admit_child(root, relative, plan_sha, owned, store, before_wire=True)
        assert not (store / f"{slot}.send").exists()
        (packet / "stage-control.json").write_bytes(packet_bytes)
        with monkeypatch.context() as lost:
            lost.setattr(probe, "_custodian_matches", lambda *_args: False)
            with pytest.raises(probe._Refused):
                probe._admit_child(root, relative, plan_sha, owned, store, before_wire=True)
        assert not (store / f"{slot}.send").exists()
        if late_change:
            with monkeypatch.context() as lost:
                def at_fsync(*_args):
                    if not (store / f"{slot}.send").exists():
                        return True
                    if late_change == "authority_withdrawn":
                        control_path.write_text(control_text + " ")
                        return True
                    return False

                lost.setattr(probe, "_custodian_matches", at_fsync)
                with pytest.raises(probe._Refused):
                    probe._admit_child(root, relative, plan_sha, owned, store, before_wire=True)
            assert (store / f"{slot}.send").exists()
            control_path.write_text(control_text)
        else:
            assert probe._admit_child(root, relative, plan_sha, owned, store, before_wire=True) == (plan, 180.0)
        with pytest.raises(FileExistsError):
            probe._admit_child(root, relative, plan_sha, owned, store, before_wire=True)
    finally:
        shutil.rmtree(owned)
