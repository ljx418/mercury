"""GC-B6B P1/P2: the policy loader, the credential owners and the handoff.

These are the direct owner cases of F1 and F2.  They exercise the REAL
owners: the sealed policy loader, the credential lease store, the
persistent portal settings store, the access owner and the local processing
handoff owner.  No credential value, Cookie, network or Provider is
involved, and nothing is persisted outside the owned test roots.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from navia_runtime.modules.media_companion.bilibili_policy import (
    SOURCE_PROOF_CONSENT_POLICY_REVISION,
    SOURCE_PROOF_POLICY_ID,
    SourceProofPolicyError,
    parse_navia_utc_millisecond,
    source_proof_package,
)
from navia_runtime.modules.media_companion.credential_transport import (
    CredentialAccessOwner,
    CredentialChannelStore,
    CredentialLeaseStore,
    MediaCredentialFailure,
)
from navia_runtime.modules.media_companion.portal_settings import MediaPortalSettingsStore
from navia_runtime.modules.media_companion.processing_handoff import (
    ProcessingHandoffOwner,
    ProcessingHandoffError,
)
from navia_runtime.modules.media_companion.vision.provider_settings import MemorySecretStore

import binding_acquisition_fixture as fixture


TASK_ID = "media_task_" + "1" * 32
OTHER_TASK_ID = "media_task_" + "2" * 32


def _utc(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


# ---------------------------------------------------------------------------
# The sealed policy loader.
# ---------------------------------------------------------------------------


def test_the_sealed_policy_package_loads_and_is_approved():
    package = source_proof_package()
    policy = package.policy
    assert policy["policyId"] == SOURCE_PROOF_POLICY_ID
    assert policy["consentPolicyRevision"] == SOURCE_PROOF_CONSENT_POLICY_REVISION
    assert policy["activation"] == "approved_freeze_and_explicit_composition"
    assert policy["compatibility"]["oldGrantAutoUpgrade"] is False
    assert policy["compatibility"]["oldD1Unchanged"] is True
    assert policy["auxiliaryAsr"]["maximumAttemptsPerAcquisition"] == 1
    assert policy["auxiliaryAsr"]["cleanupBeforeConsumptionPublication"] == [
        "provider", "staging", "input_wav",
    ]
    assert policy["handoff"]["inputKind"] == "verified_portal_full_video"
    assert policy["handoff"]["naturalExpiryBeforeCommit"] == "abort_and_cleanup"
    assert policy["handoff"]["naturalExpiryAfterCommit"] == "credential_closed_local_processing_may_continue"
    assert policy["handoff"]["newCredentialAccessByLocalHandle"] is False
    assert policy["handoff"]["leaseRenewalAllowed"] is False
    assert policy["revocation"]["afterExpiry"] == "original_token_only_for_consumed_handoff"
    assert policy["revocation"]["revocationTokenDigestPersistenceAllowed"] is False
    assert policy["hardLimits"]["providerRequestsPerAdapter"] == 8
    assert policy["hardLimits"]["primarySources"] == 6
    assert policy["hardLimits"]["candidateRetries"] == 0
    assert policy["hardLimits"]["cleanupFailureMaySucceed"] is False
    assert len(policy["consentScopeIds"]) == 5


def test_the_policy_loader_refuses_a_drifted_package(tmp_path):
    from navia_runtime.modules.media_companion.bilibili_policy import SourceProofPolicyPackage

    root = Path(tmp_path) / "package"
    root.mkdir()
    (root / "PAYLOAD_MANIFEST.sha256").write_text("0" * 64 + "  policy.json\n", encoding="utf-8")
    with pytest.raises(SourceProofPolicyError):
        SourceProofPolicyPackage(root)


def test_the_asserted_utc_format_is_exact():
    assert parse_navia_utc_millisecond("2026-11-08T19:34:21.066Z") is not None
    assert parse_navia_utc_millisecond("2026-11-08T19:34:21Z") is None
    assert parse_navia_utc_millisecond("2026-11-08T19:34:21.066+00:00") is None
    assert parse_navia_utc_millisecond("2026-13-08T19:34:21.066Z") is None
    assert parse_navia_utc_millisecond("2026-11-08T19:34:21.66Z") is None


# ---------------------------------------------------------------------------
# The credential owners.
# ---------------------------------------------------------------------------


def _lease_stack(now=None):
    from navia_runtime.modules.media_companion.bilibili_policy import (
        BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,
        BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY,
    )

    channels = CredentialChannelStore(policies=(BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY,))
    leases = (
        CredentialLeaseStore(policies=(BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,))
        if now is None
        else CredentialLeaseStore(policies=(BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,), now=now)
    )
    return channels, leases


def _issue_lease(channels, leases, *, task_id: str = TASK_ID):
    now = datetime.now(timezone.utc)
    metadata = {
        "taskId": task_id,
        "adapterId": "bilibili",
        "policyId": "bilibili-media-consent/v1",
        "policyRevision": SOURCE_PROOF_CONSENT_POLICY_REVISION,
        "browserSessionBindingSha256": "2" * 64,
        "credentialNameSetSha256": "67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2",
    }
    token, channel = channels.issue(metadata, "chrome-extension://" + "b" * 32)
    envelope = {
        "schemaVersion": "BilibiliCredentialEnvelope/v1",
        "envelopeId": "pce_" + ("6" if task_id == TASK_ID else "7") * 32,
        "channelId": channel["channelId"],
        "taskId": channel["taskId"],
        "adapterId": channel["adapterId"],
        "sessionAdapterId": "bilibili-cookie-session",
        "policyId": channel["policyId"],
        "policyRevision": channel["policyRevision"],
        "browserSessionBindingSha256": channel["browserSessionBindingSha256"],
        "credentialNameSetSha256": channel["credentialNameSetSha256"],
        "issuedAt": channel["issuedAt"],
        "expiresAt": channel["expiresAt"],
        "credentials": [{
            "name": "SESSDATA",
            "value": "synthetic-local-value",
            "domain": ".bilibili.com",
            "path": "/",
            "secure": True,
            "httpOnly": True,
            "sameSite": "no_restriction",
            "expirationDate": None,
        }],
    }
    revocation_token, public = leases.issue(channel, envelope)
    return revocation_token, public


def test_the_access_owner_selects_exactly_one_authority(tmp_path):
    channels, leases = _lease_stack()
    revocation_token, public = _issue_lease(channels, leases)
    persistent = MediaPortalSettingsStore(
        tmp_path / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    owner = CredentialAccessOwner(leases=leases, persistent=persistent, authority_epoch=lambda task_id: 7)
    context = owner.select(task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"])
    assert context.mode == "task_lease"
    assert context.authority_epoch == 7
    assert context.credential_binding_sha256 != hashlib.sha256(b"synthetic-local-value").hexdigest()
    credentials = owner.resolve(context)
    assert credentials and credentials[0]["name"] == "SESSDATA"
    # WITHOUT an explicit lease the persistent authority is the only other
    # option: it is never silently substituted for an expired lease.
    with pytest.raises(MediaCredentialFailure):
        owner.select(task_id=TASK_ID, adapter_id="bilibili")
    # The persistent authority is selected when it is configured and enabled.
    persistent.save("# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n")
    persistent_context = owner.select(task_id=TASK_ID, adapter_id="bilibili")
    assert persistent_context.mode == "persistent_session"
    assert persistent_context.session_generation


def test_a_lease_that_expired_is_never_switched_to_another_authority(tmp_path):
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    persistent = MediaPortalSettingsStore(
        tmp_path / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    persistent.save("# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n")
    owner = CredentialAccessOwner(leases=leases, persistent=persistent)
    context = owner.select(task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"])
    # The lease expires naturally.
    leases._expire_lease(public["leaseId"])  # noqa: SLF001 - the expiry is the subject
    with pytest.raises(MediaCredentialFailure):
        owner.resolve(context)


def test_the_revocation_after_a_natural_expiry_only_applies_to_a_consumed_handoff(tmp_path):
    channels, leases = _lease_stack()
    revocation_token, public = _issue_lease(channels, leases)
    # WITHOUT a consumed handoff the legacy expiry response is kept.
    leases._expire_lease(public["leaseId"])  # noqa: SLF001
    with pytest.raises(MediaCredentialFailure) as expired:
        leases.revoke(public["leaseId"], revocation_token)
    assert expired.value.code == "V3_MEDIA_LEASE_EXPIRED"
    # WITH a consumed handoff the ORIGINAL token revokes the local work and
    # the original expiry is not changed.
    channels2, leases2 = _lease_stack()
    token2, public2 = _issue_lease(channels2, leases2)
    stopped: list[str] = []
    leases2.mark_handoff_consumed(public2["leaseId"], TASK_ID, stop=lambda: stopped.append("stopped"))
    original_expiry = public2["expiresAt"]
    leases2._expire_lease(public2["leaseId"])  # noqa: SLF001
    revoked = leases2.revoke(public2["leaseId"], token2)
    assert revoked["state"] == "revoked"
    assert revoked["expiresAt"] == original_expiry
    assert stopped == ["stopped"]
    # A WRONG token stays refused.
    channels3, leases3 = _lease_stack()
    token3, public3 = _issue_lease(channels3, leases3)
    leases3.mark_handoff_consumed(public3["leaseId"], TASK_ID)
    leases3._expire_lease(public3["leaseId"])  # noqa: SLF001
    with pytest.raises(MediaCredentialFailure) as wrong:
        leases3.revoke(public3["leaseId"], "not-the-original-token")
    assert wrong.value.code == "V3_MEDIA_LEASE_REVOKED"


def test_the_persistent_generation_is_invalidated_by_every_change(tmp_path):
    store = MediaPortalSettingsStore(
        tmp_path / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    cookie = "# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n"
    store.save(cookie)
    first = store.session_generation()["generation"]
    store.set_enabled(False)
    with pytest.raises(MediaCredentialFailure):
        store.session_generation()
    store.set_enabled(True)
    second = store.session_generation()["generation"]
    assert second != first
    store.save(cookie)
    third = store.session_generation()["generation"]
    assert third != second
    store.delete()
    with pytest.raises(MediaCredentialFailure):
        store.session_generation()


# ---------------------------------------------------------------------------
# The local processing handoff owner.
# ---------------------------------------------------------------------------


def _access_owner(tmp_path, store, leases):
    """The access owner of THIS store's authority epoch.

    The handoff fence compares the epoch of the CURRENT source authority.
    The owner therefore reads the epoch from the SAME store: a default epoch
    of zero is a DIFFERENT authority, not a weaker fence.
    """

    return CredentialAccessOwner(
        leases=leases,
        persistent=MediaPortalSettingsStore(
            tmp_path / "portal.sqlite3", MemorySecretStore(),
            verifier=lambda cookies: {"loggedIn": True},
        ),
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    )


def _handoff_owner(tmp_path, store, leases):
    return ProcessingHandoffOwner(
        store=store, leases=leases, access=_access_owner(tmp_path, store, leases)
    )


@pytest.mark.parametrize("legacy", [False, True])
def test_the_handoff_commits_only_while_the_authority_is_valid(tmp_path, legacy):
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    # Real audio acquisition hands off before transcription creates an outline.
    if legacy:
        store.create(TASK_ID, "portal:bilibili:BV11handoff:1:p1")
    # The CURRENT source authority owns the task with the SAME consent
    # revision: the handoff fence compares them.
    store.reserve_source_authority(
        "portal:bilibili:BV11handoff:1:p1", TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = tmp_path / "owned-video.mp4"
    payload.write_bytes(b"owned-video-bytes" * 64)
    digest = hashlib.sha256(payload.read_bytes()).hexdigest()
    now = datetime.now(timezone.utc)
    # The context carries the CURRENT source authority epoch of the SAME
    # store: the handoff fence compares it with the authority that owns the
    # task, and a default epoch of zero is a DIFFERENT authority.
    assert access.authority_epoch == store.source_authority_epoch(TASK_ID)
    assert access.authority_epoch > 0
    handoff = owner.commit(
        task_id=TASK_ID,
        source_identity="portal:bilibili:BV11handoff:1:p1",
        access=access,
        acquisition_record_id="mar_" + "1" * 32,
        dependency_generation="depgen_owned",
        input_path=payload,
        input_sha256=digest,
        byte_length=payload.stat().st_size,
        cache_entry_generation="entry-generation",
        original_source_created_at=_utc(now),
        original_source_expires_at=_utc(now + timedelta(hours=1)),
    )
    assert handoff.verified_local_input is True
    assert handoff.credential_material_released is True
    assert handoff.consent_policy_revision == SOURCE_PROOF_CONSENT_POLICY_REVISION
    assert handoff.runtime_owner_epoch == store.runtime_owner_epoch()
    # The private audit row exists and carries the same identity.
    row = store.load_processing_handoff(TASK_ID)
    assert row is not None
    assert row["inputSha256"] == digest
    assert row["credentialMode"] == "task_lease"
    assert row["state"] == "committed"
    # The audit row carries the SAME authority epoch as the context.
    assert row["authorityEpoch"] == store.source_authority_epoch(TASK_ID)
    # The handoff is READ back with its identity.
    loaded = owner.load(TASK_ID)
    assert loaded is not None and loaded.input_sha256 == digest
    if legacy:
        # Restore the v7 constraint around a populated audit row.
        conn = store._conn
        ddl = conn.execute("SELECT sql FROM sqlite_master WHERE name='media_processing_handoffs'").fetchone()[0]
        conn.execute("ALTER TABLE media_processing_handoffs RENAME TO populated")
        conn.execute(ddl.rsplit(")", 1)[0] + ", FOREIGN KEY(task_id) REFERENCES media_tasks(task_id))")
        conn.execute("INSERT INTO media_processing_handoffs SELECT * FROM populated")
        conn.execute("DROP TABLE populated")
        conn.execute("DELETE FROM media_outline_schema_versions WHERE version=8")
    else:
        assert store._conn.execute("SELECT COUNT(*) FROM media_tasks").fetchone()[0] == 0
        store.create(TASK_ID, "portal:bilibili:BV11handoff:1:p1")
    store.close()
    reopened = MediaTaskStore(tmp_path / "navia.sqlite3")
    assert reopened.load_processing_handoff(TASK_ID) == row
    assert reopened._conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert not reopened._conn.execute("PRAGMA foreign_key_list(media_processing_handoffs)").fetchall()
    assert not reopened._conn.execute("PRAGMA foreign_key_check").fetchall()
    reopened.close()


def test_a_handoff_with_a_changed_input_is_refused(tmp_path):
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, "portal:bilibili:BV11handoff:1:p1")
    # The CURRENT source authority owns the task with the SAME consent
    # revision: the handoff fence compares them.
    store.reserve_source_authority(
        "portal:bilibili:BV11handoff:1:p1", TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = tmp_path / "owned-video.mp4"
    payload.write_bytes(b"owned-video-bytes" * 64)
    now = datetime.now(timezone.utc)
    with pytest.raises(ProcessingHandoffError):
        owner.commit(
            task_id=TASK_ID,
            source_identity="portal:bilibili:BV11handoff:1:p1",
            access=access,
            acquisition_record_id="mar_" + "1" * 32,
            dependency_generation="depgen_owned",
            input_path=payload,
            input_sha256="0" * 64,
            byte_length=payload.stat().st_size,
            cache_entry_generation="entry-generation",
            original_source_created_at=_utc(now),
            original_source_expires_at=_utc(now + timedelta(hours=1)),
        )


def test_an_expired_lease_aborts_the_handoff_commit(tmp_path):
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, "portal:bilibili:BV11handoff:1:p1")
    # The CURRENT source authority owns the task with the SAME consent
    # revision: the handoff fence compares them.
    store.reserve_source_authority(
        "portal:bilibili:BV11handoff:1:p1", TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = tmp_path / "owned-video.mp4"
    payload.write_bytes(b"owned-video-bytes" * 64)
    now = datetime.now(timezone.utc)
    leases._expire_lease(public["leaseId"])  # noqa: SLF001
    with pytest.raises(MediaCredentialFailure):
        owner.commit(
            task_id=TASK_ID,
            source_identity="portal:bilibili:BV11handoff:1:p1",
            access=access,
            acquisition_record_id="mar_" + "1" * 32,
            dependency_generation="depgen_owned",
            input_path=payload,
            input_sha256=hashlib.sha256(payload.read_bytes()).hexdigest(),
            byte_length=payload.stat().st_size,
            cache_entry_generation="entry-generation",
            original_source_created_at=_utc(now),
            original_source_expires_at=_utc(now + timedelta(hours=1)),
        )
    # No handoff was recorded: the aborted commit left nothing behind.
    assert store.load_processing_handoff(TASK_ID) is None


def test_the_visual_step_reuses_a_handed_off_input_after_the_lease_expired(tmp_path):
    """The handoff survives the expiry of its lease; the credential does not.

    The PRIMARY acquisition hands the verified full video off while its
    authority is valid.  After the natural expiry the credential access is
    refused, but the handed-off local input, its proved receipt and its
    cache lifetime stay: the VISUAL step can reuse them without a
    credential, a download or another ASR.
    """

    from datetime import datetime, timedelta, timezone

    from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    clock = {"now": datetime.now(timezone.utc)}
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    source_identity = "portal:bilibili:BV11expiry:1:p1"
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili", "bilibili-media-consent/v1",
        SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack(now=lambda: clock["now"])
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = CredentialAccessOwner(
        leases=leases,
        persistent=MediaPortalSettingsStore(
            tmp_path / "portal.sqlite3", MemorySecretStore(),
            verifier=lambda cookies: {"loggedIn": True},
        ),
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    )
    context = access.select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    # The REAL cache entry of the acquisition.
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    payload = b"owned verified full video bytes" * 64
    cached = cache.get_or_create(
        source_identity, lambda destination: destination.write_bytes(payload)
    )
    entry = cache.lookup_exact(source_identity)
    assert entry is not None
    # The handoff commits while the authority is still valid.
    handoff = owner.commit(
        task_id=TASK_ID,
        source_identity=source_identity,
        access=context,
        acquisition_record_id="mar_" + "a" * 32,
        dependency_generation="depgen_owned",
        input_path=Path(cached),
        input_sha256=str(entry["contentSha256"]),
        byte_length=int(entry["byteLength"]),
        cache_entry_generation=str(entry["cacheEntryGeneration"]),
        original_source_created_at=str(entry["createdAt"]),
        original_source_expires_at=str(entry["expiresAt"]),
    )
    assert handoff.verified_local_input is True
    # The lease expires NATURALLY.
    clock["now"] = clock["now"] + timedelta(seconds=120)
    with pytest.raises(MediaCredentialFailure) as refused:
        access.resolve(context)
    assert refused.value.code == "V3_MEDIA_LEASE_EXPIRED"
    # The handed-off local input and its ORIGINAL cache lifetime survive the
    # expiry: the visual step can reuse them without a credential.
    assert owner.load(TASK_ID) is not None
    after = cache.lookup_exact(source_identity)
    assert after is not None
    assert after["expiresAt"] == entry["expiresAt"]
    assert after["contentSha256"] == entry["contentSha256"]
    assert after["cacheEntryGeneration"] == entry["cacheEntryGeneration"]
    assert Path(cached).read_bytes() == payload


def test_a_task_without_a_handoff_can_never_be_reused(tmp_path):
    """The paired refusal: no handoff means no reuse."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    channels, leases = _lease_stack()
    owner = _handoff_owner(tmp_path, store, leases)
    # A task with a source authority but WITHOUT a handoff has nothing to
    # reuse: the local input was never handed off.
    store.create(TASK_ID, "portal:bilibili:BV11missing:1:p1")
    assert owner.load(TASK_ID) is None


