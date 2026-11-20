from __future__ import annotations

import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .credential_transport import CredentialEnvelopePolicy, CredentialTransportPolicy


#: The legacy revision-1 policies.  They stay EXACTLY as they were: old
#: grants are never upgraded and old reads keep working.
BILIBILI_CREDENTIAL_TRANSPORT_POLICY = CredentialTransportPolicy(
    adapter_id="bilibili",
    policy_id="bilibili-media-consent/v1",
    policy_revision=1,
    credential_name_set_sha256="67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
)


def is_bilibili_cookie_domain(domain: str) -> bool:
    normalized = domain.strip().lower().removeprefix(".")
    return normalized == "bilibili.com" or normalized.endswith(".bilibili.com")


BILIBILI_CREDENTIAL_ENVELOPE_POLICY = CredentialEnvelopePolicy(
    adapter_id="bilibili",
    session_adapter_id="bilibili-cookie-session",
    policy_id="bilibili-media-consent/v1",
    policy_revision=1,
    envelope_schema_version="BilibiliCredentialEnvelope/v1",
    credential_name_set_sha256="67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
    allowed_credential_names=frozenset({
        "DedeUserID", "DedeUserID__ckMd5", "SESSDATA", "b_nut", "bili_jct",
        "buvid3", "buvid4", "buvid_fp", "sid",
    }),
    required_credential_names=frozenset({"SESSDATA"}),
    domain_allowed=is_bilibili_cookie_domain,
)


# --------------------------------------------------------------------------
# The approved P1/P2 source-proof profile (contract change: EXPLICIT).
#
# The profile is composed EXPLICITLY by the application.  An environment
# toggle, a user-authored receipt file or a self-declared profile name never
# enables it, and the legacy revision-1 policies above are untouched.
# --------------------------------------------------------------------------

#: The approved policy identity of the P1/P2 amendment.
SOURCE_PROOF_POLICY_ID = "navia-media-source-proof/v1"

#: The consent policy revision that the approved profile requires.
SOURCE_PROOF_CONSENT_POLICY_REVISION = 2

#: The five consent scopes of the approved profile.  Revision 2 requires a
#: FRESH confirmation of exactly these scopes.
SOURCE_PROOF_CONSENT_SCOPE_IDS = (
    "bilibili_session_access",
    "temporary_media_download",
    "audio_local_processing",
    "frame_local_processing",
    "selected_frame_cloud_vision",
)

#: The revision-2 transport and envelope policies.  Same credential name
#: set, same envelope schema, new explicit consent revision.
BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY = CredentialTransportPolicy(
    adapter_id="bilibili",
    policy_id="bilibili-media-consent/v1",
    policy_revision=SOURCE_PROOF_CONSENT_POLICY_REVISION,
    credential_name_set_sha256="67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
)

BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY = CredentialEnvelopePolicy(
    adapter_id="bilibili",
    session_adapter_id="bilibili-cookie-session",
    policy_id="bilibili-media-consent/v1",
    policy_revision=SOURCE_PROOF_CONSENT_POLICY_REVISION,
    envelope_schema_version="BilibiliCredentialEnvelope/v1",
    credential_name_set_sha256="67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
    allowed_credential_names=frozenset({
        "DedeUserID", "DedeUserID__ckMd5", "SESSDATA", "b_nut", "bili_jct",
        "buvid3", "buvid4", "buvid_fp", "sid",
    }),
    required_credential_names=frozenset({"SESSDATA"}),
    domain_allowed=is_bilibili_cookie_domain,
)

#: The frozen manifest digest of the approved source-proof policy package.
#: It is a freeze-time commitment, not a runtime file dependency.
SOURCE_PROOF_POLICY_MANIFEST_SHA256 = (
    "0f0ca0345717fe5f93a1e6b7d0934be4f76e6eecf426cba1347e43dccbb1964b"
)

