import { tasks } from 'sdk';
import { getBinanceSignal } from '../lib/binance-signals.js';
import { getWatchlist } from '../lib/binance.js';

const BATCH_SIZE = 5;

export default async function (input = {}, ctx = {}) {
  const market = input.market === 'futures' ? 'futures' : 'spot';
  const cursor = Number(input.cursor) || 0;
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new TypeError('نشانگر واچ‌لیست معتبر نیست.');

  const watchlist = await getWatchlist(market);
  const batch = watchlist.symbols.slice(cursor, cursor + BATCH_SIZE);
  let tradable = 0;
  let processed = 0;

  for (const symbol of batch) {
    try {
      const signal = await getBinanceSignal({ market, symbol });
      if (signal.tradable) tradable += 1;
    } catch (error) {
      console.warn('Watchlist signal scan skipped', market, symbol, error?.message || error);
    }
    processed += 1;
  }

  const nextCursor = cursor + batch.length;
  const taskName = ctx?.task?.name || 'scanWatchlistSignals';
  if (nextCursor < watchlist.symbols.length) {
    await tasks.enqueue(taskName, { market, cursor: nextCursor });
  } else if (market === 'spot') {
    await tasks.enqueue(taskName, { market: 'futures', cursor: 0 });
  }

  return {
    market,
    processed,
    tradable,
    unavailable: watchlist.unavailable.length,
    nextCursor: nextCursor < watchlist.symbols.length ? nextCursor : null,
    nextMarket: nextCursor >= watchlist.symbols.length && market === 'spot' ? 'futures' : null,
  };
}
