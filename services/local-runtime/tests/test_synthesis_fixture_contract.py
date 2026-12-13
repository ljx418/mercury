from __future__ import annotations

import hashlib

import pytest

from synthesis_provider_fixtures import observed_synthesis_double


def test_modeled_wire_is_observed_before_the_answer_without_rewriting_it():
    events = []
    answer = object()

    @observed_synthesis_double(provider_id="owned-provider", model_id="owned-model")
    class Provider:
        def synthesize_v2(self, **kwargs):
            events.append("body")
            return answer

    provider = Provider()
    provider.bind_attempt_observer(lambda sha: events.append(sha))
    assert provider.synthesize_v2(title="synthetic", evidence=[]) is answer
    assert events == [hashlib.sha256(provider.fixture_wire_requests[0]).hexdigest(), "body"]
    assert provider.provider["id"] == "owned-provider"
    assert provider.provider["baseUrl"].startswith("https://")
    assert provider.provider_outbound_http_attempts == 1


def test_failed_durable_observer_never_executes_the_doubled_body():
    events = []

    @observed_synthesis_double()
    class Provider:
        def synthesize_v2(self, **kwargs):
            events.append("body")

    def refused(sha):
        assert len(sha) == 64
        raise OSError("synthetic durable refusal")

    provider = Provider()
    provider.bind_attempt_observer(refused)
    with pytest.raises(OSError, match="durable refusal"):
        provider.synthesize_v2(evidence=[])
    assert events == []
    assert provider.fixture_wire_requests == []


def test_nested_repair_delegation_does_not_double_count_one_send():
    @observed_synthesis_double()
    class Provider:
        def synthesize_v2(self, **kwargs):
            return "unchanged"

        def repair_v2(self, **kwargs):
            return self.synthesize_v2(**kwargs)

    observed = []
    provider = Provider()
    provider.bind_attempt_observer(observed.append, 7)
    assert provider.repair_v2(evidence=[]) == "unchanged"
    assert len(observed) == provider.provider_outbound_http_attempts == 1
    assert provider._fixture_baseline == 7


def test_explicit_two_send_fixture_keeps_each_request_digest_and_order():
    @observed_synthesis_double(sends={"synthesize": 2})
    class Provider:
        def synthesize(self, **kwargs):
            return "authored-answer"

    observed = []
    provider = Provider()
    provider.bind_attempt_observer(observed.append)
    assert provider.synthesize(evidence=[]) == "authored-answer"
    assert observed == [hashlib.sha256(wire).hexdigest() for wire in provider.fixture_wire_requests]
    assert len(set(observed)) == provider.provider_outbound_http_attempts == 2


def test_unbound_fixture_refuses_instead_of_inventing_an_attempt():
    @observed_synthesis_double()
    class Provider:
        def synthesize_v2(self, **kwargs):
            raise AssertionError("the body must not run")

    with pytest.raises(AssertionError, match="not bound"):
        Provider().synthesize_v2(evidence=[])
