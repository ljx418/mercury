from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys

import pytest


sys.path.insert(0, str(Path(__file__).resolve().parent))

# The Runtime app creates PROCESS GLOBAL SQLite stores, sandboxes and caches
# at IMPORT time.  This module NEVER rebinds the global environment during
# collection: the canonical conftest (or an existing legal bootstrap) owns
# the roots and this module only REUSES and VERIFIES that owner.  Only when
# no owner exists at all does the shared test-only protocol bind a NEW
# owned root, and it does so BEFORE the app is imported.
from runtime_test_isolation import canonical_conftest_root, ensure_runtime_isolation, installed_operator_code, operator_bootstrap_state, qualified_guard_state, remove_runtime_isolation, run_isolated_child  # noqa: E402

RUNTIME_ISOLATION = ensure_runtime_isolation(
    prefix="navia-runtime-profile-isolation-", label="test_v1_5_runtime_profile")


@pytest.fixture(scope="session", autouse=True)
def _the_owned_root_is_removed():
    """The owned root of THIS module is removed without ignoring failures."""
    yield
    remove_runtime_isolation(RUNTIME_ISOLATION, label="test_v1_5_runtime_profile")

from fastapi.testclient import TestClient  # noqa: E402

import navia_runtime.app as app_module  # noqa: E402
from navia_runtime.modules.agent_loop.runtime.pi_sidecar_client import PiSidecarError  # noqa: E402
from navia_runtime.runtime_profile import detect_deferred_intent  # noqa: E402


client = TestClient(app_module.app)
ROOT = Path(__file__).resolve().parents[3]
RUNTIME_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
LEGACY_TOOL_DISABLED_COPY = [
    "该工具在 V1.2 中默认禁用",
    "V1.2 默认禁用",
    "default disabled in V1.2",
    "tool disabled in V1.2",
]
# The page topic question of the W7 defect. It is NOT reworded: the product
# must stop refusing it because the bound page talks about 新闻.
GROUNDED_NEWS_QUESTION = "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。"


@pytest.fixture(autouse=True)
def _no_sidecar_socket(monkeypatch) -> None:
    """The page context path must never depend on a live Pi sidecar."""

    def unavailable():
        raise PiSidecarError("sidecar down")

    monkeypatch.setattr(app_module.pi_sidecar_client, "health", unavailable)


def setup_function() -> None:
    app_module.settings_store.clear()
    app_module.event_store.events.clear()
    app_module.event_stream.drain()
    app_module.session_store.sessions.clear()
    app_module.session_store.pages.clear()


def parse_sse(text: str) -> list[dict[str, object]]:
    return [json.loads(line.removeprefix("data: ")) for line in text.splitlines() if line.startswith("data: ")]


def is_local_deferred(events: list[dict[str, object]]) -> bool:
    """The local capability boundary, read from the STRUCTURED events only."""
    for event in events:
        data = event.get("data")
        if not isinstance(data, dict):
            continue
        if data.get("status") == "deferred" or data.get("to") == "capability_boundary":
            return True
    return False


def create_session() -> str:
    response = client.post("/v1/sessions", json={"client": "chrome-extension", "metadata": {"source": "test"}})
    assert response.status_code == 200
    return response.json()["data"]["session_id"]


def bind_page(session_id: str) -> None:
    sample = json.loads((ROOT / "docs/active/project/contracts/samples/page-context-article.json").read_text())
    sample["session_id"] = session_id
    response = client.post("/v1/page/context", json=sample)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "accepted"


def test_settings_generates_default_runtime_profiles_for_legacy_state() -> None:
    response = client.get("/v1/settings")
    data = response.json()["data"]

    assert response.status_code == 200
    assert data["defaultProfile"] == "chat"
    assert data["profiles"]["chat"]["profile"] == "chat"
    assert data["coreProvider"] == "piagent"
    assert data["chatProvider"]["coreProvider"] == "piagent"
    assert data["profiles"]["chat"]["coreProvider"] == "piagent"
    assert data["profiles"]["chat"]["enabled"] is True
    assert data["profiles"]["chat"]["toolPolicy"]["mode"] == "disabled"
    assert data["profiles"]["chat"]["toolPolicy"]["allowedTools"] == []
    assert data["profiles"]["agent"]["profile"] == "agent"
    assert data["profiles"]["agent"]["toolPolicy"]["mode"] == "disabled"


