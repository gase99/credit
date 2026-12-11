import { EndpointError } from 'sdk';
import { getTopCoins } from '../lib/coingecko.js';
import { getTopSignals } from '../lib/signals.js';
import { ensureUser, listAlerts, listBookmarks } from '../lib/repository.js';

export default async function (_input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام در دسترس نیست.');

  try {
    const user = await ensureUser(telegramUser);
    const [coins, signals, alerts, bookmarks] = await Promise.all([
      getTopCoins(10),
      getTopSignals(10),
      listAlerts(user.userId, 10),
      listBookmarks(user.userId),
    ]);

    return {
      user: {
        id: user.userId,
        firstName: user.firstName,
        digitStyle: user.digitStyle,
        notificationsEnabled: user.notificationsEnabled,
      },
      coins: coins.map((coin) => ({
        id: coin.id,
        symbol: String(coin.symbol || '').toUpperCase(),
        name: coin.name,
        price: Number(coin.current_price),
        change24h: Number(coin.price_change_percentage_24h || 0),
      })),
      signals,
      alerts,
      bookmarks: bookmarks.map((row) => row.symbol),
    };
  } catch (error) {
    console.error('Dashboard endpoint failed:', error?.message || error);
    throw new EndpointError('دریافت اطلاعات داشبورد انجام نشد. کمی بعد دوباره تلاش کنید.');
  }
}
