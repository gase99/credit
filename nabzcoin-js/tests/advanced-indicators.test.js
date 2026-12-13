import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAdvancedCandles,
  averageDirectionalIndex,
  averageTrueRange,
  bollingerBands,
  emaSeries,
  onBalanceVolume,
  sma,
  volumeRatio,
} from '../tgcloud/lib/advanced-indicators.js';

function candles(count = 260) {
  return Array.from({ length: count }, (_, index) => {
    const close = 100 + index * 0.18 + Math.sin(index / 5) * 2;
    return {
      high: close + 1.2,
      low: close - 1.1,
      close,
      volume: 1000 + ((index % 9) * 75),
    };
  });
}

test('EMA and SMA return expected values and reject insufficient data', () => {
  assert.deepEqual(emaSeries([1, 2, 3, 4], 3).slice(0, 2), [null, null]);
  assert.equal(emaSeries([1, 2, 3, 4], 3)[2], 2);
  assert.equal(sma([1, 2, 3, 4], 2), 3.5);
  assert.equal(sma([1], 2), null);
});

test('Bollinger bands are ordered around the moving average', () => {
  const result = bollingerBands(Array.from({ length: 20 }, (_, i) => 100 + i));
  assert.ok(result.lower < result.middle);
  assert.ok(result.middle < result.upper);
  assert.ok(Number.isFinite(result.percentB));
});

test('ATR and ADX return finite non-negative values for valid OHLC history', () => {
  const input = candles();
  const atr = averageTrueRange(input);
  const adx = averageDirectionalIndex(input);
  assert.ok(atr > 0 && Number.isFinite(atr));
  assert.ok(adx.adx >= 0 && adx.adx <= 100);
  assert.ok(adx.plusDi >= 0 && adx.minusDi >= 0);
});

test('OBV and volume ratio expose direction and relative activity', () => {
  const input = candles();
  const obv = onBalanceVolume(input);
  const ratio = volumeRatio(input);
  assert.ok(Number.isFinite(obv.value));
  assert.ok(Number.isFinite(obv.change5));
  assert.ok(ratio > 0);
});

test('advanced analysis returns a structured indicator snapshot', () => {
  const result = analyzeAdvancedCandles(candles());
  assert.ok(result);
  assert.ok(result.ema20 > 0);
  assert.ok(result.ema50 > 0);
  assert.ok(result.ema200 > 0);
  assert.ok(result.atrPercent > 0);
  assert.ok(result.adx.adx >= 0 && result.adx.adx <= 100);
  assert.equal(result.candleCount, 260);
});

test('advanced analysis refuses insufficient history', () => {
  assert.equal(analyzeAdvancedCandles(candles(40)), null);
});
