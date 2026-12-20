"""Explicit model declarations, exact decoding and real one-send composition."""

from __future__ import annotations

import asyncio
import contextlib
import copy
import hashlib
import json
import os
import socket
import time
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

from navia_runtime.modules.media_companion.comprehension.concept_graph import (
    ConceptGraphError, ConceptGraphService, STRICT_ROUTE_SYSTEM_PROMPT, strip_annotations,
    _without_repeated_node_evidence, _assemble_facts,
)
from navia_runtime.modules.media_companion.comprehension.concept_graph_contracts import (
    APPROVED_PACKAGE_SCHEMAS, ConceptGraphContractError, ConceptGraphContractPackage,
    CONTRACT_TRANSPORT, SCOPED_CANDIDATE_ENCODING, StrictConceptGraphTransport,
    canonical_bytes, concept_graph_contract_root,
)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    DeepSeekStrictGroundedSynthesisProvider, MiniMaxGroundedSynthesisProvider,
    MediaTaskStoreError,
)

ROOT = Path(__file__).resolve().parents[3] / "docs/active/project/contracts"
NODE_ROW_VERSION = "navia-concept-evidence-assertions-node-rows/v1"
NODE_ROW_ENCODING = "evidence_scoped_node_rows_v1"
NODE_FIELDS = ("candidateKey", "label", "kind", "seekMs")
FIRST, SECOND = "mtr_" + "1" * 32, "mtr_" + "2" * 32
RELATIONS = ["supports", "contradicts", "causes", "precedes", "co_occurs_with",
             "generalizes", "specializes", "qualifies"]


def wire(first=FIRST, second=SECOND):
    return {"schemaVersion": "navia-concept-evidence-assertions/v1", "status": "generated",
            "assertions": [{"evidenceIds": [first, second], "nodes": [
                {"candidateKey": "a", "label": "Supported concept", "kind": "concept", "seekMs": 500},
                {"candidateKey": "b", "label": "Supported claim", "kind": "claim", "seekMs": None}],
                "edges": [{"sourceKey": "a", "targetKey": "b", "relation": "supports"}]}]}


def node_row_wire(document):
    rows = copy.deepcopy(document)
    rows["schemaVersion"] = NODE_ROW_VERSION
    for assertion in rows["assertions"]:
        assertion["nodes"] = [[node[field] for field in NODE_FIELDS] for node in assertion["nodes"]]
    return rows


class _StrictQualificationPackage(ConceptGraphContractPackage):
    def system_prompt(self):
        return (
            'Use submit_concept_graph exactly once. Return only assertions grounded in the '
            'supplied synthetic evidence. For a node with no supported timestamp, set seekMs to '
            '"no_seek"; otherwise use the supported integer time in milliseconds. Cite only '
            'provided evidence IDs and use only the tool schema fields.'
        )


def _strict_qualification_fixture():
    package = _StrictQualificationPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = package, package.policy()
    evidence = [
        {"evidenceId": FIRST, "kind": "transcript", "timestampStartMs": 0, "timestampEndMs": 1000,
         "text": "A toy garden held water after a simulated rain at 500 milliseconds."},
        {"evidenceId": SECOND, "kind": "transcript", "timestampStartMs": 1000, "timestampEndMs": 2000,
         "text": "The toy garden experiment supports the claim that its soil retained water."},
    ]
    recipient = {"structureMode": "deepseek_beta_strict_tool_v1", "modelId": "deepseek-flash"}
    outbound = service.outbound({}, evidence, 3000)
    full = copy.deepcopy(outbound["candidateContract"])
    transport = StrictConceptGraphTransport(package, full)
    outbound["candidateContract"] = schema = transport.schema()
    Draft202012Validator.check_schema(schema)
    request_bytes = service._request_bytes(outbound, recipient)
    return service, recipient, evidence, full, schema, request_bytes


@pytest.mark.parametrize(("case", "blocked_at"), [
    ("valid", None), ("missing_seek", "projection"), ("extra_key", "projection"),
    ("wrong_type", "projection"), ("bad_sentinel", "projection"),
    ("long_label", "canonical"), ("duplicate_reference", "canonical"),
    ("no_nodes", "canonical"), ("dangling_edge", "canonical"),
    ("foreign_reference", "semantics"), ("wrong_seek", "semantics"),
    ("wrong_tool", "unpack"),
    ("redirect", "http"), ("rate_limited", "http"), ("cutoff", "http"), ("cutoff_in_dispatch", "http"),
])
def test_post_v97_strict_qualification_composes_existing_production_owners(case, blocked_at, monkeypatch):
    service, recipient, evidence, full, schema, request_bytes = _strict_qualification_fixture()
    package = service._package
    payload = json.loads(request_bytes)
    assert payload["model"] == recipient["modelId"] and payload["stream"] is False
    assert hashlib.sha256(request_bytes).hexdigest() == (
        "311c17c64334c90f124baf7c0091dfac339a79ceb9e3a2c77173eefaad7d1a86"
    )
    tool, = payload["tools"]
    function = tool["function"]
    assert function["strict"] is True and function["parameters"] == schema != full
    assert payload["tool_choice"] == {"type": "function", "function": {"name": "submit_concept_graph"}}
    assert payload["messages"][0] == {"role": "system", "content": package.system_prompt()}
    assert '"no_seek"' in payload["messages"][0]["content"]
    assert json.loads(payload["messages"][1]["content"])["candidateContract"] == schema
    assert json.loads(payload["messages"][1]["content"])["evidence"] == evidence

    document = wire()
    group = document["assertions"][0]
    first, second = group["nodes"]
    second["seekMs"] = "no_seek"
    if case == "missing_seek":
        del second["seekMs"]
    elif case == "extra_key":
        second["other"] = "synthetic"
    elif case == "wrong_type":
        first["seekMs"] = True
    elif case == "bad_sentinel":
        second["seekMs"] = "unknown"
    elif case == "long_label":
        first["label"] = "x" * 121
    elif case == "duplicate_reference":
        group["evidenceIds"] = [FIRST, FIRST]
    elif case == "no_nodes":
        group["nodes"] = []
    elif case == "dangling_edge":
        group["edges"][0]["targetKey"] = "absent"
    elif case == "foreign_reference":
        group["evidenceIds"].append("mtr_" + "3" * 32)
    elif case == "wrong_seek":
        first["seekMs"] = 2500

    response = {"choices": [{"finish_reason": "tool_calls", "message": {"tool_calls": [
        {"type": "function", "function": {
            "name": "wrong_tool" if case == "wrong_tool" else "submit_concept_graph",
            "arguments": json.dumps(document),
        }},
    ]}}]}
    requests = []
    admitted = []
    origin = "https://synthetic.invalid"

    def exchange(request):
        requests.append(request)
        assert request.method == "POST"
        assert str(request.url) == f"{origin}/beta/chat/completions"
        assert request.content == request_bytes
        if case == "redirect":
            # Even a redirect with a valid tool body cannot qualify.
            return httpx.Response(307, json=response, headers={"location": "/alternate"})
        if case == "rate_limited":
            return httpx.Response(429, json=response)
        return httpx.Response(200, json=response)

    async def require_qualification_status(response):
        # This is qualification-only. The current product adapter rejects
        # >=400 and does not follow redirects, but can parse a 3xx body.
        if response.status_code != 200:
            raise MediaTaskStoreError("CONCEPT_PROVIDER_UNAVAILABLE", "Qualification HTTP refused.", status=502)

    adapter = DeepSeekStrictGroundedSynthesisProvider({"baseUrl": origin, "apiKey": "synthetic-only"})
    adapter.async_client_factory = lambda timeout: httpx.AsyncClient(
        transport=httpx.MockTransport(exchange), timeout=timeout, follow_redirects=False,
        event_hooks={"response": [require_qualification_status]},
    )
    adapter.bind_attempt_observer(admitted.append)
    profile = package.concept_transport_profile(recipient)
    deadline = time.monotonic_ns() + (0 if case == "cutoff" else 5_000_000_000)

    before_http = None
    if case == "cutoff_in_dispatch":
        from navia_runtime.modules.media_companion.comprehension import synthesis

        def expire_during_dispatch():
            monkeypatch.setattr(synthesis, "time", SimpleNamespace(
                monotonic=time.monotonic, monotonic_ns=lambda: deadline,
            ))

        before_http = expire_during_dispatch

    def send():
        return asyncio.run(adapter.generate_concept_graph_v1(
            request_bytes=request_bytes, deadline_ns=deadline, response_profile=profile,
            before_http=before_http,
        ))

    if blocked_at in {"http", "unpack"}:
        code = ("CONCEPT_PROVIDER_TIMEOUT" if case in {"cutoff", "cutoff_in_dispatch"} else
                "CONCEPT_GRAPH_INVALID" if blocked_at == "unpack" else "CONCEPT_PROVIDER_UNAVAILABLE")
        with pytest.raises(MediaTaskStoreError) as caught:
            send()
        assert caught.value.code == code
        assert len(requests) == (0 if case in {"cutoff", "cutoff_in_dispatch"} else 1)
        assert admitted == [hashlib.sha256(request_bytes).hexdigest()]
        return
    result = send()
    assert len(requests) == result["httpAttempts"] == 1
    assert admitted == [hashlib.sha256(request_bytes).hexdigest()]
    assert result["responseTeardownOk"] and result["clientTeardownOk"]
    extracted = result["candidate"]
    assert result["finishReason"] == "completed" and extracted == document
    assert Draft202012Validator(schema).is_valid(extracted) is (blocked_at != "projection")
    transport = StrictConceptGraphTransport(package, full)
    if blocked_at in {"projection", "canonical"}:
        with pytest.raises(ConceptGraphContractError):
            transport.decode(extracted)
        return
    candidate = transport.decode(extracted)
    if blocked_at == "semantics":
        with pytest.raises(ConceptGraphError):
            service._validate_candidate(candidate, evidence, 3000)
        return
    assert candidate == package.decode_candidate(wire()) and extracted == document
    nodes, edges = service._validate_candidate(candidate, evidence, 3000)
    assert len(nodes) == 2 and len(edges) == 1


