from __future__ import annotations

import hashlib
import json

import httpx
import pytest
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.testclient import TestClient

import binding_acquisition_fixture as fixture
from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
from navia_runtime.modules.media_companion.vision.provider_settings import MINIMAX_CN_API_BASE


ENDPOINT = MINIMAX_CN_API_BASE + "/chat/completions"


@pytest.fixture
def install(monkeypatch):
    # The production fixture is process-scoped; each unit restores that seam.
    monkeypatch.setattr(httpx.Client, "post", httpx.Client.post)
    return fixture.install_provider_http_boundary


def no_wire(_request):
    raise AssertionError("the fixture must never reach an underlying transport")


def client():
    return httpx.Client(transport=httpx.MockTransport(no_wire), trust_env=False)


def test_actual_adapter_bytes_match_the_before_send_observer(install, monkeypatch):
    admitted = []
    sent = []
    received = []

    def responder(_url, payload):
        received.append(payload)
        return 200, {"choices": [{"message": {"content": '{"fixture":true}'}, "finish_reason": "stop"}]}

    install(responder=responder)
    doubled_post = httpx.Client.post

    def inspect(self, url, *args, **kwargs):
        raw = kwargs["content"]
        assert isinstance(raw, bytes)
        assert admitted == [hashlib.sha256(raw).hexdigest()]
        sent.append(raw)
        return doubled_post(self, url, *args, **kwargs)

    monkeypatch.setattr(httpx.Client, "post", inspect)
    provider = MiniMaxGroundedSynthesisProvider(
        {"baseUrl": MINIMAX_CN_API_BASE, "model": "fixture", "apiKey": fixture.SYNTHETIC_PROVIDER_KEY},
        client_factory=client,
    )
    provider.bind_attempt_observer(admitted.append)
    payload = {"text": "fixture \u6d4b\u8bd5", "nested": {"z": 1, "a": 2}}
    assert provider._complete_once(payload) == {"fixture": True}
    assert len(sent) == len(received) == 1
    assert json.loads(received[0]["messages"][-1]["content"]) == payload
    assert provider.provider_outbound_http_attempts == 1


def test_existing_json_vision_payload_is_not_rewritten(install):
    received = []

    def responder(_url, payload):
        received.append(payload)
        return 200, {"fixture": True}

    install(responder=responder)
    payload = {"messages": [{"role": "user", "content": [{"type": "text", "text": "fixture"}]}]}
    with client() as connection:
        assert connection.post(ENDPOINT, json=payload).json() == {"fixture": True}
    assert received == [payload]


@pytest.mark.parametrize("body", [
    b'{"x":1,"x":2}', b'{"x":NaN}', b'[]', b'bad JSON', b'"' + b'a' * (1024 * 1024) + b'"',
])
def test_invalid_or_oversized_body_never_reaches_a_responder_or_wire(install, body):
    received = []
    install(responder=lambda _url, payload: received.append(payload))
    with client() as connection, pytest.raises(AssertionError, match="invalid bounded request"):
        connection.post(ENDPOINT, content=body)
    assert received == []


def test_ambiguous_body_foreign_destination_and_unknown_response_fail_closed(install):
    install(responder=lambda _url, _payload: None)
    with client() as connection:
        with pytest.raises(AssertionError, match="unknown Provider request"):
            connection.post(ENDPOINT, json={}, content=b"{}")
        with pytest.raises(AssertionError, match="unknown Provider request"):
            connection.post("https://foreign.invalid/chat/completions", json={})
        with pytest.raises(AssertionError, match="responder did not recognize"):
            connection.post(ENDPOINT, content=b"{}")


def test_only_the_owned_in_process_testclient_delegates_to_its_application(install):
    seen = []

    async def echo(request):
        seen.append(await request.json())
        return JSONResponse(seen[-1])

    install(responder=lambda _url, _payload: None)
    with TestClient(Starlette(routes=[Route("/echo", echo, methods=["POST"])])) as connection:
        assert connection.post("/echo", json={"fixture": True}).json() == {"fixture": True}
        with pytest.raises(AssertionError, match="foreign in-process destination"):
            connection.post("https://foreign.invalid/echo", json={"foreign": True})
    assert seen == [{"fixture": True}]
