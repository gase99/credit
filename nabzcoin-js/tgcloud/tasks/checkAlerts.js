import { api } from 'sdk';
import { getTicker24h } from '../lib/binance.js';
import { claimAlert, getUser, listActiveAlerts, retryAlert } from '../lib/repository.js';
import { formatPrice, separator, ticker } from '../lib/format.js';

export default async function () {
  const active = await listActiveAlerts();
  if (!active.length) return { checked: 0, delivered: 0 };

  let snapshot;
  try {
    snapshot = await getTicker24h('spot');
  } catch (error) {
    console.warn('Binance alert snapshot unavailable:', error?.message || error);
    return { checked: active.length, delivered: 0, skipped: active.length };
  }
  if (snapshot.stale) {
    console.warn('Binance alert snapshot is stale; no alerts evaluated.');
    return { checked: active.length, delivered: 0, skipped: active.length, stale: true };
  }

  const prices = new Map(snapshot.tickers.map((item) => [
    item.symbol.replace(/USDT$/, ''),
    Number(item.lastPrice),
  ]));

  let delivered = 0;
  let triggered = 0;
  for (const alert of active) {
    const currentPrice = prices.get(alert.symbol);
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) continue;
    const target = Number(alert.targetPrice);
    const reached = alert.direction === 'above' ? currentPrice >= target : currentPrice <= target;
    if (!reached) continue;

    const user = await getUser(alert.userId);
    // Keep alerts active while notifications are disabled; the user may re-enable them later.
    if (!user || !user.notificationsEnabled) continue;
    if (!(await claimAlert(alert.id))) continue;
    triggered += 1;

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

  return { checked: active.length, triggered, delivered };
}
