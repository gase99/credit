import { EndpointError } from 'sdk';
import { getSignalHistoryById, openPaperTrade } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

const PAPER_FEE_RATE = Object.freeze({ spot: 0.001, futures: 0.0005 });

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('paper_open', userId, 10);
  const signalId = Number(input?.signalId);
  const quantity = Number(input?.quantity);
  if (!Number.isSafeInteger(signalId) || signalId <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
    throw new EndpointError('شناسه سیگنال یا حجم معامله معتبر نیست.');
  }

  try {
    const signal = await getSignalHistoryById(signalId);
    if (!signal || !['BUY', 'LONG', 'SHORT'].includes(signal.action)) {
      throw new EndpointError('این سیگنال برای معامله آزمایشی فعال نیست.');
    }
    const side = signal.action === 'SHORT' ? 'short' : 'long';
    const trade = await openPaperTrade({
      userId,
      signalId,
      market: signal.market,
      symbol: signal.symbol,
      side,
      quantity,
      entryFeeRate: PAPER_FEE_RATE[signal.market],
    });
    return { trade, simulatedOnly: true, feeRate: PAPER_FEE_RATE[signal.market] };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Create paper trade failed:', error?.message || error);
    throw new EndpointError(error instanceof TypeError ? error.message : 'شروع معامله آزمایشی انجام نشد.');
  }
}
