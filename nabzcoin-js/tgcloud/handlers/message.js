import { api } from 'sdk';
import { getCoin, getTopCoins, normalizeSymbol } from '../lib/coingecko.js';
import {
  createAlert, ensureUser, listAlerts, listBookmarks,
} from '../lib/repository.js';
import { getSignal, getTopSignals } from '../lib/signals.js';
import {
  alertConfirmationText, alertListKeyboard, alertListText, coinKeyboard,
  coinText, helpText, homeInlineKeyboard, mainKeyboard, marketKeyboard,
  marketText, pickerKeyboard, settingsKeyboard, settingsText, signalKeyboard,
  signalText,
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
      const coins = await getTopCoins(10);
      return await send(chatId, marketText(coins, user.digitStyle === 'persian'), marketKeyboard());
    }

    if (command === '/signals') {
      const signals = await getTopSignals(10);
      if (!signals.length) {
        return await send(chatId, 'در حال حاضر دادهٔ کندلی کافی برای تولید سیگنال معتبر وجود ندارد.\n<code>──────────</code>', homeInlineKeyboard());
      }
      return await send(chatId, '<b>سیگنال‌های فعال · ۱/' + signals.length + '</b>\n\n' + signalText(signals[0], user.digitStyle === 'persian'), signalKeyboard(signals[0].symbol, 0, signals.length));
    }

    if (command === '/coin') {
      if (!parts[1]) return await send(chatId, 'رمزارز موردنظر را انتخاب کنید:', pickerKeyboard('coinpick'));
      const symbol = normalizeSymbol(parts[1]);
      const [coin, signal] = await Promise.all([
        getCoin(symbol),
        getSignal(symbol).catch(() => null),
      ]);
      const saved = (await listBookmarks(user.userId)).some((row) => row.symbol === symbol);
      return await send(chatId, coinText(coin, signal, user.digitStyle === 'persian'), coinKeyboard(symbol, saved));
    }

    if (command === '/alert') {
      if (parts.length === 1) return await send(chatId, 'برای کدام رمزارز هشدار ثبت کنیم؟', pickerKeyboard('alertpick'));
      if (parts.length !== 3) return await send(chatId, 'قالب دستور:\n<code>/alert BTC 65000</code>', homeInlineKeyboard());
      const symbol = normalizeSymbol(parts[1]);
      const target = parsePrice(parts[2]);
      const coin = await getCoin(symbol);
      const current = Number(coin?.current_price);
      if (!Number.isFinite(current) || current <= 0) throw new Error('Market price is invalid');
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
