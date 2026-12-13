import { tasks } from 'sdk';

export default async function () {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const weekday = new Date(today).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const end = today - (daysSinceMonday * 86_400_000);
  const start = end - (7 * 86_400_000);
  await tasks.enqueue('sendPerformanceReportBatch', {
    period: 'weekly',
    startTime: start,
    endTime: end,
    cursor: 0,
    attempt: 0,
  });
  return { enqueued: true, period: 'weekly' };
}
