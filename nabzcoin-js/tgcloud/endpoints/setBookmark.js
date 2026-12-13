import { EndpointError } from 'sdk';
import { normalizeAssetSymbol } from '../lib/market-data.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { addBookmark, ensureUser, hasBookmark, removeBookmark } from '../lib/repository.js';

export default async function (input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('bookmark', telegramUser.id, 30);

  let symbol;
  try {
    symbol = normalizeAssetSymbol(input?.symbol);
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }

  const saved = Boolean(input?.saved);
  const user = await ensureUser(telegramUser);
  if (saved) await addBookmark(user.userId, symbol);
  else await removeBookmark(user.userId, symbol);
  return { symbol, saved: await hasBookmark(user.userId, symbol) };
}
