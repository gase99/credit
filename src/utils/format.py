"""Locale-aware number and relative-time formatters used by message templates."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation, localcontext
from typing import Any

from src.bot.messages import (
    PERSIAN_DIGIT_TRANSLATION,
    RELATIVE_NOW,
    RELATIVE_SUFFIX,
    RELATIVE_UNITS,
    RELATIVE_UNKNOWN,
)


def _decimal(value: Any) -> Decimal | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, ValueError, TypeError):
        return None
    return number if number.is_finite() else None


def _localize_digits(value: str, persian_digits: bool) -> str:
    return value.translate(PERSIAN_DIGIT_TRANSLATION) if persian_digits else value


def _format_decimal(
    number: Decimal,
    decimals: int,
    *,
    group: bool = True,
    trim: bool = False,
) -> str:
    precision = max(0, min(int(decimals), 12))
    quantum = Decimal(1).scaleb(-precision)
    required_precision = (
        len(number.as_tuple().digits) + max(0, number.adjusted()) + precision + 2
    )
    try:
        with localcontext() as context:
            context.prec = min(max(context.prec, required_precision), 1000)
            rounded = number.quantize(quantum, rounding=ROUND_HALF_UP)
    except InvalidOperation:
        return "—"
    if rounded == 0:
        rounded = abs(rounded)
    formatted = f"{rounded:,.{precision}f}" if group else f"{rounded:.{precision}f}"
    if trim and "." in formatted:
        formatted = formatted.rstrip("0").rstrip(".")
    return formatted


def number_fa(
    value: Any,
    decimals: int = 2,
    persian_digits: bool = False,
    *,
    group: bool = True,
    trim: bool = False,
) -> str:
    """Format a finite number with grouped digits and optional Persian numerals."""
    number = _decimal(value)
    if number is None:
        return "—"
    return _localize_digits(
        _format_decimal(number, decimals, group=group, trim=trim), persian_digits
    )


def money_fa(
    value: Any,
    persian_digits: bool = False,
    currency: str = "$",
) -> str:
    """Format a USD-denominated amount with a currency prefix and separators."""
    number = _decimal(value)
    if number is None:
        return "—"
    magnitude = abs(number)
    if number == 0:
        decimals = 2
    elif magnitude >= 1:
        decimals = 2
    elif magnitude >= Decimal("0.1"):
        decimals = 4
    elif magnitude >= Decimal("0.0001"):
        decimals = 6
    else:
        decimals = 8
    formatted = _format_decimal(number, decimals, group=True)
    if formatted == "—":
        return formatted
    if decimals > 2:
        integer, fraction = formatted.rsplit(".", maxsplit=1)
        fraction = fraction.rstrip("0")
        formatted = f"{integer}.{fraction.ljust(2, '0')}"
    return f"{currency}{_localize_digits(formatted, persian_digits)}"


def percent_fa(value: Any, persian_digits: bool = False) -> str:
    """Format a percentage with an explicit positive or negative sign."""
    number = _decimal(value)
    if number is None:
        return "—"
    sign = "+" if number >= 0 else ""
    formatted = _format_decimal(number, 1, group=False, trim=False)
    if formatted == "—":
        return formatted
    return f"{sign}{_localize_digits(formatted, persian_digits)}%"


def _coerce_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        timestamp = value
    elif isinstance(value, int | float) and not isinstance(value, bool):
        try:
            timestamp = datetime.fromtimestamp(value, tz=UTC)
        except (OverflowError, OSError, ValueError):
            return None
    elif isinstance(value, str):
        try:
            timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if timestamp.tzinfo is None:
        return timestamp.replace(tzinfo=UTC)
    return timestamp.astimezone(UTC)


def humanize_fa(
    value: datetime | int | float | str | None,
    now: datetime | None = None,
    persian_digits: bool = True,
) -> str:
    """Render a timestamp as a Persian relative-time phrase."""
    timestamp = _coerce_datetime(value)
    if timestamp is None:
        return RELATIVE_UNKNOWN
    reference = _coerce_datetime(now) if now is not None else datetime.now(UTC)
    if reference is None:
        reference = datetime.now(UTC)

    elapsed = max(0, int((reference - timestamp).total_seconds()))
    if elapsed < 5:
        return f"«{RELATIVE_NOW}»"
    if elapsed < 60:
        count, unit = elapsed, "second"
    elif elapsed < 3600:
        count, unit = elapsed // 60, "minute"
    elif elapsed < 86400:
        count, unit = elapsed // 3600, "hour"
    elif elapsed < 30 * 86400:
        count, unit = elapsed // 86400, "day"
    elif elapsed < 365 * 86400:
        count, unit = elapsed // (30 * 86400), "month"
    else:
        count, unit = elapsed // (365 * 86400), "year"

    count_text = _localize_digits(str(count), persian_digits)
    phrase = f"{count_text} {RELATIVE_UNITS[unit]} {RELATIVE_SUFFIX}"
    return f"«{phrase}»"
