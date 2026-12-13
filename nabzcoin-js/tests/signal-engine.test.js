import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiTimeframeSignal,
  analyzeTimeframe,
  TIMEFRAME_WEIGHTS,
} from '../tgcloud/lib/signal-engine.js';
import { SUPPORTED_INTERVALS } from '../tgcloud/lib/market-data.js';

function fixtures(score, daily = score, weekly = score) {
  return Object.fromEntries(SUPPORTED_INTERVALS.map((interval) => [interval, {
    score: interval === '1d' ? daily : interval === '1w' ? weekly : score,
    stale: false,
    closedCandles: true,
    indicators: { close: 100, atr: 2 },
  }]));
}

test('timeframe weights cover all seven configured intervals and sum to one', () => {
  assert.deepEqual(Object.keys(TIMEFRAME_WEIGHTS), [...SUPPORTED_INTERVALS]);
  assert.ok(Math.abs(Object.values(TIMEFRAME_WEIGHTS).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
});

test('spot engine emits BUY only with positive score and bullish higher-timeframe alignment', () => {
  const result = buildMultiTimeframeSignal({ market: 'spot', symbol: 'BTCUSDT', analyses: fixtures(55, 40, 20) });
  assert.equal(result.action, 'BUY');
  assert.equal(result.tradable, true);
  assert.equal(result.entry, 100);
  assert.equal(result.stopLoss, 97);
  assert.equal(result.takeProfit1, 104.5);
  assert.equal(result.takeProfit2, 109);
  assert.equal(result.scoreMeaning, 'heuristic_score_not_probability');
});

test('spot engine never emits short and returns NO_ACTION when higher timeframe disagrees', () => {
  const result = buildMultiTimeframeSignal({ market: 'spot', symbol: 'BTCUSDT', analyses: fixtures(70, -30, -20) });
  assert.equal(result.action, 'NO_ACTION');
  assert.equal(result.tradable, false);
});

test('futures engine emits SHORT with bearish higher-timeframe alignment and inverted risk levels', () => {
  const result = buildMultiTimeframeSignal({ market: 'futures', symbol: 'ETHUSDT', analyses: fixtures(-60, -40, -20) });
  assert.equal(result.action, 'SHORT');
  assert.equal(result.stopLoss, 103);
  assert.equal(result.takeProfit1, 95.5);
  assert.equal(result.takeProfit2, 91);
});

test('missing or stale timeframe data always blocks signal generation', () => {
  const missing = fixtures(60);
  delete missing['1w'];
  assert.equal(buildMultiTimeframeSignal({ market: 'futures', symbol: 'BTCUSDT', analyses: missing }).action, 'NO_ACTION');
  const stale = fixtures(60);
  stale['15m'].stale = true;
  assert.equal(buildMultiTimeframeSignal({ market: 'spot', symbol: 'BTCUSDT', analyses: stale }).reason, 'invalid_or_stale_timeframe');
});

test('indicator analysis requires adequate candle history', () => {
  assert.equal(analyzeTimeframe(Array.from({ length: 40 }, (_, i) => ({ high: i + 2, low: i + 0.5, close: i + 1, volume: 10 }))), null);
});

test('indicator analysis returns a bounded score with RSI MACD ATR ADX and volume context', () => {
  const candles = Array.from({ length: 260 }, (_, index) => {
    const close = 100 + index * 0.15 + Math.sin(index / 4) * 1.5;
    return { high: close + 1, low: close - 1, close, volume: 1000 + (index % 7) * 80 };
  });
  const result = analyzeTimeframe(candles);
  assert.ok(result);
  assert.ok(result.score >= -100 && result.score <= 100);
  assert.ok(result.rsi >= 0 && result.rsi <= 100);
  assert.ok(result.indicators.atr > 0);
  assert.ok(result.indicators.adx.adx >= 0 && result.indicators.adx.adx <= 100);
});