def test_post_v97_strict_qualification_rejects_schema_drift_and_node_rows():
    service, _, _, full, _, _ = _strict_qualification_fixture()
    bad = copy.deepcopy(full)
    bad["properties"]["status"]["enum"].append("other")
    with pytest.raises(ConceptGraphContractError, match="strict projection digest drift"):
        StrictConceptGraphTransport(service._package, bad)
    v8 = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v8")
    with pytest.raises(ConceptGraphContractError, match="strict projection requires scoped objects"):
        StrictConceptGraphTransport(v8, full)


def test_c3_001_minimax_node_example_validates_and_wrong_object_stays_rejected():
    package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = package, package.policy()
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    outbound = service.outbound({}, evidence, 2000)
    recipient = {"structureMode": "openai_chat_object", "modelId": "synthetic-graph-model"}
    body = json.loads(service._request_bytes(outbound, recipient))
    function = body["tools"][0]["function"]
    # Reproduce the observed keywords and path, not the unknown model text.
    candidate = wire()
    group = candidate["assertions"][0]
    group["nodes"][0] = {"unexpected": "fixture"}
    with pytest.raises(ConceptGraphContractError) as error:
        package.decode_candidate(candidate)
    assert error.value.diagnostic_stage == "wire_validation"
    violations = list(package.validator(CONTRACT_TRANSPORT).iter_errors(candidate))
    assert all(list(v.path) == ["assertions", 0, "nodes", 0] for v in violations)
    assert sorted(v.validator for v in violations) == ["additionalProperties"] + ["required"] * 4

    description = function["description"]
    node, _ = json.JSONDecoder().raw_decode(description, description.index("{"))
    assert set(node) == set(NODE_FIELDS) and node["seekMs"] is None
    group["nodes"][0] = node
    group["edges"][0]["sourceKey"] = node["candidateKey"]
    nodes, edges = service._validate_candidate(package.decode_candidate(candidate), evidence, 2000)
    assert len(nodes) == 2 and len(edges) == 1
    assert function["parameters"] == outbound["candidateContract"]
    assert json.loads(body["messages"][1]["content"]) == outbound
    assert body["messages"][0]["content"] == package.system_prompt()


@pytest.mark.parametrize("revision", ["v4", "v6"])
@pytest.mark.parametrize(("mode", "profile", "adapter_type"), [
    pytest.param("openai_chat_object", "minimax_guided_tool_v1",
                 MiniMaxGroundedSynthesisProvider, id="minimax-guided"),
    pytest.param("deepseek_beta_strict_tool_v1", "deepseek_beta_strict_tool_v1",
                 DeepSeekStrictGroundedSynthesisProvider, id="deepseek-strict"),
])
@pytest.mark.parametrize("case", [
    "conforming", "missing_node_key", "extra_node_key", "cross_assertion_edge",
    "unknown_evidence", "content_only",
])
def test_post_v96_production_scoped_wire(revision, mode, profile, adapter_type, case):
    package = ConceptGraphContractPackage(ROOT / f"gc-c3-concept-graph-scoped-{revision}")
    # Exercise the production methods without opening stores or entering a send.
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = package, package.policy()
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    recipient = {"structureMode": mode, "modelId": "synthetic-graph-model"}
    response_profile = package.concept_transport_profile(recipient)
    assert response_profile == profile
    outbound = service.outbound({}, evidence, 2000)
    request = json.loads(service._request_bytes(outbound, recipient))
    assert request["model"] == "synthetic-graph-model" and request["stream"] is False
    system, user = request["messages"]
    assert system == {"role": "system", "content": package.system_prompt()}
    assert user["role"] == "user" and json.loads(user["content"]) == outbound
    assert outbound["evidence"] == evidence
    tool, = request["tools"]
    assert tool["type"] == "function"
    function = tool["function"]
    assert function["name"] == "submit_concept_graph"
    assert function["parameters"] == outbound["candidateContract"]
    node_schema = function["parameters"]["properties"]["assertions"]["items"]["properties"]["nodes"]["items"]
    assert set(node_schema["required"]) == set(node_schema["properties"]) == {
        "candidateKey", "label", "kind", "seekMs",
    }
    assert node_schema["additionalProperties"] is False
    assert "response_format" not in request
    if mode == "openai_chat_object":
        assert "strict" not in function and "tool_choice" not in request
    else:
        assert function["strict"] is True
        assert request["tool_choice"] == {"type": "function", "function": {"name": function["name"]}}

    document = wire()
    group = document["assertions"][0]
    if case == "missing_node_key":
        del group["nodes"][0]["seekMs"]
    elif case == "extra_node_key":
        group["nodes"][0]["evidenceIds"] = [FIRST]
    elif case == "cross_assertion_edge":
        document["assertions"].append({
            "evidenceIds": [SECOND], "nodes": [{**group["nodes"].pop(), "candidateKey": "c"}], "edges": [],
        })
        group["edges"][0]["targetKey"] = "c"
    elif case == "unknown_evidence":
        group["evidenceIds"] = [FIRST, "mtr_" + "3" * 32]

    adapter = adapter_type({})  # The parser does not need an endpoint or a credential.
    arguments = json.dumps(document)
    if case == "content_only":
        response = {"choices": [{"finish_reason": "stop", "message": {"content": arguments}}]}
        with pytest.raises(MediaTaskStoreError, match="not exactly one tool call") as caught:
            adapter._parse_concept_response(json.dumps(response).encode(), response_profile=response_profile)
        assert caught.value.code == "CONCEPT_GRAPH_INVALID"
        return

    response = {"choices": [{"finish_reason": "tool_calls", "message": {"tool_calls": [
        {"type": "function", "function": {"name": "submit_concept_graph", "arguments": arguments}},
    ]}}]}
    extracted, finish = adapter._parse_concept_response(json.dumps(response).encode(), response_profile=response_profile)
    assert extracted == document and finish == "tool_calls"
    if case in {"missing_node_key", "extra_node_key", "cross_assertion_edge"}:
        with pytest.raises(ConceptGraphContractError) as caught:
            package.decode_candidate(extracted)
        assert caught.value.code == "CONCEPT_GRAPH_INVALID"
        errors = list(package.validator(CONTRACT_TRANSPORT).iter_errors(extracted))
        if case == "cross_assertion_edge":
            assert not errors and caught.value.diagnostic_stage == "scope_expansion"
            assert caught.value.detail == "an edge endpoint does not exist in its assertion"
        else:
            keyword = "required" if case == "missing_node_key" else "additionalProperties"
            assert caught.value.diagnostic_stage == "wire_validation"
            assert [(error.validator, list(error.path)) for error in errors] == [
                (keyword, ["assertions", 0, "nodes", 0]),
            ]
        assert extracted == document
        return

    candidate = package.decode_candidate(extracted)
    if case == "unknown_evidence":
        with pytest.raises(ConceptGraphError, match="cites an evidence that does not exist") as caught:
            service._validate_candidate(candidate, evidence, 2000)
        assert caught.value.code == "CONCEPT_GRAPH_INVALID"
        return

    nodes, edges = service._validate_candidate(candidate, evidence, 2000)
    by_label = {node["label"]: node for node in nodes}
    assert len(nodes) == 2 and len(edges) == 1
    assert edges[0]["sourceNodeId"] == by_label["Supported concept"]["nodeId"]
    assert edges[0]["targetNodeId"] == by_label["Supported claim"]["nodeId"]
    assert edges[0]["relation"] == "supports"
    assert by_label["Supported concept"]["seekMs"] == 500
    assert by_label["Supported claim"]["seekMs"] is None
    assert all(item["evidenceIds"] == [FIRST, SECOND] for item in nodes + edges)
    assert extracted == document


