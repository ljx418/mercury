"""Read semantic publication authority in owned test roots, never by glob.

Only negative/residue snapshots enumerate task-scoped payload directories.
Private publication intents and accounting journals are deliberately outside
that snapshot: retaining a conservative recovery intent is not publication.
"""

from __future__ import annotations

import hashlib
from pathlib import Path, PurePosixPath
from typing import Any


def semantic_head_path(store: Any, private: Path, task_id: str) -> Path:
    head = store.head(task_id)
    assert head is not None, "the semantic head must be published"
    generation_id = head["semanticGenerationId"]
    assert generation_id, "the head must name a semantic generation"
    generation = store.semantic_generation(task_id, generation_id)
    assert generation is not None, "the head must resolve to its immutable generation"
    relative = PurePosixPath(generation["relativePath"])
    assert relative.parts == ("semantic-generations", task_id, generation_id, "derivative.json")
    path = private.joinpath(*relative.parts)
    assert path.is_file(), "the published immutable derivative must exist"
    payload = path.read_bytes()
    assert len(payload) == generation["byteLength"]
    assert hashlib.sha256(payload).hexdigest() == generation["derivativeSha256"]
    return path


def _payload_roots(private: Path, task_id: str) -> tuple[Path, Path]:
    return (
        private / "grounded-comprehension-v2.1" / task_id,
        private / "semantic-generations" / task_id,
    )


def semantic_publication_snapshot(store: Any, private: Path, task_id: str) -> dict[str, Any]:
    files = {
        path.relative_to(private).as_posix(): path.read_bytes()
        for root in _payload_roots(private, task_id)
        for path in root.rglob("*")
        if path.is_file()
    }
    return {"head": store.head(task_id), "files": files}


def assert_no_semantic_publication(store: Any, private: Path, task_id: str) -> None:
    snapshot = semantic_publication_snapshot(store, private, task_id)
    assert snapshot["head"] is None, "a refused initial synthesis must not publish a head"
    assert snapshot["files"] == {}, "neither legacy nor immutable payloads may be written"


def published_semantic_paths(store: Any, private: Path, task_id: str) -> list[Path]:
    head = store.head(task_id)
    if head is None:
        assert_no_semantic_publication(store, private, task_id)
        return []
    return [semantic_head_path(store, private, task_id)]


def assert_no_semantic_temporary_files(private: Path, task_id: str) -> None:
    for root in _payload_roots(private, task_id):
        assert not list(root.rglob("*.tmp")), "no temporary payload may survive"
