import { EndpointError } from 'sdk';
import { listSignalHistory } from '../lib/trading-repository.js';
import { normalizeMarketType, normalizePair } from '../lib/market-data.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('signal_history', userId, 30);
  let market;
  let symbol;
  try {
    if (input?.market) market = normalizeMarketType(input.market);
    if (input?.symbol) symbol = normalizePair(input.symbol);
  } catch (error) {
    throw new EndpointError(error.message);
  }
  try {
    const rows = await listSignalHistory({ market, symbol, limit: input?.limit });
    return rows.map((row) => ({
      id: row.id,
      market: row.market,
      symbol: row.symbol,
      action: row.action,
      score: row.score,
      entry: row.entry,
      stopLoss: row.stopLoss,
      takeProfit1: row.takeProfit1,
      takeProfit2: row.takeProfit2,
      engineVersion: row.engineVersion,
      timeframeScores: JSON.parse(row.timeframeScoresJson || '{}'),
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Signal history endpoint failed:', error?.message || error);
    throw new EndpointError('تاریخچه سیگنال‌ها در دسترس نیست.');
  }
}
