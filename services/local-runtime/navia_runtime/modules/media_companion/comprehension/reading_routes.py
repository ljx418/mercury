"""Local per-extension model pins. A route is not automatic-reading consent."""
import json
import os
from pathlib import Path
import re
import tempfile

from ..task_store import MediaTaskStoreError
from .service import recipient_snapshot


class ReadingRoutes:
    def __init__(self, root: Path, origin, chat, vision, compose):
        self.root = root
        self.origin = origin
        self.chat = chat
        self.vision = vision
        self.compose = compose

    @staticmethod
    def _validate(data):
        if not isinstance(data, dict) or set(data) != {"synthesis", "ask"} or any(
            v is not None and (not isinstance(v, str) or not re.fullmatch("[0-9a-f]{64}", v))
            for v in data.values()
        ):
            raise MediaTaskStoreError("INVALID_READING_ROUTE", "模型绑定无效。", status=400)
        return data

    def _read(self):
        try:
            value = json.loads((self.root / "reading-routes.json").read_bytes())
            if not self.origin or not isinstance(value, dict) or value.get("origin") != self.origin:
                raise ValueError
            return self._validate(value.get("routes"))
        except FileNotFoundError:
            return {"synthesis": None, "ask": None}
        except (OSError, ValueError) as exc:
            raise MediaTaskStoreError("INVALID_READING_ROUTE", "无法读取模型绑定。", status=409) from exc

    def _candidates(self):
        # Enumerate metadata only. A current explicit-save generation is mandatory.
        for owner, rows, chat in ((self.chat, self.chat.list_providers(), True),
                                  (self.vision, self.vision.catalog(), False)):
            for row in rows:
                config = owner.verified_configuration(row["id"])
                if not config or (chat and config["type"] != "deepseek"):
                    continue
                try:
                    adapter = self._adapter(config, chat)
                except MediaTaskStoreError:
                    continue
                yield recipient_snapshot(adapter), chat, adapter

    def _adapter(self, config, chat):
        return self.compose(selected_llm=config if chat else None,
                            vision_provider=None if chat else config)

    def describe(self):
        options = [{"digest": item["providerConfigSha256"], "origin": item["endpointOrigin"],
                    "model": item["modelId"]} for item, _, _ in self._candidates()]
        return {**self._read(), "options": options}

    def save(self, data):
        self._validate(data)
        allowed = {item["providerConfigSha256"] for item, _, _ in self._candidates()}
        if not self.origin or any(pin and pin not in allowed for pin in data.values()):
            raise MediaTaskStoreError("READING_ROUTE_STALE", "请重新核对模型和授权。", status=409)
        self.root.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=self.root, delete=False, mode="w") as out:
            path = Path(out.name)
            try:
                json.dump({"origin": self.origin, "routes": data}, out)
                out.flush()
                os.fsync(out.fileno())
                os.replace(path, self.root / "reading-routes.json")
            finally:
                path.unlink(missing_ok=True)
        return self.describe()

    def resolve(self, purpose, *, metadata=False):
        pin = self._read()[purpose]
        if pin is None:
            return None
        for item, chat, adapter in self._candidates():
            if item["providerConfigSha256"] != pin:
                continue
            if metadata:
                return item
            config = (self.chat.provider_credential_snapshot(item["providerId"]) if chat
                      else self.vision.credential_snapshot(item["providerId"]))
            if not config or not config.get("apiKey"):
                break
            actual = self._adapter(config, chat)
            if recipient_snapshot(actual) == item and self._read()[purpose] == pin:
                return actual
            break
        raise MediaTaskStoreError("READING_ROUTE_STALE", "已固定模型不可用，请在设置中重新选择。", status=409)
