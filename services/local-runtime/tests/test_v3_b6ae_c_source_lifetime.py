"""SOURCE-02 strict timestamps, historical metadata and unchanged cache TTL."""

from datetime import UTC, datetime, timedelta
import json
import shutil

import pytest

from display_fixtures import DisplayComposition, SOURCE_IDENTITY, TASK_ID, build_lossless_clip
from navia_runtime.modules.media_companion import input_authority as authority_module
from navia_runtime.modules.media_companion import media_cache as cache_module
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError
from navia_runtime.modules.media_companion.media_cache import MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion.source_lifetime import parse_source_lifetime
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError


CREATED = "2030-01-02T03:04:05.123Z"
EXPIRES = "2030-01-03T03:04:05.123Z"
INVALID_TIMES = [
    "2030-01-02T03:04:05.123456Z",
    "2030-02-30T03:04:05.123Z",
    "2030-02-29T03:04:05.123Z",
    "2030-01-02T24:00:00.000Z",
    "2030-01-02T03:04:60.000Z",
    "2030-01-02T03:04:05.123+00:00",
    "2030-01-02T03:04:05.123+08:00",
    "2030-01-02T03:04:05.12Z",
    "2030-01-02T03:04:05Z",
    "2030-01-02T03:04:05.123z",
    "2030-01-02T03:04:05.123Z\n",
    " 2030-01-02T03:04:05.123Z",
    "0000-01-02T03:04:05.123Z",
]


def test_strict_calendar_parsing_preserves_exact_millisecond_instants():
    created, expires = parse_source_lifetime("2024-02-29T23:59:59.001Z", "2024-03-01T00:00:00.002Z")
    assert created == datetime(2024, 2, 29, 23, 59, 59, 1000, tzinfo=UTC)
    assert expires == datetime(2024, 3, 1, 0, 0, 0, 2000, tzinfo=UTC)
    # Historical metadata remains valid without a borrow/publication clock.
    assert parse_source_lifetime(CREATED, EXPIRES)[0].microsecond == 123000


@pytest.mark.parametrize("value", INVALID_TIMES)
@pytest.mark.parametrize("position", ["created", "expires"])
def test_source_timestamps_are_never_normalized(value, position):
    with pytest.raises(ValueError):
        parse_source_lifetime(value if position == "created" else CREATED,
                              value if position == "expires" else EXPIRES)


@pytest.mark.parametrize("created,expires", [(CREATED, CREATED), (EXPIRES, CREATED)])
def test_creation_must_strictly_precede_expiry(created, expires):
    with pytest.raises(ValueError, match="creation must precede"):
        parse_source_lifetime(created, expires)


def test_expiry_boundary_is_exact_and_only_enforced_when_now_is_supplied():
    created, expires = parse_source_lifetime(CREATED, EXPIRES)
    assert parse_source_lifetime(CREATED, EXPIRES, now=expires - timedelta(microseconds=1)) == (created, expires)
    for now in (expires, expires + timedelta(microseconds=1)):
        with pytest.raises(ValueError, match="expired"):
            parse_source_lifetime(CREATED, EXPIRES, now=now)
    assert parse_source_lifetime(CREATED, EXPIRES) == (created, expires)
    with pytest.raises(ValueError, match="aware datetime"):
        parse_source_lifetime(CREATED, EXPIRES, now=expires.replace(tzinfo=None))


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("source-lifetime-clip"), frame_count=16, fps=10)


def _composition(root, clip):
    value = DisplayComposition(root)

    def produce(destination):
        shutil.copyfile(clip["path"], destination)
        destination.chmod(0o600)

    value.cache.get_or_create(SOURCE_IDENTITY, produce)
    value.publish_task()
    return value


@pytest.fixture
def composition(tmp_path, clip):
    return _composition(tmp_path, clip)


