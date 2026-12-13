import { EndpointError } from 'sdk';
import { listRecentServiceHealth } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (_input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('service_health', userId, 20);
  try {
    const rows = await listRecentServiceHealth(20);
    const latest = new Map();
    for (const row of rows) {
      if (!latest.has(row.service)) latest.set(row.service, row);
    }
    return [...latest.values()].map((row) => ({
      service: row.service,
      status: row.status,
      latencyMs: row.latencyMs,
      checkedAt: row.checkedAt,
    }));
  } catch (error) {
    console.error('Service health endpoint failed:', error?.message || error);
    throw new EndpointError('وضعیت سرویس‌ها در دسترس نیست.');
  }
}