@pytest.fixture
def package():
    return ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v4")


def validate(package, document):
    service = object.__new__(ConceptGraphService)
    service._package = package
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    return service._validate_candidate(package.decode_candidate(document), evidence, 2000)


def test_default_and_legacy_packages_are_explicit_and_public_schemas_unchanged(monkeypatch, package):
    monkeypatch.delenv("NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT", raising=False)
    assert concept_graph_contract_root() == ROOT / "gc-c3-concept-graph-scoped-v6"
    current = ConceptGraphContractPackage()
    assert current.candidate_encoding() == SCOPED_CANDIDATE_ENCODING
    assert current.system_prompt_sha256() == "1216d1f14326759c87504d9656613e348f06b9d53cf198ca34821e689593a39d"
    assert current.transport_schema_sha256() == package.transport_schema_sha256()
    assert {**current.policy(), "systemPrompt": package.system_prompt()} == package.policy()
    for name in APPROVED_PACKAGE_SCHEMAS:
        if name != "transport.schema.json":
            assert (package.root / name).read_bytes() == (ROOT / "gc-c3-concept-graph-guided-v3" / name).read_bytes()
    for old in ["gc-c3-concept-graph", "gc-c3-concept-graph-prompt-v2", "gc-c3-concept-graph-guided-v3"]:
        assert ConceptGraphContractPackage(ROOT / old).candidate_encoding() == "flat_candidate_v1"


def test_scope_expansion_preserves_every_original_field_order_and_exact_citations(package):
    document = wire()
    document["assertions"][0]["evidenceIds"].reverse()
    original = copy.deepcopy(document)
    decoded = package.decode_candidate(document)
    group = original["assertions"][0]
    assert decoded == {"schemaVersion": "navia-concept-candidate/v1", "status": "generated",
                       "nodes": [{**n, "evidenceIds": group["evidenceIds"]} for n in group["nodes"]],
                       "edges": [{**e, "evidenceIds": group["evidenceIds"]} for e in group["edges"]]}
    assert document == original
    assert len(validate(package, document)[0]) == 2
    decoded["nodes"][0]["evidenceIds"].append("not-propagated")
    assert document == original
    assert decoded["edges"][0]["evidenceIds"] == group["evidenceIds"]


@pytest.mark.parametrize("fault", ["flat", "extra_root", "extra_group", "node_citations", "edge_citations",
                                      "version", "status", "missing_root", "missing_node", "duplicate_citations",
                                      "bool_seek", "empty_generated", "nonempty_insufficient"])
def test_malformed_wire_never_falls_back_or_repairs(package, fault):
    document = wire()
    group = document["assertions"][0]
    if fault == "flat":
        document = package.decode_candidate(document)
    elif fault == "extra_root": document["unexpected"] = True
    elif fault == "extra_group": group["unexpected"] = True
    elif fault == "node_citations": group["nodes"][0]["evidenceIds"] = [FIRST]
    elif fault == "edge_citations": group["edges"][0]["evidenceIds"] = [FIRST]
    elif fault == "version": document["schemaVersion"] = "wrong"
    elif fault == "status": document["status"] = "unknown"
    elif fault == "missing_root": del document["status"]
    elif fault == "missing_node": del group["nodes"][0]["label"]
    elif fault == "duplicate_citations": group["evidenceIds"] = [FIRST, FIRST]
    elif fault == "bool_seek": group["nodes"][0]["seekMs"] = True
    elif fault == "empty_generated": document["assertions"] = []
    elif fault == "nonempty_insufficient": document["status"] = "insufficient"
    before = copy.deepcopy(document)
    with pytest.raises(ConceptGraphContractError): package.decode_candidate(document)
    assert document == before


def test_insufficient_is_not_a_published_graph(package):
    document = {"schemaVersion": "navia-concept-evidence-assertions/v1", "status": "insufficient", "assertions": []}
    assert package.decode_candidate(document) == {"schemaVersion": "navia-concept-candidate/v1", "status": "insufficient", "nodes": [], "edges": []}
    with pytest.raises(ConceptGraphError) as caught: validate(package, document)
    assert caught.value.code == "CONCEPT_EVIDENCE_INSUFFICIENT"


@pytest.mark.parametrize("fault", ["missing_encoding", "unknown_encoding", "version_mismatch"])
def test_encoding_declaration_fail_closed(package, fault):
    if fault == "missing_encoding": package.policy().pop("candidateEncoding")
    elif fault == "unknown_encoding": package.policy()["candidateEncoding"] = "unknown"
    else: package.policy()["modelWireSchemaVersion"] = "wrong"
    with pytest.raises(ConceptGraphContractError): package._validate_transport_profiles()


@pytest.mark.parametrize("fault", ["cross_group", "duplicate_key", "unknown_evidence", "invalid_seek", "identity_collision", "empty_edges"])
def test_no_cross_group_merging_or_final_validator_bypass(package, fault):
    document = wire()
    group = document["assertions"][0]
    if fault in {"cross_group", "duplicate_key"}:
        second = copy.deepcopy(group)
        for node in second["nodes"]: node["candidateKey"] += "2"
        second["edges"] = []
        document["assertions"].append(second)
        if fault == "cross_group": group["edges"][0]["targetKey"] = "a2"
        else: second["nodes"][0]["candidateKey"] = "a"
    elif fault == "unknown_evidence": group["evidenceIds"] = ["mtr_" + "3" * 32]
    elif fault == "invalid_seek": group["evidenceIds"] = [FIRST]; group["nodes"][0]["seekMs"] = 1500
    elif fault == "identity_collision": group["nodes"][1].update(label=group["nodes"][0]["label"], kind="concept")
    elif fault == "empty_edges": group["edges"] = []
    with pytest.raises((ConceptGraphError, ConceptGraphContractError)): validate(package, document)


@pytest.mark.parametrize(("nodes", "edges", "accepted"), [(48, 96, True), (49, 96, False), (48, 97, False)])
def test_global_original_count_limits_not_reset_per_group(package, nodes, edges, accepted):
    groups = []
    for prefix, count, edge_count in [("a", 24, 48), ("b", nodes - 24, edges - 48)]:
        ns = [{"candidateKey": f"{prefix}{i}", "label": f"concept {prefix}{i}", "kind": "concept", "seekMs": None} for i in range(count)]
        es = [{"sourceKey": n["candidateKey"], "targetKey": m["candidateKey"], "relation": r}
              for n in ns for m in ns if n is not m for r in RELATIONS][:edge_count]
        groups.append({"evidenceIds": [FIRST], "nodes": ns, "edges": es})
    document = {"schemaVersion": "navia-concept-evidence-assertions/v1", "status": "generated", "assertions": groups}
    if accepted:
        ns, es = validate(package, document)
        assert (len(ns), len(es)) == (nodes, edges)
    else:
        with pytest.raises((ConceptGraphError, ConceptGraphContractError)): validate(package, document)


def test_original_flat_validator_still_refuses_nonshared_edge_citation(package):
    candidate = package.decode_candidate(wire())
    candidate["nodes"][1]["evidenceIds"] = [FIRST]
    service = object.__new__(ConceptGraphService)
    service._package = package
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    with pytest.raises(ConceptGraphError, match="both of its endpoints"):
        service._validate_candidate(candidate, evidence, 2000)


@pytest.fixture
def composed(request):
    import test_v3_concept_graph as core
    selection = getattr(request, "param", "v4")
    revision, bvid = selection if isinstance(selection, tuple) else (selection, None)
    with contextlib.ExitStack() as stack:
        app = core._compose_application(stack, concept_package_root=ROOT / f"gc-c3-concept-graph-scoped-{revision}")
        with TestClient(app.app) as client:
            issued = app.companion_session_broker.issue(core.ORIGIN)
            session = {"Authorization": f"Bearer {issued['token']}", "Origin": core.ORIGIN}
            task, first, second = "media_task_" + uuid.uuid4().hex, "mtr_" + uuid.uuid4().hex, "mtr_" + uuid.uuid4().hex
            source_bvid = bvid or "BV1" + uuid.uuid4().hex[:9]
            source_cid = 10_000_000_000 + uuid.uuid4().int % 10_000_000_000
            status = core._graph_task(app, client, session, task_id=task,
                                      source=f"portal:bilibili:{source_bvid}:{source_cid}:p1",
                                      evidence_one=first, evidence_two=second)
            candidate = wire(first, second)
            core._answer_concept(node_row_wire(candidate) if revision == "v8" else candidate)
            core._DOUBLED.concept_sends = 0
            yield core, app, client, session, task, status


