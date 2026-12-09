"""Command, menu, and inline callback handlers for the NabzCoin bot."""

from __future__ import annotations

import math
from decimal import Decimal, InvalidOperation
from typing import Any

from loguru import logger
from telegram import Update
from telegram.constants import ParseMode
from telegram.error import TelegramError
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

from src.bot import messages
from src.bot.keyboards import (
    alert_confirmation_keyboard,
    alert_list_keyboard,
    bookmark_keyboard,
    coin_detail_keyboard,
    coin_picker_keyboard,
    help_keyboard,
    main_reply_keyboard,
    market_keyboard,
    primary_inline_keyboard,
    quick_alert_keyboard,
    settings_keyboard,
    signals_keyboard,
)
from src.db.models import User
from src.db.repo import Repository
from src.services.coingecko import (
    CoinGeckoClient,
    CoinNotFoundError,
    MarketDataError,
    normalize_symbol,
)
from src.services.signals import generate_signal, generate_signals

Context = ContextTypes.DEFAULT_TYPE


def _repository(context: Context) -> Repository:
    return context.application.bot_data["repository"]


def _market(context: Context) -> CoinGeckoClient:
    return context.application.bot_data["market"]


async def _ensure_user(update: Update, context: Context) -> User | None:
    telegram_user = update.effective_user
    if telegram_user is None:
        return None
    return await _repository(context).ensure_user(
        user_id=telegram_user.id,
        first_name=telegram_user.first_name or "",
        username=telegram_user.username,
    )


async def _display(
    update: Update,
    text: str,
    reply_markup: Any,
    query: Any = None,
) -> None:
    if query is not None:
        await query.edit_message_text(
            text=text,
            parse_mode=ParseMode.HTML,
            reply_markup=reply_markup,
            disable_web_page_preview=True,
        )
        return
    message = update.effective_message
    if message is not None:
        await message.reply_text(
            text=text,
            parse_mode=ParseMode.HTML,
            reply_markup=reply_markup,
            disable_web_page_preview=True,
        )


async def _show_error(
    update: Update,
    context: Context,
    *,
    query: Any = None,
    kind: str = "generic",
    usage: bool = False,
) -> None:
    text = messages.alert_usage_message() if usage else messages.error_message(kind)
    keyboard = alert_confirmation_keyboard() if usage else primary_inline_keyboard()
    await _display(update, text, keyboard, query=query)


async def _show_signals(
    update: Update,
    context: Context,
    page: int = 0,
    query: Any = None,
) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    try:
        coins = await _market(context).get_top_coins(10)
        signals = generate_signals(coins)
    except MarketDataError:
        await _show_error(update, context, query=query, kind="network")
        return

    if not signals:
        await _display(
            update,
            messages.no_signals_message(),
            signals_keyboard(0, 1),
            query=query,
        )
        return
    page_size = 1
    total_pages = math.ceil(len(signals) / page_size)
    selected_page = max(0, min(int(page), total_pages - 1))
    first = selected_page * page_size
    text = messages.signal_page(
        signals[first : first + page_size],
        selected_page,
        total_pages,
        persian_digits=user.digit_style == "persian",
    )
    await _display(
        update,
        text,
        signals_keyboard(
            selected_page,
            total_pages,
            [
                signal.symbol.split("/", maxsplit=1)[0]
                for signal in signals[first : first + page_size]
            ],
        ),
        query=query,
    )


async def _show_market(update: Update, context: Context, query: Any = None) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    try:
        coins = await _market(context).get_top_coins(10)
    except MarketDataError:
        await _show_error(update, context, query=query, kind="network")
        return
    await _display(
        update,
        messages.market_overview(coins, persian_digits=user.digit_style == "persian"),
        market_keyboard(),
        query=query,
    )


async def _show_coin(
    update: Update,
    context: Context,
    symbol_input: str,
    query: Any = None,
) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    try:
        symbol = normalize_symbol(symbol_input)
        market_coin = await _market(context).get_coin(symbol)
        signal = generate_signal(market_coin)
    except ValueError:
        await _show_error(update, context, query=query, kind="invalid")
        return
    except CoinNotFoundError:
        await _show_error(update, context, query=query, kind="not_found")
        return
    except MarketDataError:
        await _show_error(update, context, query=query, kind="network")
        return
    bookmarked = await _repository(context).has_bookmark(user.user_id, symbol)
    await _display(
        update,
        messages.signal_card(
            signal,
            persian_digits=user.digit_style == "persian",
        ),
        coin_detail_keyboard(symbol, bookmarked),
        query=query,
    )


