import { tasks } from 'sdk';

export default async function () {
  await tasks.enqueue('checkPaperTrades', { cursor: 0 });
  return { enqueued: true };
}
