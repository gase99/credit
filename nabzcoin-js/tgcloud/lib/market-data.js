export const SUPPORTED_MARKET_TYPES = Object.freeze(['spot', 'futures']);
export const SUPPORTED_INTERVALS = Object.freeze(['1m', '5m', '15m', '1h', '4h', '1d', '1w']);

export const DEFAULT_WATCHLIST = Object.freeze([
  'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT',
  'DOGEUSDT', 'TRXUSDT', 'AVAXUSDT', 'LINKUSDT', 'DOTUSDT', 'LTCUSDT',
  'BCHUSDT', 'UNIUSDT', 'NEARUSDT', 'APTUSDT', 'ARBUSDT', 'OPUSDT',
  'SUIUSDT', 'TONUSDT', 'ETCUSDT', 'ATOMUSDT',
]);

export function normalizeMarketType(value) {
  const market = String(value ?? '').trim().toLowerCase();
  if (!SUPPORTED_MARKET_TYPES.includes(market)) {
    throw new TypeError('نوع بازار باید spot یا futures باشد.');
  }
  return market;
}

export function normalizeInterval(value) {
  const interval = String(value ?? '').trim();
  if (!SUPPORTED_INTERVALS.includes(interval)) {
    throw new TypeError('بازه زمانی پشتیبانی نمی‌شود.');
  }
  return interval;
}

export function normalizePair(value) {
  const pair = String(value ?? '').trim().toUpperCase().replace(/\s+/g, '').replace(/\/USDT$/, 'USDT');
  const base = pair.endsWith('USDT') ? pair.slice(0, -4) : '';
  if (!/^[A-Z0-9]{2,20}$/.test(base) || base.endsWith('USDT')) {
    throw new TypeError('نماد باید یک جفت‌ارز معتبر با مظنه USDT باشد.');
  }
  return pair;
}

export function normalizeKline(row) {
  if (!Array.isArray(row) || row.length < 11) return null;
  const openTime = Number(row[0]);
  const open = Number(row[1]);
  const high = Number(row[2]);
  const low = Number(row[3]);
  const close = Number(row[4]);
  const volume = Number(row[5]);
  const closeTime = Number(row[6]);
  const quoteVolume = Number(row[7]);
  const trades = Number(row[8]);
  const takerBuyBaseVolume = Number(row[9]);
  const takerBuyQuoteVolume = Number(row[10]);

  const numbers = [openTime, open, high, low, close, volume, closeTime, quoteVolume, trades, takerBuyBaseVolume, takerBuyQuoteVolume];
  if (!numbers.every(Number.isFinite) || !Number.isInteger(trades) || openTime < 0 || closeTime <= openTime) return null;
  if ([open, high, low, close].some((price) => price <= 0)) return null;
  if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
  if ([volume, quoteVolume, trades, takerBuyBaseVolume, takerBuyQuoteVolume].some((value) => value < 0)) return null;

  return {
    openTime, open, high, low, close, volume, closeTime, quoteVolume, trades,
    takerBuyBaseVolume, takerBuyQuoteVolume,
  };
}

export function normalizeKlines(rows, now = Date.now()) {
  if (!Array.isArray(rows)) return [];
  const candles = rows
    .map(normalizeKline)
    .filter((candle) => candle && candle.closeTime < now)
    .sort((a, b) => a.openTime - b.openTime);
  const unique = [];
  for (const candle of candles) {
    if (unique.length && unique[unique.length - 1].openTime === candle.openTime) {
      unique[unique.length - 1] = candle;
    } else {
      unique.push(candle);
    }
  }
  return unique;
}

export function validateWatchlist(symbols = DEFAULT_WATCHLIST) {
  if (!Array.isArray(symbols)) throw new TypeError('واچ‌لیست باید آرایه باشد.');
  const normalized = [...new Set(symbols.map(normalizePair))];
  if (normalized.length < 2 || normalized.length > 100) {
    throw new RangeError('تعداد نمادهای واچ‌لیست باید بین ۲ تا ۱۰۰ باشد.');
  }
  if (!normalized.includes('BTCUSDT') || !normalized.includes('ETHUSDT')) {
    throw new TypeError('BTCUSDT و ETHUSDT باید در واچ‌لیست باشند.');
  }
  return normalized;
}

export function intervalCacheTtl(interval) {
  const values = { '1m': 8, '5m': 15, '15m': 30, '1h': 60, '4h': 120, '1d': 300, '1w': 900 };
  return values[normalizeInterval(interval)];
}


export function normalizeAssetSymbol(value) {
  const symbol = String(value ?? '').trim().toUpperCase()
    .replace(/\s+/g, '')
    .replace(/\/(?:USDT|USD)$/, '')
    .replace(/(?:USDT|USD)$/, '');
  if (!/^[A-Z0-9]{2,15}$/.test(symbol)) {
    throw new TypeError('نماد دارایی معتبر نیست.');
  }
  return symbol;
}
