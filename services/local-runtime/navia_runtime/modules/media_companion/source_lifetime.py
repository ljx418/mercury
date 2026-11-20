"""Frozen source timestamp syntax, calendar and lifetime boundary checks."""

from datetime import UTC, datetime
import re


_UTC_MILLISECONDS = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z")


def parse_source_lifetime(
    created: str, expires: str, *, now: datetime | None = None,
) -> tuple[datetime, datetime]:
    """Parse exact millisecond UTC values; optionally enforce unexpired raw input."""
    values = []
    for value in (created, expires):
        if not isinstance(value, str) or _UTC_MILLISECONDS.fullmatch(value) is None:
            raise ValueError("Source timestamps require exact millisecond UTC syntax")
        try:
            values.append(datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=UTC))
        except ValueError as error:
            raise ValueError("Source timestamp is not a real calendar instant") from error
    started, expired = values
    if started >= expired:
        raise ValueError("Source creation must precede expiry")
    if now is not None:
        if not isinstance(now, datetime) or now.tzinfo is None or now.utcoffset() is None:
            raise ValueError("Source lifetime comparison requires an aware datetime")
        if expired <= now:
            raise ValueError("Source lifetime expired")
    return started, expired
