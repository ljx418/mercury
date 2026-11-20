"""Exact rational time arithmetic for the GC-B6AE display generation.

Contract: ``docs/active/project/contracts/gc-b6ae/product/definitions.schema.json``
(``Rational`` / ``PositiveRational`` / ``NonnegativeRational`` / ``ZeroRational``).

Rules enforced here (these are *production semantics*, not JSON Schema shape):

* the value is an exact rational, never a float;
* the denominator is positive and the pair is fully reduced;
* zero is written as ``0/1``;
* numerator and denominator are canonical decimal integer *strings*;
* ``|numerator|`` and ``|denominator|`` are bounded by 128 bits.

The module is package agnostic on purpose: the decode worker imports it by
plain module name inside the sandbox.
"""

from __future__ import annotations

from fractions import Fraction
from typing import Any, Dict, Tuple

__all__ = [
    "RATIONAL_MAX",
    "RationalError",
    "canonical",
    "from_fraction",
    "to_fraction",
    "add",
    "subtract",
    "multiply",
    "divide",
    "compare",
    "equals",
    "is_zero",
    "zero",
    "requested_target_for_window",
    "window_contains",
    "fraction_to_decimal_string",
]

#: 128 bit unsigned bound used by the frozen contract patterns.
RATIONAL_MAX = (1 << 128) - 1


class RationalError(ValueError):
    """Raised when a rational value violates the frozen contract."""


def _check_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise RationalError(f"{label} must be an integer, got {type(value).__name__}")
    return value


def canonical(numerator: int, denominator: int) -> Dict[str, str]:
    """Return the canonical ``{"numerator", "denominator"}`` string pair."""

    numerator = _check_int(numerator, "numerator")
    denominator = _check_int(denominator, "denominator")
    if denominator == 0:
        raise RationalError("denominator must not be zero")
    if denominator < 0:
        numerator = -numerator
        denominator = -denominator
    if numerator == 0:
        return {"numerator": "0", "denominator": "1"}
    divisor = _gcd(abs(numerator), denominator)
    numerator //= divisor
    denominator //= divisor
    if abs(numerator) > RATIONAL_MAX or denominator > RATIONAL_MAX:
        raise RationalError("rational exceeds the 128 bit contract bound")
    return {"numerator": str(numerator), "denominator": str(denominator)}


def _gcd(a: int, b: int) -> int:
    while b:
        a, b = b, a % b
    return a or 1


def from_fraction(value: Fraction) -> Dict[str, str]:
    """Convert an exact :class:`fractions.Fraction` to the canonical pair."""

    if not isinstance(value, Fraction):
        raise RationalError("expected fractions.Fraction")
    return canonical(value.numerator, value.denominator)


def to_fraction(value: Dict[str, Any]) -> Fraction:
    """Convert a contract rational pair back into an exact :class:`Fraction`."""

    if not isinstance(value, dict):
        raise RationalError("rational must be an object")
    if set(value.keys()) != {"numerator", "denominator"}:
        raise RationalError("rational must have exactly numerator and denominator")
    numerator = value["numerator"]
    denominator = value["denominator"]
    if not isinstance(numerator, str) or not isinstance(denominator, str):
        raise RationalError("rational components must be decimal strings")
    try:
        num = int(numerator, 10)
        den = int(denominator, 10)
    except ValueError as exc:  # pragma: no cover - defensive
        raise RationalError("rational components must be decimal integers") from exc
    if den <= 0:
        raise RationalError("denominator must be positive")
    if abs(num) > RATIONAL_MAX or den > RATIONAL_MAX:
        raise RationalError("rational exceeds the 128 bit contract bound")
    return Fraction(num, den)


def _binary(left: Dict[str, Any], right: Dict[str, Any], op) -> Dict[str, str]:
    return from_fraction(op(to_fraction(left), to_fraction(right)))


def add(left: Dict[str, Any], right: Dict[str, Any]) -> Dict[str, str]:
    return _binary(left, right, lambda a, b: a + b)


def subtract(left: Dict[str, Any], right: Dict[str, Any]) -> Dict[str, str]:
    return _binary(left, right, lambda a, b: a - b)


def multiply(left: Dict[str, Any], right: Dict[str, Any]) -> Dict[str, str]:
    return _binary(left, right, lambda a, b: a * b)


def divide(left: Dict[str, Any], right: Dict[str, Any]) -> Dict[str, str]:
    right_value = to_fraction(right)
    if right_value == 0:
        raise RationalError("division by zero")
    return _binary(left, right, lambda a, b: a / b)


def compare(left: Dict[str, Any], right: Dict[str, Any]) -> int:
    left_value = to_fraction(left)
    right_value = to_fraction(right)
    if left_value < right_value:
        return -1
    if left_value > right_value:
        return 1
    return 0


def equals(left: Dict[str, Any], right: Dict[str, Any]) -> bool:
    return compare(left, right) == 0


def is_zero(value: Dict[str, Any]) -> bool:
    return to_fraction(value) == 0


def zero() -> Dict[str, str]:
    return {"numerator": "0", "denominator": "1"}


def requested_target_for_window(start_ms: int, end_ms: int) -> Dict[str, str]:
    """Return ``requestedTarget`` for a chapter window.

    The contract defines ``requestedTarget = (startMs + endMs) / 2000`` seconds.
    """

    start_ms = _check_int(start_ms, "startMs")
    end_ms = _check_int(end_ms, "endMs")
    if end_ms <= start_ms:
        raise RationalError("chapter window must be non empty")
    return canonical(start_ms + end_ms, 2000)


def window_contains(timeline_time: Dict[str, Any], start_ms: int, end_ms: int) -> bool:
    """Half open window membership: ``startMs <= t < endMs`` on exact rationals.

    The contract form is ``startMs * V <= 1000 * U < endMs * V`` where
    ``timelineTime = U / V`` seconds.  No rounding is applied.
    """

    start_ms = _check_int(start_ms, "startMs")
    end_ms = _check_int(end_ms, "endMs")
    value = to_fraction(timeline_time)
    numerator = value.numerator
    denominator = value.denominator
    # timelineTime is seconds; compare against the millisecond window.
    left = start_ms * denominator
    middle = 1000 * numerator
    right = end_ms * denominator
    return left <= middle < right


def fraction_to_decimal_string(value: Fraction) -> str:
    """Render an exact fraction as a bounded decimal string (never a float)."""

    if not isinstance(value, Fraction):
        raise RationalError("expected fractions.Fraction")
    if value.denominator == 1:
        return str(value.numerator)
    # Exact decimal only when the denominator is 2^a * 5^b.
    denominator = value.denominator
    twos = 0
    fives = 0
    while denominator % 2 == 0:
        denominator //= 2
        twos += 1
    while denominator % 5 == 0:
        denominator //= 5
        fives += 1
    if denominator != 1:
        raise RationalError("fraction has no exact finite decimal representation")
    digits = max(twos, fives)
    scaled = value.numerator * (10 ** digits) // value.denominator
    sign = "-" if scaled < 0 else ""
    digits_text = str(abs(scaled)).rjust(digits + 1, "0")
    whole, fraction_text = digits_text[:-digits], digits_text[-digits:]
    fraction_text = fraction_text.rstrip("0")
    if not fraction_text:
        return f"{sign}{whole}"
    return f"{sign}{whole}.{fraction_text}"


def parse_rational_pair(numerator: str, denominator: str) -> Tuple[Fraction, Fraction]:
    """Parse two canonical decimal strings into exact fractions."""

    return Fraction(int(numerator, 10)), Fraction(int(denominator, 10))
