import { api } from 'sdk';
import { getCoin, getTopCoins, normalizeSymbol } from '../lib/coingecko.js';
import {
  addBookmark, createAlert, deactivateAlert, ensureUser,
  hasBookmark, listAlerts, listBookmarks, removeBookmark,
  setDigitStyle, setNotifications,
} from '../lib/repository.js';
import { getSignal, getTopSignals } from '../lib/signals.js';
import {
  alertConfirmationText, alertListKeyboard, alertListText, coinKeyboard,
  coinText, homeInlineKeyboard, marketKeyboard, marketText, pickerKeyboard,
  quickAlertKeyboard, settingsKeyboard, settingsText, signalKeyboard,
  signalText,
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

async function showMarket(query, user, forceRefresh = false) {
  const coins = await getTopCoins(10, forceRefresh);
  await edit(query, marketText(coins, user?.digitStyle === 'persian'), marketKeyboard());
}

async function showSignals(query, user, page = 0) {
  const signals = await getTopSignals(10);
  if (!signals.length) {
    await edit(query, 'در حال حاضر دادهٔ کندلی کافی برای تولید سیگنال معتبر وجود ندارد.\n<code>──────────</code>', homeInlineKeyboard());
    return;
  }
  const index = Math.max(0, Math.min(Number(page) || 0, signals.length - 1));
  const signal = signals[index];
  await edit(query, '<b>سیگنال‌های فعال · ' + (index + 1) + '/' + signals.length + '</b>\n\n' + signalText(signal, user?.digitStyle === 'persian'), signalKeyboard(signal.symbol, index, signals.length));
}

async function showCoin(query, user, rawSymbol) {
  const symbol = normalizeSymbol(rawSymbol);
  const [coin, signal, saved] = await Promise.all([
    getCoin(symbol),
    getSignal(symbol).catch(() => null),
    hasBookmark(user.userId, symbol),
  ]);
  await edit(query, coinText(coin, signal, user.digitStyle === 'persian'), coinKeyboard(symbol, saved));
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
      if (destination === 'market') return await showMarket(query, user);
      if (destination === 'signals') return await showSignals(query, user, 0);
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
      if (destination === 'help') return await edit(query, '<b>راهنمای نبض‌کوین</b>\n/signals · سیگنال‌ها\n/market · بازار\n/coin BTC · تحلیل رمزارز\n/alert BTC 65000 · هشدار قیمت\n/myalerts · مدیریت هشدارها\n/bookmarks · نشان‌شده‌ها\n/settings · تنظیمات\n<code>──────────</code>', homeInlineKeyboard());
    }

    if (data === 'market:refresh') return await showMarket(query, user, true);
    if (data === 'coin:pick') return await edit(query, 'رمزارز موردنظر را انتخاب کنید:', pickerKeyboard('coinpick'));
    if (data === 'alert:start') return await edit(query, 'برای کدام رمزارز هشدار ثبت کنیم؟', pickerKeyboard('alertpick'));

    if (/^signals:\d+$/.test(data)) return await showSignals(query, user, Number(data.split(':')[1]));
    if (/^coinpick:[A-Z0-9]{2,15}$/.test(data)) return await showCoin(query, user, data.split(':')[1]);

    if (/^bookmark:[A-Z0-9]{2,15}$/.test(data)) {
      const symbol = data.split(':')[1];
      const saved = await hasBookmark(user.userId, symbol);
      if (saved) await removeBookmark(user.userId, symbol);
      else await addBookmark(user.userId, symbol);
      const next = !saved;
      const coin = await getCoin(symbol);
      const signal = await getSignal(symbol).catch(() => null);
      return await edit(query, coinText(coin, signal, user.digitStyle === 'persian'), coinKeyboard(symbol, next));
    }

    if (/^alertpick:[A-Z0-9]{2,15}$/.test(data)) {
      const symbol = data.split(':')[1];
      const coin = await getCoin(symbol);
      return await edit(query, 'قیمت فعلی <code>' + symbol + '/USDT</code>: <code>' + String(coin.current_price) + '</code>\nدرصد تغییر هدف را انتخاب کنید:', quickAlertKeyboard(symbol));
    }

    if (/^alertquick:[A-Z0-9]{2,15}:(above|below):(2|5)$/.test(data)) {
      const [, symbol, direction, rawPercent] = data.split(':');
      const coin = await getCoin(symbol);
      const current = Number(coin?.current_price);
      if (!Number.isFinite(current) || current <= 0) {
        throw new Error('Market price is invalid');
      }
      const percentage = Number(rawPercent) / 100;
      const target = current * (direction === 'above' ? 1 + percentage : 1 - percentage);
      if (!Number.isFinite(target) || target <= 0) {
        throw new Error('Calculated alert price is invalid');
      }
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
      try {
        await answer(query, 'انجام درخواست ممکن نشد؛ کمی بعد دوباره تلاش کنید.');
      } catch {}
    }
    try {
      const safeMessage = error instanceof RangeError || error instanceof TypeError
        ? error.message
        : 'در دریافت اطلاعات مشکلی پیش آمد. لطفاً دوباره تلاش کنید.';
      await edit(query, safeMessage + '\n<code>──────────</code>', homeInlineKeyboard());
    } catch {}
  }
}
