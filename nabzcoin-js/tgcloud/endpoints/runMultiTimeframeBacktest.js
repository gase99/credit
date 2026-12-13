import { EndpointError } from 'sdk';
import { getHistoricalKlines, getKlines } from '../lib/binance.js';
import { createMultiTimeframeStrategy, runBacktest as simulate } from '../lib/backtest.js';
import { normalizeMarketType, normalizePair, SUPPORTED_INTERVALS } from '../lib/market-data.js';
import { createBacktestRun, finishBacktestRun, startBacktestRun } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

const INTERVAL_MS = Object.freeze({
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
});

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('mtf_backtest', userId, 1, 300);

  let market;
  let symbol;
  try {
    market = normalizeMarketType(input?.market || 'spot');
    symbol = normalizePair(input?.symbol);
  } catch (error) {
    throw new EndpointError(error.message);
  }

  const limit = Math.max(100, Math.min(Number(input?.limit) || 250, 250));
  const initialCapital = Number(input?.initialCapital ?? 10_000);
  const feeRate = Number(input?.feeRate ?? (market === 'spot' ? 0.001 : 0.0005));
  const slippageRate = Number(input?.slippageRate ?? 0.0005);
  const positionFraction = Number(input?.positionFraction ?? 0.1);

  try {
    const base = await getKlines({ market, symbol, interval: '1h', limit });
    if (base.stale || base.candles.length < 100) {
      throw new EndpointError('برای بک‌تست چندبازه‌ای حداقل ۱۰۰ کندل تازهٔ یک‌ساعته لازم است.');
    }
    const baseStart = base.candles[0].openTime;
    const baseEnd = base.candles[base.candles.length - 1].closeTime;

    const historyEntries = await Promise.all(SUPPORTED_INTERVALS.map(async (interval) => {
      const startTime = baseStart - (260 * INTERVAL_MS[interval]);
      const snapshot = await getHistoricalKlines({
        market,
        symbol,
        interval,
        startTime,
        endTime: baseEnd,
        maxCandles: 20_000,
      });
      if (snapshot.candles.length < 60) {
        throw new EndpointError('تاریخچه کافی برای تایم‌فریم ' + interval + ' دریافت نشد.');
      }
      return [interval, snapshot.candles];
    }));
    const candlesByInterval = Object.fromEntries(historyEntries);
    const executionCandles = candlesByInterval['1h']
      .filter((candle) => candle.openTime >= baseStart && candle.closeTime <= baseEnd)
      .slice(-limit);
    if (executionCandles.length < 100) {
      throw new EndpointError('کندل‌های اجرای بک‌تست چندبازه‌ای کافی نیستند.');
    }

    const run = await createBacktestRun({
      userId,
      market,
      symbol,
      interval: '1h',
      strategyVersion: 'multi-timeframe-v1',
      startTime: executionCandles[0].openTime,
      endTime: executionCandles[executionCandles.length - 1].closeTime,
      initialCapital,
    });
    const started = await startBacktestRun({ runId: run.id, userId });
    if (!started) throw new EndpointError('شروع اجرای بک‌تست ممکن نشد؛ دوباره تلاش کنید.');

    let result;
    try {
      result = simulate({
        candles: executionCandles,
        strategy: createMultiTimeframeStrategy({ market, symbol, candlesByInterval }),
        market,
        initialCapital,
        feeRate,
        slippageRate,
        positionFraction,
        minimumHistory: 1,
      });
    } catch (simulationError) {
      await finishBacktestRun({
        runId: run.id,
        userId,
        finalEquity: initialCapital,
        metrics: { error: 'multi_timeframe_simulation_failed' },
        status: 'failed',
      });
      throw simulationError;
    }

    const metrics = {
      netProfit: result.netProfit,
      netReturnPercent: result.netReturnPercent,
      totalTrades: result.totalTrades,
      wins: result.wins,
      losses: result.losses,
      winRate: result.winRate,
      profitFactor: result.profitFactor,
      expectancy: result.expectancy,
      averageWin: result.averageWin,
      averageLoss: result.averageLoss,
      maxDrawdownPercent: result.maxDrawdownPercent,
      feesTotal: result.feesTotal,
      feeRate,
      slippageRate,
      positionFraction,
      noLookahead: true,
      timeframes: SUPPORTED_INTERVALS,
    };
    await finishBacktestRun({
      runId: run.id,
      userId,
      finalEquity: result.finalEquity,
      metrics,
    });
    return {
      runId: run.id,
      market,
      symbol,
      interval: '1h',
      candlesUsed: executionCandles.length,
      timeframeCandles: Object.fromEntries(SUPPORTED_INTERVALS.map((tf) => [tf, candlesByInterval[tf].length])),
      strategyVersion: 'multi-timeframe-v1',
      simulatedOnly: true,
      ...metrics,
      initialCapital: result.initialCapital,
      finalEquity: result.finalEquity,
      trades: result.trades,
      equityCurve: result.equityCurve,
    };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Multi-timeframe backtest endpoint failed:', error?.message || error);
    throw new EndpointError(error instanceof TypeError ? error.message : 'بک‌تست چندبازه‌ای انجام نشد.');
  }
}
