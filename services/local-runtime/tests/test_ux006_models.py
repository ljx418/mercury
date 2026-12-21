import json

import httpx
import pytest

from navia_runtime import model_registry as reg
from navia_runtime.modules.media_companion.vision.provider_settings import MiniMaxChatVisionAdapter


@pytest.mark.parametrize("model", reg.MINIMAX_MULTIMODAL)
def test_multimodal_wire(model):
    def handle(request):
        payload = json.loads(request.content)
        assert payload["model"] == model
        assert "temperature" not in payload and "thinking" not in payload
        assert payload["messages"][0]["content"][1]["type"] == "image_url"
        return httpx.Response(200, json={"model": model, "usage": {},
            "choices": [{"message": {"content": '{"caption":"chart"}'}}]})
    adapter = MiniMaxChatVisionAdapter(lambda: httpx.Client(transport=httpx.MockTransport(handle)))
    config = {"baseUrl": "https://api.minimaxi.com/v1", "model": model, "apiKey": "fixture"}
    assert adapter.analyze_frame(config, b"test")["caption"] == "chart"


def test_discovery_cache(monkeypatch):
    now = [1]
    monkeypatch.setattr(reg, "monotonic", lambda: now[0])
    calls = []
    base = "https://api.deepseek.com"
    config = {"baseUrl": base, "id": "a", "updatedAt": "v1", "models": None}

    def fetch(url, secret):
        assert url == base + "/models"
        calls.append(url)
        if len(calls) > 1:
            raise httpx.TimeoutException("timeout")
        return reg.normalize_models({"data": [{"id": "model-2", "input_modalities": ["text", "image"],
            "context_window": 1000, "url": "https://example.org"}, {"id": "../bad"}]})

    registry = reg.ModelRegistry(fetch)
    def read(refresh=False):
        return registry.read("deepseek", base, ["original"], config, lambda: dict(config, apiKey="fixture"), refresh)
    assert read()["status"] == "builtin" and not calls
    result = read(True)
    assert result["status"] == "live" and "example.org" not in json.dumps(result)
    assert result["models"][0]["vision"] and len(result["models"]) == 2
    assert read(True)["status"] == "cache" and len(calls) == 1
    now[0] += 60
    stale = read(True)
    assert stale["status"] == "stale" and stale["failure"] == "无法连接供应商目录"
    assert stale["models"][0]["modelId"] == "model-2"
    config["updatedAt"] = "v2"
    assert len(read()["models"]) == 1
    config["baseUrl"] = "https://example.org"
    assert read(True)["status"] == "unconfigured" and len(calls) == 2


def test_no_guess_or_unsupported_discovery():
    registry = reg.ModelRegistry()
    result = registry.read("minimax", "https://api.minimax.io/v1", reg.MINIMAX_CHAT,
                           None, lambda: pytest.fail("credential read"), True)
    assert result["status"] == "unsupported"
    m4 = next(row for row in result["models"] if row["modelId"] == "MiniMax-M4")
    assert m4["contextWindow"] == 1_000_000 and m4["availability"] == "unknown"
    assert m4["structuredOutput"] is None
    with pytest.raises(ValueError):
        reg.minimax_options("unlisted", 100)
