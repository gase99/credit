import { cache, fetch } from 'sdk';
import {
  DEFAULT_WATCHLIST,
  intervalCacheTtl,
  normalizeInterval,
  normalizeKlines,
  normalizeMarketType,
  normalizePair,
  validateWatchlist,
} from './market-data.js';

const SPOT_BASE = 'https://data-api.binance.vision/api/v3';
const FUTURES_BASE = 'https://fapi.binance.com/fapi/v1';
const MAX_KLINE_LIMIT = 500;
const DEFAULT_KLINE_LIMIT = 250;

export class BinanceMarketError extends Error {
  constructor(message, status = 0, retryAfter = null) {
    super(message);
    this.name = 'BinanceMarketError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function baseUrl(market) {
  return normalizeMarketType(market) === 'spot' ? SPOT_BASE : FUTURES_BASE;
}

async function requestJson(url, label) {
  let response;
  try {
    response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(10_000)
        : undefined,
    });
  } catch (error) {
    const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new BinanceMarketError(timeout
      ? 'مهلت دریافت داده از بایننس به پایان رسید.'
      : 'ارتباط با بازار بایننس برقرار نشد.');
  }

  if (!response.ok) {
    const retryAfter = Number(response.headers?.get?.('retry-after')) || null;
    const message = response.status === 418 || response.status === 429
      ? 'محدودیت درخواست بایننس فعال شده است؛ پس از زمان اعلام‌شده دوباره تلاش کنید.'
      : response.status >= 500
        ? 'سرویس بازار بایننس موقتاً در دسترس نیست.'
        : 'درخواست داده بازار بایننس پذیرفته نشد.';
    throw new BinanceMarketError(message, response.status, retryAfter);
  }

  try {
    return await response.json();
  } catch {
    throw new BinanceMarketError('پاسخ بازار بایننس قابل پردازش نیست.');
  }
}

async function cachedJson(key, ttlSeconds, loader) {
  const cached = await cache.get(key);
  const now = Date.now();
  if (cached && Number.isFinite(cached.fetchedAt) && now - cached.fetchedAt < ttlSeconds * 1000) {
    return { data: cached.data, stale: false, fetchedAt: cached.fetchedAt };
  }

  try {
    const data = await loader();
    const record = { data, fetchedAt: Date.now() };
    await cache.set(key, record, { ttl: Math.max(ttlSeconds * 6, 60) });
    return { ...record, stale: false };
  } catch (error) {
    if (cached && Number.isFinite(cached.fetchedAt) && now - cached.fetchedAt < ttlSeconds * 6_000) {
      return { data: cached.data, stale: true, fetchedAt: cached.fetchedAt, warning: error.message };
    }
    throw error;
  }
}

export async function getExchangeInfo(market = 'spot', forceRefresh = false) {
  const type = normalizeMarketType(market);
  const key = 'binance:exchange-info:' + type;
  if (forceRefresh) await cache.delete(key);
  const result = await cachedJson(key, 3600, () => requestJson(baseUrl(type) + '/exchangeInfo', 'exchange info'));
  const symbols = Array.isArray(result.data?.symbols) ? result.data.symbols : [];
  const active = symbols.filter((item) => {
    if (item.status !== 'TRADING' || item.quoteAsset !== 'USDT') return false;
    return type === 'spot'
      ? item.isSpotTradingAllowed !== false
      : item.contractType === 'PERPETUAL' && item.marginAsset === 'USDT';
  });
  return {
    market: type,
    stale: result.stale,
    fetchedAt: result.fetchedAt,
    symbols: active.map((item) => ({
      symbol: item.symbol,
      baseAsset: item.baseAsset,
      quoteAsset: item.quoteAsset,
      status: item.status,
    })),
  };
}

export async function getWatchlist(market = 'spot', configured = DEFAULT_WATCHLIST) {
  const requested = validateWatchlist(configured);
  const info = await getExchangeInfo(market);
  const available = new Set(info.symbols.map((item) => item.symbol));
  return {
    market: normalizeMarketType(market),
    stale: info.stale,
    symbols: requested.filter((symbol) => available.has(symbol)),
    unavailable: requested.filter((symbol) => !available.has(symbol)),
  };
}

export async function getTicker24h(market = 'spot', symbol = null) {
  const type = normalizeMarketType(market);
  const pair = symbol ? normalizePair(symbol) : null;
  const key = 'binance:ticker24h:' + type + ':' + (pair || 'all');
  const result = await cachedJson(key, 15, () => {
    const url = new URL(baseUrl(type) + '/ticker/24hr');
    if (pair) url.searchParams.set('symbol', pair);
    return requestJson(url.toString(), '24h ticker');
  });
  const rows = Array.isArray(result.data) ? result.data : [result.data];
  return {
    market: type,
    stale: result.stale,
    fetchedAt: result.fetchedAt,
    tickers: rows.filter((row) => row && typeof row.symbol === 'string').map((row) => ({
      symbol: row.symbol,
      lastPrice: Number(row.lastPrice),
      priceChange: Number(row.priceChange),
      priceChangePercent: Number(row.priceChangePercent),
      highPrice: Number(row.highPrice),
      lowPrice: Number(row.lowPrice),
      volume: Number(row.volume),
      quoteVolume: Number(row.quoteVolume),
      count: Number(row.count),
    })).filter((row) => [row.lastPrice, row.priceChangePercent, row.highPrice, row.lowPrice, row.quoteVolume].every(Number.isFinite)),
  };
}

