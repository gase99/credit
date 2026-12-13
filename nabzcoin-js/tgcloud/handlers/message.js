import { api } from 'sdk';
import { normalizeAssetSymbol } from '../lib/market-data.js';
import { getMarketOverview, getTicker24h } from '../lib/binance.js';
import { getBinanceSignal } from '../lib/binance-signals.js';
import { listSignalHistory } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import {
  createAlert, ensureUser, listAlerts, listBookmarks,
} from '../lib/repository.js';
import {
  alertConfirmationText, alertListKeyboard, alertListText, binanceMarketText,
  binanceSignalText, coinKeyboard, helpText, homeInlineKeyboard,
  mainKeyboard, marketKeyboard, pickerKeyboard, settingsKeyboard, settingsText,
  signalHistoryText,
} from '../lib/ui.js';

async function send(chatId, text, replyMarkup) {
  await api.sendMessage({
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

function parsePrice(value) {
  const latin = String(value ?? '')
    .replace(/[۰-۹٠-٩]/g, (digit) => {
      const index = '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit);
      return String(index >= 0 ? index : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit));
    })
    .replace(/[٬,]/g, '')
    .trim();
  const price = Number(latin);
  if (!Number.isFinite(price) || price <= 0) throw new TypeError('قیمت باید عددی مثبت باشد.');
  return price;
}

export default async function (message) {
  const rawText = typeof message?.text === 'string' ? message.text.trim() : '';
  const chatId = message?.chat?.id;
  if (!rawText || chatId === undefined || chatId === null || !message?.from?.id) return;

  try {
    const user = await ensureUser(message.from);
    const parts = rawText.split(/\s+/);
    const command = parts[0].startsWith('/')
      ? parts[0].split('@')[0].toLowerCase()
      : ({
          '📊 سیگنال‌های فعال': '/signals',
          '💹 بازار': '/market',
          '📉 بازار Futures': '/futures',
          '🔔 هشدارها': '/myalerts',
          '⚙️ تنظیمات': '/settings',
          'ℹ️ راهنما': '/help',
          'نشان‌شده‌ها': '/bookmarks',
        })[rawText] || '';

    if (command === '/start') {
      await send(chatId, '<b>نبض‌کوین؛ نبض بازار رمزارز</b>\nنمایی روشن از بازار، تحلیل تکنیکال و هشدارهای قیمت.\n\nبرای شروع یکی از گزینه‌های زیر را انتخاب کنید.\n<code>──────────</code>', homeInlineKeyboard());
      return await send(chatId, 'منوی اصلی برای دسترسی سریع فعال شد.', mainKeyboard());
    }

    if (command === '/help') return await send(chatId, helpText(), homeInlineKeyboard());

    if (command === '/market') {
      await enforceRateLimit('binance_market', user.userId, 20);
      const snapshot = await getMarketOverview('spot');
      return await send(chatId, binanceMarketText(snapshot, user.digitStyle === 'persian'), marketKeyboard());
    }

    if (command === '/futures') {
      await enforceRateLimit('binance_market', user.userId, 20);
      const snapshot = await getMarketOverview('futures');
      return await send(chatId, binanceMarketText(snapshot, user.digitStyle === 'persian'), {
        inline_keyboard: [
          [{ text: 'به‌روزرسانی Futures', callback_data: 'futures:refresh' }],
          [{ text: 'نمای Spot', callback_data: 'nav:market' }, { text: 'تاریخچه سیگنال‌ها', callback_data: 'nav:signals' }],
        ],
      });
    }

    if (command === '/signals') {
      await enforceRateLimit('signal_history', user.userId, 30);
      const rows = await listSignalHistory({ limit: 10 });
      return await send(chatId, signalHistoryText(rows, user.digitStyle === 'persian'), homeInlineKeyboard());
    }

    if (command === '/signal') {
      await enforceRateLimit('binance_signal', user.userId, 4);
      if (!parts[1]) return await send(chatId, 'قالب دستور:\n<code>/signal BTC</code> یا <code>/signal ETH futures</code>', homeInlineKeyboard());
      const rawPair = parts[1].toUpperCase().endsWith('USDT') ? parts[1] : parts[1] + 'USDT';
      const market = parts[2]?.toLowerCase() === 'futures' ? 'futures' : 'spot';
      const signal = await getBinanceSignal({ market, symbol: rawPair });
      return await send(chatId, binanceSignalText(signal, user.digitStyle === 'persian'), homeInlineKeyboard());
    }

    if (command === '/coin') {
      if (!parts[1]) return await send(chatId, 'رمزارز موردنظر را انتخاب کنید:', pickerKeyboard('coinpick'));
      await enforceRateLimit('binance_signal', user.userId, 4);
      const symbol = normalizeAssetSymbol(parts[1]).replace(/USDT$/, '');
      const [signal, bookmarks] = await Promise.all([
        getBinanceSignal({ market: 'spot', symbol: symbol + 'USDT' }),
        listBookmarks(user.userId),
      ]);
      const saved = bookmarks.some((row) => row.symbol === symbol);
      return await send(chatId, binanceSignalText(signal, user.digitStyle === 'persian'), coinKeyboard(symbol, saved));
    }

    if (command === '/alert') {
      if (parts.length === 1) return await send(chatId, 'برای کدام رمزارز هشدار ثبت کنیم؟', pickerKeyboard('alertpick'));
      if (parts.length !== 3) return await send(chatId, 'قالب دستور:\n<code>/alert BTC 65000</code>', homeInlineKeyboard());
      await enforceRateLimit('alert_create', user.userId, 10);
      const symbol = normalizeAssetSymbol(parts[1]);
      const target = parsePrice(parts[2]);
      const snapshot = await getTicker24h('spot', symbol + 'USDT');
      const current = Number(snapshot.tickers[0]?.lastPrice);
      if (snapshot.stale || !Number.isFinite(current) || current <= 0) throw new Error('Binance price is unavailable or stale');
      const direction = target >= current ? 'above' : 'below';
      await createAlert(user.userId, symbol, target, direction);
      return await send(chatId, alertConfirmationText(symbol, target, user.digitStyle === 'persian'), homeInlineKeyboard());
    }

    if (command === '/myalerts') {
      const rows = await listAlerts(user.userId, 10);
      return await send(chatId, alertListText(rows, user.digitStyle === 'persian'), alertListKeyboard(rows));
    }

    if (command === '/bookmarks') {
      const rows = await listBookmarks(user.userId);
      const buttons = rows.slice(0, 20).map((row) => [{ text: row.symbol + '/USDT', callback_data: 'coinpick:' + row.symbol }]);
      buttons.push([{ text: 'انتخاب رمزارز', callback_data: 'coin:pick' }]);
      return await send(chatId, rows.length ? '<b>رمزارزهای نشان‌شده</b>\n' + rows.map((row) => '• <code>' + row.symbol + '/USDT</code>').join('\n') + '\n<code>──────────</code>' : 'فهرست نشان‌شده‌ها خالی است.\n<code>──────────</code>', { inline_keyboard: buttons });
    }

    if (command === '/settings') return await send(chatId, settingsText(user), settingsKeyboard());

    if (command) return await send(chatId, 'این دستور شناخته نشد. برای راهنما /help را بفرستید.', homeInlineKeyboard());
  } catch (error) {
    console.error('Message handler failed:', error?.message || error);
    const safeMessage = error instanceof RangeError || error instanceof TypeError
      ? error.message
      : 'دریافت اطلاعات با مشکل روبه‌رو شد. لطفاً کمی بعد دوباره تلاش کنید.';
    return await send(chatId, safeMessage + '\n<code>──────────</code>', homeInlineKeyboard());
  }
}
