import { tasks } from 'sdk';
import { listReportRecipients } from '../lib/trading-repository.js';
import { sendPerformanceReportForUser } from '../lib/reporting.js';

const BATCH_SIZE = 20;
const MAX_ATTEMPTS = 3;

export default async function (input = {}, ctx = {}) {
  const period = input.period === 'weekly' ? 'weekly' : 'daily';
  const startTime = Number(input.startTime);
  const endTime = Number(input.endTime);
  let cursor = Number(input.cursor) || 0;
  const attempt = Math.max(0, Math.min(Number(input.attempt) || 0, MAX_ATTEMPTS));

  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime
    || !Number.isSafeInteger(cursor) || cursor < 0) {
    throw new TypeError('پارامترهای دسته گزارش معتبر نیستند.');
  }

  const recipients = await listReportRecipients(cursor, BATCH_SIZE);
  let processed = 0;
  const taskName = ctx?.task?.name || 'sendPerformanceReportBatch';

  for (const user of recipients) {
    try {
      await sendPerformanceReportForUser(user, { period, startTime, endTime });
      cursor = user.userId;
      processed += 1;
    } catch (error) {
      const retryAfter = Number(error?.parameters?.retry_after);
      if (Number.isFinite(retryAfter) && retryAfter > 0) {
        await tasks.enqueue(taskName, {
          period, startTime, endTime, cursor, attempt: 0,
        }, { delay: Math.min(retryAfter + 1, 86_400) });
        return { processed, deferred: true, reason: 'telegram_rate_limit' };
      }

      if (attempt < MAX_ATTEMPTS) {
        await tasks.enqueue(taskName, {
          period, startTime, endTime, cursor, attempt: attempt + 1,
        }, { delay: 30 * (attempt + 1) });
        return { processed, deferred: true, reason: 'temporary_failure' };
      }

      console.warn('Skipping report recipient after retries', user.userId, error?.message || error);
      cursor = user.userId;
      processed += 1;
    }
  }

  if (recipients.length === BATCH_SIZE) {
    await tasks.enqueue(taskName, {
      period, startTime, endTime, cursor, attempt: 0,
    });
  }
  return { processed, nextBatch: recipients.length === BATCH_SIZE };
}
