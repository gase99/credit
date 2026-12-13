import { api } from 'sdk';
import { normalizeAssetSymbol } from '../lib/market-data.js';
import { getMarketOverview, getTicker24h } from '../lib/binance.js';
import { getBinanceSignal } from '../lib/binance-signals.js';
import {
  addBookmark, createAlert, deactivateAlert, ensureUser,
  hasBookmark, listAlerts, listBookmarks, removeBookmark,
  setDigitStyle, setNotifications,
} from '../lib/repository.js';
import { listSignalHistory } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import {
  alertConfirmationText, alertListKeyboard, alertListText, binanceMarketText,
  binanceSignalText, coinKeyboard, homeInlineKeyboard, marketKeyboard,
  pickerKeyboard, quickAlertKeyboard, settingsKeyboard, settingsText,
  signalHistoryText,
} from '../lib/ui.js';

async function answer(query, text = '') {
  await api.answerCallbackQuery({
    callback_query_id: query.id,
    ...(text ? { text } : {}),
  });
}

async function edit(query, text, replyMarkup) {
  const message = query.message;
  if (!message?.chat?.id || !message?.message_id) return;
  await api.editMessageText({
    chat_id: message.chat.id,
    message_id: message.message_id,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

async function showMarket(query, user, market = 'spot') {
  await enforceRateLimit('binance_market', user.userId, 20);
  const snapshot = await getMarketOverview(market);
  const keyboard = market === 'futures'
    ? { inline_keyboard: [
        [{ text: 'به‌روزرسانی Futures', callback_data: 'futures:refresh' }],
        [{ text: 'نمای Spot', callback_data: 'nav:market' }, { text: 'تاریخچه سیگنال‌ها', callback_data: 'nav:signals' }],
      ] }
    : marketKeyboard();
  await edit(query, binanceMarketText(snapshot, user?.digitStyle === 'persian'), keyboard);
}

async function showSignals(query, user) {
  await enforceRateLimit('signal_history', user.userId, 30);
  const rows = await listSignalHistory({ limit: 10 });
  await edit(query, signalHistoryText(rows, user?.digitStyle === 'persian'), homeInlineKeyboard());
}

async function showCoin(query, user, rawSymbol) {
  await enforceRateLimit('binance_signal', user.userId, 4);
  const base = normalizeAssetSymbol(rawSymbol).replace(/USDT$/, '');
  const pair = base + 'USDT';
  const [signal, saved] = await Promise.all([
    getBinanceSignal({ market: 'spot', symbol: pair }),
    hasBookmark(user.userId, base),
  ]);
  await edit(query, binanceSignalText(signal, user.digitStyle === 'persian'), coinKeyboard(base, saved));
}

export default async function (query) {
  if (!query?.id || !query?.from?.id) return;
  let callbackAnswered = false;
  try {
    await answer(query);
    callbackAnswered = true;
    const user = await ensureUser(query.from);
    const data = String(query.data || '');

    if (data.startsWith('nav:')) {
      const destination = data.slice(4);
      if (destination === 'market') return await showMarket(query, user, 'spot');
      if (destination === 'futures') return await showMarket(query, user, 'futures');
      if (destination === 'signals') return await showSignals(query, user);
      if (destination === 'alerts') {
        const rows = await listAlerts(user.userId, 10);
        return await edit(query, alertListText(rows, user.digitStyle === 'persian'), alertListKeyboard(rows));
      }
      if (destination === 'bookmarks') {
        const rows = await listBookmarks(user.userId);
        const buttons = rows.slice(0, 20).map((row) => [{ text: row.symbol + '/USDT', callback_data: 'coinpick:' + row.symbol }]);
        buttons.push([{ text: 'انتخاب رمزارز', callback_data: 'coin:pick' }]);
        return await edit(query, rows.length ? '<b>رمزارزهای نشان‌شده</b>\n' + rows.map((row) => '• <code>' + row.symbol + '/USDT</code>').join('\n') + '\n<code>──────────</code>' : 'فهرست نشان‌شده‌ها خالی است.\n<code>──────────</code>', { inline_keyboard: buttons });
      }
      if (destination === 'settings') return await edit(query, settingsText(user), settingsKeyboard());
      if (destination === 'help') return await edit(query, '<b>راهنمای نبض‌کوین</b>\n/market · بازار Spot\n/futures · بازار آتی\n/signal BTC · تحلیل چندبازه‌ای\n/signals · تاریخچه سیگنال‌ها\n/alert BTC 65000 · هشدار قیمت\n/myalerts · مدیریت هشدارها\n/bookmarks · نشان‌شده‌ها\n/settings · تنظیمات\n<code>──────────</code>', homeInlineKeyboard());
    }

    if (data === 'market:refresh') return await showMarket(query, user, 'spot');
    if (data === 'futures:refresh') return await showMarket(query, user, 'futures');
    if (data === 'coin:pick') return await edit(query, 'رمزارز موردنظر را انتخاب کنید:', pickerKeyboard('coinpick'));
    if (data === 'alert:start') return await edit(query, 'برای کدام رمزارز هشدار ثبت کنیم؟', pickerKeyboard('alertpick'));

    if (/^coinpick:[A-Z0-9]{2,15}$/.test(data)) return await showCoin(query, user, data.split(':')[1]);

    if (/^bookmark:[A-Z0-9]{2,15}$/.test(data)) {
      await enforceRateLimit('binance_signal', user.userId, 4);
      const symbol = data.split(':')[1];
      const saved = await hasBookmark(user.userId, symbol);
      if (saved) await removeBookmark(user.userId, symbol);
      else await addBookmark(user.userId, symbol);
      const signal = await getBinanceSignal({ market: 'spot', symbol: symbol + 'USDT' });
      return await edit(query, binanceSignalText(signal, user.digitStyle === 'persian'), coinKeyboard(symbol, !saved));
    }

    if (/^alertpick:[A-Z0-9]{2,15}$/.test(data)) {
      await enforceRateLimit('binance_market', user.userId, 20);
      const symbol = data.split(':')[1];
      const snapshot = await getTicker24h('spot', symbol + 'USDT');
      const current = Number(snapshot.tickers[0]?.lastPrice);
      if (snapshot.stale || !Number.isFinite(current) || current <= 0) throw new Error('Binance price is unavailable or stale');
      return await edit(query, 'قیمت فعلی <code>' + symbol + '/USDT</code>: <code>' + String(current) + '</code>\nدرصد تغییر هدف را انتخاب کنید:', quickAlertKeyboard(symbol));
    }

    if (/^alertquick:[A-Z0-9]{2,15}:(above|below):(2|5)$/.test(data)) {
      await enforceRateLimit('alert_create', user.userId, 10);
      const [, symbol, direction, rawPercent] = data.split(':');
      const snapshot = await getTicker24h('spot', symbol + 'USDT');
      const current = Number(snapshot.tickers[0]?.lastPrice);
      if (snapshot.stale || !Number.isFinite(current) || current <= 0) throw new Error('Binance market price is unavailable or stale');
      const percentage = Number(rawPercent) / 100;
      const target = current * (direction === 'above' ? 1 + percentage : 1 - percentage);
      if (!Number.isFinite(target) || target <= 0) throw new Error('Calculated alert price is invalid');
      await createAlert(user.userId, symbol, target, direction);
      return await edit(query, alertConfirmationText(symbol, target, user.digitStyle === 'persian'), homeInlineKeyboard());
    }

    if (/^alertdel:\d+$/.test(data)) {
      const alertId = Number(data.split(':')[1]);
      await deactivateAlert(user.userId, alertId);
      const rows = await listAlerts(user.userId, 10);
      return await edit(query, alertListText(rows, user.digitStyle === 'persian'), alertListKeyboard(rows));
    }

    if (data === 'settings:digits') {
      const updated = await setDigitStyle(user.userId, user.digitStyle === 'persian' ? 'latin' : 'persian');
      return await edit(query, settingsText(updated), settingsKeyboard());
    }
    if (data === 'settings:notifications') {
      const updated = await setNotifications(user.userId, !user.notificationsEnabled);
      return await edit(query, settingsText(updated), settingsKeyboard());
    }
    if (data === 'flow:cancel') return await edit(query, 'عملیات لغو شد.\n<code>──────────</code>', homeInlineKeyboard());
  } catch (error) {
    console.error('Callback failed:', error?.message || error);
    if (!callbackAnswered) {
      try { await answer(query, 'انجام درخواست ممکن نشد؛ کمی بعد دوباره تلاش کنید.'); } catch {}
    }
    try {
      const safeMessage = error instanceof RangeError || error instanceof TypeError
        ? error.message
        : 'در دریافت اطلاعات مشکلی پیش آمد. لطفاً دوباره تلاش کنید.';
      await edit(query, safeMessage + '\n<code>──────────</code>', homeInlineKeyboard());
    } catch {}
  }
}
