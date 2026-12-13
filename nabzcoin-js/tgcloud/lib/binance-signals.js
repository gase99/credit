import { getFuturesPremium, getKlines, getTicker24h, getWatchlist } from './binance.js';
import { SUPPORTED_INTERVALS, normalizeMarketType, normalizePair } from './market-data.js';
import { analyzeTimeframe, buildMultiTimeframeSignal } from './signal-engine.js';
import { saveSignalHistory } from './trading-repository.js';

export async function getBinanceSignal({ market = 'spot', symbol } = {}) {
  const type = normalizeMarketType(market);
  const pair = normalizePair(symbol);
  const snapshots = await Promise.all(SUPPORTED_INTERVALS.map((interval) => getKlines({
    market: type,
    symbol: pair,
    interval,
    limit: 250,
  })));

  const analyses = {};
  const timeframeDetails = {};
  for (const snapshot of snapshots) {
    const analysis = analyzeTimeframe(snapshot.candles);
    if (!analysis) continue;
    analyses[snapshot.interval] = {
      ...analysis,
      stale: snapshot.stale,
      closedCandles: true,
    };
    timeframeDetails[snapshot.interval] = {
      score: analysis.score,
      rsi: analysis.rsi,
      macd: analysis.macd,
      indicators: analysis.indicators,
      stale: snapshot.stale,
      candleCount: snapshot.candles.length,
      fetchedAt: snapshot.fetchedAt,
    };
  }

  let signal = buildMultiTimeframeSignal({ market: type, symbol: pair, analyses });
  let marketContext = null;
  try {
    if (type === 'futures') {
      marketContext = await getFuturesPremium(pair);
      if (marketContext.stale) throw new Error('Futures mark price is stale');
    } else {
      const tickerSnapshot = await getTicker24h(type, pair);
      const ticker = tickerSnapshot.tickers[0];
      if (!ticker || tickerSnapshot.stale) throw new Error('Spot ticker is unavailable or stale');
      marketContext = { lastPrice: ticker.lastPrice, stale: false, fetchedAt: tickerSnapshot.fetchedAt };
    }
    if (signal.tradable) {
      const entry = type === 'futures' ? marketContext.markPrice : marketContext.lastPrice;
      const atr = Number(analyses['1h']?.indicators?.atr);
      const direction = signal.action === 'SHORT' ? -1 : 1;
      const risk = atr * 1.5;
      const stopLoss = entry - (direction * risk);
      const takeProfit1 = entry + (direction * risk * 1.5);
      const takeProfit2 = entry + (direction * risk * 3);
      if (![entry, stopLoss, takeProfit1, takeProfit2].every((value) => Number.isFinite(value) && value > 0)) {
        signal = { ...signal, action: 'NO_ACTION', tradable: false, reason: 'invalid_current_market_risk_levels', entry: null, stopLoss: null, takeProfit1: null, takeProfit2: null };
      } else {
        signal = { ...signal, entry, stopLoss, takeProfit1, takeProfit2 };
      }
    }
  } catch (error) {
    signal = { ...signal, action: 'NO_ACTION', tradable: false, reason: 'current_market_price_unavailable', entry: null, stopLoss: null, takeProfit1: null, takeProfit2: null };
    marketContext = { stale: true, warning: error?.message || 'market price unavailable' };
  }

  let signalId = null;
  if (signal.timeframeScores && marketContext && marketContext.stale !== true) {
    const candleIdentity = snapshots.map((snapshot) => {
      const latest = snapshot.candles[snapshot.candles.length - 1];
      return snapshot.interval + '-' + (latest?.openTime ?? 'missing');
    }).join('_');
    const sourceKey = [type, pair, signal.engineVersion, candleIdentity].join(':');
    const stored = await saveSignalHistory({ ...signal, timeframeDetails: { ...timeframeDetails, marketContext } }, sourceKey);
    signalId = stored?.id ?? null;
  }
  return { ...signal, timeframeDetails, marketContext, signalId };
}

async function mapLimit(items, concurrency, mapper) {
  const output = Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return output;
}

export async function getBinanceWatchlistSignals({ market = 'spot', configured, concurrency = 3 } = {}) {
  const type = normalizeMarketType(market);
  const watchlist = await getWatchlist(type, configured);
  const results = await mapLimit(watchlist.symbols, Math.max(1, Math.min(Number(concurrency) || 3, 4)), async (symbol) => {
    try {
      return await getBinanceSignal({ market: type, symbol });
    } catch (error) {
      console.warn('Binance signal skipped for', type, symbol, error?.message || error);
      return {
        market: type,
        symbol,
        action: 'NO_ACTION',
        score: 0,
        tradable: false,
        reason: 'market_data_unavailable',
        engineVersion: 'mtf-v1',
      };
    }
  });
  return {
    market: type,
    signals: results.sort((a, b) => Math.abs(b.score || 0) - Math.abs(a.score || 0)),
    unavailable: watchlist.unavailable,
    staleWatchlist: watchlist.stale,
  };
}