def test_deferred_weather_intent_returns_boundary_message_without_tools() -> None:
    session_id = create_session()

    response = client.post(
        "/v1/chat/stream",
        json={
            "session_id": session_id,
            "message": "今天北京天气怎么样？",
            "intentHint": "weather_lookup",
            "coreProvider": "mock",
        },
    )
    events = parse_sse(response.text)
    event_types = [event["type"] for event in events]

    assert response.status_code == 200
    assert event_types == ["intent.detected", "state.transition", "response.delta", "response.done"]
    assert "tool.denied" not in event_types
    assert "tool.started" not in event_types
    assert "tool.done" not in event_types
    assert events[1]["data"]["to"] == "capability_boundary"
    assert "后续版本" in str(events[2]["data"]["text"])


def test_deferred_search_intent_does_not_switch_to_agent_or_create_tool_events() -> None:
    session_id = create_session()

    response = client.post(
        "/v1/chat/stream",
        json={"session_id": session_id, "message": "帮我联网搜索最新新闻", "coreProvider": "mock"},
    )
    events = parse_sse(response.text)
    event_types = [event["type"] for event in events]

    assert response.status_code == 200
    assert event_types == ["intent.detected", "state.transition", "response.delta", "response.done"]
    assert "tool.denied" not in event_types
    assert all(not event_type.startswith("tool.") for event_type in event_types)
    assert "后续版本" in str(events[2]["data"]["text"])


def test_agent_profile_is_preflight_only_and_does_not_execute_tools() -> None:
    session_id = create_session()

    response = client.post(
        "/v1/chat/stream",
        json={"session_id": session_id, "message": "用 agent 帮我执行长任务", "profile": "agent", "coreProvider": "piagent"},
    )
    events = parse_sse(response.text)
    event_types = [event["type"] for event in events]

    assert response.status_code == 200
    assert event_types == ["intent.detected", "state.transition", "response.delta", "response.done"]
    assert all(not event_type.startswith("tool.") for event_type in event_types)
    assert "后续版本" in str(events[2]["data"]["text"])


def test_page_intent_still_uses_auto_context_strategy() -> None:
    session_id = create_session()

    response = client.post(
        "/v1/chat/stream",
        json={
            "session_id": session_id,
            "message": "总结当前页面",
            "intentHint": "summarize_page",
            "autoContext": True,
            "coreProvider": "mock",
        },
    )
    events = parse_sse(response.text)

    assert response.status_code == 200
    assert events[0]["type"] == "error"
    assert events[0]["data"]["code"] == "page_context_auto_capture_required"
    assert events[0]["data"]["action"] == "capture_page_and_retry"


def test_page_context_submission_does_not_depend_on_pi_sidecar(monkeypatch) -> None:
    def unavailable():
        raise PiSidecarError("sidecar down")

    monkeypatch.setattr(app_module.pi_sidecar_client, "health", unavailable)
    session_id = create_session()
    sample = json.loads((ROOT / "docs/active/project/contracts/samples/page-context-article.json").read_text())
    sample["session_id"] = session_id

    response = client.post("/v1/page/context", json=sample)

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "accepted"


def test_user_visible_code_paths_do_not_contain_legacy_v1_2_tool_disabled_copy() -> None:
    paths = [
        ROOT / "services/local-runtime/navia_runtime/modules/agent_loop/runtime",
        ROOT / "services/local-runtime/navia_runtime/modules/agent_loop/sidecar/pi-agent-bridge/src",
        ROOT / "apps/chrome-extension/src",
        ROOT / "apps/chrome-extension/entrypoints/sidepanel",
    ]
    matches: list[str] = []
    for path in paths:
        for file in path.rglob("*"):
            if file.suffix not in {".py", ".ts", ".tsx"}:
                continue
            text = file.read_text(encoding="utf-8")
            for phrase in LEGACY_TOOL_DISABLED_COPY:
                if phrase in text:
                    matches.append(f"{file.relative_to(ROOT)}: {phrase}")

    assert matches == []