def _record_arguments(composition):
    source = composition.input_authority.load_source_consumption(TASK_ID)
    assert source is not None
    return {
        "source_binding_id": source["sourceBindingId"],
        "acquisition_record_id": source["acquisitionRecordId"],
        "cache_entry_generation": source["cacheEntryGeneration"],
        "source_media_sha256": source["sourceMediaSha256"],
        "byte_length": source["byteLength"],
        "created_at_utc": source["createdAtUtc"], "expires_at_utc": source["expiresAtUtc"],
        "consent_revision": source["consentRevision"],
        "dependency_generation": source["dependencyGeneration"],
        "probe_identity_sha256": source["probeIdentitySha256"],
        "stream_index": source["streamIndex"], "timeline_mapping": source["timelineMapping"],
        "mapping_receipt": composition.input_authority.load_mapping_receipt(TASK_ID),
    }


@pytest.mark.parametrize("field,replacement", [
    ("created_at_utc", "2030-02-30T03:04:05.123Z"),
    ("expires_at_utc", "2031-01-01T00:00:00.123456Z"),
    ("expires_at_utc", "2000-01-01T00:00:00.000Z"),
    ("byte_length", 0), ("byte_length", True), ("byte_length", "12"),
    ("consent_revision", 0), ("stream_index", -1),
    ("source_media_sha256", "not-a-digest"), ("cache_entry_generation", "not-a-uuid"),
    ("source_binding_id", "not-a-uuid"), ("timeline_mapping", {}),
])
def test_record_validates_full_receipt_before_any_file_write(composition, field, replacement):
    arguments = _record_arguments(composition)
    arguments[field] = replacement
    before = {path: path.read_bytes() for path in composition.private_root.rglob("*") if path.is_file()}
    with pytest.raises(ValueError):
        composition.input_authority.record_source_consumption(TASK_ID, **arguments)
    after = {path: path.read_bytes() for path in composition.private_root.rglob("*") if path.is_file()}
    assert after == before


@pytest.mark.parametrize("field,replacement", [
    ("createdAtUtc", "2030-02-30T00:00:00.000Z"),
    ("createdAtUtc", "2030-01-01T24:00:00.000Z"),
    ("createdAtUtc", "2030-01-01T00:00:60.000Z"),
    ("createdAtUtc", "2000-01-01T00:00:00.000000Z"),
    ("expiresAtUtc", "2000-01-01T00:00:00.000Z"),
    ("byteLength", 0), ("route", "local_import"), ("streamIndex", -1),
    ("sourceMediaSha256", "bad"), ("unexpectedField", "not-frozen"),
])
def test_invalid_durable_receipt_with_real_mapping_cannot_reserve_slot_or_decode(composition, monkeypatch, field, replacement):
    request = composition.request_body()
    source = composition.input_authority.load_source_consumption(TASK_ID)
    assert composition.input_authority.load_mapping_receipt(TASK_ID) is not None
    path = composition.input_authority._receipt_path(TASK_ID, source["sourceBindingId"])
    source[field] = replacement
    path.write_text(json.dumps(source), encoding="utf-8")
    calls = []

    def no_decoder():
        calls.append("decoder")
        pytest.fail("invalid source metadata must not enter the decoder")

    monkeypatch.setattr(composition.service, "_sandbox_factory", no_decoder)
    assert composition.input_authority.load_source_consumption(TASK_ID) is None
    assert composition.input_authority.load_mapping_receipt(TASK_ID) is None
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, request)
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"
    assert raised.value.status == 422
    assert composition.store.latest_display_operation(TASK_ID) is None
    assert composition.accountant.task_usage(TASK_ID) == 0
    assert calls == []


def test_original_millisecond_receipt_values_are_copied_exactly(composition):
    arguments = _record_arguments(composition)
    receipt = composition.input_authority.load_source_consumption(TASK_ID)
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    assert receipt["createdAtUtc"] == arguments["created_at_utc"] == entry["createdAt"]
    assert receipt["expiresAtUtc"] == arguments["expires_at_utc"] == entry["expiresAt"]
    parse_source_lifetime(receipt["createdAtUtc"], receipt["expiresAtUtc"], now=datetime.now(UTC))


