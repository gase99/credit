import { EndpointError } from 'sdk';
import { getMarketOverview } from '../lib/binance.js';
import { ensureUser, listAlerts, listBookmarks } from '../lib/repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

export default async function (_input, ctx) {
  const telegramUser = ctx?.initData?.user;
  if (!telegramUser?.id) throw new EndpointError('اطلاعات کاربر تلگرام در دسترس نیست.');
  await enforceRateLimit('dashboard', telegramUser.id, 20);

  try {
    const user = await ensureUser(telegramUser);
    const [market, alerts, bookmarks] = await Promise.all([
      getMarketOverview('spot'),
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
      coins: market.symbols.slice(0, 10).map((item) => ({
        id: item.symbol,
        symbol: item.symbol.replace(/USDT$/, ''),
        name: item.symbol.replace(/USDT$/, ''),
        price: item.lastPrice,
        change24h: item.priceChangePercent,
      })),
      signals: [],
      marketStale: market.stale,
      alerts,
      bookmarks: bookmarks.map((row) => row.symbol),
    };
  } catch (error) {
    console.error('Dashboard endpoint failed:', error?.message || error);
    throw new EndpointError('دریافت اطلاعات داشبورد انجام نشد. کمی بعد دوباره تلاش کنید.');
  }
}