# ---------------------------------------------------------------------------
# The concentrated evidence groups of the 2026-11-09 review.
#
# The handoff authorization and recovery group: the REAL commit, the
# ordered fences and the real revocation.
# ---------------------------------------------------------------------------


def _owned_payload(tmp_path):
    payload = tmp_path / "owned-video.mp4"
    payload.write_bytes(b"owned-video-bytes" * 64)
    return payload


def _commit_arguments(source_identity, access, payload):
    now = datetime.now(timezone.utc)
    return {
        "task_id": TASK_ID,
        "source_identity": source_identity,
        "access": access,
        "acquisition_record_id": "mar_" + "1" * 32,
        "dependency_generation": "depgen_owned",
        "input_path": payload,
        "input_sha256": hashlib.sha256(payload.read_bytes()).hexdigest(),
        "byte_length": payload.stat().st_size,
        "cache_entry_generation": "entry-generation",
        "original_source_created_at": _utc(now),
        "original_source_expires_at": _utc(now + timedelta(hours=1)),
    }


def test_r2_the_commit_of_a_cancelled_source_is_refused(tmp_path):
    """R2: the CURRENT source authority fences the commit."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    source_identity = "portal:bilibili:BV11stale:1:p1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    # The source authority of THIS task is cancelled BEFORE the commit.
    store.mark_source_authority(TASK_ID, "cancelled")
    payload = _owned_payload(tmp_path)
    with pytest.raises(Exception):
        owner.commit(**_commit_arguments(source_identity, access, payload))
    # A stale commit NEVER creates a handoff row.
    assert store.load_processing_handoff(TASK_ID) is None


def test_r2_the_commit_of_a_changed_persistent_generation_is_refused(tmp_path):
    """R2: the selected credential guard fences the commit."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    source_identity = "portal:bilibili:BV11generation:1:p1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, _public = _issue_lease(channels, leases)
    cookie = "# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n"
    persistent = MediaPortalSettingsStore(
        tmp_path / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    persistent.save(cookie)
    access_owner = CredentialAccessOwner(
        leases=leases,
        persistent=persistent,
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    )
    owner = ProcessingHandoffOwner(store=store, leases=leases, access=access_owner)
    context = access_owner.select(task_id=TASK_ID, adapter_id="bilibili")
    assert context.mode == "persistent_session"
    # The persistent generation changes BEFORE the commit.
    persistent.save(cookie)
    payload = _owned_payload(tmp_path)
    with pytest.raises(MediaCredentialFailure):
        owner.commit(**_commit_arguments(source_identity, context, payload))
    # A stale commit NEVER creates a handoff row.
    assert store.load_processing_handoff(TASK_ID) is None


def test_r4_the_real_commit_survives_the_expiry_and_the_original_token_revokes_it(tmp_path):
    """R4: the REAL commit registers the stop and the consumed handoff.

    The manual ``mark_handoff_consumed`` case above keeps its intent; this
    case proves the SAME behaviour through the REAL commit of the owner.
    """

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    source_identity = "portal:bilibili:BV11revoke:1:p1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = _owned_payload(tmp_path)
    handoff = owner.commit(**_commit_arguments(source_identity, access, payload))
    assert handoff.verified_local_input is True
    # The REAL commit consumed the handoff and registered the stop.
    assert leases.consumed_handoff(public["leaseId"]) is True
    assert owner.stop_event(TASK_ID).is_set() is False
    # The lease expires NATURALLY.
    leases._expire_lease(public["leaseId"])  # noqa: SLF001 - the expiry is the subject
    # The ORIGINAL token revokes the consumed local work.
    revoked = leases.revoke(public["leaseId"], revocation_token)
    assert revoked["state"] == "revoked"
    # The task's local work was REALLY stopped by its own owner.
    assert owner.stopped(TASK_ID) is True
    assert owner.stop_reason(TASK_ID) == "credential_revoke"


def test_r4_the_persistent_change_stops_the_bound_task(tmp_path):
    """R4: the persistent change reaches the stop of the bound task."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    source_identity = "portal:bilibili:BV11persistent:1:p1"
    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    channels, leases = _lease_stack()
    _revocation_token, _public = _issue_lease(channels, leases)
    cookie = "# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n"
    persistent = MediaPortalSettingsStore(
        tmp_path / "portal.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    persistent.save(cookie)
    access_owner = CredentialAccessOwner(
        leases=leases,
        persistent=persistent,
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    )
    owner = ProcessingHandoffOwner(store=store, leases=leases, access=access_owner)
    context = access_owner.select(task_id=TASK_ID, adapter_id="bilibili")
    payload = _owned_payload(tmp_path)
    owner.commit(**_commit_arguments(source_identity, context, payload))
    # The stop of the bound task is registered and NOT yet fired.
    assert owner.stop_event(TASK_ID).is_set() is False
    # The persistent authority changes: the bound task is stopped.
    persistent.set_enabled(False)
    assert owner.stopped(TASK_ID) is True


# ---------------------------------------------------------------------------
# The single stop owner: the early binding, the publication gate and the
# monotonic latch.
# ---------------------------------------------------------------------------


def _owned_task(tmp_path, source_identity="portal:bilibili:BV11stop:1:p1"):
    """A REAL task with its REAL current source authority."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStore

    store = MediaTaskStore(tmp_path / "navia.sqlite3")
    store.create(TASK_ID, source_identity)
    store.reserve_source_authority(
        source_identity, TASK_ID, "bilibili",
        "bilibili-media-consent/v1", SOURCE_PROOF_CONSENT_POLICY_REVISION,
    )
    return store


def test_the_early_binding_writes_no_handoff_and_no_consumed_marker(tmp_path):
    """The early binding is a callback wiring and never a handoff."""

    store = _owned_task(tmp_path)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    assert owner.register_early_acquisition(task_id=TASK_ID, access=access) is True
    # NO committed handoff and NO consumed marker exist yet.
    assert store.load_processing_handoff(TASK_ID) is None
    assert leases.consumed_handoff(public["leaseId"]) is False
    # The binding happens ONCE: the same authority is idempotent and another
    # authority of the same task is refused.
    assert owner.register_early_acquisition(task_id=TASK_ID, access=access) is True
    persistent = MediaPortalSettingsStore(
        tmp_path / "persistent.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    persistent.save("# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n")
    other = CredentialAccessOwner(
        leases=leases,
        persistent=persistent,
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    ).select(task_id=TASK_ID, adapter_id="bilibili")
    assert other.credential_binding_sha256 != access.credential_binding_sha256
    # This owner cannot validate a session issued by a different persistent
    # store. Its authority guard refuses before any binding can change.
    with pytest.raises(MediaCredentialFailure) as refused:
        owner.register_early_acquisition(task_id=TASK_ID, access=other)
    assert refused.value.code == "V3_MEDIA_PERSISTENT_SESSION_UNAVAILABLE"
    assert store.load_processing_handoff(TASK_ID) is None
    assert leases.consumed_handoff(public["leaseId"]) is False


def test_a_stopped_task_refuses_the_early_binding_before_any_work(tmp_path):
    """A stopped task never starts the early local work."""

    store = _owned_task(tmp_path)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    owner.request_stop(TASK_ID, "task_cancel")
    assert owner.register_early_acquisition(task_id=TASK_ID, access=access) is False
    assert store.load_processing_handoff(TASK_ID) is None
    assert leases.consumed_handoff(public["leaseId"]) is False


def test_a_stop_first_commit_never_overwrites_the_latch(tmp_path):
    """A stop-first ordering refuses the commit and keeps the latch."""

    source_identity = "portal:bilibili:BV11stop:1:p1"
    store = _owned_task(tmp_path, source_identity)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = _owned_payload(tmp_path)
    owner.request_stop(TASK_ID, "task_cancel")
    with pytest.raises(ProcessingHandoffError) as refused:
        owner.commit(**_commit_arguments(source_identity, access, payload))
    assert refused.value.code == "V3_MEDIA_HANDOFF_STOPPED"
    # The latch is the stop and no visible row was written.
    assert owner.stopped(TASK_ID) is True
    assert store.load_processing_handoff(TASK_ID) is None
    # A normal completion never clears the latch.
    owner.mark_consumed(TASK_ID)
    assert owner.stopped(TASK_ID) is True


def test_the_delayed_authority_callback_cannot_publish_before_the_latch(tmp_path, monkeypatch):
    """A DELAYED authority callback cannot be bypassed by a publication.

    The ACTUALLY registered callback is delayed by an ordered barrier AFTER
    the real credential mutation.  While the Event is still unset the
    local-processing authority guard REJECTS the publication, and the latch
    is set only when the callback finally runs.
    """

    import threading

    source_identity = "portal:bilibili:BV11stop:1:p1"
    store = _owned_task(tmp_path, source_identity)
    channels, leases = _lease_stack()
    revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    release = threading.Event()
    entered = threading.Event()
    original_register = owner._access.register_stop

    def capturing_register(context, stop):
        """The registered callback is the DELAYED one."""

        def delayed():
            entered.set()
            release.wait(timeout=10)
            stop()

        return original_register(context, delayed)

    monkeypatch.setattr(owner._access, "register_stop", capturing_register)
    # The ACTUAL commit of a verified input happens FIRST: the lease is
    # consumed and the selected context of the task is established.
    payload = _owned_payload(tmp_path)
    owner.commit(**_commit_arguments(source_identity, access, payload))
    assert leases.consumed_handoff(public["leaseId"]) is True
    # The local-processing guard CAN enter BEFORE the revoke.
    with owner.local_processing_guard(TASK_ID):
        assert owner.stopped(TASK_ID) is False

    # The REAL credential mutation happens: the lease is revoked and the
    # registered callback is entered, but the latch is not set yet.
    def revoke() -> None:
        leases.revoke(public["leaseId"], revocation_token)

    revoking = threading.Thread(target=revoke, daemon=True)
    revoking.start()
    try:
        assert entered.wait(timeout=10)
        # The latch is STILL unset while the callback is delayed.
        assert owner.stopped(TASK_ID) is False
        # The local-processing authority guard REJECTS the publication: the
        # revoked authority never publishes.
        with pytest.raises(MediaCredentialFailure) as refused:
            with owner.local_processing_guard(TASK_ID):
                pytest.fail("the publication must never enter the gate")
        assert refused.value.code == "V3_MEDIA_LEASE_REVOKED"
    finally:
        release.set()
        revoking.join(timeout=10)
    # The latch is set once the delayed callback ran.
    assert owner.stopped(TASK_ID) is True
    assert owner.stop_reason(TASK_ID) == "credential_revoke"


def test_a_task_without_a_bound_context_refuses_the_local_publication(tmp_path):
    """A missing selected context refuses BEFORE the publication gate."""

    store = _owned_task(tmp_path)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    with pytest.raises(ProcessingHandoffError) as refused:
        with owner.local_processing_guard(TASK_ID):
            pytest.fail("the publication must never enter the gate")
    assert refused.value.code == "V3_MEDIA_HANDOFF_IDENTITY_MISMATCH"


def test_a_committed_handoff_establishes_the_selected_context(tmp_path):
    """The valid commit establishes the REAL selected context of the task."""

    source_identity = "portal:bilibili:BV11stop:1:p1"
    store = _owned_task(tmp_path, source_identity)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    payload = _owned_payload(tmp_path)
    owner.commit(**_commit_arguments(source_identity, access, payload))
    # The consumed lease may pass its natural expiry under the guard and the
    # guard holds the selected authority and the task gate.
    with owner.local_processing_guard(TASK_ID):
        assert owner.stopped(TASK_ID) is False


# ---------------------------------------------------------------------------
# The bootstrap state and the boundary lifetime.
#
# These are NARROW regressions of the SHARED owners: they drive the actual
# setup and teardown path of the owned fixture with small explicit boundary
# doubles, they never copy the production rules and the conftest is never
# imported a second time.
# ---------------------------------------------------------------------------


def _fake_guard_module(tmp_path, monkeypatch):
    """A GENUINE module with the supported version and a REAL source file.

    It is a stand-in: the bootstrap must refuse it, because no active finder
    of that module is installed.  The supplied GUARD ROOT is the parent of
    the loaded source, so the refusal is the FINDER and not the root.

    This is a SHAPE test of the bootstrap owner.  It proves NOTHING about the
    genuine operator guard and NOTHING about a native credential access: the
    real operator guard, its bound identity and its native refusals are proven
    by the separately bound actual compositions.
    """

    import hashlib
    import sys
    import types

    root = tmp_path / "owned-fake-guard-root"
    root.mkdir(parents=True, exist_ok=True)
    source = root / "sitecustomize.py"
    source.write_text("# an owned fake guard source\n", encoding="utf-8")
    module = types.ModuleType("sitecustomize")
    module.__file__ = str(source)
    module.GUARD_VERSION = fixture.SUPPORTED_OPERATOR_GUARD_VERSION
    monkeypatch.setitem(sys.modules, "sitecustomize", module)
    monkeypatch.setenv("NAVIA_VALIDATION_GUARD_ACTIVE", fixture.SUPPORTED_OPERATOR_GUARD_VERSION)
    monkeypatch.setenv(fixture.OPERATOR_GUARD_ROOT_VARIABLE, str(root))
    return hashlib.sha256(source.read_bytes()).hexdigest()


def _authority_environment(monkeypatch, **overrides) -> None:
    """Replace the authority environment with an EXPLICIT mapping.

    The OS environment cannot carry a null value, so an ABSENT key, a NULL
    value and an EMPTY value stay three DIFFERENT facts here.
    """

    import os

    base = dict(os.environ)
    for name, value in overrides.items():
        base[name] = value
    monkeypatch.setattr(fixture, "operator_environment", lambda: base)


def test_the_bootstrap_state_is_absent_without_any_operator_authority(monkeypatch):
    """ALL FOUR absent preserves the ordinary test behaviour."""

    import sys

    monkeypatch.delenv("NAVIA_VALIDATION_GUARD_ACTIVE", raising=False)
    monkeypatch.delenv(fixture.OPERATOR_GUARD_SOURCE_BINDING_VARIABLE, raising=False)
    monkeypatch.delenv(fixture.OPERATOR_GUARD_ROOT_VARIABLE, raising=False)
    monkeypatch.delitem(sys.modules, "sitecustomize", raising=False)
    assert fixture.operator_bootstrap_state()["state"] == "absent"


@pytest.mark.parametrize("mutation,expected", [
    ("missing", "PARTIAL"),
    ("empty", "PRESENT but EMPTY"),
    ("malformed", "MALFORMED"),
    ("uppercase", "MALFORMED"),
    ("wrong", "does not match the supplied identity"),
    ("root-missing", "PARTIAL"),
    ("root-null", "root is NULL"),
    ("root-empty", "root is EMPTY"),
    ("root-relative", "root is not ABSOLUTE"),
    ("root-lexical", "root is not CANONICAL"),
    ("root-alias", "root is not CANONICAL"),
    ("root-wrong", "not the parent of the loaded guard source"),
])
def test_a_partial_or_malformed_operator_authority_refuses_immediately(
    tmp_path, monkeypatch, mutation, expected
):
    """ANY partial, empty, malformed or wrong authority refuses at once.

    The EXPECTED source identity, the marker and the module are VALID for
    every root case: ONLY the tested root is bad, so the refusal is the
    ROOT refusal and never an earlier one.
    """

    digest = _fake_guard_module(tmp_path, monkeypatch)
    variable = fixture.OPERATOR_GUARD_SOURCE_BINDING_VARIABLE
    root_variable = fixture.OPERATOR_GUARD_ROOT_VARIABLE
    # The REAL digest of the loaded source is the expected identity: the
    # preceding inputs are valid.
    monkeypatch.setenv(variable, digest)
    if mutation == "missing":
        monkeypatch.delenv(variable, raising=False)
    elif mutation == "empty":
        monkeypatch.setenv(variable, "")
    elif mutation == "malformed":
        monkeypatch.setenv(variable, "not-a-digest")
    elif mutation == "uppercase":
        monkeypatch.setenv(variable, digest.upper())
    elif mutation == "wrong":
        monkeypatch.setenv(variable, "0" * 64)
    elif mutation == "root-missing":
        monkeypatch.delenv(root_variable, raising=False)
    elif mutation == "root-null":
        _authority_environment(monkeypatch, **{root_variable: None})
    elif mutation == "root-empty":
        monkeypatch.setenv(root_variable, "")
    elif mutation == "root-relative":
        monkeypatch.setenv(root_variable, "owned-fake-guard-root")
    elif mutation == "root-lexical":
        # The ROOT itself is the parent of the loaded source, but the RAW
        # string carries a dot segment: the lexical alias is refused BEFORE
        # the path normalization can erase it.
        monkeypatch.setenv(
            root_variable, str(tmp_path / "owned-fake-guard-root") + "/./."
        )
    elif mutation == "root-alias":
        alias = tmp_path / "owned-guard-root-alias"
        alias.symlink_to(tmp_path / "owned-fake-guard-root", target_is_directory=True)
        monkeypatch.setenv(root_variable, str(alias))
    else:
        monkeypatch.setenv(root_variable, str(tmp_path / "another-root"))
    with pytest.raises(RuntimeError) as captured:
        fixture.operator_bootstrap_state()
    assert expected in str(captured.value)


def test_a_same_version_fake_module_without_the_active_finder_refuses(tmp_path, monkeypatch):
    """A genuine module with the right version and source is STILL refused.

    The version, the marker, the source identity and the guard root are all
    exact here and only the EXACT active finder with the module's OWN globals
    is missing.
    """

    digest = _fake_guard_module(tmp_path, monkeypatch)
    monkeypatch.setenv(fixture.OPERATOR_GUARD_SOURCE_BINDING_VARIABLE, digest)
    with pytest.raises(RuntimeError) as captured:
        fixture.operator_bootstrap_state()
    assert "no matching active finder" in str(captured.value)


def test_the_loaded_application_keeps_its_exact_entry_aliases(monkeypatch):
    """An ALREADY loaded application is restored to its ENTRY aliases."""

    import sys

    class Application:
        FunAsrLlamaCppProviderAdapter = "the-entry-provider"
        create_system_secret_store = "the-entry-factory"

    application = Application()
    monkeypatch.setitem(sys.modules, "navia_runtime.app", application)
    boundary = fixture.OwnedDoublesBoundary()
    boundary.entries = fixture.snapshot_owned_entries()
    boundary.application = application
    boundary.app_was_loaded = True
    try:
        fixture.install_asr_provider_boundary()
        fixture.install_memory_secret_backend()
        # The setup gives the loaded application the fake alias.
        application.FunAsrLlamaCppProviderAdapter = "the-fake-provider"
        boundary.teardown()
    finally:
        fixture.restore_owned_entries(boundary.entries)
    # The EXACT ENTRY aliases come back: they are never overwritten with a
    # module alias.
    assert application.FunAsrLlamaCppProviderAdapter == "the-entry-provider"
    assert application.create_system_secret_store == "the-entry-factory"


def test_a_newly_imported_application_loses_its_captured_fake_aliases(monkeypatch):
    """An app FIRST IMPORTED during the setup loses the captured fake aliases.

    The PACKAGE exports and the DEFINING MODULE exports carry DISTINCT
    identities here, so the case proves that the restoration uses the app's
    REAL import source: the ``media_companion.asr`` and ``media_companion
    .vision`` PACKAGES.
    """

    from navia_runtime.modules.media_companion import asr as asr_package
    from navia_runtime.modules.media_companion import vision as vision_package
    from navia_runtime.modules.media_companion.asr import funasr_llamacpp
    from navia_runtime.modules.media_companion.vision import provider_settings

    monkeypatch.setattr(asr_package, "FunAsrLlamaCppProviderAdapter", "the-package-provider")
    monkeypatch.setattr(funasr_llamacpp, "FunAsrLlamaCppProviderAdapter", "the-module-provider")
    monkeypatch.setattr(vision_package, "create_system_secret_store", "the-package-factory")
    monkeypatch.setattr(provider_settings, "create_system_secret_store", "the-module-factory")

    class Application:
        FunAsrLlamaCppProviderAdapter = "the-captured-fake-provider"
        create_system_secret_store = "the-captured-fake-factory"

    application = Application()
    boundary = fixture.OwnedDoublesBoundary()
    boundary.entries = fixture.snapshot_owned_entries()
    boundary.application = application
    boundary.app_was_loaded = False
    boundary.teardown()
    # The restoration follows the app's REAL import source.
    assert application.FunAsrLlamaCppProviderAdapter == "the-package-provider"
    assert application.create_system_secret_store == "the-package-factory"


def test_a_partial_install_teardown_restores_the_entry_objects():
    """The teardown of a PARTIAL install restores the ENTRY objects.

    This is a PARTIAL-INSTALL teardown UNIT combined with the STATIC
    fixture finally and with the ACTUAL normal setup and teardown of the
    owned application fixture.  It is NOT an injected setup fault into the
    shared setup path and it does not claim to be one.
    """

    from navia_runtime.modules.media_companion.asr import model_manager

    original = model_manager.AsrModelManager.settings
    boundary = fixture.OwnedDoublesBoundary()
    boundary.entries = fixture.snapshot_owned_entries()
    try:
        fixture.install_asr_availability_boundary()
        raise RuntimeError("owned setup failure")
    except RuntimeError:
        pass
    finally:
        boundary.teardown()
    assert model_manager.AsrModelManager.settings is original


def test_a_live_owned_worker_refuses_the_restore(monkeypatch):
    """A still live owned worker stops the teardown BEFORE the restore."""

    import threading
    import time

    from navia_runtime.modules.media_companion.asr import model_manager

    original = model_manager.AsrModelManager.settings
    release = threading.Event()
    worker = threading.Thread(target=release.wait, daemon=True)
    worker.start()

    class Service:
        _threads = {"media_task_owned": worker}

        def cancel(self, task_id):
            return None

    class Application:
        media_transcript_service = Service()

    application = Application()
    boundary = fixture.OwnedDoublesBoundary()
    boundary.entries = fixture.snapshot_owned_entries()
    boundary.application = application
    boundary.app_was_loaded = False
    try:
        fixture.install_asr_availability_boundary()
        with pytest.raises(fixture.OwnedDoublesNotQuiescent):
            boundary.teardown(timeout=0.05, cancel_timeout=0.05)
        # The doubles are NOT restored: the teardown refused before it.
        assert model_manager.AsrModelManager.settings is not original
    finally:
        release.set()
        worker.join(timeout=5)
        fixture.restore_owned_entries(boundary.entries)


def test_a_refused_stop_registration_refuses_before_any_visible_change(tmp_path, monkeypatch):
    """A REAL false registration refuses before the row and the marker.

    The registration is refused by the authority itself, NOT by an already
    stopped owner: the early binding and the commit both refuse, and neither
    writes a visible row, a consumed marker or any credential fact.
    """

    source_identity = "portal:bilibili:BV11stop:1:p1"
    store = _owned_task(tmp_path, source_identity)
    channels, leases = _lease_stack()
    _revocation_token, public = _issue_lease(channels, leases)
    owner = _handoff_owner(tmp_path, store, leases)
    access = _access_owner(tmp_path, store, leases).select(
        task_id=TASK_ID, adapter_id="bilibili", lease_id=public["leaseId"]
    )
    # The REAL registration returns FALSE.
    monkeypatch.setattr(owner._access, "register_stop", lambda context, stop: False)
    assert owner.register_early_acquisition(task_id=TASK_ID, access=access) is False
    # NO visible row and NO consumed marker exist.
    assert store.load_processing_handoff(TASK_ID) is None
    assert leases.consumed_handoff(public["leaseId"]) is False
    # The COMMIT refuses for the same reason and changes nothing.
    payload = _owned_payload(tmp_path)
    with pytest.raises(ProcessingHandoffError) as refused:
        owner.commit(**_commit_arguments(source_identity, access, payload))
    assert refused.value.code == "V3_MEDIA_HANDOFF_INVALID"
    assert store.load_processing_handoff(TASK_ID) is None
    assert leases.consumed_handoff(public["leaseId"]) is False


def test_the_persistent_disable_stops_the_bound_task(tmp_path):
    """The configured persistent session is disabled: the bound task stops.

    The persistent generation is the OTHER authority of the product.  Its
    change stops the task that bound its early local work to it, exactly like
    the revocation of a task lease.
    """

    store = _owned_task(tmp_path)
    channels, leases = _lease_stack()
    persistent = MediaPortalSettingsStore(
        tmp_path / "persistent.sqlite3", MemorySecretStore(),
        verifier=lambda cookies: {"loggedIn": True},
    )
    persistent.save(
        "# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tvalue\n"
    )
    access_owner = CredentialAccessOwner(
        leases=leases,
        persistent=persistent,
        authority_epoch=lambda task_id: store.source_authority_epoch(task_id),
    )
    owner = ProcessingHandoffOwner(store=store, leases=leases, access=access_owner)
    context = access_owner.select(task_id=TASK_ID, adapter_id="bilibili")
    assert owner.register_early_acquisition(task_id=TASK_ID, access=context) is True
    assert owner.stopped(TASK_ID) is False
    # The configured persistent session is DISABLED: the bound task stops.
    persistent.set_enabled(False)
    assert owner.stopped(TASK_ID) is True
    assert owner.stop_reason(TASK_ID) == "credential_revoke"
