import { EndpointError } from 'sdk';
import { listPaperTrades } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('paper_list', userId, 30);
  const status = ['open', 'closed', 'cancelled', 'all'].includes(input?.status) ? input.status : 'open';
  try {
    const trades = await listPaperTrades(userId, status, input?.limit);
    return { trades, simulatedOnly: true };
  } catch (error) {
    console.error('Paper trades endpoint failed:', error?.message || error);
    throw new EndpointError('فهرست معاملات آزمایشی در دسترس نیست.');
  }
}
