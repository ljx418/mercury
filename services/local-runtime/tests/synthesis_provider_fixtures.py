"""Explicit in-memory Provider-boundary doubles, never real HTTP evidence."""

from __future__ import annotations

import hashlib
import json
from functools import wraps
from typing import Any, Callable


_PRODUCING_METHODS = {"synthesize", "synthesize_v2", "repair_v2", "resolve_conflict_v2"}


def observed_synthesis_double(
    *,
    provider_id: str | None = None,
    model_id: str | None = None,
    sends: dict[str, int] | None = None,
) -> Callable[[type], type]:
    """Keep authored answers intact while modeling the required send boundary.

    Tests of input authority/publication double the Provider interface rather
    than its HTTP client. Every modeled send has exact bytes and must pass the
    real service's durable observer BEFORE the authored answer/failure executes.
    This helper neither supplies an allowance nor rewrites a candidate/receipt.
    """

    counts = dict(sends or {})
    if any(name not in _PRODUCING_METHODS or type(count) is not int or not 1 <= count <= 8
           for name, count in counts.items()):
        raise ValueError("invalid modeled send declaration")

    def decorate(cls: type) -> type:
        inherited = dict(getattr(cls, "provider", {}))
        cls.provider = {
            "id": provider_id or inherited.get("id", "minimax"),
            "model": model_id or inherited.get("model", "MiniMax-M3"),
            "baseUrl": "https://provider.invalid/v1",
            "adapterKind": "minimax_chat_completions",
        }
        cls._endpoint_class = "minimax_chat_completions"
        cls._structure_mode = "openai_chat_object"

        def bind(self: Any, observer: Callable[[str], Any], baseline: int = 0) -> None:
            if not callable(observer) or type(baseline) is not int or baseline < 0:
                raise ValueError("the modeled send needs an explicit observer and baseline")
            self._fixture_observer = observer
            self._fixture_baseline = baseline
            self._fixture_depth = 0
            self.fixture_wire_requests = []

        def wrap(method: Callable[..., Any], name: str) -> Callable[..., Any]:
            @wraps(method)
            def observed(self: Any, *args: Any, **kwargs: Any) -> Any:
                depth = getattr(self, "_fixture_depth", 0)
                if depth == 0:
                    observer = getattr(self, "_fixture_observer", None)
                    if not callable(observer):
                        raise AssertionError("the modeled send was not bound to its durable observer")
                    for ordinal in range(1, counts.get(name, 1) + 1):
                        wire = json.dumps(
                            {"method": name, "args": args, "kwargs": kwargs, "ordinal": ordinal},
                            ensure_ascii=False, sort_keys=True, separators=(",", ":"),
                        ).encode("utf-8")
                        observer(hashlib.sha256(wire).hexdigest())
                        self.fixture_wire_requests.append(wire)
                self._fixture_depth = depth + 1
                try:
                    return method(self, *args, **kwargs)
                finally:
                    self._fixture_depth = depth

            return observed

        cls.bind_attempt_observer = bind
        for name, method in list(vars(cls).items()):
            if name in _PRODUCING_METHODS and callable(method):
                setattr(cls, name, wrap(method, name))
        if not hasattr(cls, "provider_outbound_http_attempts"):
            cls.provider_outbound_http_attempts = property(
                lambda self: len(getattr(self, "fixture_wire_requests", []))
            )
        return cls

    return decorate
