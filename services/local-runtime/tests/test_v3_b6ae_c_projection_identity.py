"""PROJECTION-02: immutable chapter identity, real seeder/publisher, unchanged v1."""

import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sys

import pytest

from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
from navia_runtime.modules.media_companion.display_representation.contracts import CONTRACT_SCHEMA_IDS, package
from navia_runtime.modules.media_companion.outline import canonical_bytes, canonical_hash
from navia_runtime.modules.media_companion.task_store import MediaTaskStore


@pytest.fixture(scope="module")
def seeded(tmp_path_factory):
    root = tmp_path_factory.mktemp("projection-identity-seed")
    seeder_path = (Path(__file__).resolve().parents[3]
                   / "scripts/stage_b_b5_3/test/_fixtures/seed_display_task.py")
    spec = importlib.util.spec_from_file_location("projection_identity_seeder", seeder_path)
    seeder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(seeder)
    with pytest.MonkeyPatch.context() as patch:
        for name, relative in {
            "NAVIA_DB_PATH": "runtime.sqlite3",
            "NAVIA_MEDIA_TASK_ROOT": "media-tasks",
            "NAVIA_MEDIA_ASR_TASK_ROOT": "asr-tasks",
            "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": "cache",
            "NAVIA_VISION_PROVIDER_DB_PATH": "unused-owned-provider.sqlite3",
        }.items():
            patch.setenv(name, str(root / relative))
        patch.setattr(sys, "argv", [str(seeder_path), "--bvid=BV11fixture",
                                   "--provider-id=minimax-cn-openai-vision",
                                   "--endpoint-class=minimax_chat_completions",
                                   "--model-id=minimax-cn-vision-offline-double"])
        assert seeder.main() == 0
    return root, seeder.TASK_ID


@pytest.fixture
def product(tmp_path, seeded):
    seed_root, task_id = seeded
    root = tmp_path / "owned"
    shutil.copytree(seed_root, root)
    store = MediaTaskStore(root / "runtime.sqlite3")
    service = MediaComprehensionService(store, root / "media-tasks/product-evidence")
    record = store.semantic_generation(task_id, store.head(task_id)["semanticGenerationId"])
    path = service._private_root / record["relativePath"]
    payload = path.read_bytes()
    assert hashlib.sha256(payload).hexdigest() == record["derivativeSha256"]
    yield service, store, task_id, json.loads(payload), path
    store.close()


def _assert_sections(projection, derivative):
    chapters = projection["outline"]["chapters"]
    ids = [chapter["chapterId"] for chapter in derivative["chapters"]]
    assert [chapter["chapterId"] for chapter in chapters] == ids
    assert len(chapters) == len(derivative["chapters"])
    for chapter, source in zip(chapters, derivative["chapters"]):
        for field in ("chapterId", "order", "title", "thesis", "startMs", "endMs",
                      "evidenceIds", "relationToPrevious"):
            assert chapter[field] == source[field]
        assert chapter["keyPoints"] == [source["thesis"]]
        assert chapter["parentChapterId"] is None
        assert chapter["depth"] == 1
        assert chapter["evidenceNote"] == ""
    assert projection["outline"]["summary"] == derivative["brief"]["text"]
    for field in ("brief", "claims", "regions"):
        assert projection["grounded"][field] == derivative[field]
    assert projection["quality"]["status"] == derivative["quality"]["status"]
    assert projection["quality"]["failureCodes"] == derivative["quality"]["failureCodes"]
    evidence_ids = {item["evidenceId"] for item in projection["evidenceCatalog"]}
    assert projection["timeline"]["chapterIds"] == ids
    for moment in projection["timeline"]["moments"]:
        assert moment["chapterId"] in ids
        assert set(moment["evidenceIds"]) <= evidence_ids
    nodes = projection["mindmap"]["nodes"]
    by_id = {node["nodeId"]: node for node in nodes}
    assert len(by_id) == len(nodes)
    roots = [node for node in nodes if node["parentNodeId"] is None]
    assert len(roots) == 1
    assert roots[0]["kind"] == "root"
    assert roots[0]["depth"] == 0
    for node in nodes:
        if node["parentNodeId"] is not None:
            assert node["chapterId"] in ids
            assert node["depth"] == by_id[node["parentNodeId"]]["depth"] + 1
        assert set(node["evidenceIds"]) <= evidence_ids
    outline_id = projection["task"]["outlineId"]
    for section in ("outline", "timeline", "mindmap"):
        value = projection[section]
        assert value["outlineId"] == outline_id
        assert value["contentSha256"] == canonical_hash({
            key: item for key, item in value.items() if key != "contentSha256"
        })