async def _show_alerts(update: Update, context: Context, query: Any = None) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    alerts = await _repository(context).list_alerts(user.user_id, limit=10)
    if not alerts:
        await _display(
            update,
            messages.no_alerts_message(),
            alert_confirmation_keyboard(),
            query=query,
        )
        return
    await _display(
        update,
        messages.alert_list_message(
            alerts,
            persian_digits=user.digit_style == "persian",
        ),
        alert_list_keyboard(alerts),
        query=query,
    )


async def _show_settings(update: Update, context: Context, query: Any = None) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    await _display(
        update,
        messages.settings_message(user.digit_style, user.notifications_enabled),
        settings_keyboard(),
        query=query,
    )


async def _show_help(update: Update, context: Context, query: Any = None) -> None:
    await _ensure_user(update, context)
    await _display(update, messages.help_message(), help_keyboard(), query=query)


async def _show_bookmarks(update: Update, context: Context, query: Any = None) -> None:
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    bookmarks = await _repository(context).list_bookmarks(user.user_id)
    symbols = [bookmark.symbol for bookmark in bookmarks]
    await _display(
        update,
        messages.bookmark_list_message(symbols),
        bookmark_keyboard(symbols),
        query=query,
    )


async def _begin_alert(update: Update, context: Context, query: Any = None) -> None:
    await _ensure_user(update, context)
    await _display(
        update,
        messages.coin_picker_message("alert"),
        coin_picker_keyboard("alert"),
        query=query,
    )


async def start_command(update: Update, context: Context) -> None:
    user = await _ensure_user(update, context)
    if user is None or update.effective_message is None:
        return
    await update.effective_message.reply_text(
        text=messages.welcome_message(),
        parse_mode=ParseMode.HTML,
        reply_markup=primary_inline_keyboard(),
        disable_web_page_preview=True,
    )
    await update.effective_message.reply_text(
        text=messages.reply_keyboard_hint(),
        parse_mode=ParseMode.HTML,
        reply_markup=main_reply_keyboard(),
        disable_web_page_preview=True,
    )


async def signals_command(update: Update, context: Context) -> None:
    await _show_signals(update, context)


async def market_command(update: Update, context: Context) -> None:
    await _show_market(update, context)


async def coin_command(update: Update, context: Context) -> None:
    if not context.args:
        await _ensure_user(update, context)
        await _display(
            update,
            messages.coin_picker_message("coin"),
            coin_picker_keyboard("coin"),
        )
        return
    if len(context.args) != 1:
        await _show_error(update, context, kind="invalid")
        return
    await _show_coin(update, context, context.args[0])


def _parse_price(raw: str) -> float:
    try:
        parsed = Decimal(raw.replace(",", "").strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Price format is invalid") from exc
    if not parsed.is_finite() or parsed <= 0:
        raise ValueError("Price must be a positive finite number")
    price = float(parsed)
    if not math.isfinite(price) or price <= 0:
        raise ValueError("Price is outside the supported numeric range")
    return price


async def alert_command(update: Update, context: Context) -> None:
    if not context.args:
        await _begin_alert(update, context)
        return
    if len(context.args) != 2:
        await _show_error(update, context, usage=True)
        return
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, kind="private")
        return
    try:
        symbol = normalize_symbol(context.args[0])
        target_price = _parse_price(context.args[1])
        coin = await _market(context).get_coin(symbol)
        current_price = float(coin.get("current_price", 0))
        if not math.isfinite(current_price) or current_price <= 0:
            raise MarketDataError("Market price is unavailable")
    except ValueError:
        await _show_error(update, context, kind="invalid")
        return
    except CoinNotFoundError:
        await _show_error(update, context, kind="not_found")
        return
    except MarketDataError:
        await _show_error(update, context, kind="network")
        return

    direction = "above" if target_price >= current_price else "below"
    await _repository(context).create_alert(
        user_id=user.user_id,
        symbol=symbol,
        target_price=target_price,
        direction=direction,
    )
    await _display(
        update,
        messages.alert_confirmation(
            symbol,
            target_price,
            persian_digits=user.digit_style == "persian",
        ),
        alert_confirmation_keyboard(),
    )


async def myalerts_command(update: Update, context: Context) -> None:
    await _show_alerts(update, context)


async def settings_command(update: Update, context: Context) -> None:
    await _show_settings(update, context)


async def help_command(update: Update, context: Context) -> None:
    await _show_help(update, context)


async def bookmarks_command(update: Update, context: Context) -> None:
    await _show_bookmarks(update, context)