def test_c3_001_only_identical_node_citations_are_redundant():
    package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    original = wire()
    enriched = copy.deepcopy(original)
    node = enriched["assertions"][0]["nodes"][0]
    node["evidenceIds"] = [FIRST, SECOND]
    assert _without_repeated_node_evidence(enriched) == original
    assert node["evidenceIds"] == [FIRST, SECOND]
    for other in ([SECOND, FIRST], [FIRST], [], None):
        node["evidenceIds"] = other
        with pytest.raises(ConceptGraphContractError):
            package.decode_candidate(_without_repeated_node_evidence(enriched))
    node["evidenceIds"] = [FIRST, SECOND]
    node["unknown"] = True
    with pytest.raises(ConceptGraphContractError):
        package.decode_candidate(_without_repeated_node_evidence(enriched))
    del node["unknown"], node["seekMs"]
    with pytest.raises(ConceptGraphContractError):
        package.decode_candidate(_without_repeated_node_evidence(enriched))


def test_c3_001_fact_pool_is_order_independent_and_checks_even_unselected_rows():
    package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = package, package.policy()
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000}]
    rows = [dict(ref="E1", source=f"a{i}", relation="supports", target=f"b{i}") for i in range(57)]
    rows[-1]["source"] = rows[0]["source"]
    assert len({row[k] for row in rows for k in ("source", "target")}) == 113
    candidate = package.decode_candidate(_assemble_facts({"facts": rows[:24]}, evidence, 1000))
    nodes, edges = service._validate_candidate(candidate, evidence, 1000)
    assert (len(nodes), len(edges)) == (48, 24)
    evidence.append({"evidenceId": SECOND, "timestampStartMs": 1500, "timestampEndMs": 2000})
    rows[-2]["ref"] = "E2"
    def assemble(values):
        return _assemble_facts({"facts": values}, evidence, 2000)
    chosen = assemble(rows)
    assert chosen == assemble(rows[::-1])
    nodes, edges = service._validate_candidate(package.decode_candidate(chosen), evidence, 2000)
    assert len(nodes) <= 48 and len(edges) == 24
    assert {n["evidenceIds"][0] for n in nodes} == {FIRST, SECOND}
    assert any(n["label"] == "b56" for n in nodes)
    for bad in (rows[0], dict(rows[0], ref="E3"), dict(rows[0], target="a0"), dict(rows[0], relation="invented")):
        with pytest.raises(ConceptGraphContractError):
            assemble(rows + [bad])
    dense = [dict(rows[0], source=f"x{i}", target=f"y{j}") for i in range(12) for j in range(10)]
    nodes, edges = service._validate_candidate(package.decode_candidate(assemble(dense)), evidence, 2000)
    assert len(edges) == 96 and len(nodes) <= 22
    with pytest.raises(ConceptGraphContractError) as error:
        assemble(dense * 3)
    assert error.value.diagnostic_stage == "wire_validation"


def test_c3_001_facts_require_exact_scope_and_valid_edges():
    package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = package, package.policy()
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    fact = dict(ref="E2", source="a", relation="supports", target="b")

    def assemble(rows):
        candidate = package.decode_candidate(_assemble_facts({"facts": rows}, evidence, 2000))
        return service._validate_candidate(candidate, evidence, 2000)

    nodes, edges = assemble([fact, dict(fact, target="c")])
    assert len(nodes) == 3 and len(edges) == 2
    assert all(n["seekMs"] == 1000 and n["evidenceIds"] == [SECOND] for n in nodes)
    assert all(e["evidenceIds"] == [SECOND] for e in edges)
    for bad in [dict(ref="E3"), dict(ref=1), dict(target="a"), dict(relation="guessed"),
                dict(source=" "), dict(evidenceIds=[FIRST]), {}]:
        with pytest.raises((ConceptGraphContractError, ConceptGraphError)):
            assemble([fact, dict(fact, **bad)])
    with pytest.raises(ConceptGraphError) as error:
        assemble([])
    assert error.value.code == "CONCEPT_EVIDENCE_INSUFFICIENT"


@pytest.mark.parametrize(("composed", "repeat_scope"), [("v4", False), ("v4", True), ("v6", False)], indirect=["composed"])
def test_actual_request_decode_publication_receipt_and_layout_reopen(composed, repeat_scope):
    core, app, client, session, task, status = composed
    package = app.media_concept_graph_service._package
    facts = package.root.name.endswith("-v6")
    if facts:
        core._answer_concept({"facts": [dict(ref="E1", source=f"a{i}", relation="supports", target=f"b{i}")
                                        for i in range(57)]})
    if repeat_scope:
        candidate = copy.deepcopy(core._DOUBLED.concept)
        for group in candidate["assertions"]:
            for node in group["nodes"]:
                node["evidenceIds"] = list(group["evidenceIds"])
        core._answer_concept(candidate)
    request = core._request_body(status)
    route = f"/v2/media/tasks/{task}/concept-representations"
    response = client.post(route, headers=session, json=request)
    assert response.status_code == 202, response.text
    operation = app.media_outline_task_store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "published", operation
    assert operation["cleanupState"] == "complete"
    assert core._DOUBLED.concept_sends == 1
    sent = core._DOUBLED.requests[-1]
    body = json.loads(sent)
    schema = body["tools"][0]["function"]["parameters"]
    assert schema["properties"]["facts" if facts else "assertions"]
    if facts:
        user = json.loads(body["messages"][1]["content"])
        assert user["candidateContract"] == schema
        assert schema["properties"]["facts"]["maxItems"] == 256
        assert user["evidence"][0]["ref"] == "E1"
        assert all(set(row) == {"ref", "text"} for row in user["evidence"])
    receipt = operation["receipt"]
    package = app.media_concept_graph_service._package
    assert receipt["requestSha256"] == hashlib.sha256(sent).hexdigest()
    assert receipt["systemPromptSha256"] == hashlib.sha256(body["messages"][0]["content"].encode()).hexdigest()
    assert receipt["transportSchemaSha256"] == (hashlib.sha256(canonical_bytes(schema)).hexdigest()
                                                if facts else package.transport_schema_sha256())
    assert receipt["inputSha256"] == operation["inputSha256"]
    assert receipt["httpAttempts"] == 1
    generation = operation["graphGenerationId"]
    graph_route = f"/v2/media/tasks/{task}/concept-generations/{generation}"
    graph = client.get(graph_route, headers=session).json()["data"]["graph"]
    assert (len(graph["nodes"]), len(graph["edges"])) == ((48, 24) if facts else (2, 1))
    assert graph["edges"][0]["evidenceIds"] == graph["nodes"][0]["evidenceIds"] == graph["nodes"][1]["evidenceIds"]
    layout = {"schemaVersion": "navia-concept-layout-request/v1", "taskId": task,
              "graphGenerationId": generation, "expectedLayoutPayloadSha256": None,
              "nodes": {n["nodeId"]: {"x": 10, "y": 20} for n in graph["nodes"]},
              "viewport": {"x": 0, "y": 0, "zoom": 1}}
    saved = client.patch(graph_route + "/layout", headers=session, json=layout)
    assert saved.status_code == 200, saved.text
    replay = client.post(route, headers=session, json=request)
    assert replay.status_code == 200
    assert replay.json()["data"]["operation"]["operationId"] == operation["operationId"]
    assert client.get(graph_route, headers=session).json()["data"]["graph"] == graph
    assert client.get(graph_route + "/layout", headers=session).json()["data"]["layout"] == saved.json()["data"]["layout"]
    assert core._DOUBLED.concept_sends == 1


def test_task_scoped_strict_wire_only_adds_disabled_thinking():
    service, recipient, evidence, _full, schema, old_bytes = _strict_qualification_fixture()
    service._package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    outbound = service.outbound({}, evidence, 3000)
    outbound["candidateContract"] = schema
    wire_bytes = service._request_bytes(outbound, recipient, strict=True)
    request = json.loads(wire_bytes)
    assert request.pop("thinking") == {"type": "disabled"}
    old_request = json.loads(old_bytes)
    old_request["messages"][0]["content"] = STRICT_ROUTE_SYSTEM_PROMPT
    assert canonical_bytes(request) == canonical_bytes(old_request)


