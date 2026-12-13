"""GC-B6AE P2: the production validator agrees with the frozen contract.

The product must use the *complete* Draft 2020-12 validator against the
approved contract package.  This test replays every frozen case through the
production validator, so a hand written subset can never pass.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from navia_runtime.modules.media_companion.display_representation import contracts


def _case_files() -> list:
    root = contracts.contract_root()
    return sorted(root.rglob("cases.json"))


def test_the_contract_package_is_complete():
    package = contracts.package()
    assert len(package._schemas) == 27  # noqa: SLF001 - the frozen package size
    for schema_id in contracts.CONTRACT_SCHEMA_IDS.values():
        assert package.schema(schema_id)["$id"] == schema_id


@pytest.mark.parametrize("case_file", _case_files(), ids=lambda path: path.parent.name)
def test_every_frozen_case_agrees_with_the_production_validator(case_file):
    package = contracts.package()
    suite = json.loads(Path(case_file).read_text(encoding="utf-8"))
    assert suite["schemaVersion"] == "navia-contract-cases/v1"
    assert suite["cases"]
    for case in suite["cases"]:
        valid = package.is_valid(case["schema"], case["instance"])
        assert valid is bool(case["valid"]), case["id"]


def test_duplicate_json_keys_are_refused():
    with pytest.raises(contracts.DisplayContractError):
        contracts.strict_json_loads('{"a":1,"a":2}')
    with pytest.raises(contracts.DisplayContractError):
        contracts.strict_json_loads('{"a":NaN}')


def test_the_canonical_encoding_is_the_frozen_one():
    payload = contracts.canonical_bytes({"b": 1, "a": "é"})
    assert payload == '{"a":"é","b":1}'.encode("utf-8")
    assert contracts.canonical_hash({"b": 1, "a": "é"}) == contracts.sha256_hex(payload)


def test_an_unknown_schema_is_refused():
    with pytest.raises(contracts.DisplayContractError):
        contracts.package().validate("https://navia.local/contracts/gc-b6ae/product/unknown/v1", {})