#: The schema identifiers of the approved package.
SOURCE_PROOF_HANDOFF_SCHEMA_ID = (
    "https://navia.local/contracts/gc-b6b-source-proof/local-processing-handoff/v1"
)
SOURCE_PROOF_PROCESSING_OWNER_SCHEMA_ID = (
    "https://navia.local/contracts/gc-b6b-source-proof/processing-owner-message/v1"
)

#: The asserted canonical UTC format of the approved package.
SOURCE_PROOF_UTC_FORMAT = "navia-utc-millisecond"


class SourceProofPolicyError(RuntimeError):
    """The approved policy package could not be loaded or is not approved."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def source_proof_policy_root() -> Path:
    """The root of the approved, sealed source-proof policy package.

    The package is DATA of the executed snapshot.  The resolution never
    reaches the network and never falls back to a design or reference path.
    """

    configured = os.environ.get("NAVIA_SOURCE_PROOF_POLICY_ROOT")
    if configured:
        return Path(configured)
    repository = Path(__file__).resolve().parents[5]
    return repository / "docs/active/project/contracts/gc-b6b-source-proof"


def parse_navia_utc_millisecond(value: Any) -> datetime | None:
    """Parse the asserted canonical UTC format, or return None.

    The format is exactly ``YYYY-MM-DDTHH:MM:SS.mmmZ`` with three
    fractional digits, a real calendar instant and an exact roundtrip.  No
    optional date-time dependency is installed and an unknown format is
    never silently ignored.
    """

    if not isinstance(value, str) or len(value) != 24 or not value.endswith("Z"):
        return None
    body = value[:-1]
    if "." not in body:
        return None
    stamp, _, fraction = body.partition(".")
    if len(fraction) != 3 or not fraction.isdigit():
        return None
    try:
        parsed = datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%S").replace(
            tzinfo=UTC, microsecond=int(fraction) * 1000
        )
    except ValueError:
        return None
    if parsed.microsecond // 1000 != int(fraction):
        return None
    if parsed.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.") + f"{parsed.microsecond // 1000:03d}" + "Z" != value:
        return None
    return parsed


class SourceProofPolicyPackage:
    """The approved policy package, loaded once and kept immutable.

    The loader is fail-closed: an unverified manifest, an unapproved freeze,
    a review that is not a bounded pass or a missing payload refuses the
    profile instead of degrading to a permissive default.
    """

    def __init__(self, root: Path | None = None) -> None:
        self.root = Path(root) if root else source_proof_policy_root()
        self._policy: dict[str, Any] | None = None
        self._schemas: dict[str, dict[str, Any]] = {}
        self._load()

    def _read_manifest(self) -> dict[str, str]:
        manifest_path = self.root / "PAYLOAD_MANIFEST.sha256"
        try:
            raw = manifest_path.read_bytes()
        except OSError as exc:
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_UNAVAILABLE",
                "The approved source-proof policy manifest is unreadable.",
            ) from exc
        digest = hashlib.sha256(raw).hexdigest()
        if digest != SOURCE_PROOF_POLICY_MANIFEST_SHA256:
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_DRIFTED",
                "The approved source-proof policy manifest does not match its freeze.",
            )
        entries: dict[str, str] = {}
        for line in raw.decode("utf-8").splitlines():
            if not line.strip():
                continue
            parts = line.split(None, 1)
            if len(parts) != 2:
                raise SourceProofPolicyError(
                    "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                    "The approved source-proof policy manifest is malformed.",
                )
            entries[parts[1].strip().lstrip("*")] = parts[0].strip()
        return entries

    def _verify_payloads(self, entries: dict[str, str]) -> None:
        for name, expected in sorted(entries.items()):
            path = self.root / name
            try:
                observed = hashlib.sha256(path.read_bytes()).hexdigest()
            except OSError as exc:
                raise SourceProofPolicyError(
                    "V3_MEDIA_SOURCE_PROOF_POLICY_UNAVAILABLE",
                    "An approved source-proof policy payload is unreadable.",
                ) from exc
            if observed != expected:
                raise SourceProofPolicyError(
                    "V3_MEDIA_SOURCE_PROOF_POLICY_DRIFTED",
                    "An approved source-proof policy payload does not match its freeze.",
                )

    def _load(self) -> None:
        entries = self._read_manifest()
        self._verify_payloads(entries)
        try:
            freeze = json.loads((self.root / "freeze.json").read_text(encoding="utf-8"))
            review = json.loads((self.root / "independent-review.json").read_text(encoding="utf-8"))
            policy = json.loads((self.root / "policy.json").read_text(encoding="utf-8"))
            handoff = json.loads((self.root / "local-processing-handoff.schema.json").read_text(encoding="utf-8"))
            owner = json.loads((self.root / "processing-owner-message.schema.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The approved source-proof policy package is unreadable.",
            ) from exc
        if (
            not isinstance(freeze, dict)
            or freeze.get("status") != "approved"
            or freeze.get("contractChange") != "explicit_versioned_product_security_policy"
            or freeze.get("externalActionAllowed") is not False
            or freeze.get("candidateAuthorized") is not False
            or freeze.get("consentPolicyRevision") != SOURCE_PROOF_CONSENT_POLICY_REVISION
            or freeze.get("policyId") != SOURCE_PROOF_POLICY_ID
        ):
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_NOT_APPROVED",
                "The source-proof policy freeze is not the approved revision-2 freeze.",
            )
        if (
            not isinstance(review, dict)
            or review.get("result") != "bounded_pass"
            or review.get("independent") is not True
            or review.get("blockingFindings") != 0
            or review.get("majorFindings") != 0
        ):
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_NOT_APPROVED",
                "The source-proof policy package has no bounded independent pass.",
            )
        if (
            not isinstance(policy, dict)
            or policy.get("policyId") != SOURCE_PROOF_POLICY_ID
            or policy.get("consentPolicyRevision") != SOURCE_PROOF_CONSENT_POLICY_REVISION
            or policy.get("activation") != "approved_freeze_and_explicit_composition"
        ):
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The source-proof policy document is not the approved profile.",
            )
        compatibility = policy.get("compatibility")
        if not isinstance(compatibility, dict) or compatibility.get("oldGrantAutoUpgrade") is not False:
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The source-proof policy document does not forbid an old-grant upgrade.",
            )
        self._policy = policy
        self._schemas = {
            SOURCE_PROOF_HANDOFF_SCHEMA_ID: handoff,
            SOURCE_PROOF_PROCESSING_OWNER_SCHEMA_ID: owner,
        }

    @property
    def policy(self) -> dict[str, Any]:
        if self._policy is None:  # pragma: no cover - the loader always sets it
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_UNAVAILABLE",
                "The source-proof policy package is not loaded.",
            )
        return dict(self._policy)

    def schema(self, schema_id: str) -> dict[str, Any]:
        try:
            return dict(self._schemas[schema_id])
        except KeyError as exc:
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The source-proof policy package has no such schema.",
            ) from exc

    def auxiliary_limit(self, name: str) -> Any:
        auxiliary = self.policy.get("auxiliaryAsr")
        if not isinstance(auxiliary, dict):
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The source-proof policy document has no auxiliary limits.",
            )
        return auxiliary.get(name)

    def hard_limit(self, name: str) -> Any:
        limits = self.policy.get("hardLimits")
        if not isinstance(limits, dict):
            raise SourceProofPolicyError(
                "V3_MEDIA_SOURCE_PROOF_POLICY_INVALID",
                "The source-proof policy document has no hard limits.",
            )
        return limits.get(name)


_PACKAGE: SourceProofPolicyPackage | None = None


def source_proof_package() -> SourceProofPolicyPackage:
    """The process wide approved source-proof policy package."""

    global _PACKAGE
    if _PACKAGE is None:
        _PACKAGE = SourceProofPolicyPackage()
    return _PACKAGE
