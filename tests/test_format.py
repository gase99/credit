from datetime import UTC, datetime, timedelta

from src.utils.format import humanize_fa, money_fa, number_fa, percent_fa


def test_money_and_number_formatting_support_both_digit_styles() -> None:
    assert money_fa(1234.5) == "$1,234.50"
    assert money_fa(1234.5, persian_digits=True) == "$۱,۲۳۴.۵۰"
    assert money_fa(0.00001234) == "$0.00001234"
    assert money_fa(0.5) == "$0.50"
    assert money_fa(0) == "$0.00"
    assert number_fa(73.25, decimals=1) == "73.3"
    assert number_fa(73.25, decimals=1, persian_digits=True) == "۷۳.۳"


def test_percentages_always_have_an_explicit_sign() -> None:
    assert percent_fa(2.44) == "+2.4%"
    assert percent_fa(-1.84) == "-1.8%"
    assert percent_fa(0) == "+0.0%"
    assert percent_fa(2.44, persian_digits=True) == "+۲.۴%"


def test_humanize_fa_uses_persian_relative_time() -> None:
    now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    earlier = now - timedelta(minutes=2)

    assert humanize_fa(earlier, now=now) == "«۲ دقیقه پیش»"
    assert humanize_fa(earlier, now=now, persian_digits=False) == "«2 دقیقه پیش»"
    assert humanize_fa(now, now=now) == "«لحظاتی پیش»"
    assert humanize_fa(None, now=now) == "زمان نامشخص"
