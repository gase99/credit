"""Deterministic RSI-style signal stub used for the MVP signal cards."""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any


@dataclass(frozen=True, slots=True)
class Signal:
    symbol: str
    direction: str
    price: float
    entry: float
    target_1: float
    target_2: float
    stop_loss: float
    rsi: float
    macd: str
    confidence: int
    change_24h: float
    created_at: datetime


def estimate_rsi(change_24h: float | int | None) -> float:
    """Estimate an RSI-like value from the daily move for the MVP stub.

    This is intentionally not presented as a technical-indicator calculation:
    the public markets endpoint does not provide candle history. A real RSI
    requires a sequence of price changes, not just one 24-hour percentage.
    """
    try:
        change = float(change_24h or 0.0)
    except (TypeError, ValueError):
        change = 0.0
    if not math.isfinite(change):
        change = 0.0
    return round(max(5.0, min(95.0, 50.0 + change * 3.0)), 1)


def _finite_float(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    return number if math.isfinite(number) else default


def generate_signal(market: Mapping[str, Any]) -> Signal:
    """Build a clear, non-personalized demo signal from a market snapshot."""
    price = _finite_float(market.get("current_price"))
    if price <= 0:
        raise ValueError("Market snapshot must include a positive current_price")

    symbol = str(market.get("symbol", "")).strip().upper()
    if not symbol:
        raise ValueError("Market snapshot must include a symbol")
    if "/" in symbol:
        symbol = symbol.split("/", maxsplit=1)[0]

    change = _finite_float(market.get("price_change_percentage_24h"))
    rsi = estimate_rsi(change)
    if rsi <= 30.0:
        direction = "buy"
    elif rsi >= 70.0:
        direction = "sell"
    else:
        direction = "buy" if change >= 0 else "sell"

    confidence = int(
        round(min(97.0, max(55.0, 62.0 + abs(change) * 2.5 + abs(rsi - 50.0) * 0.25)))
    )
    if direction == "buy":
        target_1 = price * 1.02
        target_2 = price * 1.04
        stop_loss = price * 0.985
    else:
        target_1 = price * 0.98
        target_2 = price * 0.96
        stop_loss = price * 1.015

    return Signal(
        symbol=f"{symbol}/USDT",
        direction=direction,
        price=price,
        entry=price,
        target_1=target_1,
        target_2=target_2,
        stop_loss=stop_loss,
        rsi=rsi,
        macd="—",
        confidence=confidence,
        change_24h=change,
        created_at=datetime.now(UTC),
    )


def generate_signals(markets: Iterable[Mapping[str, Any]]) -> list[Signal]:
    """Generate valid cards and rank the strongest estimates first."""
    signals: list[Signal] = []
    for market in markets:
        try:
            signals.append(generate_signal(market))
        except (TypeError, ValueError):
            continue
    return sorted(signals, key=lambda signal: signal.confidence, reverse=True)