def test_post_v106_strict_endpoint_prompt_is_the_only_wire_byte_delta():
    service, recipient, evidence, _full, schema, _ = _strict_qualification_fixture()
    service._package = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    outbound = service.outbound({}, evidence, 3000)
    outbound["candidateContract"] = schema
    request_bytes = service._request_bytes(outbound, recipient, strict=True)
    prompt = json.loads(request_bytes)["messages"][0]["content"]
    assert prompt == STRICT_ROUTE_SYSTEM_PROMPT
    previous_prompt = (
        'Use submit_concept_graph exactly once. Return only assertions grounded in the '
        'supplied evidence. For a node with no supported timestamp, set seekMs to '
        '"no_seek"; otherwise use the supported integer time in milliseconds. Cite only '
        'provided evidence IDs and use only the tool schema fields.'
    )
    assert prompt == previous_prompt + (
        ' For every edge, sourceKey and targetKey must verbatim reference two distinct '
        'candidateKey values declared in the nodes of the same assertion as that edge. '
        'Do not invent endpoints or reference nodes from another assertion. If the evidence '
        'does not support a graph, return status "insufficient" with an empty assertions array.'
    )
    prompt_bytes = json.dumps(prompt, ensure_ascii=False).encode()
    assert request_bytes.count(prompt_bytes) == 1
    restored = request_bytes.replace(prompt_bytes, json.dumps(previous_prompt, ensure_ascii=False).encode(), 1)
    # Captured from the approved baseline using this same synthetic strict fixture.
    assert hashlib.sha256(restored).hexdigest() == "214ddf370e2895b4b87adaadddf42b37561f0ecd616d99fcfeeb03fdb21db627"
    assert service._wire_digest_fields(True)["systemPromptSha256"] == hashlib.sha256(prompt.encode()).hexdigest()


@pytest.mark.parametrize("case", ["same_assertion", "undeclared", "cross_assertion", "self_edge", "insufficient"])
def test_post_v106_strict_endpoint_and_insufficient_controls(case):
    service, _, evidence, full, schema, _ = _strict_qualification_fixture()
    transport = StrictConceptGraphTransport(service._package, full)
    document = wire()
    group = document["assertions"][0]
    group["nodes"][1]["seekMs"] = "no_seek"
    if case == "undeclared":
        group["edges"][0]["targetKey"] = "B"  # Not the verbatim candidateKey "b".
    elif case == "cross_assertion":
        document["assertions"].append({
            "evidenceIds": [SECOND], "nodes": [group["nodes"].pop()], "edges": [],
        })
    elif case == "self_edge":
        group["edges"][0]["targetKey"] = "a"
    elif case == "insufficient":
        document.update(status="insufficient", assertions=[])

    original = copy.deepcopy(document)
    assert Draft202012Validator(schema).is_valid(document)
    if case in {"undeclared", "cross_assertion"}:
        with pytest.raises(ConceptGraphContractError, match="an edge endpoint does not exist in its assertion") as caught:
            transport.decode(document)
        assert caught.value.code == "CONCEPT_GRAPH_INVALID"
        assert caught.value.diagnostic_stage == "scope_expansion"
    else:
        candidate = transport.decode(document)
        if case == "same_assertion":
            assert candidate == service._package.decode_candidate(wire())
            nodes, edges = service._validate_candidate(candidate, evidence, 3000)
            assert (len(nodes), len(edges)) == (2, 1)
        elif case == "self_edge":
            with pytest.raises(ConceptGraphError, match="a self edge is refused"):
                service._validate_candidate(candidate, evidence, 3000)
        else:
            assert candidate == {"schemaVersion": "navia-concept-candidate/v1",
                                 "status": "insufficient", "nodes": [], "edges": []}
    assert document == original


def _pre_b_strict_confirmation(service, task):
    snapshot = service._input_snapshot(task)
    outbound, strict = service._route_outbound(
        task, snapshot["expected"], snapshot["evidence"], snapshot["durationMs"],
    )
    assert strict
    return canonical_bytes_sha({
        "schemaVersion": "navia-concept-input/v1",
        "expectedInput": snapshot["expected"],
        "outbound": outbound,
        **service._wire_digest_fields(True),
    })


@pytest.mark.parametrize("composed", ["v6"], indirect=True)
@pytest.mark.parametrize("case", ["eighth", "already_full", "revoked_before_dispatch", "tampered_wire", "incomplete"])
def test_strict_graph_route_uses_original_synthesis_budget(composed, monkeypatch, case):
    from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError

    core, app, client, session, task, original = composed
    service = app.media_concept_graph_service
    store = app.media_outline_task_store
    lineage = store.budget_lineage(task)
    synthesis = lineage["recipient"]
    assert original["recipient"] == synthesis
    route = f"/v2/media/tasks/{task}/concept-representations"
    adapter = DeepSeekStrictGroundedSynthesisProvider({
        "id": "offline-strict", "model": "deepseek-flash", "baseUrl": "https://api.deepseek.com",
        "apiKey": "synthetic-only",
    })
    recipient = recipient_snapshot(adapter)
    metadata = {"id": "offline-strict", "defaultModel": "deepseek-flash", "baseUrl": "https://api.deepseek.com"}
    captured = []

    def capture(provider_id):
        assert provider_id == metadata["id"]
        captured.append(provider_id)
        return {**metadata, "apiKey": "synthetic-only"}

    monkeypatch.setattr(app.settings_store, "verified_configuration",
                        lambda provider_id: metadata if provider_id == metadata["id"] else None)
    monkeypatch.setattr(app.settings_store, "provider_credential_snapshot", capture)
    candidate = copy.deepcopy(core._DOUBLED.concept)
    for node in candidate["assertions"][0]["nodes"]:
        if node["seekMs"] is None:
            node["seekMs"] = "no_seek"
    core._answer_concept(candidate)
    expected = original["expectedInput"]
    permit = dict(
        source_identity=expected["sourceIdentity"], generation_id=expected["semanticGenerationId"],
        evidence_sha256=expected["evidenceCatalogSha256"],
        derivative_sha256=expected["derivativeSha256"],
        synthesis_recipient_sha256=synthesis["providerConfigSha256"], recipient=recipient,
        expires_at=datetime.now(UTC) + timedelta(minutes=5),
    )
    if case == "eighth":
        for bad in ({**permit, "source_identity": "foreign-source"},
                    {**permit, "derivative_sha256": "0" * 64},
                    {**permit, "expires_at": datetime.now(UTC)}):
            with pytest.raises(MediaTaskStoreError, match="graph route"):
                store.authorize_strict_concept_route(task, **bad)
        assert store.concept_recipient(task) == synthesis and captured == []
    store.authorize_strict_concept_route(task, **permit)
    if case == "eighth":
        reopened = MediaTaskStore(store.db_path)
        try:
            assert reopened.uses_strict_concept_route(task) and reopened.concept_recipient(task) is None
            with pytest.raises(MediaTaskStoreError, match="graph route is already bound"):
                reopened.authorize_strict_concept_route(task, **permit)
        finally:
            reopened.close()
    prior_status = client.get(route, headers=session).json()["data"]["status"]
    assert prior_status["availability"]["canGenerate"] is True
    # Debit synthetic prior synthesis attempts through the real store and durable
    # journal. These are reservation witnesses, not claimed HTTP observations.
    journal = service._journal_factory(task)
    root_sha256 = hashlib.sha256(str(service._private_root).encode()).hexdigest()
    target = 8 if case == "already_full" else 7
    while journal.state().count < target:
        intent = store.create_send_intent(
            task_id=task, lineage_id=lineage["lineageId"], purpose="synthesis", operation_id=None,
            recipient_sha256=synthesis["providerConfigSha256"], request_sha256="b" * 64,
            owner_pid=None, owner_start=None,
        )
        pin = journal.continuity_pin(task_id=task, lineage_id=lineage["lineageId"], root_sha256=root_sha256)
        store.admit_send(
            intent["intentId"],
            append=lambda previous, sequence: journal.continuity_append(
                pin, intent["intentId"], expected_previous_intent_id=previous, expected_sequence=sequence,
            ),
        )
    status = client.get(route, headers=session).json()["data"]["status"]
    assert status["recipient"] == recipient
    assert store.budget_lineage(task)["recipient"] == synthesis
    if case == "already_full":
        assert status["availability"] == {"canGenerate": False, "failureCode": "CONCEPT_BUDGET_EXHAUSTED"}
        refused = client.post(route, headers=session, json=core._request_body(prior_status))
        assert refused.status_code == 409 and refused.json()["error"]["code"] == "CONCEPT_BUDGET_EXHAUSTED"
        assert captured == [] and core._DOUBLED.concept_sends == 0
        assert journal.state().count == 8
        return
    assert status["availability"]["canGenerate"] is True
    assert client.post(route, headers=session, json=core._request_body(original)).status_code == 403
    assert captured == [] and journal.state().count == 7
    old_confirmation = _pre_b_strict_confirmation(service, task)
    assert status["confirmationInputSha256"] != old_confirmation
    old_body = core._request_body(status)
    old_body["confirmation"]["inputSha256"] = old_confirmation
    refused = client.post(route, headers=session, json=old_body)
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "CONCEPT_CONFIRMATION_INVALID"
    assert store.concept_operation_for_key(task, old_body["idempotencyKey"]) is None
    assert captured == [] and core._DOUBLED.concept_sends == 0 and journal.state().count == 7

    if case == "revoked_before_dispatch":
        read = DeepSeekStrictGroundedSynthesisProvider._read_concept_response

        async def revoke_after_admission(self, **kwargs):
            assert journal.state().count == 8
            await asyncio.sleep(0)
            store.revoke_strict_concept_route(task)
            return await read(self, **kwargs)

        monkeypatch.setattr(DeepSeekStrictGroundedSynthesisProvider, "_read_concept_response", revoke_after_admission)
    if case == "tampered_wire":
        execute = service.execute

        async def execute_tampered(task_id, operation_id, provider, prepared):
            wire = json.loads(prepared["requestBytes"])
            del wire["thinking"]
            replacement = canonical_bytes(wire)
            await execute(task_id, operation_id, provider, {
                **prepared, "requestBytes": replacement, "requestSha256": hashlib.sha256(replacement).hexdigest(),
            })

        monkeypatch.setattr(service, "execute", execute_tampered)
    if case == "incomplete":
        core._DOUBLED.concept_body = canonical_bytes({"choices": [{"finish_reason": "length", "message": {"tool_calls": [
            {"function": {"name": "submit_concept_graph", "arguments": json.dumps(candidate)}},
        ]}}]})
    serialized = []
    serialize = service._request_bytes

    def observe_serialization(outbound, recipient, *, strict=False):
        assert strict
        serialized.append(serialize(outbound, recipient, strict=strict))
        return serialized[-1]

    monkeypatch.setattr(service, "_request_bytes", observe_serialization)
    body = core._request_body(status)
    response = client.post(route, headers=session, json=body)
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_key(task, body["idempotencyKey"])
    assert captured == [metadata["id"]] and len(serialized) == 1
    assert operation["recipientSnapshot"] == recipient
    assert store.budget_lineage(task)["recipient"] == synthesis
    intent = store.last_committed_intent(task, lineage["lineageId"])
    if case == "tampered_wire":
        assert core._DOUBLED.concept_sends == 0 and journal.state().count == intent["admittedSequence"] == 7
        assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_STALE_BINDING"
        assert store.concept_objects(task) == []
        return
    assert journal.state().count == intent["admittedSequence"] == 8
    if case == "revoked_before_dispatch":
        assert core._DOUBLED.concept_sends == 0 and operation["state"] == "failed"
        reopened = MediaTaskStore(store.db_path)
        try:
            assert reopened.concept_recipient(task) is None
            assert reopened.last_committed_intent(task, lineage["lineageId"])["admittedSequence"] == 8
        finally:
            reopened.close()
        return
    if case == "incomplete":
        assert core._DOUBLED.concept_sends == 1 and operation["state"] == "failed"
        assert operation["failureCode"] == "CONCEPT_GRAPH_INVALID" and store.concept_objects(task) == []
        return
    assert core._DOUBLED.concept_sends == 1 and operation["state"] == "published", (
        operation["failureCode"], operation["receipt"], operation["counters"],
    )
    assert core._DOUBLED.urls[-1] == "https://api.deepseek.com/beta/chat/completions"
    assert core._DOUBLED.requests[-1] == serialized[0]
    assert json.loads(serialized[0])["thinking"] == {"type": "disabled"}
    assert operation["receipt"]["requestSha256"] == intent["requestSha256"] == hashlib.sha256(serialized[0]).hexdigest()
    assert operation["receipt"]["recipient"] == recipient
    assert operation["receipt"]["transportSchemaSha256"] == canonical_bytes_sha(
        json.loads(core._DOUBLED.requests[-1])["tools"][0]["function"]["parameters"]
    )
    replay = client.post(route, headers=session, json=body)
    assert replay.status_code == 200 and replay.json()["data"]["operation"]["operationId"] == operation["operationId"]
    assert core._DOUBLED.concept_sends == 1 and journal.state().count == 8 and len(serialized) == 1


