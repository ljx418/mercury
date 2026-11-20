"""Stable object identities for the GC-B6AE display generation.

Every new object of the display generation carries a UUID.  A generation id
must be *derivable*, so that re-publishing the same semantic bytes produces
the same generation instead of orphaning the previous head, while two
different semantic objects can never share an identity.
"""

from __future__ import annotations

import hashlib
import uuid
from typing import Any

__all__ = ["NAMESPACE", "derive_uuid", "new_uuid", "derive_generation_id"]

#: A fixed, non secret namespace for the display representation identities.
NAMESPACE = uuid.UUID("6f1c0a52-2f1f-5a2b-9d4c-1f2e3a4b5c6d")


def derive_uuid(namespace: str, *parts: Any) -> str:
    """Derive a deterministic UUID from a namespace and its parts.

    The derivation is a SHA-256 over the length prefixed parts, folded into
    the UUIDv5 shape (version 5, RFC 4122 variant) so the value matches the
    frozen ``Uuid`` pattern.
    """

    digest = hashlib.sha256(namespace.encode("utf-8"))
    for part in parts:
        encoded = str(part).encode("utf-8")
        digest.update(len(encoded).to_bytes(8, "big"))
        digest.update(encoded)
    raw = bytearray(digest.digest()[:16])
    raw[6] = (raw[6] & 0x0F) | 0x50
    raw[8] = (raw[8] & 0x3F) | 0x80
    return str(uuid.UUID(bytes=bytes(raw)))


def new_uuid() -> str:
    """Return a fresh random UUID for an operation or a frame."""

    return str(uuid.uuid4())


def derive_generation_id(
    task_id: str, task_revision: int, evidence_catalog_sha256: str,
    derivative_sha256: str | None = None,
) -> str:
    """Derive the semantic generation id of one published derivative."""

    parts = (task_id, int(task_revision), evidence_catalog_sha256)
    # Preserve historical fixture/registration identities; new publication
    # binds the exact derivative bytes as well as the unchanged catalog.
    if derivative_sha256 is not None:
        return derive_uuid("navia-semantic-generation/content-v1", *parts, derivative_sha256)
    return derive_uuid(
        "navia-semantic-generation/v1",
        task_id,
        int(task_revision),
        evidence_catalog_sha256,
    )
