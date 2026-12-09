"""Asynchronous CoinGecko public API client with a small in-memory cache."""

from __future__ import annotations

import asyncio
import re
import time
from collections.abc import Callable
from typing import Any

import httpx
from loguru import logger

KNOWN_COIN_IDS = {
    "BTC": "bitcoin",
    "ETH": "ethereum",
    "USDT": "tether",
    "BNB": "binancecoin",
    "SOL": "solana",
    "XRP": "ripple",
    "USDC": "usd-coin",
    "DOGE": "dogecoin",
    "TON": "the-open-network",
    "ADA": "cardano",
    "TRX": "tron",
    "AVAX": "avalanche-2",
    "LINK": "chainlink",
    "DOT": "polkadot",
    "BCH": "bitcoin-cash",
    "LTC": "litecoin",
    "SHIB": "shiba-inu",
    "NEAR": "near",
    "UNI": "uniswap",
    "APT": "aptos",
    "SUI": "sui",
}


class MarketDataError(RuntimeError):
    """Raised when public market data cannot be fetched or parsed."""


class CoinNotFoundError(MarketDataError):
    """Raised when CoinGecko has no market listing for a requested ticker."""


def normalize_symbol(symbol: str) -> str:
    normalized = symbol.strip().upper()
    if "/" in normalized:
        base, quote = normalized.split("/", maxsplit=1)
        if quote not in {"USDT", "USD"}:
            raise ValueError("Only USD-quoted symbols are supported")
        normalized = base
    if not re.fullmatch(r"[A-Z0-9]{2,15}", normalized):
        raise ValueError("Symbol format is invalid")
    return normalized


