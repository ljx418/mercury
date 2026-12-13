from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import time
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from threading import Event, RLock, Timer
from typing import Any, Callable, Iterator


CHANNEL_TTL_SECONDS = 20
LEASE_TTL_SECONDS = 60
MAX_ENVELOPE_BODY_BYTES = 32_768

_EXTENSION_ID = re.compile(r"^[a-p]{32}$")
_CHANNEL_ID = re.compile(r"^pch_[a-f0-9]{32}$")
_LEASE_ID = re.compile(r"^pcl_[a-f0-9]{32}$")
_ENVELOPE_ID = re.compile(r"^pce_[a-f0-9]{32}$")
_TASK_ID = re.compile(r"^media_task_[a-f0-9]{32}$")
_ADAPTER_ID = re.compile(r"^[a-z][a-z0-9_-]{1,31}$")
_POLICY_ID = re.compile(r"^[a-z0-9_-]+-media-consent/v[1-9][0-9]*$")
_SHA256 = re.compile(r"^[a-f0-9]{64}$")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def isoformat(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class MediaCredentialFailure(RuntimeError):
    def __init__(self, code: str, status: int) -> None:
        super().__init__(code)
        self.code = code
        self.status = status


class MediaCredentialAuthenticator:
    """Authenticates only the narrow browser-to-runtime credential endpoints."""

    def __init__(self, session_acceptor: Callable[[str | None, str | None], bool] | None = None) -> None:
        self._session_acceptor = session_acceptor

    def configured_extension_origin(self) -> str | None:
        extension_id = os.environ.get("NAVIA_LOCAL_FILES_EXTENSION_ID", "")
        if not _EXTENSION_ID.fullmatch(extension_id):
            return None
        return f"chrome-extension://{extension_id}"

    def is_exact_origin(self, origin: str | None) -> bool:
        expected = self.configured_extension_origin()
        return expected is not None and origin == expected

    def authenticate_bootstrap(self, authorization: str | None, origin: str | None) -> None:
        expected = os.environ.get("NAVIA_LOCAL_FILES_TOKEN", "")
        prefix = "Bearer "
        if not authorization or not authorization.startswith(prefix):
            raise MediaCredentialFailure("V3_MEDIA_RUNTIME_AUTH_REQUIRED", 401)
        if origin is not None and not self.is_exact_origin(origin):
            raise MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403)
        supplied = authorization.removeprefix(prefix)
        master_matches = len(expected.encode("utf-8")) >= 32 and hmac.compare_digest(
            supplied.encode("utf-8"), expected.encode("utf-8")
        )
        if master_matches and self.is_exact_origin(origin):
            return
        if self._session_acceptor is not None and self._session_acceptor(authorization, origin):
            return
        raise MediaCredentialFailure("V3_MEDIA_RUNTIME_AUTH_REQUIRED", 401)


@dataclass(frozen=True)
class AcquisitionAccessContext:
    """The EXPLICIT, task-bound authority for one credential-dependent step.

    The context carries an authority IDENTITY, never a credential value:
    the caller cannot read a Cookie or a key from it, and the material is
    resolved exactly once by the owner that holds it.
    """

    mode: str
    task_id: str
    adapter_id: str
    authority_epoch: int
    credential_binding_sha256: str
    issued_at: str
    expires_at: str
    lease_id: str | None = None
    session_generation: str | None = None

    def is_valid_identity(self) -> bool:
        return (
            self.mode in {"task_lease", "persistent_session"}
            and bool(_TASK_ID.fullmatch(self.task_id))
            and bool(_ADAPTER_ID.fullmatch(self.adapter_id))
            and bool(_SHA256.fullmatch(self.credential_binding_sha256))
            and type(self.authority_epoch) is int
            and self.authority_epoch >= 0
        )


def credential_binding_digest(
    *, mode: str, task_id: str, adapter_id: str, authority_id: str
) -> str:
    """The digest of an authority IDENTITY.

    It is derived from the authority identity only.  A credential value and
    every value-derived digest are excluded by construction.
    """

    payload = "|".join((mode, task_id, adapter_id, authority_id)).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


@dataclass
class _ChannelEntry:
    token: str
    public: dict[str, Any]


@dataclass(frozen=True)
class CredentialTransportPolicy:
    adapter_id: str
    policy_id: str
    policy_revision: int
    credential_name_set_sha256: str