# The page topic question of the W7 defect, at the OWNER of the routing
# decision. The bound page is the difference between a QUESTION ABOUT the
# page and a REQUEST for live data.
def test_pure_routing_separates_a_page_topic_from_a_live_capability_request() -> None:
    assert detect_deferred_intent(
        GROUNDED_NEWS_QUESTION, "page_qa", intent="page_qa", has_active_page=True
    ) is None
    assert detect_deferred_intent(
        GROUNDED_NEWS_QUESTION, "page_qa", intent="general_chat", has_active_page=True
    ) is None
    assert detect_deferred_intent(
        "本页提到的天气是什么？", "page_qa", intent="page_qa", has_active_page=True
    ) is None
    assert detect_deferred_intent(
        GROUNDED_NEWS_QUESTION, "page_qa", intent="page_qa", has_active_page=False
    ) == "realtime_news"


@pytest.mark.parametrize(
    "message,expected",
    [
        ("根据当前页面，请实时查询北京天气", "weather_lookup"),
        ("只依据本页，帮我改代码", "code_task"),
        ("只依据本页，帮我生成PPT演示文稿", "slide_generation"),
        ("只依据本页，帮我联网搜索相关内容", "web_search"),
        ("只依据本页，帮我做一次深度研究", "deep_research"),
        ("根据当前新闻，帮我生成PPT", "slide_generation"),
        ("只依据本页新闻，帮我改代码", "code_task"),
    ],
)
def test_pure_routing_keeps_every_external_capability_request_refused(message, expected) -> None:
    assert detect_deferred_intent(
        message, "page_qa", intent="page_qa", has_active_page=True
    ) == expected


def test_pure_routing_never_releases_a_real_capability_behind_a_page_topic() -> None:
    """The topic word of the bound page must not mask the real capability."""
    assert detect_deferred_intent(
        "根据当前新闻，帮我生成PPT", "page_qa", intent="page_qa", has_active_page=True
    ) == "slide_generation"
    assert detect_deferred_intent(
        "只依据本页新闻，帮我改代码", "page_qa", intent="page_qa", has_active_page=True
    ) == "code_task"
    # A forged hint of the caller releases nothing either.
    assert detect_deferred_intent(
        "帮我生成PPT", "page_qa", intent="page_qa", has_active_page=True
    ) == "slide_generation"
    assert detect_deferred_intent(
        "帮我改代码", "summarize_page", intent="summarize_page", has_active_page=True
    ) == "code_task"


def test_pure_routing_never_releases_an_explicit_capability_intent() -> None:
    assert detect_deferred_intent(
        "今天北京天气怎么样？", "weather_lookup", intent="weather_lookup", has_active_page=True
    ) == "weather_lookup"
    assert detect_deferred_intent(
        "总结当前页面", "web_search", intent="web_search", has_active_page=True
    ) == "web_search"


@pytest.mark.parametrize(
    "message",
    [
        GROUNDED_NEWS_QUESTION,
        "本页提到的天气是什么？只依据本页回答。",
    ],
)
def test_grounded_page_question_reaches_the_model_route_instead_of_the_boundary(message) -> None:
    session_id = create_session()
    bind_page(session_id)

    response = client.post(
        "/v1/chat/stream",
        json={
            "session_id": session_id,
            "message": message,
            "intentHint": "page_qa",
            "coreProvider": "mock",
        },
    )
    events = parse_sse(response.text)

    event_types = [event["type"] for event in events]
    assert response.status_code == 200
    assert not is_local_deferred(events)
    # The turn reached the MODEL route: the page answer adapter ran.
    assert "tool.done" in event_types
    assert "response.done" in event_types


