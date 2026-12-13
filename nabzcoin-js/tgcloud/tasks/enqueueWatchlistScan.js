import { tasks } from 'sdk';

export default async function () {
  await tasks.enqueue('scanWatchlistSignals', { market: 'spot', cursor: 0 });
  return { enqueued: true };
}
