import { sendPerformanceReport } from '../lib/reporting.js';

export default async function () {
  const now = new Date();
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = end - 86_400_000;
  return sendPerformanceReport({ period: 'daily', startTime: start, endTime: end });
}
