import { EndpointError } from 'sdk';
import { getCoin, normalizeSymbol } from '../lib/coingecko.js';
import { createAlert, ensureUser } from '../lib/repository.js';

export default async function (input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');

  let symbol;
  const targetPrice = Number(input?.targetPrice);
  try {
    symbol = normalizeSymbol(input?.symbol);
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }
  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    throw new EndpointError('قیمت هشدار باید عددی مثبت باشد.');
  }

  try {
    const user = await ensureUser(telegramUser);
    const coin = await getCoin(symbol);
    const currentPrice = Number(coin.current_price);
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new Error('Market price is invalid');
    }
    const direction = targetPrice >= currentPrice ? 'above' : 'below';
    const alert = await createAlert(user.userId, symbol, targetPrice, direction);
    return { id: alert.id, symbol, targetPrice, direction };
  } catch (error) {
    console.error('Create alert endpoint failed:', error?.message || error);
    throw new EndpointError('ثبت هشدار انجام نشد. اطلاعات قیمت را بررسی کنید.');
  }
}
