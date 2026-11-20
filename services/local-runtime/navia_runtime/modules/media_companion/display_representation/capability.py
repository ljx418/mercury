"""GC-B6AE P1 capability receipt.

The GC-B6AE contract freeze requires the *real* local decoder, the *real*
isolation boundary and the *real* content identity of the sealed libraries to
be demonstrated before any product code depends on them.  This module turns
the measured sandbox self test into a machine readable receipt.

The receipt is deliberately honest: a missing capability is reported as
``blocked`` with a reason.  It is never reported as a pass and it is never
silently skipped.
"""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

__all__ = [
    "REQUIRED_FACTS",
    "CapabilityError",
    "library_content_identity",
    "decoder_identity",
    "build_capability_receipt",
    "evaluate_probe",
]

#: The facts the contract requires the host to prove before P2..P5 may run.
REQUIRED_FACTS = (
    "network_denied",
    "no_external_media_reference",
    "no_unrelated_file_system_visibility",
    "memory_limit_enforced",
    "file_output_limit_enforced",
    "process_containment",
    "decoder_available",
)

_REQUIRED_DECODER_VERSION = "19.0.1"


class CapabilityError(RuntimeError):
    """Raised when a required capability cannot be demonstrated."""


def library_content_identity(paths: List[Path], *, limit: Optional[int] = None) -> Dict[str, Any]:
    """Return a content identity for a set of sealed library paths.

    The identity is the SHA-256 over the sorted ``(relative path, file
    digest)`` pairs.  No absolute path is published; only the digest and the
    file count.
    """

    entries: List[str] = []
    file_count = 0
    byte_count = 0
    for root in paths:
        root = Path(root)
        if not root.exists():
            continue
        candidates = [root] if root.is_file() else sorted(p for p in root.rglob("*") if p.is_file())
        for candidate in candidates:
            try:
                data = candidate.read_bytes()
            except OSError:
                continue
            relative = candidate.name if root.is_file() else str(candidate.relative_to(root))
            entries.append(f"{relative}\x00{hashlib.sha256(data).hexdigest()}")
            file_count += 1
            byte_count += len(data)
            if limit is not None and file_count >= limit:
                break
    entries.sort()
    digest = hashlib.sha256("\n".join(entries).encode("utf-8")).hexdigest()
    return {
        "contentSha256": digest,
        "fileCount": file_count,
        "byteCount": byte_count,
    }


def decoder_identity() -> Dict[str, Any]:
    """Return the sealed identity of the decode stack.

    The identity covers the CONTENT of every library that takes part in the
    decode and in the pixel transform: the decoder, the imaging library
    and the numeric library.  A version string alone would not notice a
    replaced scaler or encoder.
    """

    import av
    import numpy
    import PIL

    site_packages = Path(av.__file__).resolve().parent.parent
    roots = [site_packages / "av", site_packages / "av.libs"]
    content = library_content_identity(roots)
    versions: Dict[str, Optional[str]] = {
        "pyav": av.__version__,
        "PIL": getattr(PIL, "__version__", None),
        "numpy": getattr(numpy, "__version__", None),
    }
    transform_content = library_content_identity(
        [
            Path(PIL.__file__).resolve().parent,
            Path(numpy.__file__).resolve().parent,
        ]
    )
    return {
        "decoderEngine": "pyav",
        "versions": versions,
        "libraryContent": content,
        "transformContent": transform_content,
        "pythonVersion": ".".join(str(part) for part in os.sys.version_info[:3]),
    }


def evaluate_probe(probe: Dict[str, Any]) -> Dict[str, Any]:
    """Turn the raw sandbox self test into a verdict.

    The verdict is ``supported`` only when *every* required fact is proven by
    the measured sandbox, never by a code inspection.
    """

    facts: Dict[str, bool] = {}
    reasons: List[str] = []

    facts["network_denied"] = probe.get("socketCreated") is False
    if not facts["network_denied"]:
        reasons.append("the sandbox worker could create a socket")

    facts["no_unrelated_file_system_visibility"] = (
        probe.get("etcReadable") is False and probe.get("mntReadable") is False
    )
    if not facts["no_unrelated_file_system_visibility"]:
        reasons.append("the sandbox worker could read a path outside its chroot")

    facts["no_external_media_reference"] = probe.get("externalMediaOpened") is False
    if not facts["no_external_media_reference"]:
        reasons.append("the sandbox worker could open an external media file")

    facts["memory_limit_enforced"] = _is_limit_applied(probe.get("addressSpaceLimit"))
    if not facts["memory_limit_enforced"]:
        reasons.append("the address space limit is not enforced by the kernel")

    facts["file_output_limit_enforced"] = _is_limit_applied(probe.get("fileSizeLimit"))
    if not facts["file_output_limit_enforced"]:
        reasons.append("the output file size limit is not enforced by the kernel")

    facts["process_containment"] = probe.get("pidNamespaceInitPid") == 1
    if not facts["process_containment"]:
        reasons.append("the worker is not contained in its own pid namespace")

    facts["decoder_available"] = (
        probe.get("decoderVersion") == _REQUIRED_DECODER_VERSION and probe.get("decoderError") is None
    )
    if not facts["decoder_available"]:
        reasons.append(
            "the sealed PyAV {0} build is not importable inside the sandbox".format(
                _REQUIRED_DECODER_VERSION
            )
        )

    missing = [name for name in REQUIRED_FACTS if not facts.get(name)]
    return {
        "verdict": "supported" if not missing else "blocked",
        "facts": facts,
        "missingFacts": missing,
        "reasons": reasons,
    }


def _is_limit_applied(value: Any) -> bool:
    """Return whether a ``/proc/self/limits`` value states an enforced limit."""

    if value is None:
        return False
    text = str(value).strip()
    if text == "unlimited":
        return False
    return text.isdigit() and int(text) > 0


def build_capability_receipt(
    probe: Dict[str, Any],
    *,
    limits: Optional[Dict[str, int]] = None,
    extra: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build the P1 capability receipt."""

    evaluation = evaluate_probe(probe)
    receipt: Dict[str, Any] = {
        "schemaVersion": "navia-display-capability/v1",
        "policyId": "chapter-display-local-v1",
        "verdict": evaluation["verdict"],
        "facts": evaluation["facts"],
        "missingFacts": evaluation["missingFacts"],
        "reasons": evaluation["reasons"],
        "measuredLimits": limits or {},
        "decoder": decoder_identity(),
        "probe": {
            "pid": probe.get("pid"),
            "pidNamespaceInitPid": probe.get("pidNamespaceInitPid"),
            "socketCreated": probe.get("socketCreated"),
            "socketErrno": probe.get("socketErrno"),
            "etcReadable": probe.get("etcReadable"),
            "mntReadable": probe.get("mntReadable"),
            "externalMediaOpened": probe.get("externalMediaOpened"),
            "externalMediaErrno": probe.get("externalMediaErrno"),
            "addressSpaceLimit": probe.get("addressSpaceLimit"),
            "fileSizeLimit": probe.get("fileSizeLimit"),
            "openFilesLimit": probe.get("openFilesLimit"),
            "cpuSecondsLimit": probe.get("cpuSecondsLimit"),
            "inheritedDescriptors": probe.get("inheritedDescriptors"),
        },
    }
    if extra:
        receipt.update(extra)
    return receipt
