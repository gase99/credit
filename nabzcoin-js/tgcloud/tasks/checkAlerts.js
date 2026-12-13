import { api } from 'sdk';
import { getCoin } from '../lib/coingecko.js';
import { claimAlert, getUser, listActiveAlerts, retryAlert } from '../lib/repository.js';
import { formatPrice, separator, ticker } from '../lib/format.js';

export default async function () {
  const active = await listActiveAlerts();
  if (!active.length) return { checked: 0, delivered: 0 };

  const snapshots = new Map();
  for (const alert of active) {
    if (!snapshots.has(alert.symbol)) {
      try {
        snapshots.set(alert.symbol, await getCoin(alert.symbol));
      } catch (error) {
        console.warn('Alert price unavailable for', alert.symbol, error?.message || 'market error');
        snapshots.set(alert.symbol, null);
      }
    }
  }

  let delivered = 0;
  for (const alert of active) {
    const coin = snapshots.get(alert.symbol);
    const currentPrice = Number(coin?.current_price);
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) continue;
    const target = Number(alert.targetPrice);
    const reached = alert.direction === 'above' ? currentPrice >= target : currentPrice <= target;
    if (!reached) continue;

    const user = await getUser(alert.userId);
    // Keep alerts active while notifications are disabled; the user may re-enable them later.
    if (!user || !user.notificationsEnabled) continue;
    if (!(await claimAlert(alert.id))) continue;

    const direction = alert.direction === 'above' ? 'به بالاتر از' : 'به پایین‌تر از';
    const persianDigits = user.digitStyle === 'persian';
    const text = `🔔 <b>هشدار قیمت فعال شد</b>
<code>${ticker(alert.symbol)}</code> ${direction} <code>${formatPrice(target, persianDigits)}</code> رسید.
قیمت فعلی: <code>${formatPrice(currentPrice, persianDigits)}</code>
${separator()}`;

    try {
      await api.sendMessage({
        chat_id: alert.userId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });
      delivered += 1;
    } catch (error) {
      await retryAlert(alert.id);
      console.warn('Alert delivery failed; alert reactivated', alert.id, error?.description || error?.message);
    }
  }

  return { checked: active.length, delivered };
}
