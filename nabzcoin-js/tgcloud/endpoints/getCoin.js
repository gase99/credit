import { EndpointError } from 'sdk';
import { getCoin, normalizeSymbol } from '../lib/coingecko.js';
import { hasBookmark } from '../lib/repository.js';
import { getSignal } from '../lib/signals.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  }

  let symbol;
  try {
    symbol = normalizeSymbol(input?.symbol);
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }

  try {
    const [coin, signal, saved] = await Promise.all([
      getCoin(symbol),
      getSignal(symbol).catch(() => null),
      hasBookmark(userId, symbol),
    ]);
    return {
      coin: {
        id: coin.id,
        symbol: String(coin.symbol || '').toUpperCase(),
        name: coin.name,
        price: Number(coin.current_price),
        change24h: Number(coin.price_change_percentage_24h || 0),
      },
      signal,
      saved,
    };
  } catch (error) {
    console.error('Coin endpoint failed:', error?.message || error);
    throw new EndpointError('اطلاعات این رمزارز در دسترس نیست.');
  }
}