@dataclass(frozen=True)
class CredentialEnvelopePolicy:
    adapter_id: str
    session_adapter_id: str
    policy_id: str
    policy_revision: int
    envelope_schema_version: str
    credential_name_set_sha256: str
    allowed_credential_names: frozenset[str]
    required_credential_names: frozenset[str]
    domain_allowed: Callable[[str], bool]


@dataclass
class _LeaseEntry:
    public: dict[str, Any]
    credentials: list[dict[str, Any]]
    revocation_token: str
    cancel_expiry: Callable[[], None]


class _Order6LeaseStop:
    """A temporary callback with observable ownership transfer to revoke."""

    def __init__(self, owner: CredentialLeaseStore, lease_id: str, task_id: str, callback: Callable[[], None]) -> None:
        self.owner = owner
        self.lease_id = lease_id
        self.task_id = task_id
        self.callback = callback
        self.taken = False
        self.delivered = False
        self.finished = Event()

    def __call__(self) -> None:
        try:
            self.callback()
            self.delivered = True
        finally:
            self.finished.set()


def schedule_expiry(delay_seconds: float, callback: Callable[[], None]) -> Callable[[], None]:
    timer = Timer(delay_seconds, callback)
    timer.daemon = True
    timer.start()
    return timer.cancel


class CredentialAccessOwner:
    """Select EXACTLY ONE authority and resolve its material exactly once.

    The selection happens BEFORE any retrieval: an explicit short lease or
    the verified configured persistent session generation.  An expiry or a
    revocation is never caught to switch to another authority, and the
    caller never receives a naked credential list that it could keep.
    """

    def __init__(
        self,
        *,
        leases: CredentialLeaseStore,
        persistent: Any,
        authority_epoch: Callable[[str], int] | None = None,
    ) -> None:
        self._leases = leases
        self._persistent = persistent
        self._authority_epoch = authority_epoch or (lambda task_id: 0)

    def select(
        self, *, task_id: str, adapter_id: str, lease_id: str | None = None
    ) -> AcquisitionAccessContext:
        """Bind ONE authority for ONE task-bound credential-dependent step."""

        if not _TASK_ID.fullmatch(task_id) or not _ADAPTER_ID.fullmatch(adapter_id):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
        epoch = int(self._authority_epoch(task_id))
        if lease_id:
            public = self._leases.lease_authority(lease_id, task_id)
            if public.get("adapterId") != adapter_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            context = AcquisitionAccessContext(
                mode="task_lease",
                task_id=task_id,
                adapter_id=adapter_id,
                authority_epoch=epoch,
                credential_binding_sha256=credential_binding_digest(
                    mode="task_lease",
                    task_id=task_id,
                    adapter_id=adapter_id,
                    authority_id=lease_id,
                ),
                issued_at=str(public.get("issuedAt") or ""),
                expires_at=str(public.get("expiresAt") or ""),
                lease_id=lease_id,
            )
        else:
            generation = self._persistent.session_generation(adapter_id)
            context = AcquisitionAccessContext(
                mode="persistent_session",
                task_id=task_id,
                adapter_id=adapter_id,
                authority_epoch=epoch,
                credential_binding_sha256=credential_binding_digest(
                    mode="persistent_session",
                    task_id=task_id,
                    adapter_id=adapter_id,
                    authority_id=str(generation),
                ),
                issued_at=str(generation.get("issuedAt") or ""),
                expires_at=str(generation.get("expiresAt") or ""),
                session_generation=str(generation.get("generation") or ""),
            )
        if not context.is_valid_identity():
            raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
        return context

    @contextmanager
    def commit_guard(self, context: AcquisitionAccessContext) -> Iterator[dict[str, Any]]:
        """Hold the SELECTED authority while a local handoff commits.

        The expiry, the revoke and the persistent generation checks are
        serialized with the commit: exactly one of them wins.
        """

        if context.mode == "task_lease" and context.lease_id:
            with self._leases.commit_guard(context.lease_id, context.task_id):
                yield dict(context.__dict__)
            return
        if context.mode == "persistent_session" and context.session_generation:
            with self._persistent.session_generation_guard(
                context.adapter_id, context.session_generation
            ):
                yield dict(context.__dict__)
            return
        raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)

    def register_stop(self, context: AcquisitionAccessContext, stop: Callable[[], None]) -> bool:
        """Register the stop of the local work that consumed the authority.

        The registration is TASK scoped and happens inside the SAME guard
        as the commit: a revocation can never pass between them.
        """

        if not callable(stop):
            return False
        if context.mode == "task_lease" and context.lease_id:
            return self._leases.register_handoff_stop(context.lease_id, context.task_id, stop)
        if context.mode == "persistent_session":
            return bool(
                self._persistent.register_authority_stop(context.task_id, stop)
            )
        return False

    @contextmanager
    def local_processing_guard(
        self, context: AcquisitionAccessContext
    ) -> Iterator[dict[str, Any]]:
        """Hold the SELECTED authority while the local processing publishes.

        A CONSUMED task lease may pass its NATURAL expiry: the local work was
        already authorized and its handoff was consumed.  The guard requires
        the actual in-memory consumed marker, the exact task and lease and a
        lease that was not revoked.  It never resolves a credential, never
        renews an expiry, never reconstructs a grant from the handoff audit
        and never issues a token.

        The persistent generation uses the EXISTING generation guard: it is
        metadata only and it never reads a secret.  A missing runtime
        context or a changed generation refuses.
        """

        if context.mode == "task_lease" and context.lease_id:
            with self._leases.local_processing_guard(context.lease_id, context.task_id):
                yield dict(context.__dict__)
            return
        if context.mode == "persistent_session" and context.session_generation:
            with self._persistent.session_generation_guard(
                context.adapter_id, context.session_generation
            ):
                yield dict(context.__dict__)
            return
        raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)

    def select_for_task(
        self, *, task_id: str, adapter_id: str
    ) -> AcquisitionAccessContext:
        """Select the authority of ONE task BEFORE any retrieval.

        The configured persistent session is preferred and the task's lease
        is the fallback.  The selection happens ONCE: an expiry or a
        revocation is never caught to switch to another authority.
        """

        try:
            return self.select(task_id=task_id, adapter_id=adapter_id)
        except MediaCredentialFailure:
            lease = self._leases.lease_for_task(task_id, adapter_id)
            if lease is None:
                raise
            return self.select(
                task_id=task_id, adapter_id=adapter_id, lease_id=str(lease["leaseId"])
            )

    def resolve(self, context: AcquisitionAccessContext) -> list[dict[str, Any]]:
        """Resolve the credential material of the SELECTED authority once."""

        if context.mode == "task_lease":
            if not context.lease_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
            return self._leases.resolve_credentials(context.lease_id, context.task_id)
        if context.mode == "persistent_session":
            generation = self._persistent.session_generation(context.adapter_id)
            if generation.get("generation") != context.session_generation:
                # The persistent authority was disabled, deleted or replaced
                # after the selection: the selection is never switched.
                raise MediaCredentialFailure("V3_MEDIA_PERSISTENT_SESSION_UNAVAILABLE", 409)
            return self._persistent.resolve_credentials()
        raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)

    def release(self, context: AcquisitionAccessContext) -> None:
        """Release the credential material reference of the selected authority.

        This is a reference and container release, never a claim of physical
        erasure of an immutable string.  The release is TASK scoped: it never
        broadcasts an unused lease release to another task and it never
        restores an access.
        """

        if context.mode == "task_lease" and context.lease_id:
            try:
                self._release_task_lease_credentials(context)
            except Exception:
                return
        return None

    def _release_task_lease_credentials(self, context: AcquisitionAccessContext) -> bool:
        """Report container release only, not task, handoff or lease teardown."""
        if context.mode != "task_lease" or not context.lease_id:
            return False
        return self._leases.release_credentials(context.lease_id, context.task_id) is True


