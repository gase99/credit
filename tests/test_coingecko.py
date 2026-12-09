import httpx
import pytest

from src.services.coingecko import CoinGeckoClient


@pytest.mark.asyncio
async def test_alert_price_batch_uses_one_fresh_markets_request() -> None:
    requests: list[httpx.Request] = []

    def respond(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            json=[
                {
                    "id": "bitcoin",
                    "symbol": "btc",
                    "current_price": 65000.0,
                    "price_change_percentage_24h": 1.5,
                },
                {
                    "id": "ethereum",
                    "symbol": "eth",
                    "current_price": 3200.0,
                    "price_change_percentage_24h": -0.8,
                },
            ],
        )

    client = CoinGeckoClient("https://api.example.test")
    await client.close()
    client._client = httpx.AsyncClient(transport=httpx.MockTransport(respond))
    try:
        prices = await client.get_market_prices(
            ["BTC", "ETH"],
            force_refresh=True,
            allow_stale=False,
        )
    finally:
        await client.close()

    assert len(requests) == 1
    assert set(requests[0].url.params["ids"].split(",")) == {"bitcoin", "ethereum"}
    assert prices["BTC"]["current_price"] == 65000.0
    assert prices["ETH"]["current_price"] == 3200.0
