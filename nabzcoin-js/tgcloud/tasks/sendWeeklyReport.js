import { sendPerformanceReport } from '../lib/reporting.js';

export default async function () {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const weekday = new Date(today).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const end = today - (daysSinceMonday * 86_400_000);
  const start = end - (7 * 86_400_000);
  return sendPerformanceReport({ period: 'weekly', startTime: start, endTime: end });
}