class CredentialChannelStore:
    """Process-memory-only, one-shot channel capability store."""

    def __init__(
        self,
        now: Callable[[], datetime] = utc_now,
        policies: tuple[CredentialTransportPolicy, ...] = (),
    ) -> None:
        self._now = now
        self._policies = {policy.adapter_id: policy for policy in policies}
        self._entries: dict[str, _ChannelEntry] = {}
        self._records: dict[str, dict[str, Any]] = {}
        self._terminal_token_failures: dict[str, str] = {}
        self._lock = RLock()

    @staticmethod
    def _token_digest(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    @staticmethod
    def validate_metadata(body: Any) -> dict[str, Any]:
        required = {
            "taskId", "adapterId", "policyId", "policyRevision",
            "browserSessionBindingSha256", "credentialNameSetSha256",
        }
        if not isinstance(body, dict) or set(body) != required:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if not isinstance(body["taskId"], str) or not _TASK_ID.fullmatch(body["taskId"]):
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if not isinstance(body["adapterId"], str) or not _ADAPTER_ID.fullmatch(body["adapterId"]):
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if not isinstance(body["policyId"], str) or not _POLICY_ID.fullmatch(body["policyId"]):
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if type(body["policyRevision"]) is not int or body["policyRevision"] < 1:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        for key in ("browserSessionBindingSha256", "credentialNameSetSha256"):
            if not isinstance(body[key], str) or not _SHA256.fullmatch(body[key]):
                raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        return dict(body)

    def issue(self, metadata: Any, extension_origin: str) -> tuple[str, dict[str, Any]]:
        body = self.validate_metadata(metadata)
        if self._policies:
            policy = self._policies.get(body["adapterId"])
            if policy is None:
                raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
            if body["policyId"] != policy.policy_id:
                raise MediaCredentialFailure("V3_MEDIA_POLICY_NOT_GRANTED", 403)
            if body["policyRevision"] != policy.policy_revision:
                raise MediaCredentialFailure("V3_MEDIA_POLICY_REVISION_MISMATCH", 409)
            if body["credentialNameSetSha256"] != policy.credential_name_set_sha256:
                raise MediaCredentialFailure("V3_MEDIA_CREDENTIAL_SET_INVALID", 400)
        now = self._now()
        expires = now + timedelta(seconds=CHANNEL_TTL_SECONDS)
        token = secrets.token_urlsafe(32)
        channel_id = f"pch_{secrets.token_hex(16)}"
        public = {
            "schemaVersion": "portal-credential-channel-record/v1",
            "channelId": channel_id,
            **body,
            "extensionOriginSha256": hashlib.sha256(extension_origin.encode("utf-8")).hexdigest(),
            "transport": "authenticated_loopback_one_shot",
            "oneShot": True,
            "channelTokenPersisted": False,
            "issuedAt": isoformat(now),
            "expiresAt": isoformat(expires),
            "status": "issued",
            "failureCode": None,
        }
        with self._lock:
            self._entries[token] = _ChannelEntry(token=token, public=public)
            self._records[channel_id] = public
        return token, deepcopy(public)

    def consume(self, token: str) -> dict[str, Any]:
        with self._lock:
            token_digest = self._token_digest(token)
            entry = self._entries.pop(token, None)
            if entry is None:
                terminal_failure = self._terminal_token_failures.get(token_digest)
                if terminal_failure == "V3_MEDIA_CHANNEL_REPLAYED":
                    raise MediaCredentialFailure(terminal_failure, 409)
                if terminal_failure == "V3_MEDIA_CHANNEL_EXPIRED":
                    raise MediaCredentialFailure(terminal_failure, 410)
                raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 401)
            expires_at = datetime.fromisoformat(entry.public["expiresAt"].replace("Z", "+00:00"))
            if self._now() > expires_at:
                entry.public.update(status="expired", failureCode="V3_MEDIA_CHANNEL_EXPIRED")
                self._terminal_token_failures[token_digest] = "V3_MEDIA_CHANNEL_EXPIRED"
                raise MediaCredentialFailure("V3_MEDIA_CHANNEL_EXPIRED", 410)
            if entry.public["status"] != "issued":
                raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 401)
            entry.public.update(status="consumed", failureCode=None)
            self._terminal_token_failures[token_digest] = "V3_MEDIA_CHANNEL_REPLAYED"
            return deepcopy(entry.public)

    def public_record(self, channel_id: str) -> dict[str, Any] | None:
        if not _CHANNEL_ID.fullmatch(channel_id):
            return None
        with self._lock:
            record = self._records.get(channel_id)
            return deepcopy(record) if record is not None else None

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()
            self._records.clear()
            self._terminal_token_failures.clear()

    def size(self) -> int:
        with self._lock:
            now = self._now()
            for token, entry in list(self._entries.items()):
                expires_at = datetime.fromisoformat(entry.public["expiresAt"].replace("Z", "+00:00"))
                if now > expires_at:
                    entry.public.update(status="expired", failureCode="V3_MEDIA_CHANNEL_EXPIRED")
                    self._terminal_token_failures[self._token_digest(token)] = "V3_MEDIA_CHANNEL_EXPIRED"
                    del self._entries[token]
            return len(self._entries)