async def menu_handler(update: Update, context: Context) -> None:
    message = update.effective_message
    if message is None or message.text is None:
        return
    routes = {
        messages.BTN_SIGNALS: signals_command,
        messages.BTN_MARKET: market_command,
        messages.BTN_ALERTS: myalerts_command,
        messages.BTN_SETTINGS: settings_command,
        messages.BTN_HELP: help_command,
    }
    handler = routes.get(message.text)
    if handler is not None:
        await handler(update, context)


async def navigation_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    destination = (query.data or "").partition(":")[2]
    if destination == "signals":
        await _show_signals(update, context, query=query)
    elif destination == "market":
        await _show_market(update, context, query=query)
    elif destination == "alerts":
        await _show_alerts(update, context, query=query)
    elif destination == "settings":
        await _show_settings(update, context, query=query)
    elif destination == "help":
        await _show_help(update, context, query=query)
    elif destination == "bookmarks":
        await _show_bookmarks(update, context, query=query)


async def signals_page_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    try:
        page = int((query.data or "").split(":", maxsplit=1)[1])
    except (IndexError, ValueError):
        page = 0
    await _show_signals(update, context, page=page, query=query)


async def market_refresh_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    await _show_market(update, context, query=query)


async def coin_picker_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    symbol = (query.data or "").partition(":")[2]
    await _show_coin(update, context, symbol, query=query)


async def coin_prompt_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    await _display(
        update,
        messages.coin_picker_message("coin"),
        coin_picker_keyboard("coin"),
        query=query,
    )


async def bookmark_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    user = await _ensure_user(update, context)
    if query is None or user is None:
        return
    try:
        symbol = normalize_symbol((query.data or "").partition(":")[2])
    except ValueError:
        await query.answer()
        return
    saved = await _repository(context).toggle_bookmark(user.user_id, symbol)
    await query.answer(messages.bookmark_status(saved))
    await query.edit_message_reply_markup(
        reply_markup=coin_detail_keyboard(symbol, saved)
    )


async def alert_start_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    await _begin_alert(update, context, query=query)


async def alert_picker_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    symbol = (query.data or "").partition(":")[2]
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    try:
        normalized = normalize_symbol(symbol)
        coin = await _market(context).get_coin(normalized)
        price = float(coin.get("current_price", 0))
        if not math.isfinite(price) or price <= 0:
            raise MarketDataError("Market price is unavailable")
    except ValueError:
        await _show_error(update, context, query=query, kind="invalid")
        return
    except CoinNotFoundError:
        await _show_error(update, context, query=query, kind="not_found")
        return
    except MarketDataError:
        await _show_error(update, context, query=query, kind="network")
        return
    await _display(
        update,
        messages.quick_alert_prompt(
            normalized,
            price,
            persian_digits=user.digit_style == "persian",
        ),
        quick_alert_keyboard(normalized),
        query=query,
    )


async def quick_alert_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    parts = (query.data or "").split(":")
    if len(parts) != 4:
        await _show_error(update, context, query=query, kind="invalid")
        return
    _, raw_symbol, direction, raw_percent = parts
    user = await _ensure_user(update, context)
    if user is None:
        await _show_error(update, context, query=query, kind="private")
        return
    try:
        symbol = normalize_symbol(raw_symbol)
        percentage = float(raw_percent)
        if direction not in {"above", "below"} or percentage not in {2.0, 5.0}:
            raise ValueError("Quick-alert choice is invalid")
        coin = await _market(context).get_coin(symbol)
        current_price = float(coin.get("current_price", 0))
        if not math.isfinite(current_price) or current_price <= 0:
            raise MarketDataError("Market price is unavailable")
    except ValueError:
        await _show_error(update, context, query=query, kind="invalid")
        return
    except CoinNotFoundError:
        await _show_error(update, context, query=query, kind="not_found")
        return
    except MarketDataError:
        await _show_error(update, context, query=query, kind="network")
        return

    multiplier = 1 + percentage / 100 if direction == "above" else 1 - percentage / 100
    target_price = current_price * multiplier
    await _repository(context).create_alert(
        user_id=user.user_id,
        symbol=symbol,
        target_price=target_price,
        direction=direction,
    )
    await _display(
        update,
        messages.alert_confirmation(
            symbol,
            target_price,
            persian_digits=user.digit_style == "persian",
        ),
        alert_confirmation_keyboard(),
        query=query,
    )


async def alert_delete_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    user = await _ensure_user(update, context)
    if query is None or user is None:
        return
    await query.answer()
    try:
        alert_id = int((query.data or "").split(":", maxsplit=1)[1])
    except (IndexError, ValueError):
        await _show_error(update, context, query=query, kind="invalid")
        return
    await _repository(context).deactivate_alert(user.user_id, alert_id)
    await _show_alerts(update, context, query=query)


