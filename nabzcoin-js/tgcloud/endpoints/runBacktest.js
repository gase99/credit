import { EndpointError } from 'sdk';
import { getKlines } from '../lib/binance.js';
import { createIndicatorStrategy, runBacktest as simulate } from '../lib/backtest.js';
import { normalizeInterval, normalizeMarketType, normalizePair } from '../lib/market-data.js';
import { createBacktestRun, finishBacktestRun, startBacktestRun } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('backtest', userId, 2, 300);

  let market;
  let symbol;
  let interval;
  try {
    market = normalizeMarketType(input?.market || 'spot');
    symbol = normalizePair(input?.symbol);
    interval = normalizeInterval(input?.interval || '1h');
  } catch (error) {
    throw new EndpointError(error.message);
  }

  const limit = Math.max(100, Math.min(Number(input?.limit) || 250, 500));
  const initialCapital = Number(input?.initialCapital ?? 10_000);
  const feeRate = Number(input?.feeRate ?? (market === 'spot' ? 0.001 : 0.0005));
  const slippageRate = Number(input?.slippageRate ?? 0.0005);
  const positionFraction = Number(input?.positionFraction ?? 0.1);
  const threshold = Number(input?.threshold ?? 35);

  try {
    const snapshot = await getKlines({ market, symbol, interval, limit });
    if (snapshot.stale) throw new EndpointError('داده کندلی قدیمی است؛ بک‌تست با داده تازه اجرا شود.');
    if (snapshot.candles.length < 61) throw new EndpointError('برای بک‌تست حداقل ۶۱ کندل بسته‌شده لازم است.');

    const first = snapshot.candles[0];
    const last = snapshot.candles[snapshot.candles.length - 1];
    const run = await createBacktestRun({
      userId,
      market,
      symbol,
      interval,
      strategyVersion: 'single-timeframe-indicator-v1',
      startTime: first.openTime,
      endTime: last.closeTime,
      initialCapital,
    });
    const started = await startBacktestRun({ runId: run.id, userId });
    if (!started) throw new EndpointError('شروع اجرای بک‌تست ممکن نشد؛ دوباره تلاش کنید.');

    let result;
    try {
      result = simulate({
        candles: snapshot.candles,
        strategy: createIndicatorStrategy({ market, threshold }),
        market,
        initialCapital,
        feeRate,
        slippageRate,
        positionFraction,
      });
    } catch (simulationError) {
      await finishBacktestRun({
        runId: run.id,
        userId,
        finalEquity: initialCapital,
        metrics: { error: 'simulation_failed' },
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
      interval,
      candlesUsed: snapshot.candles.length,
      strategyVersion: result.strategyVersion,
      simulatedOnly: true,
      ...metrics,
      initialCapital: result.initialCapital,
      finalEquity: result.finalEquity,
      trades: result.trades,
      equityCurve: result.equityCurve,
    };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Backtest endpoint failed:', error?.message || error);
    throw new EndpointError(error instanceof TypeError ? error.message : 'اجرای بک‌تست انجام نشد.');
  }
}
