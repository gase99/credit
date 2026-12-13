import { getBinanceWatchlistSignals } from '../lib/binance-signals.js';

export default async function () {
  const spot = await getBinanceWatchlistSignals({ market: 'spot', concurrency: 3 });
  const futures = await getBinanceWatchlistSignals({ market: 'futures', concurrency: 3 });
  return {
    spotScanned: spot.signals.length,
    futuresScanned: futures.signals.length,
    spotTradable: spot.signals.filter((signal) => signal.tradable).length,
    futuresTradable: futures.signals.filter((signal) => signal.tradable).length,
    unavailableSpot: spot.unavailable.length,
    unavailableFutures: futures.unavailable.length,
  };
}