async def settings_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    user = await _ensure_user(update, context)
    if query is None or user is None:
        return
    action = (query.data or "").partition(":")[2]
    repository = _repository(context)
    if action == "digits":
        new_style = "persian" if user.digit_style == "latin" else "latin"
        updated = await repository.set_digit_style(user.user_id, new_style)
    elif action == "notifications":
        updated = await repository.set_notifications(
            user.user_id, not user.notifications_enabled
        )
    else:
        await query.answer()
        return
    await query.answer()
    if updated is not None:
        await query.edit_message_text(
            text=messages.settings_message(
                updated.digit_style, updated.notifications_enabled
            ),
            parse_mode=ParseMode.HTML,
            reply_markup=settings_keyboard(),
            disable_web_page_preview=True,
        )


async def cancel_callback(update: Update, context: Context) -> None:
    query = update.callback_query
    if query is None:
        return
    await query.answer()
    await query.edit_message_text(
        text=messages.cancelled_message(),
        parse_mode=ParseMode.HTML,
        reply_markup=primary_inline_keyboard(),
        disable_web_page_preview=True,
    )


async def error_handler(update: object, context: Context) -> None:
    logger.bind(component="handlers").opt(exception=context.error).error(
        "Unhandled Telegram update error"
    )
    if not isinstance(update, Update):
        return
    query = update.callback_query
    try:
        if query is not None:
            await query.edit_message_text(
                text=messages.error_message(),
                parse_mode=ParseMode.HTML,
                reply_markup=primary_inline_keyboard(),
                disable_web_page_preview=True,
            )
            return
        message = update.effective_message
        if message is not None:
            await message.reply_text(
                text=messages.error_message(),
                parse_mode=ParseMode.HTML,
                reply_markup=primary_inline_keyboard(),
                disable_web_page_preview=True,
            )
    except TelegramError as exc:
        logger.bind(component="handlers").warning(
            "Unable to send a fallback error message: {}", exc
        )


def register_handlers(application: Application) -> None:
    """Attach all public command and callback handlers to a PTB application."""
    application.add_handler(CommandHandler("start", start_command))
    application.add_handler(CommandHandler("signals", signals_command))
    application.add_handler(CommandHandler("market", market_command))
    application.add_handler(CommandHandler("coin", coin_command))
    application.add_handler(CommandHandler("alert", alert_command))
    application.add_handler(CommandHandler("myalerts", myalerts_command))
    application.add_handler(CommandHandler("settings", settings_command))
    application.add_handler(CommandHandler("bookmarks", bookmarks_command))
    application.add_handler(CommandHandler("help", help_command))

    application.add_handler(CallbackQueryHandler(navigation_callback, pattern=r"^nav:"))
    application.add_handler(
        CallbackQueryHandler(signals_page_callback, pattern=r"^signals:[0-9]+$")
    )
    application.add_handler(
        CallbackQueryHandler(market_refresh_callback, pattern=r"^market:refresh$")
    )
    application.add_handler(
        CallbackQueryHandler(coin_picker_callback, pattern=r"^coinpick:[A-Z0-9]+$")
    )
    application.add_handler(
        CallbackQueryHandler(coin_prompt_callback, pattern=r"^coin:pick$")
    )
    application.add_handler(
        CallbackQueryHandler(bookmark_callback, pattern=r"^bookmark:[A-Z0-9]+$")
    )
    application.add_handler(
        CallbackQueryHandler(alert_start_callback, pattern=r"^alert:start$")
    )
    application.add_handler(
        CallbackQueryHandler(alert_picker_callback, pattern=r"^alertpick:[A-Z0-9]+$")
    )
    application.add_handler(
        CallbackQueryHandler(
            quick_alert_callback, pattern=r"^alertquick:[A-Z0-9]+:(above|below):(2|5)$"
        )
    )
    application.add_handler(
        CallbackQueryHandler(alert_delete_callback, pattern=r"^alertdel:[0-9]+$")
    )
    application.add_handler(
        CallbackQueryHandler(
            settings_callback, pattern=r"^settings:(digits|notifications)$"
        )
    )
    application.add_handler(
        CallbackQueryHandler(cancel_callback, pattern=r"^flow:cancel$")
    )
    application.add_handler(
        MessageHandler(filters.TEXT & ~filters.COMMAND, menu_handler)
    )
    application.add_error_handler(error_handler)
