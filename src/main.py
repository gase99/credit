"""NabzCoin Telegram bot entrypoint with polling and webhook lifecycles."""

from __future__ import annotations

import asyncio
import hmac
import json
import signal
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

from aiohttp import web
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from loguru import logger
from telegram import BotCommand, Update
from telegram.constants import ParseMode
from telegram.ext import Application, Defaults
from telegram.request import HTTPXRequest

from src.bot import messages
from src.bot.handlers import register_handlers
from src.config import Settings, get_settings
from src.db.repo import Repository
from src.services.alerts import check_alerts
from src.services.coingecko import CoinGeckoClient
from src.utils.logger import configure_logging


def build_application(
    settings: Settings,
    repository: Repository,
    market: CoinGeckoClient,
) -> Application:
    request = HTTPXRequest(
        connect_timeout=10.0,
        read_timeout=30.0,
        write_timeout=30.0,
        pool_timeout=10.0,
    )
    application = (
        Application.builder()
        .token(settings.bot_token)
        .request(request)
        .defaults(
            Defaults(
                parse_mode=ParseMode.HTML,
                disable_web_page_preview=True,
            )
        )
        .build()
    )
    application.bot_data["repository"] = repository
    application.bot_data["market"] = market
    register_handlers(application)
    return application


def _webhook_application(
    application: Application, secret: str, path: str
) -> web.Application:
    web_app = web.Application(client_max_size=1024 * 1024)

    async def health(_: web.Request) -> web.Response:
        return web.Response(text="ok", content_type="text/plain")

    async def receive_update(request: web.Request) -> web.Response:
        supplied_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if not hmac.compare_digest(supplied_secret, secret):
            return web.Response(status=403, text="forbidden")
        try:
            payload = await request.json()
            if not isinstance(payload, dict):
                raise ValueError("Telegram update must be a JSON object")
            update = Update.de_json(payload, application.bot)
        except (json.JSONDecodeError, ValueError, web.HTTPException) as exc:
            logger.bind(component="webhook").warning(
                "Rejected invalid update payload: {}", exc
            )
            return web.Response(status=400, text="invalid update")
        await application.process_update(update)
        return web.Response(text="ok", content_type="text/plain")

    web_app.router.add_get("/healthz", health)
    web_app.router.add_post(path, receive_update)
    return web_app


async def _wait_for_shutdown() -> None:
    event = asyncio.Event()
    loop = asyncio.get_running_loop()
    registered: list[signal.Signals] = []
    for handled_signal in (signal.SIGTERM, signal.SIGINT):
        try:
            loop.add_signal_handler(handled_signal, event.set)
            registered.append(handled_signal)
        except (NotImplementedError, RuntimeError):
            continue
    try:
        await event.wait()
    finally:
        for handled_signal in registered:
            loop.remove_signal_handler(handled_signal)


async def run() -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    app_logger = logger.bind(component="main")

    repository = await Repository.connect(settings.db_path)
    market = CoinGeckoClient(settings.coingecko_base)
    application = build_application(settings, repository, market)
    scheduler = AsyncIOScheduler(timezone=UTC)
    scheduler.add_job(
        check_alerts,
        trigger="interval",
        seconds=60,
        args=[repository, market, application.bot],
        id="price-alert-check",
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(UTC) + timedelta(seconds=1),
    )

    initialized = False
    started = False
    polling_started = False
    runner: web.AppRunner | None = None
    try:
        await application.initialize()
        initialized = True
        await application.bot.set_my_commands(
            [
                BotCommand(command, description)
                for command, description in messages.COMMAND_DESCRIPTIONS
            ]
        )
        await application.start()
        started = True
        scheduler.start()

        if settings.webhook_url:
            parsed_url = urlsplit(settings.webhook_url)
            webhook_path = parsed_url.path or "/webhook"
            webhook_app = _webhook_application(
                application,
                settings.webhook_secret,
                webhook_path,
            )
            runner = web.AppRunner(webhook_app, access_log=None)
            await runner.setup()
            site = web.TCPSite(runner, host="0.0.0.0", port=settings.port)
            await site.start()
            await application.bot.set_webhook(
                url=settings.webhook_url,
                secret_token=settings.webhook_secret,
                allowed_updates=Update.ALL_TYPES,
            )
            app_logger.info(
                "Webhook server listening on 0.0.0.0:{} at {}",
                settings.port,
                webhook_path,
            )
        else:
            updater = application.updater
            if updater is None:
                raise RuntimeError("Telegram updater is unavailable")
            await updater.start_polling(
                allowed_updates=Update.ALL_TYPES,
                drop_pending_updates=False,
            )
            polling_started = True
            app_logger.info("Bot started in long-polling mode")

        await _wait_for_shutdown()
    finally:
        if scheduler.running:
            scheduler.shutdown(wait=False)
        if runner is not None:
            await runner.cleanup()
        updater = application.updater
        if polling_started and updater is not None and updater.running:
            await updater.stop()
        if started:
            await application.stop()
        if initialized:
            await application.shutdown()
        await market.close()
        await repository.close()
        app_logger.info("Bot shutdown completed")


def main() -> None:
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        logger.info("Shutdown requested")


if __name__ == "__main__":
    main()
