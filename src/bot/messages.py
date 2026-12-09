"""Persian-first Telegram message templates for NabzCoin.

All user-facing Persian copy and keyboard labels live in this module. Dynamic
values are escaped before they are interpolated into Telegram HTML.
"""

from __future__ import annotations

import html
import math
import re
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime
from typing import Any

SEPARATOR = "<code>──────────</code>"
PERSIAN_DIGIT_TRANSLATION = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")

BTN_SIGNALS = "📊 سیگنال‌های فعال"
BTN_MARKET = "💹 بازار"
BTN_ALERTS = "🔔 هشدارها"
BTN_SETTINGS = "⚙️ تنظیمات"
BTN_HELP = "ℹ️ راهنما"
BTN_HELP_INLINE = "راهنما"
BTN_CANCEL = "لغو"
BTN_REFRESH = "به‌روزرسانی"
BTN_OPEN_MARKET = "نمای بازار"
BTN_OPEN_SIGNALS = "مشاهده سیگنال‌ها"
BTN_OPEN_ALERTS = "مشاهده هشدارها"
BTN_CREATE_ALERT = "ثبت هشدار جدید"
BTN_ADD_BOOKMARK = "افزودن به نشان‌شده‌ها"
BTN_REMOVE_BOOKMARK = "حذف از نشان‌شده‌ها"
BTN_ALERT_UP_SMALL = "کمی بالاتر"
BTN_ALERT_UP_LARGE = "بالاتر"
BTN_ALERT_DOWN_SMALL = "کمی پایین‌تر"
BTN_ALERT_DOWN_LARGE = "پایین‌تر"
BTN_DIGITS = "تغییر شیوه نمایش رقم‌ها"
BTN_NOTIFICATIONS = "تغییر اعلان‌ها"
BTN_DELETE_ALERT = "حذف هشدار"
BTN_PREVIOUS = "⬅️ قبلی"
BTN_NEXT = "بعدی ➡️"
BTN_PICK_COIN = "انتخاب رمزارز"
BTN_OPEN_BOOKMARKS = "نشان‌شده‌ها"

POPULAR_SYMBOLS = ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "TON", "ADA")

RELATIVE_NOW = "لحظاتی پیش"
RELATIVE_SUFFIX = "پیش"
RELATIVE_UNKNOWN = "زمان نامشخص"
RELATIVE_UNITS = {
    "second": "ثانیه",
    "minute": "دقیقه",
    "hour": "ساعت",
    "day": "روز",
    "month": "ماه",
    "year": "سال",
}

ERROR_TEXTS = {
    "generic": "در حال حاضر انجام این درخواست ممکن نیست.",
    "network": "دریافت داده‌های بازار با اختلال روبه‌رو شد.",
    "invalid": "اطلاعات واردشده معتبر نیست.",
    "not_found": "نماد موردنظر در بازار پیدا نشد.",
    "private": "برای استفاده از این بخش، ابتدا گفت‌وگوی خصوصی با ربات را باز کنید.",
}

COMMAND_DESCRIPTIONS = (
    ("start", "شروع و نمایش منوی اصلی"),
    ("signals", "مشاهده سیگنال‌های فعال"),
    ("market", "نمای کلی بازار رمزارزها"),
    ("coin", "تحلیل یک رمزارز"),
    ("alert", "ثبت هشدار قیمت"),
    ("myalerts", "مدیریت هشدارهای قیمت"),
    ("settings", "تنظیم رقم‌ها و اعلان‌ها"),
    ("bookmarks", "نمایش رمزارزهای نشان‌شده"),
    ("help", "راهنمای کامل ربات"),
)


def _value(source: Any, key: str, default: Any = None) -> Any:
    if isinstance(source, Mapping):
        return source.get(key, default)
    return getattr(source, key, default)


def _ticker(symbol: Any) -> str:
    raw = str(symbol or "").strip().upper()
    raw = re.sub(r"[^A-Z0-9/]", "", raw)
    if "/" in raw:
        base = raw.split("/", maxsplit=1)[0]
    else:
        base = raw
    return f"{base}/USDT" if base else "UNKNOWN/USDT"