def canonical_bytes_sha(value):
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


@pytest.mark.parametrize("composed", [("v6", "BV1HTbi6LERi")], indirect=True)
@pytest.mark.parametrize("case", ["valid", "stale_confirmation", "foreign_derivative", "foreign_run", "wrong_synthesis", "wrong_peer"])
def test_sealed_graph_preview_handoff_uses_owned_pipe(composed, monkeypatch, case):
    from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
    from navia_runtime.modules.media_companion.comprehension.strict_graph_preview import StrictGraphPreview

    core, app, client, session, task, original = composed
    service = app.media_concept_graph_service
    store = app.media_outline_task_store
    run = "gc-b6b-20261210T010000Z"
    recipient = recipient_snapshot(DeepSeekStrictGroundedSynthesisProvider({
        "id": "hpreview-deepseek-graph", "model": "deepseek-flash", "baseUrl": "https://api.deepseek.com",
    }))
    preview = StrictGraphPreview(json.dumps({
        "runId": run, "stopAtMs": int((datetime.now(UTC) + timedelta(minutes=5)).timestamp() * 1000),
        "recipient": recipient, "synthesisRecipientSha256": original["recipient"]["providerConfigSha256"],
    }), service, store)
    monkeypatch.setattr(app, "_strict_graph_preview", preview)
    expected = dict(original["expectedInput"])
    if case == "foreign_derivative":
        expected["derivativeSha256"] = "b" * 64
    handoff = {"runId": run if case != "foreign_run" else "gc-b6b-20261210T010001Z",
               "expectedInput": expected,
               "synthesisRecipientSha256": "0" * 64 if case == "wrong_synthesis" else original["recipient"]["providerConfigSha256"],
               "apiKey": "sk-synthetic_01234567890123456789", "postApprovalToken": "a" * 64}
    parent, child = socket.socketpair()
    before = service._journal_factory(task).state().count
    with parent:
        if case == "wrong_peer":
            with pytest.raises(ValueError, match="Invalid strict graph preview owner"):
                preview.start(child.detach(), parent_pid=os.getpid() + 1)
            assert store.concept_recipient(task) == original["recipient"]
            assert service._journal_factory(task).state().count == before
            return
        preview.start(child.detach(), parent_pid=os.getpid())
        parent.settimeout(3)
        parent.sendall(canonical_bytes(handoff) + b"\n")
        with parent.makefile("rb") as reader:
            assert json.loads(reader.readline(64)) == {"installed": case in {"valid", "stale_confirmation"}}
            assert reader.read(1) == b""
    route = f"/v2/media/tasks/{task}/concept-representations"
    status = client.get(route, headers=session).json()["data"]["status"]
    if case not in {"valid", "stale_confirmation"}:
        assert status == original and core._DOUBLED.concept_sends == 0
        return
    assert status["recipient"] == recipient and status["availability"]["canGenerate"]
    assert preview.configuration(original["recipient"]) is None
    assert client.post(route, headers=session, json=core._request_body(original)).status_code == 403
    candidate = copy.deepcopy(core._DOUBLED.concept)
    for node in candidate["assertions"][0]["nodes"]:
        if node["seekMs"] is None:
            node["seekMs"] = "no_seek"
    core._answer_concept(candidate)
    body = core._request_body(status)
    release = {**session, "x-navia-preview-graph-release": handoff["postApprovalToken"]}
    if case == "stale_confirmation":
        admissions = []
        request_generation = service.request_generation

        def observe_admission(task_id, body, **kwargs):
            admissions.append(task_id)
            return request_generation(task_id, body, **kwargs)

        monkeypatch.setattr(service, "request_generation", observe_admission)
        stale = core._request_body(status)
        stale["confirmation"]["inputSha256"] = _pre_b_strict_confirmation(service, task)
        refused = client.post(route, headers=release, json=stale)
        assert refused.status_code == 403 and refused.json()["error"]["code"] == "CONCEPT_CONFIRMATION_INVALID"
        assert admissions == [task]
        spent = client.post(route, headers=release, json=body)
        assert spent.status_code == 403 and spent.json()["error"]["code"] == "CONCEPT_CONFIRMATION_INVALID"
        assert admissions == [task]
        assert store.concept_operation_for_key(task, stale["idempotencyKey"]) is None
        assert service._journal_factory(task).state().count == before and core._DOUBLED.concept_sends == 0
        return
    other = route.replace(task, "media_task_" + "b" * 32)
    assert client.post(other, headers=release, json=body).status_code == 403
    assert client.post(route, headers=session, json=body).status_code == 403
    assert client.post(route, headers=release, json=body).status_code == 202
    assert client.post(route, headers=release, json=body).status_code == 403
    operation = store.concept_operation_for_key(task, body["idempotencyKey"])
    assert operation["state"] == "published" and operation["receipt"]["recipient"] == recipient
    assert service._journal_factory(task).state().count == before + 1 and core._DOUBLED.concept_sends == 1