class CredentialLeaseStore:
    """Short-lived credential material that can never be serialized by this API."""

    def __init__(
        self,
        policies: tuple[CredentialEnvelopePolicy, ...],
        now: Callable[[], datetime] = utc_now,
        schedule: Callable[[float, Callable[[], None]], Callable[[], None]] = schedule_expiry,
    ) -> None:
        self._policies = {policy.adapter_id: policy for policy in policies}
        self._now = now
        self._schedule = schedule
        self._leases: dict[str, _LeaseEntry] = {}
        self._seen_envelope_ids: set[str] = set()
        # P2: an in-memory verifier of the ORIGINAL revocation token for the
        # leases that actually consumed a local handoff.  The digest is never
        # persisted and grants no access of its own.
        self._revocation_digests: dict[str, str] = {}
        self._consumed_handoffs: set[str] = set()
        self._handoff_stops: dict[str, Callable[[], None]] = {}
        self._lock = RLock()

    @staticmethod
    def _parse_datetime(value: Any) -> datetime:
        if not isinstance(value, str):
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400) from None
        if parsed.tzinfo is None:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        return parsed.astimezone(timezone.utc)

    def issue(self, channel: dict[str, Any], envelope: Any) -> tuple[str, dict[str, Any]]:
        envelope_keys = {
            "schemaVersion", "envelopeId", "channelId", "taskId", "adapterId", "sessionAdapterId",
            "policyId", "policyRevision", "browserSessionBindingSha256", "credentialNameSetSha256",
            "issuedAt", "expiresAt", "credentials",
        }
        if not isinstance(envelope, dict) or set(envelope) != envelope_keys:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        envelope_id = envelope.get("envelopeId")
        if not isinstance(envelope_id, str) or not _ENVELOPE_ID.fullmatch(envelope_id):
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        with self._lock:
            if envelope_id in self._seen_envelope_ids:
                raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_REPLAYED", 409)
            self._seen_envelope_ids.add(envelope_id)

        adapter_id = envelope.get("adapterId")
        policy = self._policies.get(adapter_id) if isinstance(adapter_id, str) else None
        if policy is None or envelope.get("schemaVersion") != policy.envelope_schema_version:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        if envelope.get("sessionAdapterId") != policy.session_adapter_id:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        if envelope.get("channelId") != channel["channelId"]:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if envelope.get("taskId") != channel["taskId"]:
            raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 409)
        if adapter_id != channel["adapterId"]:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
        if envelope.get("policyId") != channel["policyId"] or envelope.get("policyId") != policy.policy_id:
            raise MediaCredentialFailure("V3_MEDIA_POLICY_NOT_GRANTED", 403)
        if (
            type(envelope.get("policyRevision")) is not int
            or envelope["policyRevision"] != channel["policyRevision"]
            or envelope["policyRevision"] != policy.policy_revision
        ):
            raise MediaCredentialFailure("V3_MEDIA_POLICY_REVISION_MISMATCH", 409)
        if envelope.get("browserSessionBindingSha256") != channel["browserSessionBindingSha256"]:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        if (
            envelope.get("credentialNameSetSha256") != channel["credentialNameSetSha256"]
            or envelope.get("credentialNameSetSha256") != policy.credential_name_set_sha256
        ):
            raise MediaCredentialFailure("V3_MEDIA_CREDENTIAL_SET_INVALID", 400)

        channel_issued = self._parse_datetime(channel["issuedAt"])
        channel_expires = self._parse_datetime(channel["expiresAt"])
        envelope_issued = self._parse_datetime(envelope.get("issuedAt"))
        envelope_expires = self._parse_datetime(envelope.get("expiresAt"))
        now = self._now().astimezone(timezone.utc)
        if envelope_issued < channel_issued or envelope_issued > channel_expires:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_EXPIRED", 410)
        if envelope_expires <= envelope_issued or envelope_expires > channel_expires or now > envelope_expires:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_EXPIRED", 410)

        raw_credentials = envelope.get("credentials")
        if not isinstance(raw_credentials, list) or not 1 <= len(raw_credentials) <= len(policy.allowed_credential_names):
            raise MediaCredentialFailure("V3_MEDIA_CREDENTIAL_SET_INVALID", 400)
        credential_keys = {"name", "value", "domain", "path", "secure", "httpOnly", "sameSite", "expirationDate"}
        credentials: list[dict[str, Any]] = []
        names: set[str] = set()
        for raw in raw_credentials:
            if not isinstance(raw, dict) or set(raw) != credential_keys:
                raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400)
            name = raw.get("name")
            value = raw.get("value")
            domain = raw.get("domain")
            path = raw.get("path")
            expiration = raw.get("expirationDate")
            if (
                not isinstance(name, str)
                or name not in policy.allowed_credential_names
                or name in names
                or not isinstance(value, str)
                or not value
                or not isinstance(domain, str)
                or not policy.domain_allowed(domain)
                or not isinstance(path, str)
                or not path.startswith("/")
                or type(raw.get("secure")) is not bool
                or type(raw.get("httpOnly")) is not bool
                or raw.get("sameSite") not in {"no_restriction", "lax", "strict", "unspecified"}
                or not (expiration is None or (isinstance(expiration, (int, float)) and not isinstance(expiration, bool)))
            ):
                raise MediaCredentialFailure("V3_MEDIA_CREDENTIAL_SET_INVALID", 400)
            names.add(name)
            credentials.append(dict(raw))
        if not policy.required_credential_names.issubset(names):
            raise MediaCredentialFailure("V3_MEDIA_CREDENTIAL_SET_INVALID", 400)

        issued_at = now
        expires_at = issued_at + timedelta(seconds=LEASE_TTL_SECONDS)
        lease_id = f"pcl_{secrets.token_hex(16)}"
        revocation_token = secrets.token_urlsafe(32)
        public = {
            "schemaVersion": "portal-credential-lease/v1",
            "leaseId": lease_id,
            "envelopeId": envelope_id,
            "taskId": channel["taskId"],
            "adapterId": policy.adapter_id,
            "policyId": policy.policy_id,
            "policyRevision": policy.policy_revision,
            "browserSessionBindingSha256": channel["browserSessionBindingSha256"],
            "credentialNameSetSha256": policy.credential_name_set_sha256,
            "credentialCount": len(credentials),
            "transportMode": "one_shot_envelope",
            "secretStorage": "runtime_process_memory_only",
            "serverValidationStatus": "not_performed",
            "issuedAt": isoformat(issued_at),
            "expiresAt": isoformat(expires_at),
            "state": "active",
            "failureCode": None,
        }
        with self._lock:
            entry = _LeaseEntry(
                public=public,
                credentials=credentials,
                revocation_token=revocation_token,
                cancel_expiry=lambda: None,
            )
            self._leases[lease_id] = entry
            self._revocation_digests[lease_id] = hashlib.sha256(
                revocation_token.encode("utf-8")
            ).hexdigest()
            entry.cancel_expiry = self._schedule(
                LEASE_TTL_SECONDS,
                lambda: self._expire_lease(lease_id),
            )
        return revocation_token, deepcopy(public)

    def _expire_entry(self, entry: _LeaseEntry) -> None:
        entry.cancel_expiry()
        entry.credentials.clear()
        entry.revocation_token = ""
        entry.public.update(state="expired", failureCode="V3_MEDIA_LEASE_EXPIRED")

    def _expire_lease(self, lease_id: str) -> None:
        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is not None and entry.public["state"] == "active":
                self._expire_entry(entry)

    def lease_authority(self, lease_id: str, task_id: str) -> dict[str, Any]:
        """The public authority record of ONE active lease of THIS task."""

        if not _LEASE_ID.fullmatch(lease_id):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            if entry.public["taskId"] != task_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            expires_at = self._parse_datetime(entry.public["expiresAt"])
            if entry.public["state"] != "active" or self._now().astimezone(timezone.utc) > expires_at:
                self._expire_entry(entry)
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            return deepcopy(entry.public)

    def release_credentials(self, lease_id: str, task_id: str) -> bool:
        """Release the credential material of ONE lease of THIS task.

        The release is task scoped: it never broadcasts an unused lease
        release to another task, and it never restores an access.
        """

        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None or entry.public["taskId"] != task_id:
                return False
            entry.credentials.clear()
            return True

    def register_handoff_stop(
        self, lease_id: str, task_id: str, stop: Callable[[], None]
    ) -> bool:
        """Register the stop of the local work that CONSUMED this lease.

        The registration happens inside the SAME lock as the commit, so a
        revocation can never pass between the commit and its stop.
        """

        with self._lock:
            entry = self._leases.get(lease_id)
            if (entry is None or entry.public["taskId"] != task_id
                    or isinstance(self._handoff_stops.get(lease_id), _Order6LeaseStop)):
                return False
            self._handoff_stops[lease_id] = stop
            return True

    def _register_order6_stop(
        self, lease_id: str, task_id: str, callback: Callable[[], None],
    ) -> _Order6LeaseStop | None:
        """Keep the exact active unconsumed lease, without replacing any stop."""
        if not callable(callback):
            return None
        with self.commit_guard(lease_id, task_id):
            if lease_id in self._handoff_stops or lease_id in self._consumed_handoffs:
                return None
            registration = _Order6LeaseStop(self, lease_id, task_id, callback)
            self._handoff_stops[lease_id] = registration
            return registration

    def _order6_stop_matches(self, registration: _Order6LeaseStop) -> bool:
        if type(registration) is not _Order6LeaseStop or registration.owner is not self:
            return False
        with self.commit_guard(registration.lease_id, registration.task_id):
            return (self._handoff_stops.get(registration.lease_id) is registration
                    and registration.lease_id not in self._consumed_handoffs)

    def _withdraw_order6_stop(self, registration: _Order6LeaseStop, *, deadline: float) -> bool:
        """Remove an exact registration or join its exact already-taken delivery."""
        if type(registration) is not _Order6LeaseStop or registration.owner is not self:
            return False
        with self._lock:
            lease_id = registration.lease_id
            entry = self._leases.get(lease_id)
            if entry is None or entry.public["taskId"] != registration.task_id:
                return False
            current = self._handoff_stops.get(lease_id)
            if current is registration:
                del self._handoff_stops[lease_id]
                return True
            if current is not None or not registration.taken:
                return False
        # revoke() must be free to invoke a callback that acquires the task gate.
        return registration.finished.wait(timeout=max(0.0, deadline - time.monotonic())) and registration.delivered

    def _take_handoff_stop(self, lease_id: str) -> Callable[[], None] | None:
        """Transfer under the lease lock, before revoke releases it to signal."""
        stop = self._handoff_stops.pop(lease_id, None)
        if isinstance(stop, _Order6LeaseStop):
            stop.taken = True
        return stop

    def mark_handoff_consumed(
        self, lease_id: str, task_id: str, *, stop: Callable[[], None] | None = None
    ) -> None:
        """Record that this lease actually consumed a local handoff.

        Only such a lease may later be revoked with its ORIGINAL token after
        a natural expiry.  The marker is in memory and never authorizes a
        credential access of its own.
        """

        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None or entry.public["taskId"] != task_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            if isinstance(self._handoff_stops.get(lease_id), _Order6LeaseStop):
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            self._consumed_handoffs.add(lease_id)
            if stop is not None:
                self._handoff_stops[lease_id] = stop

    def consumed_handoff(self, lease_id: str) -> bool:
        with self._lock:
            return lease_id in self._consumed_handoffs

    @contextmanager
    def local_processing_guard(self, lease_id: str, task_id: str) -> Iterator[dict[str, Any]]:
        """Hold a CONSUMED lease while the local processing continues.

        The NATURAL expiry is allowed: the local work was already authorized
        and its handoff was consumed.  The guard requires the ACTUAL in-memory
        consumed marker, the exact task and lease and a lease that was not
        revoked.  It never resolves a credential, never renews the expiry,
        never reconstructs a grant from the audit and never issues a token.
        """

        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            if entry.public["taskId"] != task_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            if lease_id not in self._consumed_handoffs:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
            if entry.public.get("state") == "revoked":
                raise MediaCredentialFailure("V3_MEDIA_LEASE_REVOKED", 403)
            yield dict(entry.public)

    @contextmanager
    def commit_guard(self, lease_id: str, task_id: str) -> Iterator[dict[str, Any]]:
        """Hold the selected lease authority while a local handoff commits.

        The expiry and revoke checks are serialized with the commit: a
        natural expiry that happens first aborts the commit, and a commit
        that happens first keeps the already-authorized local work.
        """

        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            if entry.public["taskId"] != task_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            expires_at = self._parse_datetime(entry.public["expiresAt"])
            if entry.public["state"] != "active" or self._now().astimezone(timezone.utc) > expires_at:
                self._expire_entry(entry)
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            yield dict(entry.public)

    def resolve_credentials(self, lease_id: str, task_id: str) -> list[dict[str, Any]]:
        if not _LEASE_ID.fullmatch(lease_id):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            expires_at = self._parse_datetime(entry.public["expiresAt"])
            if self._now().astimezone(timezone.utc) > expires_at:
                self._expire_entry(entry)
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            if entry.public["taskId"] != task_id:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_TASK_MISMATCH", 403)
            if entry.public["state"] != "active":
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            return deepcopy(entry.credentials)

    def lease_for_task(self, task_id: str, adapter_id: str) -> dict[str, Any] | None:
        """The public authority record of the ACTIVE lease of THIS task.

        It is the identity of the authority, never its credential material.
        """

        if not _TASK_ID.fullmatch(task_id) or not _ADAPTER_ID.fullmatch(adapter_id):
            return None
        with self._lock:
            now = self._now().astimezone(timezone.utc)
            matches: list[dict[str, Any]] = []
            for entry in self._leases.values():
                if entry.public["state"] == "active" and now > self._parse_datetime(entry.public["expiresAt"]):
                    self._expire_entry(entry)
                if (
                    entry.public["state"] == "active"
                    and entry.public["taskId"] == task_id
                    and entry.public["adapterId"] == adapter_id
                ):
                    matches.append(dict(entry.public))
            if len(matches) != 1:
                return None
            return matches[0]

    def resolve_for_task(self, task_id: str, adapter_id: str) -> list[dict[str, Any]]:
        """Private task-bound lookup; public task records never need a lease capability."""
        if not _TASK_ID.fullmatch(task_id) or not _ADAPTER_ID.fullmatch(adapter_id):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
        with self._lock:
            now = self._now().astimezone(timezone.utc)
            matches: list[_LeaseEntry] = []
            for entry in self._leases.values():
                if entry.public["state"] == "active" and now > self._parse_datetime(entry.public["expiresAt"]):
                    self._expire_entry(entry)
                if (
                    entry.public["state"] == "active"
                    and entry.public["taskId"] == task_id
                    and entry.public["adapterId"] == adapter_id
                ):
                    matches.append(entry)
            if len(matches) != 1:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_REQUIRED", 403)
            return deepcopy(matches[0].credentials)

    def revoke(self, lease_id: str, revocation_token: str) -> dict[str, Any]:
        if not _LEASE_ID.fullmatch(lease_id):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
        stop: Callable[[], None] | None = None
        with self._lock:
            entry = self._leases.get(lease_id)
            if entry is None:
                raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
            expired = (
                entry.public["state"] != "active"
                or self._now().astimezone(timezone.utc) > self._parse_datetime(entry.public["expiresAt"])
            )
            if expired:
                # P2 (amended): an actually CONSUMED handoff keeps an in-memory
                # verifier of the ORIGINAL token.  The original expiry is not
                # changed and the credential access is not restored.  An
                # expired lease WITHOUT a consumed handoff keeps the legacy
                # expiry response.
                digest = self._revocation_digests.get(lease_id)
                if digest is None or lease_id not in self._consumed_handoffs:
                    self._expire_entry(entry)
                    raise MediaCredentialFailure("V3_MEDIA_LEASE_EXPIRED", 410)
                observed = hashlib.sha256(revocation_token.encode("utf-8")).hexdigest()
                if not hmac.compare_digest(digest.encode("utf-8"), observed.encode("utf-8")):
                    raise MediaCredentialFailure("V3_MEDIA_LEASE_REVOKED", 403)
                entry.cancel_expiry()
                entry.credentials.clear()
                entry.revocation_token = ""
                entry.public.update(state="revoked", failureCode="V3_MEDIA_LEASE_REVOKED")
                stop = self._take_handoff_stop(lease_id)
                result = deepcopy(entry.public)
            else:
                if not hmac.compare_digest(entry.revocation_token.encode("utf-8"), revocation_token.encode("utf-8")):
                    raise MediaCredentialFailure("V3_MEDIA_LEASE_REVOKED", 403)
                entry.cancel_expiry()
                entry.credentials.clear()
                entry.revocation_token = ""
                entry.public.update(state="revoked", failureCode="V3_MEDIA_LEASE_REVOKED")
                # An ACTIVE revocation stops the local work that consumed
                # this authority exactly like the revoked-after-expiry one.
                stop = self._take_handoff_stop(lease_id)
                result = deepcopy(entry.public)
        if stop is not None:
            # The stop is latched OUTSIDE the owner lock.
            try:
                stop()
            except Exception:  # noqa: BLE001 - the revocation itself succeeded
                pass
        return result

    def clear(self) -> None:
        with self._lock:
            for entry in self._leases.values():
                entry.cancel_expiry()
                entry.credentials.clear()
                entry.revocation_token = ""
            self._leases.clear()
            self._seen_envelope_ids.clear()
            self._revocation_digests.clear()
            self._consumed_handoffs.clear()
            self._handoff_stops.clear()

    def size(self) -> int:
        with self._lock:
            now = self._now().astimezone(timezone.utc)
            for entry in self._leases.values():
                if entry.public["state"] == "active" and now > self._parse_datetime(entry.public["expiresAt"]):
                    self._expire_entry(entry)
            return sum(1 for entry in self._leases.values() if entry.public["state"] == "active")
