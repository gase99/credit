import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WATCHLIST,
  SUPPORTED_INTERVALS,
  intervalCacheTtl,
  normalizeInterval,
  normalizeKlines,
  normalizeMarketType,
  normalizePair,
  validateWatchlist,
} from '../tgcloud/lib/market-data.js';

function row(openTime, closeTime, close = 102) {
  return [openTime, '100', '105', '99', String(close), '12.5', closeTime, '1250', 42, '6', '600', '0'];
}

test('default watchlist contains BTC and ETH plus twenty unique USDT pairs', () => {
  assert.equal(DEFAULT_WATCHLIST.length, 22);
  assert.equal(new Set(DEFAULT_WATCHLIST).size, 22);
  assert.ok(DEFAULT_WATCHLIST.includes('BTCUSDT'));
  assert.ok(DEFAULT_WATCHLIST.includes('ETHUSDT'));
  assert.deepEqual(validateWatchlist(), [...DEFAULT_WATCHLIST]);
});

test('all seven configured timeframes are accepted and unknown ones rejected', () => {
  assert.deepEqual([...SUPPORTED_INTERVALS], ['1m', '5m', '15m', '1h', '4h', '1d', '1w']);
  for (const interval of SUPPORTED_INTERVALS) assert.equal(normalizeInterval(interval), interval);
  assert.throws(() => normalizeInterval('2h'), TypeError);
});

test('market type and USDT pair validation are strict', () => {
  assert.equal(normalizeMarketType('FUTURES'), 'futures');
  assert.equal(normalizePair(' btcusdt '), 'BTCUSDT');
  assert.equal(normalizePair('BTC/USDT'), 'BTCUSDT');
  assert.throws(() => normalizeMarketType('margin'), TypeError);
  assert.throws(() => normalizePair('BTC/USD'), TypeError);
  assert.throws(() => normalizePair('BTCUSDTUSDT'), TypeError);
});

test('watchlist removes duplicates but requires BTC and ETH and bounded size', () => {
  assert.deepEqual(validateWatchlist(['BTCUSDT', 'ETHUSDT', 'BTCUSDT']), ['BTCUSDT', 'ETHUSDT']);
  assert.throws(() => validateWatchlist(['BTCUSDT', 'SOLUSDT']), TypeError);
  assert.throws(() => validateWatchlist(['BTCUSDT']), RangeError);
});

test('kline normalization filters malformed and still-open candles and sorts by open time', () => {
  const candles = normalizeKlines([
    row(200, 299),
    row(100, 199),
    ['bad'],
    row(300, 500),
  ], 400);
  assert.deepEqual(candles.map((candle) => candle.openTime), [100, 200]);
  assert.equal(candles[0].close, 102);
  assert.equal(candles[0].quoteVolume, 1250);
});

test('kline normalization replaces duplicate open times deterministically', () => {
  const candles = normalizeKlines([row(100, 199, 101), row(100, 199, 103)], 300);
  assert.equal(candles.length, 1);
  assert.equal(candles[0].close, 103);
});

test('invalid OHLC geometry and negative volume are rejected', () => {
  const invalidGeometry = [100, '100', '99', '98', '101', '1', 199, '100', 1, '0', '0'];
  const negativeVolume = [100, '100', '105', '99', '101', '-1', 199, '100', 1, '0', '0'];
  assert.deepEqual(normalizeKlines([invalidGeometry, negativeVolume], 300), []);
});

test('cache TTLs scale with timeframe', () => {
  assert.equal(intervalCacheTtl('1m'), 8);
  assert.equal(intervalCacheTtl('1w'), 900);
});
