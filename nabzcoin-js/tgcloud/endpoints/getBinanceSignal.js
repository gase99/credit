import { EndpointError } from 'sdk';
import { getBinanceSignal } from '../lib/binance-signals.js';
import { normalizeMarketType, normalizePair } from '../lib/market-data.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  }

  let market;
  let symbol;
  try {
    market = normalizeMarketType(input?.market || 'spot');
    symbol = normalizePair(input?.symbol);
  } catch (error) {
    throw new EndpointError(error.message);
  }

  try {
    return await getBinanceSignal({ market, symbol });
  } catch (error) {
    console.error('Binance signal endpoint failed:', error?.message || error);
    throw new EndpointError('تحلیل چندبازه‌ای در دسترس نیست؛ کمی بعد دوباره تلاش کنید.');
  }
}
