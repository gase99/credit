import { EndpointError } from 'sdk';
import {
  getExchangeInfo,
  getKlines,
  getMarketOverview,
} from '../lib/binance.js';
import {
  normalizeInterval,
  normalizeMarketType,
  normalizePair,
} from '../lib/market-data.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  }
  await enforceRateLimit('binance_market', userId, 20);

  let market;
  let symbol = null;
  let interval = '1h';
  try {
    market = normalizeMarketType(input?.market || 'spot');
    if (input?.symbol) symbol = normalizePair(input.symbol);
    interval = normalizeInterval(input?.interval || '1h');
  } catch (error) {
    throw new EndpointError(error.message);
  }

  try {
    if (!symbol) {
      return await getMarketOverview(market);
    }

    const exchange = await getExchangeInfo(market);
    if (!exchange.symbols.some((item) => item.symbol === symbol)) {
      throw new EndpointError('این جفت‌ارز در بازار انتخاب‌شده فعال نیست.');
    }

    const result = await getKlines({ market, symbol, interval, limit: 250 });
    return {
      market,
      symbol,
      interval,
      candles: result.candles,
      stale: result.stale,
      fetchedAt: result.fetchedAt,
      warning: result.warning,
      enoughData: result.enoughData,
    };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Binance market endpoint failed:', error?.message || error);
    throw new EndpointError('دریافت داده از بایننس انجام نشد. کمی بعد دوباره تلاش کنید.');
  }
}