def _timestamp(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if isinstance(value, int | float):
        try:
            return datetime.fromtimestamp(value, tz=UTC)
        except (OverflowError, OSError, ValueError):
            return None
    if isinstance(value, str):
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    return None


def _separator() -> str:
    return SEPARATOR


def welcome_message() -> str:
    """Return the welcome card; attach ``primary_inline_keyboard`` to it."""
    return (
        "<b>نبض‌کوین؛ نبض بازار رمزارز</b>\n"
        "نمایی روشن و خلاصه از بازار، سیگنال‌ها و هشدارهای قیمت.\n"
        "داده‌ها از بازار عمومی دریافت می‌شوند و جایگزین تصمیم‌گیری مستقل نیستند.\n\n"
        "برای شروع یکی از گزینه‌های زیر را انتخاب کنید.\n"
        f"{_separator()}"
    )


def reply_keyboard_hint() -> str:
    return f"منوی اصلی برای دسترسی سریع فعال شد.\n{_separator()}"


def signal_card(signal: Any, persian_digits: bool = False) -> str:
    from src.utils.format import humanize_fa, money_fa, number_fa, percent_fa

    direction = str(_value(signal, "direction", "buy")).lower()
    is_bullish = direction in {"buy", "bullish", "long"}
    side = "🟢 <b>خرید / لانگ</b>" if is_bullish else "🔴 <b>فروش / شورت</b>"
    ticker = html.escape(_ticker(_value(signal, "symbol", "")))
    confidence = int(round(float(_value(signal, "confidence", 0) or 0)))
    featured = "⭐ سیگنال ویژه\n" if confidence >= 85 else ""
    price = money_fa(_value(signal, "price", 0), persian_digits=persian_digits)
    entry = money_fa(
        _value(signal, "entry", _value(signal, "price", 0)), persian_digits
    )
    target_1 = money_fa(_value(signal, "target_1", 0), persian_digits)
    target_2 = money_fa(_value(signal, "target_2", 0), persian_digits)
    stop_loss = money_fa(_value(signal, "stop_loss", 0), persian_digits)
    rsi = number_fa(_value(signal, "rsi", 0), decimals=1, persian_digits=persian_digits)
    macd_value = _value(signal, "macd", "—")
    if isinstance(macd_value, int | float):
        macd = number_fa(macd_value, decimals=3, persian_digits=persian_digits)
    else:
        macd = html.escape(str(macd_value))
    change = percent_fa(_value(signal, "change_24h", 0), persian_digits=persian_digits)
    confidence_text = number_fa(confidence, decimals=0, persian_digits=persian_digits)
    updated_at = humanize_fa(
        _timestamp(_value(signal, "created_at")), persian_digits=True
    )

    return (
        f"{side} · <code>{ticker}</code>\n"
        f"{featured}"
        f"قیمت بازار: <code>{price}</code>\n"
        f"ورود پیشنهادی: <code>{entry}</code>\n"
        f"هدف اول: <code>{target_1}</code> · هدف دوم: <code>{target_2}</code>\n"
        f"حد ضرر: <code>{stop_loss}</code>\n"
        f"اطمینان: <code>{confidence_text}%</code> · "
        f"تغییر ۲۴ساعته: <code>{change}</code>\n"
        f"RSI تخمینی: <code>{rsi}</code> · MACD: <code>{macd}</code>\n"
        f"به‌روزرسانی: {updated_at}\n"
        f"{_separator()}"
    )


def signal_page(
    signals: Iterable[Any], page: int, total_pages: int, persian_digits: bool = False
) -> str:
    from src.utils.format import money_fa, number_fa, percent_fa

    cards = list(signals)[:3]
    page_label = number_fa(page + 1, decimals=0, persian_digits=persian_digits)
    total_label = number_fa(total_pages, decimals=0, persian_digits=persian_digits)
    if not cards:
        return no_signals_message()

    lines = [f"<b>سیگنال‌های فعال · صفحه <code>{page_label}/{total_label}</code></b>"]
    for signal in cards:
        is_bullish = str(_value(signal, "direction", "buy")).lower() in {
            "buy",
            "bullish",
            "long",
        }
        side = "🟢 <b>خرید / لانگ</b>" if is_bullish else "🔴 <b>فروش / شورت</b>"
        ticker = html.escape(_ticker(_value(signal, "symbol", "")))
        price = money_fa(_value(signal, "price", 0), persian_digits)
        change = percent_fa(_value(signal, "change_24h", 0), persian_digits)
        confidence = number_fa(
            _value(signal, "confidence", 0), decimals=0, persian_digits=persian_digits
        )
        lines.append(
            f"{side} · <code>{ticker}</code> · <code>{price}</code>\n"
            f"تغییر ۲۴ساعته: <code>{change}</code> · "
            f"اطمینان: <code>{confidence}%</code>"
        )
    lines.append(_separator())
    return "\n\n".join(lines)


def no_signals_message() -> str:
    return f"در حال حاضر سیگنال قابل‌نمایشی وجود ندارد.\n{_separator()}"


def market_overview(
    coins: Iterable[Mapping[str, Any]], persian_digits: bool = False
) -> str:
    from src.utils.format import money_fa, percent_fa

    lines = ["<b>نمای کلی بازار</b>"]
    for coin in list(coins)[:10]:
        ticker = html.escape(_ticker(coin.get("symbol", "")))
        price = money_fa(coin.get("current_price", 0), persian_digits)
        change_value = coin.get("price_change_percentage_24h")
        change = percent_fa(change_value, persian_digits)
        try:
            numeric_change = float(change_value or 0)
        except (TypeError, ValueError):
            numeric_change = 0.0
        if not math.isfinite(numeric_change):
            numeric_change = 0.0
        if numeric_change > 0:
            trend = "<b>صعودی</b>"
        elif numeric_change < 0:
            trend = "<b>نزولی</b>"
        else:
            trend = "<b>خنثی</b>"
        lines.append(
            f"• <code>{ticker}</code> · <code>{price}</code> · "
            f"<code>{change}</code> · {trend}"
        )
    if len(lines) == 1:
        lines.append("داده‌ای برای نمایش در دسترس نیست.")
    lines.append(_separator())
    return "\n".join(lines)


def alert_confirmation(symbol: str, price: float, persian_digits: bool = False) -> str:
    from src.utils.format import money_fa

    ticker = html.escape(_ticker(symbol))
    target = money_fa(price, persian_digits)
    return (
        f"🔔 هشدار قیمت برای <code>{ticker}</code> روی <code>{target}</code> ثبت شد.\n"
        f"هنگام رسیدن بازار به این محدوده، نتیجه در همین گفت‌وگو فرستاده می‌شود.\n"
        f"{_separator()}"
    )


def alert_triggered_message(
    symbol: str,
    current_price: float,
    target_price: float,
    direction: str,
    persian_digits: bool = False,
) -> str:
    from src.utils.format import money_fa

    ticker = html.escape(_ticker(symbol))
    current = money_fa(current_price, persian_digits)
    target = money_fa(target_price, persian_digits)
    is_bullish = direction == "above"
    side = "🟢 <b>خرید / لانگ</b>" if is_bullish else "🔴 <b>فروش / شورت</b>"
    return (
        f"{side}\n"
        f"قیمت <code>{ticker}</code> به محدوده هشدار رسید.\n"
        f"قیمت فعلی: <code>{current}</code> · قیمت هدف: <code>{target}</code>\n"
        f"{_separator()}"
    )


def coin_picker_message(kind: str = "coin") -> str:
    if kind == "alert":
        prompt = "برای ثبت سریع هشدار، یک رمزارز را انتخاب کنید."
    else:
        prompt = "برای مشاهده تحلیل، یک رمزارز را انتخاب کنید."
    return f"{prompt}\n{_separator()}"


def quick_alert_prompt(
    symbol: str, current_price: float, persian_digits: bool = False
) -> str:
    from src.utils.format import money_fa, percent_fa

    ticker = html.escape(_ticker(symbol))
    current = money_fa(current_price, persian_digits)
    up_small = percent_fa(2, persian_digits)
    up_large = percent_fa(5, persian_digits)
    down_small = percent_fa(-2, persian_digits)
    down_large = percent_fa(-5, persian_digits)
    return (
        f"<b>ثبت هشدار سریع برای <code>{ticker}</code></b>\n"
        f"قیمت فعلی: <code>{current}</code>\n"
        f"کمی بالاتر: <code>{up_small}</code> · بالاتر: <code>{up_large}</code>\n"
        f"کمی پایین‌تر: <code>{down_small}</code> · پایین‌تر: <code>{down_large}</code>\n"
        "محدوده موردنظر را با یکی از دکمه‌ها انتخاب کنید.\n"
        f"{_separator()}"
    )


def alert_list_message(alerts: Iterable[Any], persian_digits: bool = False) -> str:
    from src.utils.format import humanize_fa, money_fa

    items = list(alerts)
    if not items:
        return no_alerts_message()
    lines = ["<b>هشدارهای فعال شما</b>"]
    for alert in items:
        ticker = html.escape(_ticker(_value(alert, "symbol", "")))
        target = money_fa(_value(alert, "target_price", 0), persian_digits)
        direction = (
            "بالاتر از" if _value(alert, "direction") == "above" else "پایین‌تر از"
        )
        created = humanize_fa(
            _timestamp(_value(alert, "created_at")), persian_digits=True
        )
        lines.append(
            f"• <code>{ticker}</code> · {direction} <code>{target}</code> · {created}"
        )
    lines.append(_separator())
    return "\n".join(lines)


def no_alerts_message() -> str:
    return f"هنوز هشداری ثبت نکرده‌اید.\n{_separator()}"


def settings_message(digit_style: str, notifications_enabled: bool) -> str:
    digit_label = "فارسی" if digit_style == "persian" else "لاتین"
    notification_label = "روشن" if notifications_enabled else "خاموش"
    return (
        "<b>تنظیمات نبض‌کوین</b>\n"
        f"شیوه نمایش رقم‌ها: <b>{digit_label}</b>\n"
        f"اعلان رسیدن قیمت به هدف: <b>{notification_label}</b>\n"
        "برای تغییر هر گزینه، دکمه مربوط را انتخاب کنید.\n"
        f"{_separator()}"
    )


def help_message() -> str:
    return (
        "<b>راهنمای نبض‌کوین</b>\n"
        "• <code>/signals</code> سیگنال‌های فعال را همراه با صفحه‌بندی نشان می‌دهد.\n"
        "• <code>/market</code> ده رمزارز برتر را بر پایه ارزش بازار نمایش می‌دهد.\n"
        "• <code>/coin BTC</code> تحلیل قیمت، RSI، MACD، ورود، هدف‌ها و حد ضرر "
        "را نشان می‌دهد.\n"
        "• <code>/alert BTC &lt;price&gt;</code> هشدار عبور قیمت را ثبت می‌کند؛ "
        "برای ثبت بدون تایپ، از دکمه ثبت سریع استفاده کنید.\n"
        "• <code>/myalerts</code> هشدارها را فهرست می‌کند و امکان حذف می‌دهد.\n"
        "• <code>/settings</code> شیوه رقم‌ها و اعلان‌ها را تغییر می‌دهد.\n"
        "• <code>/bookmarks</code> رمزارزهای نشان‌شده را نمایش می‌دهد.\n\n"
        "RSI این نسخه تخمینی است و MACD تا فراهم‌شدن تاریخچه کندل محاسبه نمی‌شود.\n"
        "داده‌های بازار از CoinGecko دریافت می‌شوند. سیگنال‌ها نمونه تحلیلی ساده‌اند "
        "و توصیه مالی نیستند.\n"
        f"{_separator()}"
    )


def bookmark_list_message(symbols: Iterable[str]) -> str:
    values = list(symbols)
    if not values:
        return f"هنوز رمزارزی به نشان‌شده‌ها اضافه نشده است.\n{_separator()}"
    lines = ["<b>رمزارزهای نشان‌شده</b>"]
    lines.extend(f"• <code>{html.escape(_ticker(symbol))}</code>" for symbol in values)
    lines.append(_separator())
    return "\n".join(lines)


def error_message(kind: str = "generic") -> str:
    text = ERROR_TEXTS.get(kind, ERROR_TEXTS["generic"])
    return f"{text}\nبرای ادامه از منوی زیر استفاده کنید.\n{_separator()}"


def bookmark_status(saved: bool) -> str:
    return "به نشان‌شده‌ها اضافه شد." if saved else "از نشان‌شده‌ها حذف شد."


def delete_alert_button(symbol: str) -> str:
    return f"{BTN_DELETE_ALERT} {_ticker(symbol)}"


def alert_usage_message() -> str:
    return (
        "برای ثبت با قیمت دلخواه از قالب "
        "<code>/alert BTC &lt;price&gt;</code> استفاده کنید، یا ثبت سریع را بزنید.\n"
        "برای ادامه از منوی زیر استفاده کنید.\n"
        f"{_separator()}"
    )


def cancelled_message() -> str:
    return f"این فرایند لغو شد.\n{_separator()}"