def test_real_seeded_publication_preserves_derivative_ids_and_v1_bytes(product):
    service, store, task_id, derivative, path = product
    payload = path.read_bytes()
    head = store.head(task_id)
    legacy = service.get(task_id)
    legacy_bytes = canonical_bytes(legacy)
    legacy_ids = [chapter["chapterId"] for chapter in legacy["outline"]["chapters"]]
    derivative_ids = [chapter["chapterId"] for chapter in derivative["chapters"]]
    assert set(legacy_ids).isdisjoint(derivative_ids)
    projection = service.semantic_projection(task_id, legacy["task"]["taskRevision"])
    assert projection is not None
    assert projection["schemaVersion"] == "navia-semantic-projection/v1"
    package().validate(CONTRACT_SCHEMA_IDS["semanticProjection"], projection)
    _assert_sections(projection, derivative)
    assert projection["task"] == legacy["task"]
    catalog_hash = canonical_hash([
        {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
        for item in legacy["evidenceCatalog"]
    ])
    result = {
        "summary": derivative["brief"]["text"],
        "chapters": [{**chapter, "keyPoints": [chapter["thesis"]], "evidenceNote": ""}
                     for chapter in derivative["chapters"]],
    }
    parts = (task_id, legacy["task"]["taskRevision"], "grounded-v2", catalog_hash,
             canonical_hash(result), "structured")
    expected_outline_id = "outline_" + hashlib.sha256(
        "\x1f".join(str(part) for part in parts).encode("utf-8")
    ).hexdigest()[:32]
    assert projection["task"]["outlineId"] == expected_outline_id
    assert projection["evidenceCatalog"] == legacy["evidenceCatalog"]
    for current, old in zip(projection["outline"]["chapters"], legacy["outline"]["chapters"]):
        assert {key: value for key, value in current.items() if key != "chapterId"} == {
            key: value for key, value in old.items() if key != "chapterId"
        }
    assert projection["outline"]["contentSha256"] != legacy["outline"]["contentSha256"]
    mapping = dict(zip(legacy_ids, derivative_ids))
    old_moments = [{**moment, "chapterId": mapping[moment["chapterId"]]}
                   for moment in legacy["timeline"]["moments"]]
    def moment_values(values):
        return sorted(canonical_bytes({key: value for key, value in moment.items() if key != "momentId"})
                      for moment in values)
    assert moment_values(projection["timeline"]["moments"]) == moment_values(old_moments)
    assert canonical_bytes(service.get(task_id)) == legacy_bytes
    assert path.read_bytes() == payload
    assert store.head(task_id) == head
    assert service.semantic_projection(task_id) == projection


@pytest.mark.parametrize("field,replacement", [
    ("chapterId", "chapter_" + "f" * 16),
    ("order", 9), ("title", "Substituted title"), ("thesis", "Substituted thesis"),
    ("startMs", 1), ("endMs", 2), ("evidenceIds", []),
    ("relationToPrevious", "conclusion"),
])
def test_projection_refuses_workspace_chapter_field_substitution(product, monkeypatch, field, replacement):
    service, _, task_id, _, _ = product
    replay = service.get(task_id)
    assert replay["outline"]["chapters"][0][field] != replacement
    replay["outline"]["chapters"][0][field] = replacement
    replay["outline"]["contentSha256"] = canonical_hash({
        key: value for key, value in replay["outline"].items() if key != "contentSha256"
    })
    monkeypatch.setattr(service, "get", lambda *args: copy.deepcopy(replay))
    assert service.semantic_projection(task_id) is None


@pytest.mark.parametrize("mutation", ["count", "catalog", "revision", "summary"])
def test_projection_refuses_mismatched_count_catalog_revision_or_summary(product, monkeypatch, mutation):
    service, _, task_id, _, _ = product
    replay = service.get(task_id)
    if mutation == "count":
        replay["outline"]["chapters"].pop()
    elif mutation == "catalog":
        replay["evidenceCatalog"][0]["contentSha256"] = "0" * 64
    elif mutation == "revision":
        replay["task"]["taskRevision"] += 1
    else:
        replay["outline"]["summary"] = "Substituted summary"
    monkeypatch.setattr(service, "get", lambda *args: copy.deepcopy(replay))
    assert service.semantic_projection(task_id) is None


def test_old_id_replay_cannot_replace_new_derivative_chapter_identity(product, monkeypatch):
    service, store, task_id, derivative, old_path = product
    replay = service.get(task_id)
    old_payload = old_path.read_bytes()
    old_head = store.head(task_id)
    changed = copy.deepcopy(derivative)
    for index, chapter in enumerate(changed["chapters"]):
        chapter["chapterId"] = "chapter_" + f"{index + 100:016x}"
    service._save_grounded_v2_1(changed)
    assert store.head(task_id)["semanticGenerationId"] != old_head["semanticGenerationId"]
    current = service.semantic_projection(task_id)
    assert current is not None
    _assert_sections(current, changed)
    with monkeypatch.context() as patch:
        patch.setattr(service, "get", lambda *args: copy.deepcopy(replay))
        assert service.semantic_projection(task_id) is None
    assert old_path.read_bytes() == old_payload


def test_head_change_during_projection_refuses_stale_document(product, monkeypatch):
    service, _, task_id, derivative, _ = product
    original = service.get

    def moved(*args):
        result = original(*args)
        changed = copy.deepcopy(derivative)
        changed["chapters"][0]["chapterId"] = "chapter_" + "e" * 16
        service._save_grounded_v2_1(changed)
        return result

    monkeypatch.setattr(service, "get", moved)
    assert service.semantic_projection(task_id) is None