class CoinGeckoClient:
    """HTTP client for CoinGecko markets, with bounded stale-cache fallback."""

    def __init__(
        self,
        base_url: str,
        cache_ttl_seconds: int = 45,
        stale_ttl_seconds: int = 90,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._cache_ttl = max(1, int(cache_ttl_seconds))
        self._stale_ttl = max(self._cache_ttl, int(stale_ttl_seconds))
        self._cache: dict[str, tuple[float, Any]] = {}
        self._symbol_ids = dict(KNOWN_COIN_IDS)
        self._cache_lock = asyncio.Lock()
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(12.0, connect=5.0),
            headers={"Accept": "application/json", "User-Agent": "NabzCoin/1.0"},
        )
        self._closed = False

    async def close(self) -> None:
        if not self._closed:
            self._closed = True
            await self._client.aclose()

    async def _get_json(self, path: str, params: dict[str, Any]) -> Any:
        url = f"{self._base_url}/{path.lstrip('/')}"
        try:
            response = await self._client.get(url, params=params)
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.bind(component="coingecko").warning(
                "CoinGecko request failed for {}: {}", path, exc
            )
            raise MarketDataError("CoinGecko request failed") from exc

    async def _cached(
        self,
        key: str,
        loader: Callable[[], Any],
        *,
        allow_stale: bool = True,
        force_refresh: bool = False,
    ) -> Any:
        now = time.monotonic()
        cached = self._cache.get(key)
        if not force_refresh and cached and now - cached[0] < self._cache_ttl:
            return cached[1]

        async with self._cache_lock:
            now = time.monotonic()
            cached = self._cache.get(key)
            if not force_refresh and cached and now - cached[0] < self._cache_ttl:
                return cached[1]
            try:
                result = await loader()
            except MarketDataError:
                cached = self._cache.get(key)
                if allow_stale and cached and now - cached[0] < self._stale_ttl:
                    logger.bind(component="coingecko").warning(
                        "Serving stale market data for cache key {}", key
                    )
                    return cached[1]
                raise
            self._cache[key] = (time.monotonic(), result)
            return result

    async def get_top_coins(self, limit: int = 10) -> list[dict[str, Any]]:
        requested = max(1, min(int(limit), 100))
        cache_key = "markets:100"

        async def load() -> list[dict[str, Any]]:
            data = await self._get_json(
                "/coins/markets",
                {
                    "vs_currency": "usd",
                    "order": "market_cap_desc",
                    "per_page": 100,
                    "page": 1,
                    "sparkline": "false",
                    "price_change_percentage": "24h",
                },
            )
            if not isinstance(data, list):
                raise MarketDataError("Unexpected CoinGecko market response")
            return [coin for coin in data if isinstance(coin, dict)]

        coins = await self._cached(cache_key, load)
        for coin in coins:
            symbol = str(coin.get("symbol", "")).upper()
            coin_id = coin.get("id")
            if symbol and coin_id:
                self._symbol_ids.setdefault(symbol, str(coin_id))
        return [dict(coin) for coin in coins[:requested]]

    async def get_coin(
        self,
        symbol: str,
        *,
        allow_stale: bool = True,
        force_refresh: bool = False,
    ) -> dict[str, Any]:
        ticker = normalize_symbol(symbol)
        top_cache = self._cache.get("markets:100")
        if (
            not force_refresh
            and top_cache
            and time.monotonic() - top_cache[0] < self._cache_ttl
        ):
            for coin in top_cache[1]:
                if str(coin.get("symbol", "")).upper() == ticker:
                    return dict(coin)

        cache_key = f"coin:{ticker}"

        async def load() -> dict[str, Any]:
            coin_id = self._symbol_ids.get(ticker)
            if coin_id is None:
                search = await self._get_json("/search", {"query": ticker})
                choices = search.get("coins", []) if isinstance(search, dict) else []
                match = next(
                    (
                        item
                        for item in choices
                        if isinstance(item, dict)
                        and str(item.get("symbol", "")).upper() == ticker
                        and item.get("id")
                    ),
                    None,
                )
                if match is None:
                    raise CoinNotFoundError("CoinGecko has no matching symbol")
                coin_id = str(match["id"])
                self._symbol_ids[ticker] = coin_id

            result = await self._get_json(
                "/coins/markets",
                {
                    "vs_currency": "usd",
                    "ids": coin_id,
                    "order": "market_cap_desc",
                    "per_page": 1,
                    "page": 1,
                    "sparkline": "false",
                    "price_change_percentage": "24h",
                },
            )
            if not isinstance(result, list) or not result:
                raise CoinNotFoundError("CoinGecko returned no market data for symbol")
            coin = result[0]
            if not isinstance(coin, dict):
                raise MarketDataError("Unexpected CoinGecko coin response")
            return coin

        coin = await self._cached(
            cache_key,
            load,
            allow_stale=allow_stale,
            force_refresh=force_refresh,
        )
        if not isinstance(coin, dict):
            raise MarketDataError("Unexpected CoinGecko coin response")
        if coin.get("id"):
            self._symbol_ids[ticker] = str(coin["id"])
        return dict(coin)

    async def get_market_prices(
        self,
        symbols: list[str],
        *,
        force_refresh: bool = False,
        allow_stale: bool = True,
    ) -> dict[str, dict[str, Any]]:
        """Fetch current market rows for multiple symbols in one batched request."""
        normalized_symbols = list(
            dict.fromkeys(normalize_symbol(item) for item in symbols)
        )
        id_to_symbols: dict[str, list[str]] = {}
        unresolved: list[str] = []
        for ticker in normalized_symbols:
            coin_id = self._symbol_ids.get(ticker)
            if coin_id is None:
                unresolved.append(ticker)
            else:
                id_to_symbols.setdefault(coin_id, []).append(ticker)

        snapshots: dict[str, dict[str, Any]] = {}
        coin_ids = list(id_to_symbols)
        for start in range(0, len(coin_ids), 40):
            group = coin_ids[start : start + 40]
            cache_key = f"markets:ids:{','.join(sorted(group))}"

            async def load(ids: list[str] = group) -> list[dict[str, Any]]:
                result = await self._get_json(
                    "/coins/markets",
                    {
                        "vs_currency": "usd",
                        "ids": ",".join(ids),
                        "order": "market_cap_desc",
                        "per_page": len(ids),
                        "page": 1,
                        "sparkline": "false",
                        "price_change_percentage": "24h",
                    },
                )
                if not isinstance(result, list):
                    raise MarketDataError("Unexpected CoinGecko batch response")
                return [coin for coin in result if isinstance(coin, dict)]

            rows = await self._cached(
                cache_key,
                load,
                allow_stale=allow_stale,
                force_refresh=force_refresh,
            )
            by_id = {str(coin.get("id")): coin for coin in rows if coin.get("id")}
            for coin_id in group:
                snapshot = by_id.get(coin_id)
                if snapshot is None:
                    continue
                for ticker in id_to_symbols[coin_id]:
                    snapshots[ticker] = dict(snapshot)

        for ticker in unresolved:
            try:
                snapshots[ticker] = await self.get_coin(
                    ticker,
                    allow_stale=allow_stale,
                    force_refresh=force_refresh,
                )
            except MarketDataError as exc:
                logger.bind(component="coingecko").warning(
                    "Unable to resolve alert-market symbol {}: {}", ticker, exc
                )
        return snapshots
