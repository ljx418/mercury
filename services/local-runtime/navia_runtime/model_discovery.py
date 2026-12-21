"""Offline normalization of provider model-discovery payloads.

Pure helpers only: no HTTP, no registry writes, no provider inference.
The coordinator owns transport, registry persistence and tests.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Iterable, List, Optional

__all__ = ["normalize_models", "valid_model_id", "MAX_MODELS"]

# Hard cap on how many normalized entries a single payload may produce.
MAX_MODELS = 300

# Conservative id shape: starts alphanumeric, then a small safe punctuation set.
# Path separators, traversal (".."), whitespace and control characters are rejected.
_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,127}$")
_MAX_ID_LEN = 128
_MAX_NAME_LEN = 200
_MAX_MODALITIES = 16
_MAX_MODALITY_LEN = 64
_MAX_INT = 100_000_000

_TRUE_STRINGS = frozenset({"true"})
_FALSE_STRINGS = frozenset({"false"})

# Whitelisted output fields (camelCase). Unknown / absent values become None.
_OUTPUT_FIELDS = (
    "modelId",
    "displayName",
    "inputModalities",
    "outputModalities",
    "contextWindow",
    "maxOutputTokens",
    "vision",
    "structuredOutput",
    "jsonSchema",
    "toolCalling",
    "reasoning",
    "streaming",
)

_ID_KEYS = ("id", "modelId", "model_id")
_NAME_KEYS = ("displayName", "display_name")


def valid_model_id(value: Any) -> bool:
    """Return True when *value* is a safe, non-path model identifier."""
    if not isinstance(value, str):
        return False
    if not value or len(value) > _MAX_ID_LEN:
        return False
    if value != value.strip():
        return False
    if ".." in value:
        return False
    if any(ch in value for ch in ("/", "\\", "\x00")):
        return False
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
        return False
    return _ID_RE.match(value) is not None


def _first_present(source: Dict[str, Any], keys: Iterable[str]) -> Any:
    for key in keys:
        if key in source:
            value = source[key]
            if value is not None:
                return value
    return None


def _clean_text(value: Any, limit: int) -> Optional[str]:
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    if len(text) > limit:
        text = text[:limit]
    return text


def _clean_bool(value: Any) -> Optional[bool]:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        text = value.strip().lower()
        if text in _TRUE_STRINGS:
            return True
        if text in _FALSE_STRINGS:
            return False
    return None


def _clean_int(value: Any) -> Optional[int]:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        number = value
    elif isinstance(value, float):
        if value != value or value in (float("inf"), float("-inf")):
            return None
        if value != int(value):
            return None
        number = int(value)
    elif isinstance(value, str):
        text = value.strip()
        if not text or not text.isdigit():
            return None
        number = int(text)
    else:
        return None
    if number < 0 or number > _MAX_INT:
        return None
    return number


def _clean_modalities(value: Any) -> Optional[List[str]]:
    if isinstance(value, str):
        items: List[Any] = [value]
    elif isinstance(value, (list, tuple)):
        items = list(value)
    else:
        return None
    cleaned: List[str] = []
    for item in items:
        text = _clean_text(item, _MAX_MODALITY_LEN)
        if text is None or text in cleaned:
            continue
        cleaned.append(text)
        if len(cleaned) >= _MAX_MODALITIES:
            break
    return cleaned or None


def _normalize_entry(entry: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(entry, dict):
        return None
    raw_id = _first_present(entry, _ID_KEYS)
    model_id = raw_id.strip() if isinstance(raw_id, str) else raw_id
    if not valid_model_id(model_id):
        return None

    record: Dict[str, Any] = {field: None for field in _OUTPUT_FIELDS}
    record["modelId"] = model_id
    record["displayName"] = _clean_text(_first_present(entry, _NAME_KEYS), _MAX_NAME_LEN)
    record["inputModalities"] = _clean_modalities(
        _first_present(entry, ("inputModalities", "input_modalities"))
    )
    record["outputModalities"] = _clean_modalities(
        _first_present(entry, ("outputModalities", "output_modalities"))
    )
    record["contextWindow"] = _clean_int(
        _first_present(entry, ("contextWindow", "context_window"))
    )
    record["maxOutputTokens"] = _clean_int(
        _first_present(entry, ("maxOutputTokens", "max_output_tokens"))
    )
    for field in ("vision", "structuredOutput", "jsonSchema", "toolCalling", "reasoning", "streaming"):
        record[field] = _clean_bool(entry.get(field))
    return record


def _extract_entries(payload: Any) -> List[Any]:
    if not isinstance(payload, dict):
        return []
    for key in ("data", "models"):
        value = payload.get(key)
        if isinstance(value, list):
            return value
        if isinstance(value, dict):
            return [value]
    return []


def normalize_models(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Normalize an OpenAI/DeepSeek style GET-models payload.

    Returns at most MAX_MODELS whitelisted camelCase records. Malformed
    payloads and entries are skipped; no provider metadata is inferred.
    """
    try:
        entries = _extract_entries(payload)
    except Exception:
        return []

    result: List[Dict[str, Any]] = []
    seen = set()
    for entry in entries:
        if len(result) >= MAX_MODELS:
            break
        try:
            record = _normalize_entry(entry)
        except Exception:
            record = None
        if record is None:
            continue
        if record["modelId"] in seen:
            continue
        seen.add(record["modelId"])
        result.append(record)
    return result
