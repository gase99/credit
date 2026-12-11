import { cache, fetch } from 'sdk';

const API_BASE = 'https://api.coingecko.com/api/v3';
const FRESH_MS = 45_000;
const STALE_MS = 90_000;

export class MarketDataError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'MarketDataError';
    this.status = status;
  }
}

export function normalizeSymbol(input) {
  const symbol = String(input ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const base = symbol.replace(/\/(USDT|USD)$/i, '');
  if (!/^[A-Z0-9]{2,15}$/.test(base)) throw new TypeError('نماد رمزارز معتبر نیست.');
  return base;
}

async function requestJson(path, params = {}) {
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  let response;
  try {
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(12_000)
      : undefined;
    response = await fetch(url.toString(), {
      headers: { accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new MarketDataError(timedOut
      ? 'زمان پاسخ سرویس بازار به پایان رسید؛ دوباره تلاش کنید.'
      : 'ارتباط با سرویس بازار برقرار نشد.');
  }

  if (!response.ok) {
    throw new MarketDataError(
      response.status === 429
        ? 'محدودیت درخواست سرویس بازار؛ کمی بعد دوباره تلاش کنید.'
        : 'سرویس بازار پاسخ معتبر نداد.',
      response.status,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new MarketDataError('پاسخ سرویس بازار قابل خواندن نیست.', response.status);
  }
}

async function cached(key, loader) {
  const now = Date.now();
  const previous = await cache.get(key);
  if (previous && Number.isFinite(previous.savedAt) && now - previous.savedAt < FRESH_MS) {
    return previous.data;
  }

  try {
    const data = await loader();
    await cache.set(key, { savedAt: now, data }, { ttl: 120 });
    return data;
  } catch (error) {
    if (previous && Number.isFinite(previous.savedAt) && now - previous.savedAt < STALE_MS) {
      return previous.data;
    }
    throw error;
  }
}

export async function getTopCoins(limit = 10, forceRefresh = false) {
  const count = Math.max(1, Math.min(Number(limit) || 10, 100));
  const loader = () => requestJson('/coins/markets', {
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: 100,
    page: 1,
    sparkline: false,
    price_change_percentage: '24h',
  });
  let rows;
  if (forceRefresh) {
    try {
      rows = await loader();
      await cache.set('market:top100', { savedAt: Date.now(), data: rows }, { ttl: 120 });
    } catch (error) {
      const previous = await cache.get('market:top100');
      if (previous && Number.isFinite(previous.savedAt) && Date.now() - previous.savedAt < STALE_MS) {
        rows = previous.data;
      } else {
        throw error;
      }
    }
  } else {
    rows = await cached('market:top100', loader);
  }
  if (!Array.isArray(rows)) throw new MarketDataError('ساختار داده بازار معتبر نیست.');
  return rows.filter((row) => row && typeof row === 'object').slice(0, count);
}

export async function getCoin(input) {
  const symbol = normalizeSymbol(input);
  const top = await getTopCoins(100);
  if (Array.isArray(top)) {
    const found = top.find((coin) => String(coin.symbol).toUpperCase() === symbol);
    if (found) return found;
  }

  const search = await cached(
    'market:search:' + symbol,
    () => requestJson('/search', { query: symbol }),
  );
  const matches = Array.isArray(search?.coins) ? search.coins : [];
  const exact = matches.find((coin) =>
    String(coin?.symbol ?? '').toUpperCase() === symbol && coin?.id,
  );
  if (!exact) throw new MarketDataError('این نماد در CoinGecko پیدا نشد.', 404);

  const rows = await cached(
    'market:coin:' + symbol,
    () => requestJson('/coins/markets', {
      vs_currency: 'usd',
      ids: exact.id,
      order: 'market_cap_desc',
      per_page: 1,
      page: 1,
      sparkline: false,
      price_change_percentage: '24h',
    }),
  );
  if (!Array.isArray(rows) || !rows[0]) {
    throw new MarketDataError('اطلاعات این رمزارز در دسترس نیست.', 404);
  }
  return rows[0];
}

export async function getOhlc(coinId, days = 14) {
  const id = String(coinId ?? '').trim();
  if (!/^[a-z0-9-]{1,100}$/i.test(id)) throw new TypeError('شناسه بازار معتبر نیست.');
  const allowedDays = new Set([7, 14, 30, 90, 180, 365]);
  const period = allowedDays.has(Number(days)) ? Number(days) : 14;
  return cached('market:ohlc:' + id + ':' + period, async () => {
    const rows = await requestJson('/coins/' + encodeURIComponent(id) + '/ohlc', {
      vs_currency: 'usd',
      days: period,
    });
    if (!Array.isArray(rows)) throw new MarketDataError('داده کندل‌ها معتبر نیست.');
    return rows;
  });
}
