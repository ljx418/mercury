"""Controlled committed-source view for the historical D1 policy tests."""

from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path

import pytest
import verify_gc_b6b_source_proof_policy as source_proof

SOURCE_REVISION = "be762459676dc9ec9157f9ff5a31bdb5978b2c51"
FREEZE_PATH = "docs/active/project/contracts/gc-b6ae/freeze.json"


def _source_refs(freeze_bytes: bytes) -> dict[str, str]:
    freeze = json.loads(freeze_bytes)
    return {row["path"]: row["sha256"] for row in freeze["references"]}


@pytest.fixture(autouse=True)
def historical_d1_source_view(request, monkeypatch):
    if Path(request.module.__file__).name != "test_verify_gc_b6b_source_proof_policy.py":
        return

    root = Path(request.module.__file__).resolve().parents[1]
    freeze = subprocess.run(
        ["git", "show", f"{SOURCE_REVISION}:{FREEZE_PATH}"],
        cwd=root, check=True, capture_output=True,
    ).stdout
    if (root / FREEZE_PATH).read_bytes() != freeze:
        raise AssertionError("D1 freeze differs from the pinned repository revision")
    references = _source_refs(freeze)
    historical_root = root / "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/premux-reference-continuation"
    historical_freeze = json.loads((historical_root / "baseline/d1-freeze.before.txt").read_text(encoding="utf-8"))
    historical_refs = {row["path"]: row["sha256"] for row in historical_freeze["references"]}
    replacements = {
        "scripts/verify_v3_execution_control.py": "execution-checker.before.txt",
        "scripts/test_verify_v3_execution_control.py": "execution-tests.before.txt",
    }
    for name, leaf in replacements.items():
        archived = historical_root / "baseline" / leaf
        if hashlib.sha256(archived.read_bytes()).hexdigest() != historical_refs[name]:
            raise AssertionError(f"historical source snapshot does not match D1 pin: {name}")

    committed = {}
    for name, expected_digest in references.items():
        result = subprocess.run(
            ["git", "show", f"{SOURCE_REVISION}:{name}"], cwd=root,
            check=True, capture_output=True,
        )
        raw = result.stdout
        if hashlib.sha256(raw).hexdigest() != expected_digest:
            raise AssertionError(f"committed historical source does not match D1 pin: {name}")
        committed[str((root / name).resolve())] = raw

    for name, historical_digest in historical_refs.items():
        if name not in replacements and references.get(name) != historical_digest:
            raise AssertionError(f"historical D1 pin is not preserved by current source: {name}")

    historical_sources = {}
    baseline_root = historical_root / "baseline"
    historical_freeze = json.loads((baseline_root / "d1-freeze.before.txt").read_text(encoding="utf-8"))
    historical_paths = {row["path"]: row["sha256"] for row in historical_freeze["references"]}
    archived_sources = {
        "scripts/verify_v3_execution_control.py": "execution-checker.before.txt",
        "scripts/test_verify_v3_execution_control.py": "execution-tests.before.txt",
    }
    for name, expected_digest in historical_paths.items():
        if name in archived_sources:
            raw = (baseline_root / archived_sources[name]).read_bytes()
        else:
            raw = subprocess.run(["git", "show", f"{SOURCE_REVISION}:{name}"], cwd=root,
                                 check=True, capture_output=True).stdout
        if hashlib.sha256(raw).hexdigest() != expected_digest:
            raise AssertionError(f"historical source fixture does not match D1 pin: {name}")
        historical_sources[str((root / name).resolve())] = raw

    previous_root = historical_root / "previous-d1"
    previous_freeze = json.loads((previous_root / "freeze.before.txt").read_text(encoding="utf-8"))
    previous_paths = {row["path"]: row["sha256"] for row in previous_freeze["references"]}
    previous_sources = {}
    previous_archives = {
        "scripts/verify_v3_execution_control.py": "execution-checker.before.txt",
        "scripts/test_verify_v3_execution_control.py": "execution-tests.before.txt",
    }
    for name, expected_digest in previous_paths.items():
        if name in previous_archives:
            raw = (previous_root / previous_archives[name]).read_bytes()
        else:
            raw = subprocess.run(["git", "show", f"{SOURCE_REVISION}:{name}"], cwd=root,
                                 check=True, capture_output=True).stdout
        if hashlib.sha256(raw).hexdigest() != expected_digest:
            raise AssertionError(f"preceding D1 source fixture does not match pin: {name}")
        previous_sources[str((root / name).resolve())] = raw

    def with_source_view(source_view, function, *args, **kwargs):
        read_bytes = Path.read_bytes
        read_text = Path.read_text
        with monkeypatch.context() as scoped:
            scoped.setattr(Path, "read_bytes", lambda path: source_view[str(path.resolve())]
                           if str(path.resolve()) in source_view else read_bytes(path))
            scoped.setattr(Path, "read_text", lambda path, *a, **kw:
                           source_view[str(path.resolve())].decode(kw.get("encoding") or "utf-8")
                           if str(path.resolve()) in source_view else read_text(path, *a, **kw))
            return function(*args, **kwargs)

    historical_check = source_proof._historical_d1
    monkeypatch.setattr(source_proof, "_historical_d1",
                        lambda *args, **kwargs: with_source_view(historical_sources, historical_check,
                                                                  *args, **kwargs))
    previous_check = source_proof._preceding_d1
    monkeypatch.setattr(source_proof, "_preceding_d1",
                        lambda *args, **kwargs: with_source_view(previous_sources, previous_check,
                                                                  *args, **kwargs))
    verify_current_d1 = source_proof.verify_d1
    monkeypatch.setattr(source_proof, "verify_d1",
                        lambda *args, **kwargs: with_source_view(committed, verify_current_d1,
                                                                  *args, **kwargs))
