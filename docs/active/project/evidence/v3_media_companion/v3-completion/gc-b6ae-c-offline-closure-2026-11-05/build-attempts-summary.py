#!/usr/bin/env python3
"""Summarise the attempts of the GC-B6AE-C batch for the PUBLIC evidence.

The RAW logs and the raw exit receipts stay in the PRIVATE attempt root:
they may carry private paths.  This script publishes only the SAFE facts of
every attempt: the attempt id, the exit code, the byte counts and the
digests of the logs.  It never copies a byte of a log into the public
evidence tree.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

TARGET = Path("/home/administrator/navia-private/b6ae-c/attempts")
PUBLIC = Path("/mnt/c/workSpace/navia/docs/active/project/evidence/v3_media_companion/"
              "v3-completion/gc-b6ae-c-offline-closure-2026-11-05/03-attempts-summary.json")

#: The attempt roots that carry the FINAL evidence of this batch.  Every
#: other attempt root is superseded: its bytes are retained in the private
#: root and it is counted, never deleted.
FINAL_ROOTS = ("finalgates-",)


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    if not TARGET.is_dir():
        raise SystemExit("the private attempt root is absent")
    roots = sorted(p for p in TARGET.iterdir() if p.is_dir())
    final = [p for p in roots if any(p.name.startswith(prefix) for prefix in FINAL_ROOTS)]
    superseded = [p for p in roots if p not in final]
    attempts = []
    for root in final:
        for receipt in sorted(root.glob("*.exit.json")):
            try:
                payload = json.loads(receipt.read_text(encoding="utf-8"))
            except Exception:
                continue
            log = receipt.with_suffix("")
            log = log.with_suffix(".log")
            entry = {
                "attempt": receipt.stem.replace(".exit", ""),
                "exitCode": payload.get("exitCode"),
                "signal": payload.get("signal"),
                "logByteLength": payload.get("logByteLength"),
                "logSha256": digest(log) if log.is_file() else None,
            }
            attempts.append(entry)
    document = {
        "schemaVersion": "navia-gc-b6ae-c-attempts-summary/v1",
        "batchId": "GC-B6AE-C",
        "owner": "ClaudeCode",
        "updatedAt": "2026-11-05",
        "privacy": {
            "rule": "the raw stdout, the raw stderr and the raw exit receipts stay in the PRIVATE attempt root "
                    "OUTSIDE the repository: they may carry absolute paths",
            "publicBytes": "none: this file carries the exit codes, the byte counts and the digests only",
            "migrationRule": "a log that was written into the public evidence tree is counted and summarised "
                             "first, then its BYTES are migrated to the private root and verified byte for byte "
                             "before the public copy is removed",
        },
        "finalAttemptRoots": [p.name for p in final],
        "attempts": attempts,
        "supersededAttemptRoots": {
            "count": len(superseded),
            "names": [p.name for p in superseded],
            "handling": "the bytes are retained in the private root; they are the earlier attempts of this batch "
                        "and they are NOT deleted to manufacture a green result",
        },
    }
    PUBLIC.write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"written {PUBLIC} with {len(attempts)} final attempts and {len(superseded)} superseded roots")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
