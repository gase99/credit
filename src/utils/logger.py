"""Loguru configuration for concise structured service logs."""

from __future__ import annotations

import sys

from loguru import logger


def configure_logging(level: str = "INFO") -> None:
    logger.remove()
    logger.configure(extra={"component": "app"})
    logger.add(
        sys.stderr,
        level=level.upper(),
        format=(
            "{time:YYYY-MM-DD HH:mm:ss.SSS!UTC} | {level: <8} | "
            "{extra[component]} | {message}"
        ),
        backtrace=False,
        diagnose=False,
        enqueue=True,
        colorize=False,
    )