@pytest.mark.parametrize("microseconds", [-1, 0, 1])
def test_producer_checks_actual_expiry_boundary_before_writes(composition, monkeypatch, microseconds):
    arguments = _record_arguments(composition)
    arguments["created_at_utc"] = CREATED
    arguments["expires_at_utc"] = EXPIRES
    expiry = parse_source_lifetime(CREATED, EXPIRES)[1]

    class BoundaryClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return expiry + timedelta(microseconds=microseconds)

    monkeypatch.setattr(authority_module, "datetime", BoundaryClock)
    before = {path: path.read_bytes() for path in composition.private_root.rglob("*") if path.is_file()}
    if microseconds < 0:
        receipt = composition.input_authority.record_source_consumption(TASK_ID, **arguments)
        assert receipt["createdAtUtc"] == CREATED
        assert receipt["expiresAtUtc"] == EXPIRES
    else:
        with pytest.raises(ValueError, match="expired"):
            composition.input_authority.record_source_consumption(TASK_ID, **arguments)
        after = {path: path.read_bytes() for path in composition.private_root.rglob("*") if path.is_file()}
        assert after == before


def test_expired_historical_strict_receipt_remains_loadable_but_raw_borrow_is_refused(tmp_path, clip, monkeypatch):
    class HistoricalClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2024, 2, 29, 12, 0, 0, 123456, tzinfo=UTC)

    with monkeypatch.context() as patch:
        patch.setattr(cache_module, "datetime", HistoricalClock)
        patch.setattr(authority_module, "datetime", HistoricalClock)
        composition = _composition(tmp_path, clip)
        source = composition.input_authority.load_source_consumption(TASK_ID)
        mapping = composition.input_authority.load_mapping_receipt(TASK_ID)
    assert source is not None and mapping is not None
    assert parse_source_lifetime(source["createdAtUtc"], source["expiresAtUtc"])[1] < datetime.now(UTC)
    assert composition.input_authority.load_source_consumption(TASK_ID) == source
    assert composition.input_authority.load_mapping_receipt(TASK_ID) == mapping
    assert composition.service.current_binding(TASK_ID) is not None
    with pytest.raises(MediaCacheError) as raised:
        composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="expired-historical-borrow")
    assert raised.value.code == "V3_MEDIA_CACHE_EXPIRED"
    assert raised.value.status == 410


