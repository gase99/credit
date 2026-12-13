import test from 'node:test';
import assert from 'node:assert/strict';
import { createIndicatorStrategy, runBacktest } from '../tgcloud/lib/backtest.js';

function historyBars(count, mutate = {}) {
  return Array.from({ length: count }, (_, index) => {
    const open = 100;
    return {
      openTime: index * 60_000,
      open,
      high: mutate.high ?? 100.5,
      low: mutate.low ?? 99.5,
      close: 100,
      volume: 1000,
    };
  });
}

function oneTradeStrategy(history) {
  if (history.length !== 60) return { action: 'NO_ACTION' };
  const entry = history[history.length - 1].close;
  return { action: 'LONG', entry, stopLoss: entry - 1, takeProfit1: entry + 2 };
}

test('backtest enters on the next bar and uses only previously closed candles', () => {
  const bars = historyBars(63, { high: 103, low: 99.5 });
  const result = runBacktest({
    candles: bars,
    strategy: oneTradeStrategy,
    market: 'spot',
    initialCapital: 1000,
    feeRate: 0,
    slippageRate: 0,
    positionFraction: 0.5,
  });
  assert.equal(result.noLookahead, true);
  assert.equal(result.totalTrades, 1);
  assert.equal(result.trades[0].entryTime, bars[60].openTime);
  assert.equal(result.trades[0].reason, 'take_profit');
  assert.ok(result.trades[0].netPnl > 0);
});

test('if stop and target are both touched in one candle, stop loss wins conservatively', () => {
  const bars = historyBars(62, { high: 103, low: 98 });
  const result = runBacktest({
    candles: bars,
    strategy: oneTradeStrategy,
    initialCapital: 1000,
    feeRate: 0,
    slippageRate: 0,
    positionFraction: 0.5,
  });
  assert.equal(result.totalTrades, 1);
  assert.equal(result.trades[0].reason, 'stop_loss');
  assert.ok(result.trades[0].netPnl < 0);
});

test('backtest includes fees and slippage in net results', () => {
  const bars = historyBars(63, { high: 103, low: 99.5 });
  const withoutCosts = runBacktest({
    candles: bars, strategy: oneTradeStrategy, initialCapital: 1000,
    feeRate: 0, slippageRate: 0, positionFraction: 0.5,
  });
  const withCosts = runBacktest({
    candles: bars, strategy: oneTradeStrategy, initialCapital: 1000,
    feeRate: 0.001, slippageRate: 0.001, positionFraction: 0.5,
  });
  assert.ok(withCosts.feesTotal > 0);
  assert.ok(withCosts.netProfit < withoutCosts.netProfit);
});

test('futures backtest can simulate shorts but spot cannot', () => {
  const bars = historyBars(62, { high: 102, low: 97 });
  const shortStrategy = (history) => history.length === 60
    ? { action: 'SHORT', entry: 100, stopLoss: 101, takeProfit1: 98 }
    : { action: 'NO_ACTION' };
  const futures = runBacktest({
    candles: bars, strategy: shortStrategy, market: 'futures',
    initialCapital: 1000, feeRate: 0, slippageRate: 0, positionFraction: 0.5,
  });
  const spot = runBacktest({
    candles: bars, strategy: shortStrategy, market: 'spot',
    initialCapital: 1000, feeRate: 0, slippageRate: 0, positionFraction: 0.5,
  });
  assert.equal(futures.totalTrades, 1);
  assert.equal(futures.trades[0].side, 'short');
  assert.equal(spot.totalTrades, 0);
});

test('invalid candle order and impossible risk configuration are rejected', () => {
  const bars = historyBars(62);
  bars[2].openTime = bars[1].openTime;
  assert.throws(() => runBacktest({ candles: bars, strategy: oneTradeStrategy }), TypeError);
  assert.throws(() => runBacktest({ candles: historyBars(62), strategy: oneTradeStrategy, feeRate: 0.5 }), TypeError);
});

test('indicator strategy is market-specific and waits for sufficient history', () => {
  const spot = createIndicatorStrategy({ market: 'spot' });
  const futures = createIndicatorStrategy({ market: 'futures' });
  assert.equal(spot(historyBars(40)).action, 'NO_ACTION');
  assert.equal(futures(historyBars(40)).action, 'NO_ACTION');
});


test('multi-timeframe strategy ignores candles that had not closed at decision time', async () => {
  const { createMultiTimeframeStrategy } = await import('../tgcloud/lib/backtest.js');
  const { SUPPORTED_INTERVALS } = await import('../tgcloud/lib/market-data.js');
  const makeSeries = (futureClose) => Array.from({ length: 101 }, (_, index) => {
    const close = index === 100 ? futureClose : 100 + (index * 0.5);
    const open = close - 0.2;
    return {
      openTime: index * 60_000,
      closeTime: (index * 60_000) + 59_999,
      open,
      high: close + 0.5,
      low: open - 0.5,
      close,
      volume: 1000 + index,
    };
  });
  const candlesByInterval = Object.fromEntries(SUPPORTED_INTERVALS.map((interval) => [interval, makeSeries(150)]));
  const history = candlesByInterval['1h'].slice(40, 100);
  const strategyA = createMultiTimeframeStrategy({ market: 'spot', symbol: 'BTCUSDT', candlesByInterval });
  const resultA = strategyA(history);

  const changedFuture = Object.fromEntries(SUPPORTED_INTERVALS.map((interval) => [
    interval,
    makeSeries(1_000_000_000),
  ]));
  const strategyB = createMultiTimeframeStrategy({ market: 'spot', symbol: 'BTCUSDT', candlesByInterval: changedFuture });
  const resultB = strategyB(history);
  assert.deepEqual(resultA, resultB);
});
