import { EndpointError } from 'sdk';
import { normalizeAssetSymbol } from '../lib/market-data.js';
import { getTicker24h } from '../lib/binance.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { createAlert, ensureUser } from '../lib/repository.js';

export default async function (input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('alert_create', telegramUser.id, 10);

  let symbol;
  const targetPrice = Number(input?.targetPrice);
  try {
    symbol = normalizeAssetSymbol(input?.symbol).replace(/USDT$/, '');
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }
  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    throw new EndpointError('قیمت هشدار باید عددی مثبت باشد.');
  }

  try {
    const user = await ensureUser(telegramUser);
    const snapshot = await getTicker24h('spot', symbol + 'USDT');
    const currentPrice = Number(snapshot.tickers[0]?.lastPrice);
    if (snapshot.stale || !Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new Error('Binance market price is unavailable or stale');
    }
    const direction = targetPrice >= currentPrice ? 'above' : 'below';
    const alert = await createAlert(user.userId, symbol, targetPrice, direction);
    return { id: alert.id, symbol, targetPrice, direction };
  } catch (error) {
    console.error('Create alert endpoint failed:', error?.message || error);
    throw new EndpointError('ثبت هشدار انجام نشد. اطلاعات قیمت را بررسی کنید.');
  }
}