def test_real_cache_writer_uses_milliseconds_and_borrow_does_not_refresh_ttl_or_access(tmp_path, monkeypatch):
    clock = [datetime(2030, 1, 2, 3, 4, 5, 987654, tzinfo=UTC)]

    class FixedClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return clock[0]

    monkeypatch.setattr(cache_module, "datetime", FixedClock)
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    payload = b"locally authored cache lifetime bytes"
    cache.get_or_create(SOURCE_IDENTITY, lambda path: path.write_bytes(payload))
    row = dict(cache._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?", (SOURCE_IDENTITY,)).fetchone())
    expected_created = clock[0].isoformat(timespec="milliseconds").replace("+00:00", "Z")
    expected_expires = (clock[0] + timedelta(hours=cache.settings()["retentionHours"])).isoformat(
        timespec="milliseconds").replace("+00:00", "Z")
    assert row["created_at"] == row["accessed_at"] == expected_created
    assert row["expires_at"] == expected_expires
    created, expires = parse_source_lifetime(row["created_at"], row["expires_at"], now=clock[0])
    assert expires - created == timedelta(hours=cache.settings()["retentionHours"])
    clock[0] += timedelta(hours=1)
    entry = cache.lookup_exact(SOURCE_IDENTITY)
    assert (cache.root / entry["filename"]).read_bytes() == payload
    lease = cache.borrow_exact(SOURCE_IDENTITY, operation_id="owned-lifetime-borrow")
    assert (lease.created_at, lease.expires_at) == (row["created_at"], row["expires_at"])
    cache.release_lease(lease)
    current = cache._conn.execute("SELECT created_at,accessed_at,expires_at FROM media_download_cache WHERE source_identity=?", (SOURCE_IDENTITY,)).fetchone()
    assert tuple(current) == (row["created_at"], row["accessed_at"], row["expires_at"])


def test_legacy_six_digit_cache_time_remains_v1_readable_without_backfill(tmp_path):
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    payload = b"locally authored legacy cached bytes"
    cache.get_or_create(SOURCE_IDENTITY, lambda path: path.write_bytes(payload))
    cache._conn.execute(
        "UPDATE media_download_cache SET created_at=?,expires_at=? WHERE source_identity=?",
        ("2024-01-01T00:00:00.000000Z", "2099-01-01T00:00:00.000000Z", SOURCE_IDENTITY),
    )
    cache._conn.commit()
    before = tuple(cache._conn.execute("SELECT created_at,accessed_at,expires_at FROM media_download_cache WHERE source_identity=?", (SOURCE_IDENTITY,)).fetchone())
    entry = cache.lookup_exact(SOURCE_IDENTITY)
    assert (cache.root / entry["filename"]).read_bytes() == payload
    with pytest.raises(MediaCacheError) as raised:
        cache.borrow_exact(SOURCE_IDENTITY, operation_id="legacy-time-borrow")
    assert raised.value.code == "V3_MEDIA_CACHE_EXPIRED"
    after = tuple(cache._conn.execute("SELECT created_at,accessed_at,expires_at FROM media_download_cache WHERE source_identity=?", (SOURCE_IDENTITY,)).fetchone())
    assert after == before


@pytest.mark.parametrize("mutation", [
    "created_drift", "created_six_digits", "created_calendar", "expiry_calendar",
    "expiry_six_digits", "equal", "expired",
])
def test_actual_cache_lifetime_refusal_precedes_slot_quota_borrow_and_decoder(composition, monkeypatch, mutation):
    request = composition.request_body()
    source = composition.input_authority.load_source_consumption(TASK_ID)
    created, expires = parse_source_lifetime(source["createdAtUtc"], source["expiresAtUtc"])
    changed_created, changed_expires = source["createdAtUtc"], source["expiresAtUtc"]
    if mutation == "created_drift":
        changed_created = (created - timedelta(milliseconds=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    elif mutation == "created_six_digits":
        changed_created = created.isoformat(timespec="microseconds").replace("+00:00", "Z")
    elif mutation == "created_calendar":
        changed_created = "2000-02-30T00:00:00.000Z"
    elif mutation == "expiry_calendar":
        changed_expires = "2099-02-30T00:00:00.000Z"
    elif mutation == "expiry_six_digits":
        changed_expires = expires.isoformat(timespec="microseconds").replace("+00:00", "Z")
    elif mutation == "equal":
        changed_created = changed_expires
    else:
        changed_created, changed_expires = "2000-01-01T00:00:00.000Z", "2000-01-02T00:00:00.000Z"
    composition.cache._conn.execute(
        "UPDATE media_download_cache SET created_at=?,expires_at=? WHERE source_identity=?",
        (changed_created, changed_expires, SOURCE_IDENTITY),
    )
    composition.cache._conn.commit()
    calls = []

    def forbidden_borrow(*args, **kwargs):
        calls.append("borrow")
        pytest.fail("invalid original lifetime must be refused before source borrow")

    def forbidden_decoder():
        calls.append("decoder")
        pytest.fail("invalid original lifetime must be refused before decoder startup")

    monkeypatch.setattr(composition.cache, "borrow_exact", forbidden_borrow)
    monkeypatch.setattr(composition.service, "_sandbox_factory", forbidden_decoder)
    # A valid historical receipt is metadata, not permission to use a changed cache row.
    assert composition.input_authority.load_source_consumption(TASK_ID) == source
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, request)
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert raised.value.status == 409
    assert composition.store.latest_display_operation(TASK_ID) is None
    assert composition.accountant.task_usage(TASK_ID) == 0
    assert not list((composition.private_root / "display-admission-intents").glob("*.json"))
    assert calls == []


@pytest.mark.parametrize("boundary,mutation", [
    ("before_sql", "created_drift"),
    ("before_sql", "expiry_drift"),
    ("before_sql", "created_calendar"),
    ("before_sql", "expiry_calendar"),
    ("before_sql", "missing_observed_created"),
    ("after_dependency", "created_drift"),
    ("after_dependency", "expiry_drift"),
    ("after_dependency", "created_calendar"),
    ("after_dependency", "expiry_calendar"),
])
def test_real_decode_commit_gap_rechecks_original_created_time_and_calendar(composition, monkeypatch, boundary, mutation):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    operation_id = accepted["operationId"]
    reserved = composition.store.display_operation(operation_id)
    source = composition.input_authority.load_source_consumption(TASK_ID)
    assert reserved["sourceCreatedAtUtc"] == source["createdAtUtc"]
    assert reserved["sourceExpiresAtUtc"] == source["expiresAtUtc"]
    head = composition.store.head(TASK_ID)
    original_commit = composition.store.commit_display_generation
    entered, callbacks = [], []

    def mutate(connection):
        if mutation in {"expiry_calendar", "expiry_drift"}:
            expires = parse_source_lifetime(source["createdAtUtc"], source["expiresAtUtc"])[1]
            changed = ((expires + timedelta(milliseconds=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
                       if mutation == "expiry_drift" else "2099-02-30T00:00:00.000Z")
            connection.execute(
                "UPDATE media_download_cache SET expires_at=? WHERE source_identity=?",
                (changed, SOURCE_IDENTITY),
            )
        else:
            created = parse_source_lifetime(source["createdAtUtc"], source["expiresAtUtc"])[0]
            changed = ((created - timedelta(milliseconds=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
                       if mutation == "created_drift" else "2000-02-30T00:00:00.000Z")
            connection.execute(
                "UPDATE media_download_cache SET created_at=? WHERE source_identity=?", (changed, SOURCE_IDENTITY),
            )

    def interrupted_commit(*args, **kwargs):
        entered.append(args[0])
        assert kwargs["observed_source_created_at_utc"] == source["createdAtUtc"]
        if mutation == "missing_observed_created":
            kwargs["observed_source_created_at_utc"] = None
        elif boundary == "before_sql":
            mutate(composition.cache._conn)
            composition.cache._conn.commit()
        else:
            original_dependency = kwargs["current_dependency_generation"]

            def changed_during_dependency(task_id):
                callbacks.append(task_id)
                mutate(composition.store._conn)
                return (original_dependency(task_id) if original_dependency is not None
                        else reserved["dependencyGeneration"])

            kwargs["current_dependency_generation"] = changed_during_dependency
        return original_commit(*args, **kwargs)

    monkeypatch.setattr(composition.store, "commit_display_generation", interrupted_commit)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, operation_id)
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert raised.value.status == 409
    assert isinstance(raised.value.__cause__, MediaTaskStoreError)
    assert raised.value.__cause__.code == "DISPLAY_SOURCE_DRIFT"
    assert entered == [operation_id]
    assert callbacks == ([TASK_ID] if boundary == "after_dependency" else [])
    failed = composition.store.display_operation(operation_id)
    assert failed["state"] == "stale"
    assert failed["failureCode"] == "DISPLAY_SOURCE_DRIFT"
    assert failed["cleanupState"] == "complete"
    assert failed["displayGenerationId"] is None
    assert failed["manifestSha256"] is None
    assert failed["measurementsComplete"] is True
    assert failed["counters"]["sourceBorrowAttempts"] == 1
    assert failed["counters"]["decodeAttempts"] == 3
    assert failed["counters"]["decodedFrames"] > 0
    assert composition.store.head(TASK_ID) == head
    assert composition.store._conn.execute("SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (TASK_ID,)).fetchone()[0] == 0
    assert [row["event"] for row in composition.store.display_events(operation_id)] == [
        "displayOperation", "decodeAttempt", "decodeAttempt", "decodeAttempt",
    ]
    assert composition.accountant.task_usage(TASK_ID) == 0
