import { EndpointError } from 'sdk';
import { normalizeSymbol } from '../lib/coingecko.js';
import { addBookmark, ensureUser, hasBookmark, removeBookmark } from '../lib/repository.js';

export default async function (input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');

  let symbol;
  try {
    symbol = normalizeSymbol(input?.symbol);
  } catch {
    throw new EndpointError('نماد رمزارز معتبر نیست.');
  }

  const saved = Boolean(input?.saved);
  const user = await ensureUser(telegramUser);
  if (saved) await addBookmark(user.userId, symbol);
  else await removeBookmark(user.userId, symbol);
  return { symbol, saved: await hasBookmark(user.userId, symbol) };
}
