import { tasks } from 'sdk';

export default async function () {
  const now = new Date();
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = end - 86_400_000;
  await tasks.enqueue('sendPerformanceReportBatch', {
    period: 'daily',
    startTime: start,
    endTime: end,
    cursor: 0,
    attempt: 0,
  });
  return { enqueued: true, period: 'daily' };
}
