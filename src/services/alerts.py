"""Periodic persisted price-alert checks."""

from __future__ import annotations

import math

from loguru import logger
from telegram import Bot
from telegram.constants import ParseMode

from src.bot import messages
from src.bot.keyboards import alert_notification_keyboard
from src.db.repo import Repository
from src.services.coingecko import CoinGeckoClient, MarketDataError


async def check_alerts(
    repository: Repository,
    market: CoinGeckoClient,
    bot: Bot,
) -> int:
    """Check active targets and send each qualifying alert at most once per claim.

    Returns the number of notifications successfully delivered during this run.
    Failed Telegram deliveries are reactivated so the next scheduler run retries.
    """
    alerts = await repository.active_alerts()
    if not alerts:
        return 0
    symbols = list(dict.fromkeys(alert.symbol for alert in alerts))
    try:
        market_rows = await market.get_market_prices(
            symbols,
            force_refresh=True,
            allow_stale=False,
        )
    except MarketDataError as exc:
        logger.bind(component="alerts").warning("Unable to fetch alert prices: {}", exc)
        return 0

    delivered = 0
    for alert in alerts:
        coin = market_rows.get(alert.symbol)
        if coin is None:
            continue
        try:
            current_price = float(coin.get("current_price", 0))
        except (TypeError, ValueError):
            continue
        if not math.isfinite(current_price) or current_price <= 0:
            continue

        reached = (
            current_price >= alert.target_price
            if alert.direction == "above"
            else current_price <= alert.target_price
        )
        if not reached:
            continue

        user = await repository.get_user(alert.user_id)
        if user is None or not user.notifications_enabled:
            await repository.mark_alert_triggered(alert.id)
            continue

        if not await repository.mark_alert_triggered(alert.id):
            continue

        text = messages.alert_triggered_message(
            symbol=alert.symbol,
            current_price=current_price,
            target_price=alert.target_price,
            direction=alert.direction,
            persian_digits=user.digit_style == "persian",
        )
        try:
            await bot.send_message(
                chat_id=alert.user_id,
                text=text,
                parse_mode=ParseMode.HTML,
                reply_markup=alert_notification_keyboard(),
                disable_web_page_preview=True,
            )
        except Exception as exc:  # Telegram transport failures should retry next tick.
            await repository.reactivate_alert(alert.id)
            logger.bind(component="alerts").warning(
                "Telegram delivery failed for alert {}: {}", alert.id, exc
            )
            continue
        delivered += 1
        logger.bind(component="alerts").info(
            "Delivered alert {} to user {}", alert.id, alert.user_id
        )

    return delivered
