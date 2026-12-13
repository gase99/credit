import { EndpointError } from 'sdk';
import { listUserReports } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('reports', userId, 20);
  try {
    return (await listUserReports(userId, input?.limit)).map((row) => ({
      id: row.id,
      period: row.period,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      payload: JSON.parse(row.payloadJson || '{}'),
      createdAt: row.createdAt,
    }));
  } catch (error) {
    console.error('Reports endpoint failed:', error?.message || error);
    throw new EndpointError('گزارش‌ها در دسترس نیستند.');
  }
}
