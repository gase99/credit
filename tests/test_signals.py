import pytest

from src.bot.messages import SEPARATOR, signal_card, signal_page
from src.services.signals import estimate_rsi, generate_signal, generate_signals


def test_rsi_estimate_is_clamped_and_tracks_market_change() -> None:
    assert estimate_rsi(10) == 80.0
    assert estimate_rsi(-10) == 20.0
    assert estimate_rsi(1000) == 95.0
    assert estimate_rsi(-1000) == 5.0


def test_signal_side_targets_and_confidence_follow_rsi_stub() -> None:
    oversold = generate_signal(
        {
            "symbol": "btc",
            "current_price": 50000,
            "price_change_percentage_24h": -10,
        }
    )
    overbought = generate_signal(
        {
            "symbol": "eth",
            "current_price": 2500,
            "price_change_percentage_24h": 10,
        }
    )

    assert oversold.direction == "buy"
    assert oversold.target_1 > oversold.entry > oversold.stop_loss
    assert oversold.confidence >= 85
    assert overbought.direction == "sell"
    assert overbought.target_1 < overbought.entry < overbought.stop_loss
    assert overbought.rsi == 80.0


def test_signal_generator_skips_invalid_market_rows_and_sorts_confidence() -> None:
    signals = generate_signals(
        [
            {"symbol": "BTC", "current_price": 100, "price_change_percentage_24h": 1},
            {"symbol": "ETH", "current_price": 200, "price_change_percentage_24h": 12},
            {"symbol": "BAD", "current_price": 0, "price_change_percentage_24h": 0},
        ]
    )

    assert [signal.symbol for signal in signals] == ["ETH/USDT", "BTC/USDT"]
    with pytest.raises(ValueError):
        generate_signal({"symbol": "BTC", "current_price": 0})


def test_signal_templates_keep_numbers_monospace_and_limit_emoji_count() -> None:
    markets = [
        {"symbol": "BTC", "current_price": 50000, "price_change_percentage_24h": -10},
        {"symbol": "ETH", "current_price": 2500, "price_change_percentage_24h": 10},
        {"symbol": "SOL", "current_price": 150, "price_change_percentage_24h": 2},
    ]
    signals = [generate_signal(market) for market in markets]
    listing = signal_page(signals, page=0, total_pages=1)
    detailed = signal_card(signals[0])

    assert listing.endswith(SEPARATOR)
    assert listing.count("🟢") + listing.count("🔴") == 3
    assert "<code>$50,000.00</code>" in listing
    assert detailed.endswith(SEPARATOR)
    assert "⭐ سیگنال ویژه" in detailed
    assert detailed.count("🟢") + detailed.count("🔴") + detailed.count("⭐") <= 3
