import json

import httpx
import pytest

from navia_runtime.app import _composed_grounded_provider
from navia_runtime.modules.media_companion.comprehension.argument_context import original_anchors
from navia_runtime.modules.media_companion.comprehension.reading_routes import ReadingRoutes
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError
from navia_runtime.provider_settings import DeepSeekProvider


class Store:
    model = "MiniMax-M4"
    change = False

    def catalog(self):
        return [{"id": "fixture"}]

    def list_providers(self):
        return []

    def verified_configuration(self, key):
        return {"id": key, "model": self.model, "baseUrl": "https://api.minimaxi.com/v1",
                "adapterKind": "minimax_chat_completions", "testStatus": {"status": "ok"}}

    def credential_snapshot(self, key):
        cfg = self.verified_configuration(key)
        if self.change:
            cfg["model"] = "MiniMax-M3"
        return dict(cfg, apiKey="fixture-secret")


def test_pinned_recipient(tmp_path):
    store = Store()
    routes = ReadingRoutes(tmp_path, "local", store, store, _composed_grounded_provider)
    pin = routes.describe()["options"][0]["digest"]
    routes.save({"ask": pin, "synthesis": None})
    assert routes.resolve("ask").provider["model"] == store.model
    assert routes.resolve("synthesis") is None
    assert "fixture-secret" not in (tmp_path / "reading-routes.json").read_text()
    with pytest.raises(MediaTaskStoreError):
        ReadingRoutes(tmp_path, "other", store, store, _composed_grounded_provider).describe()
    store.change = True
    with pytest.raises(MediaTaskStoreError):
        routes.resolve("ask")
    store.model = "MiniMax-M3"
    with pytest.raises(MediaTaskStoreError):
        routes.resolve("ask", metadata=True)


def test_original_sentences():
    rows = [dict(evidenceId=str(i), text="介绍。没有证据证明增长了20%。", kind="transcript")
            for i in range(12)]
    picked = original_anchors(rows)
    assert {int(x["evidenceId"]) // 4 for x in picked} == {0, 1, 2}
    assert len(picked) <= 6
    assert all(x["excerpt"] == "没有证据证明增长了20%。" for x in picked)


def test_v4_strict_probe_matches_model():
    def handle(request):
        body = json.loads(request.content)
        assert body["model"] == "deepseek-v4-pro"
        assert request.url.path == "/beta/chat/completions"
        call = {"function": {"name": "confirm_navia_structure_capability",
                "arguments": json.dumps({"nonce": "navia-structure-check-v1", "ok": True})}}
        return httpx.Response(200, json={"choices": [{"message": {"tool_calls": [call]}}]})

    provider = DeepSeekProvider({"defaultModel": "deepseek-v4-pro", "type": "deepseek",
                                 "baseUrl": "https://api.deepseek.com", "apiKey": "fixture"},
                                lambda: httpx.Client(transport=httpx.MockTransport(handle)))
    assert provider.test(strict=True)["capabilities"]["structuredOutput"]


def test_old_probe_cannot_certify_replacement(tmp_path):
    from navia_runtime.provider_settings import SettingsStore, ProviderSettingsError
    from navia_runtime.modules.media_companion.vision.provider_settings import MemorySecretStore

    db = SettingsStore(tmp_path / "fixture.db", MemorySecretStore())
    db.import_provider({"type": "deepseek", "apiKey": "sk-example-original",
                        "defaultModel": "deepseek-v4-pro", "models": ["deepseek-v4-pro"]}, "demo")
    tested = db.get_provider("demo", include_secret=True, for_test=True)
    db.update_test_status("demo", {"status": "ok"}, expected=tested)
    changed = db.patch_provider("demo", {"apiKey": "sk-example-replacement"})
    assert changed["testStatus"]["status"] == "untested"
    tested["updatedAt"] = changed["updatedAt"]
    with pytest.raises(ProviderSettingsError):
        db.update_test_status("demo", {"status": "ok"}, expected=tested)