@pytest.mark.parametrize(
    "message,expected",
    [
        (GROUNDED_NEWS_QUESTION, "realtime_news"),
        ("本页提到的天气是什么？只依据本页回答。", "weather_lookup"),
    ],
)
def test_the_same_question_without_a_bound_page_stays_at_the_capability_boundary(message, expected) -> None:
    session_id = create_session()

    response = client.post(
        "/v1/chat/stream",
        json={
            "session_id": session_id,
            "message": message,
            "intentHint": "page_qa",
            "coreProvider": "mock",
        },
    )
    events = parse_sse(response.text)

    assert response.status_code == 200
    assert [event["type"] for event in events] == ["intent.detected", "state.transition", "response.delta", "response.done"]
    assert events[0]["data"]["adapter_id"] == expected
    assert events[1]["data"]["to"] == "capability_boundary"


@pytest.mark.parametrize(
    "message,expected",
    [
        ("根据当前页面，请实时查询北京天气", "weather_lookup"),
        ("只依据本页，帮我改代码", "code_task"),
        ("只依据本页，帮我生成PPT演示文稿", "slide_generation"),
        ("只依据本页，帮我联网搜索相关内容", "web_search"),
        ("根据当前新闻，帮我生成PPT", "slide_generation"),
        ("只依据本页新闻，帮我改代码", "code_task"),
    ],
)
def test_grounded_external_capability_requests_keep_the_boundary_and_no_tools(message, expected) -> None:
    session_id = create_session()
    bind_page(session_id)

    response = client.post(
        "/v1/chat/stream",
        json={"session_id": session_id, "message": message, "intentHint": "page_qa", "coreProvider": "mock"},
    )
    events = parse_sse(response.text)

    assert response.status_code == 200
    assert [event["type"] for event in events] == ["intent.detected", "state.transition", "response.delta", "response.done"]
    assert events[0]["data"]["adapter_id"] == expected
    assert events[1]["data"]["to"] == "capability_boundary"
    assert all(not str(event["type"]).startswith("tool.") for event in events)


# The child programs of the collection-order controls.  Every child runs
# through the APPROVED guarded entry of the coordinator, inside the control
# root that the PARENT created, owns and finally removes.  The guard is the
# network and credential boundary of the child; no extra global interception
# is added on top of it.
CHILD_PREFIX_DECOY = """
import os, sys
from pathlib import Path
control = Path(os.environ["NAVIA_TEST_CONTROL_ROOT"])
decoy = control / "navia-pytest-runtime-decoy"
for name in ("media-tasks", "media-asr-tasks", "media-downloads", "provider"):
    (decoy / name).mkdir(parents=True, exist_ok=True)
os.environ["NAVIA_DB_PATH"] = str(decoy / "navia.sqlite3")
os.environ["NAVIA_MEDIA_TASK_ROOT"] = str(decoy / "media-tasks")
os.environ["NAVIA_MEDIA_ASR_TASK_ROOT"] = str(decoy / "media-asr-tasks")
os.environ["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"] = str(decoy / "media-downloads")
os.environ["NAVIA_VISION_PROVIDER_DB_PATH"] = str(decoy / "provider" / "vision-provider.sqlite3")
sys.path.insert(0, "services/local-runtime")
sys.path.insert(0, "services/local-runtime/tests")
from runtime_test_isolation import ensure_runtime_isolation
try:
    ensure_runtime_isolation(prefix="navia-child-owned-", label="test_v1_5_runtime_profile")
except RuntimeError as error:
    assert "no legitimate owner" in str(error), str(error)
    print("decoy-refused")
else:
    raise AssertionError("the decoy was accepted as an owner")
"""

