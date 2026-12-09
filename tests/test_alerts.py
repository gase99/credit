import pytest

from src.db.repo import Repository
from src.services.alerts import check_alerts


class FakeMarket:
    async def get_market_prices(
        self,
        symbols: list[str],
        *,
        force_refresh: bool,
        allow_stale: bool,
    ) -> dict[str, dict[str, float]]:
        assert force_refresh is True
        assert allow_stale is False
        available = {
            "BTC": {"current_price": 101.0},
            "ETH": {"current_price": 18.0},
        }
        return {symbol: available[symbol] for symbol in symbols if symbol in available}


class FakeBot:
    def __init__(self) -> None:
        self.messages: list[dict[str, object]] = []

    async def send_message(self, **kwargs: object) -> None:
        self.messages.append(kwargs)


@pytest.mark.asyncio
async def test_reached_alerts_are_formatted_and_only_sent_once() -> None:
    repository = await Repository.connect(":memory:")
    await repository.ensure_user(1, "Buyer")
    await repository.ensure_user(2, "Seller")
    await repository.create_alert(1, "BTC", 100.0, "above")
    await repository.create_alert(2, "ETH", 20.0, "below")
    bot = FakeBot()

    delivered = await check_alerts(repository, FakeMarket(), bot)
    second_run = await check_alerts(repository, FakeMarket(), bot)

    assert delivered == 2
    assert second_run == 0
    assert len(bot.messages) == 2
    texts = [str(message["text"]) for message in bot.messages]
    assert any("🟢 <b>خرید / لانگ</b>" in text for text in texts)
    assert any("🔴 <b>فروش / شورت</b>" in text for text in texts)
    assert all(text.endswith("<code>──────────</code>") for text in texts)
    await repository.close()
