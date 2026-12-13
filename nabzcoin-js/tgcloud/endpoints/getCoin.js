import { EndpointError } from 'sdk';
import { getTicker24h } from '../lib/binance.js';
import { getBinanceSignal } from '../lib/binance-signals.js';
import { normalizeAssetSymbol } from '../lib/market-data.js';
import { hasBookmark } from '../lib/repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  }
  await enforceRateLimit('coin_details', userId, 10);

  let symbol;
  try {
    symbol = normalizeAssetSymbol(input?.symbol).replace(/USDT$/, '');
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }

  try {
    const pair = symbol + 'USDT';
    const [snapshot, signal, saved] = await Promise.all([
      getTicker24h('spot', pair),
      getBinanceSignal({ market: 'spot', symbol: pair }),
      hasBookmark(userId, symbol),
    ]);
    const ticker = snapshot.tickers[0];
    if (!ticker || snapshot.stale) throw new Error('Binance ticker unavailable or stale');

    const hourly = signal.timeframeDetails?.['1h'];
    return {
      coin: {
        id: pair,
        symbol,
        name: symbol,
        price: ticker.lastPrice,
        change24h: ticker.priceChangePercent,
      },
      signal: signal.tradable ? {
        symbol,
        direction: signal.action === 'BUY' ? 'buy' : signal.action === 'SHORT' ? 'sell' : 'neutral',
        price: ticker.lastPrice,
        entry: signal.entry,
        target1: signal.takeProfit1,
        target2: signal.takeProfit2,
        stopLoss: signal.stopLoss,
        rsi: hourly?.rsi ?? 0,
        macd: hourly?.macd?.histogram ?? 0,
        confidence: signal.score,
        change24h: ticker.priceChangePercent,
        candleCount: hourly?.candleCount ?? 0,
      } : null,
      saved,
    };
  } catch (error) {
    console.error('Coin endpoint failed:', error?.message || error);
    throw new EndpointError('اطلاعات این رمزارز در بایننس در دسترس نیست.');
  }
}
