import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCandles, calculateMacd, calculateRsi } from '../tgcloud/lib/indicators.js';

test('RSI returns 100 for a steadily rising series', () => {
  const closes = Array.from({ length: 20 }, (_, index) => 100 + index);
  assert.equal(calculateRsi(closes), 100);
});

test('RSI returns 0 for a steadily falling series', () => {
  const closes = Array.from({ length: 20 }, (_, index) => 120 - index);
  assert.equal(calculateRsi(closes), 0);
});

test('RSI returns 50 for a flat series', () => {\n  assert.equal(calculateRsi(Array.from({ length: 20 }, () => 7)), 50);\n});\n\ntest('RSI requires at least period plus one closes', () => {
  assert.equal(calculateRsi([1, 2, 3, 4], 14), null);
});

test('MACD returns null when there are not enough candles', () => {
  assert.equal(calculateMacd(Array.from({ length: 20 }, (_, index) => index + 1)), null);
});

test('MACD returns finite values for a valid close series', () => {
  const closes = Array.from({ length: 80 }, (_, index) => 100 + index * 0.8 + Math.sin(index / 3));
  const result = calculateMacd(closes);
  assert.ok(result);
  assert.ok(Number.isFinite(result.value));
  assert.ok(Number.isFinite(result.signal));
  assert.ok(Number.isFinite(result.histogram));
});

test('analysis refuses insufficient OHLC history', () => {
  const candles = Array.from({ length: 20 }, (_, index) => [index, 1, 2, 1, 1.5]);
  assert.equal(analyzeCandles(candles), null);
});

test('analysis returns a directional result from adequate OHLC data', () => {
  const candles = Array.from({ length: 80 }, (_, index) => {
    const close = 100 + index * 0.7 + Math.sin(index / 4);
    return [index, close - 1, close + 1, close - 2, close];
  });
  const result = analyzeCandles(candles);
  assert.ok(result);
  assert.ok(['buy', 'sell', 'neutral'].includes(result.direction));
  assert.ok(result.rsi >= 0 && result.rsi <= 100);
  assert.ok(result.confidence >= 0 && result.confidence <= 94);
});
