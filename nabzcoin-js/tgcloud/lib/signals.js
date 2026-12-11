import { getCoin, getOhlc, getTopCoins } from './coingecko.js';
import { analyzeCandles } from './indicators.js';

export async function getSignal(symbol) {
  const coin = await getCoin(symbol);
  if (!coin?.id || !Number.isFinite(Number(coin.current_price)) || Number(coin.current_price) <= 0) {
    return null;
  }

  const candles = await getOhlc(coin.id, 14);
  const analysis = analyzeCandles(candles);
  if (!analysis || analysis.direction === 'neutral' || analysis.confidence < 55) return null;

  const price = Number(coin.current_price);
  const bullish = analysis.direction === 'buy';
  return {
    symbol: String(coin.symbol || symbol).toUpperCase(),
    name: String(coin.name || ''),
    price,
    direction: analysis.direction,
    entry: price,
    target1: price * (bullish ? 1.02 : 0.98),
    target2: price * (bullish ? 1.04 : 0.96),
    stopLoss: price * (bullish ? 0.985 : 1.015),
    rsi: analysis.rsi,
    macd: analysis.macd,
    macdSignal: analysis.macdSignal,
    macdHistogram: analysis.macdHistogram,
    confidence: analysis.confidence,
    change24h: Number(coin.price_change_percentage_24h || 0),
    candleCount: analysis.candleCount,
    updatedAt: new Date(),
  };
}

export async function getTopSignals(limit = 10) {
  const coins = await getTopCoins(Math.max(1, Math.min(Number(limit) || 10, 10)));
  const results = await Promise.all(coins.map(async (coin) => {
    try {
      return await getSignal(coin.symbol);
    } catch (error) {
      console.warn('Signal skipped for', coin?.symbol, error?.message || 'market data unavailable');
      return null;
    }
  }));
  return results
    .filter(Boolean)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 10);
}
