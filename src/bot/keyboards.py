"""Reusable inline and persistent reply keyboards."""

from __future__ import annotations

from collections.abc import Iterable

from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
)

from src.bot import messages
from src.db.models import Alert


def main_reply_keyboard() -> ReplyKeyboardMarkup:
    rows = [
        [KeyboardButton(messages.BTN_SIGNALS), KeyboardButton(messages.BTN_MARKET)],
        [KeyboardButton(messages.BTN_ALERTS), KeyboardButton(messages.BTN_SETTINGS)],
        [KeyboardButton(messages.BTN_HELP)],
    ]
    return ReplyKeyboardMarkup(
        rows,
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder=messages.BTN_PICK_COIN,
    )


def primary_inline_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_SIGNALS, callback_data="nav:signals"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_MARKET, callback_data="nav:market"
                ),
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_CREATE_ALERT, callback_data="alert:start"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_ALERTS, callback_data="nav:alerts"
                ),
            ],
        ]
    )


def signals_keyboard(
    page: int,
    total_pages: int,
    symbols: Iterable[str] = (),
) -> InlineKeyboardMarkup:
    navigation: list[InlineKeyboardButton] = []
    if page > 0:
        navigation.append(
            InlineKeyboardButton(
                messages.BTN_PREVIOUS, callback_data=f"signals:{page - 1}"
            )
        )
    if page + 1 < total_pages:
        navigation.append(
            InlineKeyboardButton(messages.BTN_NEXT, callback_data=f"signals:{page + 1}")
        )
    rows = (
        [
            [
                InlineKeyboardButton(
                    f"{symbol}/USDT", callback_data=f"coinpick:{symbol}"
                )
                for symbol in symbols
            ]
        ]
        if symbols
        else []
    )
    if navigation:
        rows.append(navigation)
    rows.append(
        [
            InlineKeyboardButton(messages.BTN_OPEN_MARKET, callback_data="nav:market"),
            InlineKeyboardButton(messages.BTN_HELP_INLINE, callback_data="nav:help"),
        ]
    )
    return InlineKeyboardMarkup(rows)


def market_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_REFRESH, callback_data="market:refresh"
                )
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_SIGNALS, callback_data="nav:signals"
                ),
                InlineKeyboardButton(
                    messages.BTN_CREATE_ALERT, callback_data="alert:start"
                ),
            ],
        ]
    )


def coin_picker_keyboard(kind: str = "coin") -> InlineKeyboardMarkup:
    prefix = "alertpick" if kind == "alert" else "coinpick"
    rows = []
    symbols = messages.POPULAR_SYMBOLS
    for index in range(0, len(symbols), 2):
        rows.append(
            [
                InlineKeyboardButton(
                    f"{symbols[position]}/USDT",
                    callback_data=f"{prefix}:{symbols[position]}",
                )
                for position in range(index, min(index + 2, len(symbols)))
            ]
        )
    rows.append(
        [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")]
    )
    return InlineKeyboardMarkup(rows)


def coin_detail_keyboard(symbol: str, bookmarked: bool) -> InlineKeyboardMarkup:
    label = messages.BTN_REMOVE_BOOKMARK if bookmarked else messages.BTN_ADD_BOOKMARK
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton(label, callback_data=f"bookmark:{symbol}")],
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_MARKET, callback_data="nav:market"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_SIGNALS, callback_data="nav:signals"
                ),
            ],
            [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")],
        ]
    )


def quick_alert_keyboard(symbol: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_ALERT_UP_SMALL,
                    callback_data=f"alertquick:{symbol}:above:2",
                ),
                InlineKeyboardButton(
                    messages.BTN_ALERT_UP_LARGE,
                    callback_data=f"alertquick:{symbol}:above:5",
                ),
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_ALERT_DOWN_SMALL,
                    callback_data=f"alertquick:{symbol}:below:2",
                ),
                InlineKeyboardButton(
                    messages.BTN_ALERT_DOWN_LARGE,
                    callback_data=f"alertquick:{symbol}:below:5",
                ),
            ],
            [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")],
        ]
    )


def alert_confirmation_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_ALERTS, callback_data="nav:alerts"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_MARKET, callback_data="nav:market"
                ),
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_CREATE_ALERT, callback_data="alert:start"
                )
            ],
        ]
    )


def alert_list_keyboard(alerts: Iterable[Alert]) -> InlineKeyboardMarkup:
    rows = [
        [
            InlineKeyboardButton(
                messages.delete_alert_button(alert.symbol),
                callback_data=f"alertdel:{alert.id}",
            )
        ]
        for alert in list(alerts)[:10]
    ]
    rows.extend(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_CREATE_ALERT, callback_data="alert:start"
                )
            ],
            [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")],
        ]
    )
    return InlineKeyboardMarkup(rows)


def alert_notification_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_ALERTS, callback_data="nav:alerts"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_MARKET, callback_data="nav:market"
                ),
            ]
        ]
    )


def settings_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_DIGITS, callback_data="settings:digits"
                )
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_NOTIFICATIONS, callback_data="settings:notifications"
                )
            ],
            [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")],
        ]
    )


def help_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_SIGNALS, callback_data="nav:signals"
                ),
                InlineKeyboardButton(
                    messages.BTN_OPEN_MARKET, callback_data="nav:market"
                ),
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_CREATE_ALERT, callback_data="alert:start"
                )
            ],
            [
                InlineKeyboardButton(
                    messages.BTN_OPEN_BOOKMARKS, callback_data="nav:bookmarks"
                )
            ],
        ]
    )


def bookmark_keyboard(symbols: Iterable[str]) -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(f"{symbol}/USDT", callback_data=f"coinpick:{symbol}")]
        for symbol in list(symbols)[:20]
    ]
    rows.extend(
        [
            [InlineKeyboardButton(messages.BTN_PICK_COIN, callback_data="coin:pick")],
            [InlineKeyboardButton(messages.BTN_CANCEL, callback_data="flow:cancel")],
        ]
    )
    return InlineKeyboardMarkup(rows)