export async function getKlines({
  market = 'spot',
  symbol,
  interval = '1h',
  limit = DEFAULT_KLINE_LIMIT,
  forceRefresh = false,
} = {}) {
  const type = normalizeMarketType(market);
  const pair = normalizePair(symbol);
  const timeframe = normalizeInterval(interval);
  const count = Math.max(35, Math.min(Number(limit) || DEFAULT_KLINE_LIMIT, MAX_KLINE_LIMIT));
  const key = ['binance', 'klines', type, pair, timeframe, count].join(':');
  if (forceRefresh) await cache.delete(key);

  const result = await cachedJson(key, intervalCacheTtl(timeframe), () => {
    const path = type === 'spot' ? '/klines' : '/klines';
    const url = new URL(baseUrl(type) + path);
    url.searchParams.set('symbol', pair);
    url.searchParams.set('interval', timeframe);
    url.searchParams.set('limit', String(count));
    return requestJson(url.toString(), 'klines');
  });

  const candles = normalizeKlines(result.data, Date.now());
  return {
    market: type,
    symbol: pair,
    interval: timeframe,
    candles,
    stale: result.stale,
    fetchedAt: result.fetchedAt,
    warning: result.warning || null,
    enoughData: candles.length >= 35,
  };
}

export async function getMarketOverview(market = 'spot', configured = DEFAULT_WATCHLIST) {
  const watchlist = await getWatchlist(market, configured);
  const tickers = await getTicker24h(market);
  const bySymbol = new Map(tickers.tickers.map((ticker) => [ticker.symbol, ticker]));
  return {
    market: watchlist.market,
    stale: watchlist.stale || tickers.stale,
    symbols: watchlist.symbols.map((symbol) => bySymbol.get(symbol)).filter(Boolean),
    unavailable: watchlist.unavailable,
    fetchedAt: Math.min(watchlist.fetchedAt, tickers.fetchedAt),
  };
}


export async function getFuturesPremium(symbol) {
  const pair = normalizePair(symbol);
  const key = 'binance:futures-premium:' + pair;
  const result = await cachedJson(key, 10, () => {
    const url = new URL(FUTURES_BASE + '/premiumIndex');
    url.searchParams.set('symbol', pair);
    return requestJson(url.toString(), 'futures premium index');
  });
  const row = result.data;
  const markPrice = Number(row?.markPrice);
  const indexPrice = Number(row?.indexPrice);
  const fundingRate = Number(row?.lastFundingRate);
  if (![markPrice, indexPrice, fundingRate].every(Number.isFinite) || markPrice <= 0 || indexPrice <= 0) {
    throw new BinanceMarketError('اطلاعات قیمت مرجع قراردادهای آتی معتبر نیست.');
  }
  return {
    symbol: pair,
    markPrice,
    indexPrice,
    fundingRate,
    nextFundingTime: Number(row.nextFundingTime) || null,
    stale: result.stale,
    fetchedAt: result.fetchedAt,
  };
}


export async function getAllFuturesPremiums() {
  const key = 'binance:futures-premium:all';
  const result = await cachedJson(key, 10, () => requestJson(FUTURES_BASE + '/premiumIndex', 'futures premium index'));
  const rows = Array.isArray(result.data) ? result.data : [];
  const premiums = rows.map((row) => ({
    symbol: String(row?.symbol || ''),
    markPrice: Number(row?.markPrice),
    indexPrice: Number(row?.indexPrice),
    fundingRate: Number(row?.lastFundingRate),
    nextFundingTime: Number(row?.nextFundingTime) || null,
  })).filter((row) => row.symbol && Number.isFinite(row.markPrice) && row.markPrice > 0);
  return { premiums, stale: result.stale, fetchedAt: result.fetchedAt };
}


export async function getHistoricalKlines({
  market = 'spot',
  symbol,
  interval = '1h',
  startTime,
  endTime = Date.now(),
  maxCandles = 20_000,
} = {}) {
  const type = normalizeMarketType(market);
  const pair = normalizePair(symbol);
  const timeframe = normalizeInterval(interval);
  const start = Number(startTime);
  const end = Number(endTime);
  const maximum = Math.max(60, Math.min(Number(maxCandles) || 20_000, 20_000));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    throw new TypeError('بازه زمانی کندل‌ها معتبر نیست.');
  }

  const rows = [];
  let cursor = Math.floor(start);
  let pages = 0;
  while (cursor <= end && rows.length < maximum && pages < 20) {
    const url = new URL(baseUrl(type) + '/klines');
    url.searchParams.set('symbol', pair);
    url.searchParams.set('interval', timeframe);
    url.searchParams.set('startTime', String(cursor));
    url.searchParams.set('endTime', String(Math.floor(end)));
    url.searchParams.set('limit', '1000');
    const page = await requestJson(url.toString(), 'historical ' + timeframe + ' klines');
    if (!Array.isArray(page) || !page.length) break;
    rows.push(...page);
    const lastOpenTime = Number(page[page.length - 1]?.[0]);
    const nextCursor = lastOpenTime + 1;
    if (!Number.isFinite(nextCursor) || nextCursor <= cursor) {
      throw new BinanceMarketError('صفحه‌بندی داده تاریخی پیشرفت نکرد.');
    }
    cursor = nextCursor;
    pages += 1;
    if (page.length < 1000) break;
  }
  if (pages >= 20 && cursor <= end && rows.length >= maximum) {
    throw new BinanceMarketError('بازه تاریخی از سقف داده قابل دریافت بیشتر است.');
  }

  const candles = normalizeKlines(rows, Date.now())
    .filter((candle) => candle.closeTime <= end)
    .slice(-maximum);
  return {
    market: type,
    symbol: pair,
    interval: timeframe,
    candles,
    stale: false,
    pages,
    fetchedAt: Date.now(),
  };
}