CHILD_OPTIONAL_ASR = """
import os, sys
from pathlib import Path
control = Path(os.environ["NAVIA_TEST_CONTROL_ROOT"])
sys.path.insert(0, "services/local-runtime")
sys.path.insert(0, "services/local-runtime/tests")
from runtime_test_isolation import adopt_declared_owner
# A SYNTHETIC owner that declares the five mutable roots and NOT the
# optional asset roots.  The qualified guard keeps carrying its own
# variables: they are never a product failure and they are never touched.
synthetic = control / "synthetic-owner"
for name in ("media-tasks", "media-asr-tasks", "media-downloads", "provider"):
    (synthetic / name).mkdir(parents=True, exist_ok=True)
declared = {
    "NAVIA_DB_PATH": str(synthetic / "navia.sqlite3"),
    "NAVIA_MEDIA_TASK_ROOT": str(synthetic / "media-tasks"),
    "NAVIA_MEDIA_ASR_TASK_ROOT": str(synthetic / "media-asr-tasks"),
    "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": str(synthetic / "media-downloads"),
    "NAVIA_VISION_PROVIDER_DB_PATH": str(synthetic / "provider" / "vision-provider.sqlite3"),
}
asr_before = os.environ.get("NAVIA_ASR_ROOT")
record = adopt_declared_owner(owner_root=synthetic, label="synthetic-optional-asr", declared=declared)
assert record["owner"] == "declared", record
assert os.environ.get("NAVIA_ASR_ROOT") == asr_before, os.environ.get("NAVIA_ASR_ROOT")
assert "NAVIA_ASR_ROOT" not in record["roots"], record
print("optional-asr-absent")
"""

CHILD_GUARD = """
import os, sys
sys.path.insert(0, "services/local-runtime")
sys.path.insert(0, "services/local-runtime/tests")
from runtime_test_isolation import operator_bootstrap_state, qualified_guard_state
state = qualified_guard_state()
assert state["state"] == "verified", state
bootstrap = operator_bootstrap_state()
assert bootstrap["state"] == "verified", bootstrap
print("guard-verified")
"""


def test_the_canonical_repository_conftest_is_the_owner_when_it_is_loaded() -> None:
    """The REAL repository conftest is the owner when it is loaded.

    The helper identifies it by its real path and by its real root
    declaration; it never imports it and never activates the guard.
    """
    owner = canonical_conftest_root()
    if owner is None:
        # This collection has no canonical conftest: the owner decision is
        # covered by the other controls of this module.
        return
    assert RUNTIME_ISOLATION["owner"] in {"conftest", "verified"}, RUNTIME_ISOLATION
    assert RUNTIME_ISOLATION["ownerRoot"] == str(owner), RUNTIME_ISOLATION
    # The credential boundary of the qualified guard is the memory factory.
    assert type(app_module.vision_secret_store).__name__ == "MemorySecretStore", \
        type(app_module.vision_secret_store).__name__
    print("canonical-owner:" + str(owner))


def test_a_real_collection_under_the_repository_conftest_reuses_its_owner() -> None:
    """A child pytest collects the REAL modules under the REAL conftest.

    The first module imports the Runtime app and the second one is
    collected afterwards: the canonical owner must stay the owner, the
    environment must not be rebound and the app must keep the database it
    was constructed with.
    """
    holder: dict = {}
    completed = run_isolated_child(
        kind="module", payload="pytest",
        tail=["tests/test_agentic_turn_runner_mock.py", "tests/test_v1_5_runtime_profile.py",
            "-q", "-s", "-k", "canonical_repository_conftest_is_the_owner"],
        orig_argv=["-B", "-m", "pytest", "tests/test_agentic_turn_runner_mock.py",
            "tests/test_v1_5_runtime_profile.py"],
        cwd=RUNTIME_ROOT, label="runtime-canonical-conftest", control_root_out=holder)
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert "canonical-owner:" in completed.stdout, completed.stdout
    assert not os.path.exists(holder["path"]), holder["path"]


