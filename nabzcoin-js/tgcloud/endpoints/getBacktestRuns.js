import { EndpointError } from 'sdk';
import { listBacktestRuns } from '../lib/trading-repository.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  try {
    const runs = await listBacktestRuns(userId, input?.limit);
    return runs.map((run) => ({
      id: run.id,
      market: run.market,
      symbol: run.symbol,
      interval: run.interval,
      strategyVersion: run.strategyVersion,
      startTime: run.startTime,
      endTime: run.endTime,
      initialCapital: run.initialCapital,
      finalEquity: run.finalEquity,
      metrics: JSON.parse(run.metricsJson || '{}'),
      status: run.status,
      createdAt: run.createdAt,
    }));
  } catch (error) {
    console.error('Backtest history endpoint failed:', error?.message || error);
    throw new EndpointError('تاریخچه بک‌تست در دسترس نیست.');
  }
}
