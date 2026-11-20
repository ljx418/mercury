import copy
import json

import pytest

from verify_v3_execution_control import CONTROL
from verify_v3_active_execution_control import validate_active


def current():
    return json.loads(CONTROL.read_text(encoding="utf-8"))


def active_takeover():
    data = copy.deepcopy(current())
    data["implementationTakeover"] = {
        "approvedBy": "user",
        "newOwner": "Codex",
        "packetId": "GC-B6AE-C",
        "independentAcceptanceRequired": True,
        "authority": "docs/active/project/design/gc-b6ae-c-codex-takeover.md",
    }
    data["implementationDispatch"] = {
        "owner": "Codex",
        "state": "implementing_user_authorized_codex_takeover",
    }
    return data


def test_the_user_authorized_takeover_is_valid():
    validate_active(current())
    validate_active(active_takeover())


@pytest.mark.parametrize("field,value", [
    ("approvedBy", "agent"), ("newOwner", "ClaudeCode"),
    ("packetId", "another-packet"), ("independentAcceptanceRequired", False),
])
def test_the_takeover_cannot_change_its_authority_or_independence(field, value):
    data = active_takeover()
    data["implementationTakeover"][field] = value
    with pytest.raises(ValueError):
        validate_active(data)


def test_dispatch_must_match_the_active_owner():
    data = active_takeover()
    data["implementationDispatch"]["owner"] = "ClaudeCode"
    with pytest.raises(ValueError):
        validate_active(data)