def test_a_prefix_decoy_directory_is_never_an_owner() -> None:
    """A directory that LOOKS like an owned root is not an owner."""
    holder: dict = {}
    completed = run_isolated_child(kind="code", payload=CHILD_PREFIX_DECOY, tail=[],
        orig_argv=["-B", "-c", "prefix-decoy"], cwd=REPOSITORY_ROOT, label="runtime-prefix-decoy",
        control_root_out=holder)
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert "decoy-refused" in completed.stdout, completed.stdout
    assert not os.path.exists(holder["path"]), holder["path"]


def test_a_canonical_owner_without_the_optional_asr_root_is_still_reused() -> None:
    """The optional asset root is never a reason to rebind a legitimate owner."""
    holder: dict = {}
    completed = run_isolated_child(kind="code", payload=CHILD_OPTIONAL_ASR, tail=[],
        orig_argv=["-B", "-c", "optional-asr"], cwd=REPOSITORY_ROOT, label="runtime-optional-asr",
        control_root_out=holder)
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert "optional-asr-absent" in completed.stdout, completed.stdout
    assert not os.path.exists(holder["path"]), holder["path"]


def test_every_child_runs_under_the_qualified_operator_guard() -> None:
    """A fresh child proves the qualified guard and its bootstrap state."""
    holder: dict = {}
    completed = run_isolated_child(kind="code", payload=CHILD_GUARD, tail=[],
        orig_argv=["-B", "-c", "guard"], cwd=REPOSITORY_ROOT, label="runtime-qualified-guard",
        control_root_out=holder)
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert "guard-verified" in completed.stdout, completed.stdout
    assert not os.path.exists(holder["path"]), holder["path"]


def test_the_parent_removes_the_owned_control_root_on_success_failure_and_timeout() -> None:
    """The PARENT owns the cleanup of every child control root."""
    for label, program, expected in (
            ("cleanup-success", "print('child-ok')", 0),
            ("cleanup-failure", "raise SystemExit(3)", 3)):
        holder: dict = {}
        completed = run_isolated_child(kind="code", payload=program, tail=[],
            orig_argv=["-B", "-c", label], cwd=REPOSITORY_ROOT, label=label,
            control_root_out=holder)
        assert completed.returncode == expected, completed.stderr
        assert not os.path.exists(holder["path"]), holder["path"]
    holder = {}
    with pytest.raises(subprocess.TimeoutExpired):
        run_isolated_child(kind="code", payload="import time; time.sleep(60)", tail=[],
            orig_argv=["-B", "-c", "cleanup-timeout"], cwd=REPOSITORY_ROOT, label="cleanup-timeout",
            timeout=5, control_root_out=holder)
    assert not os.path.exists(holder["path"]), holder["path"]


def test_the_isolation_helper_consumes_the_installed_operator_and_no_task_scope() -> None:
    """The helper never reads a task scope and never searches an old root.

    The carrier and the guard of a child are the ones of the CURRENTLY
    installed operator, and the digests are a consistency assertion against
    the operator's own authority.
    """
    helper_source = (RUNTIME_ROOT / "tests" / "runtime_test_isolation.py").read_text(encoding="utf-8")
    assert "242-qualification-test-isolation-correction.json" not in helper_source
    assert "readOnlyPreparedCode" not in helper_source
    assert "readOnlyFreshBootstrapCode" not in helper_source
    assert "prepared_code" not in helper_source
    code = installed_operator_code()
    assert Path(code["carrier"]).parent == Path(code["guard"]).parent
    assert code["guardSha256"] == os.environ["NAVIA_VALIDATION_GUARD_SOURCE_SHA256"]
    assert code["carrierSha256"] == os.environ["NAVIA_VALIDATION_TRAMPOLINE_SHA256"]
    assert operator_bootstrap_state()["state"] == "verified"


def test_this_module_and_the_imported_app_share_one_database_owner() -> None:
    """The declaration and the ACTUAL owner of the app are the same path."""
    declared = os.environ["NAVIA_DB_PATH"]
    assert str(app_module.settings_store.db_path) == declared
    assert str(app_module.session_store.db_path) == declared
    assert str(app_module.event_store.db_path) == declared