def test_prepared_encoding_tamper_refuses_before_any_graph_http(composed):
    core, app, _client, _session, task, status = composed
    service = app.media_concept_graph_service
    operation, created, provider, prepared, _reply = service.request_generation(task, core._request_body(status), session_facts={})
    assert created and prepared["candidateEncoding"] == SCOPED_CANDIDATE_ENCODING
    prepared["candidateEncoding"] = "flat_candidate_v1"
    asyncio.run(service.execute(task, operation["operationId"], provider, prepared))
    failed = app.media_outline_task_store.concept_operation(operation["operationId"])
    assert failed["state"] == "failed" and failed["failureCode"] == "CONCEPT_STALE_BINDING"
    assert core._DOUBLED.concept_sends == 0


def test_flat_model_answer_under_scoped_package_is_not_repaired_or_retried(composed):
    core, app, client, session, task, status = composed
    core._answer_concept(core._concept_candidate())
    request = core._request_body(status)
    response = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=request)
    assert response.status_code == 202
    operation = app.media_outline_task_store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == "complete"
    assert app.media_outline_task_store.concept_objects(task) == []
    assert core._DOUBLED.concept_sends == 1


@pytest.mark.parametrize("composed", ["v6"], indirect=True)
def test_post_v96_late_bad_node_refuses_entire_publication(composed):
    core, app, client, session, task, status = composed
    valid = copy.deepcopy(core._DOUBLED.concept)
    owner = app.media_concept_graph_service
    assert len(owner._package.decode_candidate(valid)["nodes"]) == 2

    invalid = copy.deepcopy(valid)
    later = invalid["assertions"][0]["nodes"][1]
    del later["seekMs"]
    later["unexpected"] = "not a fourth wire field"
    assert invalid["assertions"][0]["nodes"][0] == valid["assertions"][0]["nodes"][0]
    core._answer_concept(invalid)
    request = core._request_body(status)
    route = f"/v2/media/tasks/{task}/concept-representations"
    before = app.media_outline_task_store.concept_objects(task)
    assert before == []
    assert client.post(route, headers=session, json=request).status_code == 202
    operation = app.media_outline_task_store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == "complete" and core._DOUBLED.concept_sends == 1
    assert operation.get("graphGenerationId") is None
    assert app.media_outline_task_store.concept_objects(task) == before


@pytest.fixture(scope="module")
def scoped_v8():
    return ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v8")


@pytest.mark.parametrize("seek", [pytest.param(500, id="integer"), pytest.param(500.0, id="integral-float")])
def test_scoped_v8_exact_v6_output_and_unchanged_schemas(scoped_v8, seek):
    v6 = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    assert scoped_v8.candidate_encoding() == NODE_ROW_ENCODING
    assert scoped_v8.policy()["modelWireSchemaVersion"] == NODE_ROW_VERSION
    assert scoped_v8.policy()["conceptTransportProfiles"] == v6.policy()["conceptTransportProfiles"]
    assert scoped_v8.system_prompt_sha256() != v6.system_prompt_sha256()
    for name in APPROVED_PACKAGE_SCHEMAS:
        if name != "transport.schema.json":
            assert (scoped_v8.root / name).read_bytes() == (v6.root / name).read_bytes(), name

    objects = wire(SECOND, FIRST)
    objects["assertions"][0]["nodes"][0]["seekMs"] = seek
    second_group = copy.deepcopy(wire(FIRST, SECOND)["assertions"][0])
    for node, key in zip(second_group["nodes"], ("c", "d")):
        node.update(candidateKey=key, label=f"Synthetic node {key}")
    second_group["edges"][0].update(sourceKey="d", targetKey="c", relation="contradicts")
    objects["assertions"].append(second_group)
    rows = node_row_wire(objects)
    original = copy.deepcopy(rows)
    assert canonical_bytes(scoped_v8.decode_candidate(rows)) == canonical_bytes(v6.decode_candidate(objects))
    assert canonical_bytes(validate(scoped_v8, rows)) == canonical_bytes(validate(v6, objects))
    assert rows == original


@pytest.mark.parametrize("composed", ["v8"], indirect=True)
def test_scoped_v8_guided_route_binds_frozen_schema_and_prompt(composed):
    core, app, client, session, task, status = composed
    package = app.media_concept_graph_service._package
    store = app.media_outline_task_store
    request = core._request_body(status)
    assert client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=request).status_code == 202
    operation = store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "published" and operation["cleanupState"] == "complete"
    assert operation["graphGenerationId"] and core._DOUBLED.concept_sends == 1

    sent = core._DOUBLED.requests[-1]
    body = json.loads(sent)
    tool, = body["tools"]
    assert tool["type"] == "function"
    assert tool["function"]["name"] == "submit_concept_graph"
    assert "strict" not in tool["function"] and {"tool_choice", "response_format"}.isdisjoint(body)
    assert body["stream"] is False
    system, user = body["messages"]
    assert system == {"role": "system", "content": package.system_prompt()}
    assert user["role"] == "user"
    schema_bytes = (package.root / "transport.schema.json").read_bytes()
    frozen_schema = json.loads(schema_bytes)
    schema = tool["function"]["parameters"]
    assert schema == strip_annotations(frozen_schema) == json.loads(user["content"])["candidateContract"]
    assert schema["properties"]["schemaVersion"]["const"] == NODE_ROW_VERSION
    row = schema["properties"]["assertions"]["items"]["properties"]["nodes"]["items"]
    v6 = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    v6_node = v6.transport_schema()["properties"]["assertions"]["items"]["properties"]["nodes"]["items"]
    assert row["type"] == "array" and row["minItems"] == 4 and row["items"] is False
    assert row["prefixItems"] == [strip_annotations(v6_node["properties"][field]) for field in NODE_FIELDS]
    assert operation["receipt"]["requestSha256"] == hashlib.sha256(sent).hexdigest()
    assert operation["receipt"]["systemPromptSha256"] == hashlib.sha256(system["content"].encode()).hexdigest()
    assert operation["receipt"]["transportSchemaSha256"] == hashlib.sha256(schema_bytes).hexdigest()
    assert operation["receipt"]["httpAttempts"] == 1


def assert_no_graph_artifacts(owner, task):
    for directory in ("concept-staging", "concept-generations"):
        root = owner._private_root / directory / task
        assert not [path for path in root.rglob("*") if not path.is_dir()], root


@pytest.mark.parametrize("composed", ["v8"], indirect=True)
@pytest.mark.parametrize(("fault", "stage", "failure"), [
    ("short", "wire_validation", "candidate_schema"),
    ("long", "wire_validation", "candidate_schema"),
    ("legacy_object", "wire_validation", "candidate_schema"),
    ("boolean_seek", "wire_validation", "candidate_schema"),
    ("fractional_seek", "wire_validation", "candidate_schema"),
    ("swapped_kind_and_label", "wire_validation", "candidate_schema"),
    ("duplicate_key", "scope_expansion", "node_key_duplicate"),
    ("cross_assertion_endpoint", "scope_expansion", "edge_endpoint"),
    ("unknown_evidence", "final_candidate", "node_reference"),
    ("seek_outside_evidence", "final_candidate", "node_seek"),
])
def test_scoped_v8_route_refuses_entire_candidate_without_retry(composed, fault, stage, failure):
    core, app, client, session, task, status = composed
    owner, store = app.media_concept_graph_service, app.media_outline_task_store
    valid = copy.deepcopy(core._DOUBLED.concept)
    assert len(owner._package.decode_candidate(valid)["nodes"]) == 2
    invalid = copy.deepcopy(valid)
    group = invalid["assertions"][0]
    first, later = group["nodes"]
    if fault == "short":
        later.pop()
    elif fault == "long":
        later.append(None)
    elif fault == "legacy_object":
        group["nodes"][1] = dict(zip(NODE_FIELDS, later))
    elif fault == "boolean_seek":
        later[3] = True
    elif fault == "fractional_seek":
        later[3] = 500.5
    elif fault == "swapped_kind_and_label":
        later[1], later[2] = later[2], later[1]
    elif fault == "duplicate_key":
        later[0] = first[0]
    elif fault == "cross_assertion_endpoint":
        invalid["assertions"].append({"evidenceIds": group["evidenceIds"][:], "nodes": [group["nodes"].pop()], "edges": []})
    elif fault == "unknown_evidence":
        group["evidenceIds"][1] = "mtr_" + "0" * 32
    else:
        assert fault == "seek_outside_evidence"
        later[3] = 86_400_000
    assert group["nodes"][0] == valid["assertions"][0]["nodes"][0]

    core._answer_concept(invalid)
    request = core._request_body(status)
    assert store.concept_objects(task) == []
    assert_no_graph_artifacts(owner, task)
    assert client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=request).status_code == 202
    operation = store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == "complete" and core._DOUBLED.concept_sends == 1
    assert operation.get("graphGenerationId") is None and store.concept_objects(task) == []
    assert_no_graph_artifacts(owner, task)
    diagnostic = owner._private_root / "diagnostics" / task / f"concept-{operation['operationId']}.json"
    facts = json.loads(diagnostic.read_bytes())["failure"]
    assert (facts["validationStage"], facts["failureClass"]) == (stage, failure)


def test_scoped_v8_refuses_legacy_strict_profile_before_serializing(scoped_v8):
    v6 = ConceptGraphContractPackage(ROOT / "gc-c3-concept-graph-scoped-v6")
    mode = "deepseek_beta_strict_tool_v1"
    recipient = {"structureMode": mode, "modelId": "synthetic-strict-model"}
    assert scoped_v8.policy()["conceptTransportProfiles"][mode] == mode
    assert v6.concept_transport_profile(recipient) == mode
    service = object.__new__(ConceptGraphService)
    service._package, service._policy = scoped_v8, scoped_v8.policy()
    outbound = service.outbound({}, [], 2000)
    with pytest.raises(ConceptGraphContractError, match="not qualified for the node row wire"):
        scoped_v8.concept_transport_profile(recipient)
    with pytest.raises(ConceptGraphContractError, match="not qualified for the node row wire"):
        service._request_bytes(outbound, recipient)


@pytest.mark.parametrize("composed", ["v8"], indirect=True)
def test_scoped_v8_strict_recipient_ineligible_and_refused_before_send(composed, monkeypatch):
    core, app, client, session, task, guided_status = composed
    owner, store = app.media_concept_graph_service, app.media_outline_task_store
    assert guided_status["availability"]["canGenerate"] is True
    strict_id = "provider_synthetic_strict"
    real_configuration = app.settings_store.verified_configuration
    real_lineage = store.budget_lineage

    def verified_configuration(provider_id):
        if provider_id == strict_id:
            return {"defaultModel": "deepseek-chat", "baseUrl": "https://strict.example.test/v1"}
        return real_configuration(provider_id)

    def capture_unexpected(_recipient):
        pytest.fail("an unqualified strict recipient reached provider capture")

    # Replace only the verified metadata and recipient pin, not the journal or budget witness.
    monkeypatch.setattr(app.settings_store, "verified_configuration", verified_configuration)
    recipient = app._concept_graph_recipient_configuration({
        "providerId": strict_id, "endpointClass": "deepseek_strict_tool",
    })
    assert recipient["structureMode"] == "deepseek_beta_strict_tool_v1"

    def strict_lineage(task_id):
        lineage = real_lineage(task_id)
        return {**lineage, "recipient": recipient} if task_id == task else lineage

    monkeypatch.setattr(store, "budget_lineage", strict_lineage)
    monkeypatch.setattr(owner, "_provider_factory", capture_unexpected)
    snapshot = owner._input_snapshot(task)
    outbound = owner.outbound(snapshot["expected"], snapshot["evidence"], snapshot["durationMs"])
    digest = owner.confirmation_input_sha256(snapshot["expected"], outbound)
    requests_before = len(core._DOUBLED.requests)

    route = f"/v2/media/tasks/{task}/concept-representations"
    response = client.get(route, headers=session)
    assert response.status_code == 200
    status = response.json()["data"]["status"]
    code = "CONCEPT_PROVIDER_UNAVAILABLE"
    assert status["state"] == "absent" and status["recipient"] == recipient
    assert status["availability"] == {"canGenerate": False, "failureCode": code}
    assert status["confirmationInputSha256"] is None

    # Submit a correctly bound request anyway so confirmation cannot mask the transport refusal.
    request = core._request_body({**status, "confirmationInputSha256": digest})
    response = client.post(route, headers=session, json=request)
    assert response.status_code == 409 and response.json()["error"]["code"] == code
    assert store.concept_operation_for_key(task, request["idempotencyKey"]) is None
    assert store.concept_objects(task) == []
    assert_no_graph_artifacts(owner, task)
    assert core._DOUBLED.concept_sends == 0 and len(core._DOUBLED.requests) == requests_before


@pytest.mark.parametrize(("fault", "failure_class"), [
    ("missing_label", "candidate_schema"), ("duplicate_key", "node_key_duplicate"),
    ("cross_group", "edge_endpoint"), ("out_of_citation", "node_seek"),
    ("malformed_envelope", "choice_count"),
])
def test_wire_refusal_uses_wire_oracle_and_closed_reason(composed, fault, failure_class):
    core, app, client, session, task, status = composed
    document = copy.deepcopy(core._DOUBLED.concept)
    group = document["assertions"][0]
    if fault == "missing_label":
        del group["nodes"][0]["label"]
        group["nodes"][0]["private-forbidden-field"] = "/private/fake-secret"
    elif fault == "duplicate_key":
        group["nodes"][1]["candidateKey"] = group["nodes"][0]["candidateKey"]
    elif fault == "out_of_citation":
        group["nodes"][0]["seekMs"] = 999999
    elif fault == "malformed_envelope":
        core._DOUBLED.concept_body = b'{"choices":[],"not-public":"fixture-secret"}'
    else:
        second = copy.deepcopy(group)
        for node in second["nodes"]: node["candidateKey"] += "2"
        second["edges"] = []
        document["assertions"].append(second)
        group["edges"][0]["targetKey"] = "a2"
    core._answer_concept(document)
    request = core._request_body(status)
    response = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=request)
    assert response.status_code == 202
    operation = app.media_outline_task_store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == "complete" and core._DOUBLED.concept_sends == 1
    private = app.media_concept_graph_service._private_root
    payload = json.loads((private / "diagnostics" / task / ("concept-" + operation["operationId"] + ".json")).read_bytes())
    facts = payload["failure"]
    assert facts["failureClass"] == failure_class
    assert facts["validationStage"] == {
        "missing_label": "wire_validation",
        "duplicate_key": "scope_expansion",
        "cross_group": "scope_expansion",
        "out_of_citation": "final_candidate",
        "malformed_envelope": "response_unpack",
    }[fault]
    if fault == "missing_label":
        assert facts["violations"]
        assert all(v["location"][:1] == ["assertions"] for v in facts["violations"])
        assert not any(v["keyword"] in {"oneOf", "const"} for v in facts["violations"])
    else:
        assert facts["violations"] == []
    encoded = json.dumps(payload)
    assert "fake-secret" not in encoded and "private-forbidden-field" not in encoded and "fixture-secret" not in encoded
    assert "minimax-openai-vision" not in encoded


def test_publication_byte_cap_refusal_uses_its_own_stage(composed, monkeypatch):
    core, app, client, session, task, status = composed
    owner = app.media_concept_graph_service
    monkeypatch.setattr(owner, "_policy", {**owner._policy, "maxGraphArtifactBytes": 1})
    request = core._request_body(status)
    response = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=request)
    assert response.status_code == 202
    operation = app.media_outline_task_store.concept_operation_for_key(task, request["idempotencyKey"])
    assert operation["state"] == "failed" and operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == "complete" and core._DOUBLED.concept_sends == 1
    assert app.media_outline_task_store.concept_objects(task) == []
    payload = json.loads((owner._private_root / "diagnostics" / task / ("concept-" + operation["operationId"] + ".json")).read_bytes())
    assert payload["failure"] == {"validationStage": "publication_validation", "failureClass": "graph_size",
                                  "nodeCount": 2, "edgeCount": 1, "violations": []}


def test_final_flat_witness_diagnostic_keeps_original_oracle(package, tmp_path):
    candidate = package.decode_candidate(wire())
    candidate["nodes"][1]["evidenceIds"] = [FIRST]
    service = object.__new__(ConceptGraphService)
    service._package, service._private_root = package, tmp_path
    evidence = [{"evidenceId": FIRST, "timestampStartMs": 0, "timestampEndMs": 1000},
                {"evidenceId": SECOND, "timestampStartMs": 1000, "timestampEndMs": 2000}]
    with pytest.raises(ConceptGraphError) as caught:
        service._validate_candidate(candidate, evidence, 2000)
    task, operation = "media_task_" + uuid.uuid4().hex, str(uuid.uuid4())
    service._record_failure_diagnostic(task, operation, caught.value, candidate, validation_stage="final_candidate")
    facts = json.loads((tmp_path / "diagnostics" / task / ("concept-" + operation + ".json")).read_bytes())["failure"]
    assert facts == {"failureClass": "edge_witness", "nodeCount": 2, "edgeCount": 1, "violations": [], "validationStage": "final_candidate"}
