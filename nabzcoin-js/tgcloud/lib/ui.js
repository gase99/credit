import { formatNumber, formatPercent, formatPrice, separator, ticker } from './format.js';

export const LABELS = {
  signals: '📊 سیگنال‌های فعال',
  market: '💹 بازار',
  alerts: '🔔 هشدارها',
  settings: '⚙️ تنظیمات',
  help: 'ℹ️ راهنما',
  cancel: 'لغو',
  refresh: 'به‌روزرسانی',
  openSignals: 'مشاهده سیگنال‌ها',
  openMarket: 'نمای بازار',
  openAlerts: 'مشاهده هشدارها',
  createAlert: 'ثبت هشدار جدید',
  bookmarks: 'نشان‌شده‌ها',
  addBookmark: 'افزودن به نشان‌شده‌ها',
  removeBookmark: 'حذف از نشان‌شده‌ها',
  previous: '⬅️ قبلی',
  next: 'بعدی ➡️',
};

export const POPULAR_SYMBOLS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'TON', 'ADA'];

export function mainKeyboard() {
  return {
    keyboard: [
      [{ text: LABELS.signals }, { text: LABELS.market }],
      [{ text: LABELS.alerts }, { text: LABELS.settings }],
      [{ text: LABELS.bookmarks }, { text: LABELS.help }],
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: 'انتخاب رمزارز یا نوشتن دستور',
  };
}

export function homeInlineKeyboard() {
  return { inline_keyboard: [
    [{ text: LABELS.openSignals, callback_data: 'nav:signals' }, { text: LABELS.openMarket, callback_data: 'nav:market' }],
    [{ text: LABELS.createAlert, callback_data: 'alert:start' }, { text: LABELS.openAlerts, callback_data: 'nav:alerts' }],
    [{ text: LABELS.bookmarks, callback_data: 'nav:bookmarks' }, { text: LABELS.settings, callback_data: 'nav:settings' }],
  ] };
}

export function pickerKeyboard(prefix = 'coinpick') {
  const rows = [];
  for (let i = 0; i < POPULAR_SYMBOLS.length; i += 2) {
    rows.push(POPULAR_SYMBOLS.slice(i, i + 2).map((symbol) => ({
      text: symbol + '/USDT',
      callback_data: prefix + ':' + symbol,
    })));
  }
  rows.push([{ text: LABELS.cancel, callback_data: 'flow:cancel' }]);
  return { inline_keyboard: rows };
}

export function marketKeyboard() {
  return { inline_keyboard: [
    [{ text: LABELS.refresh, callback_data: 'market:refresh' }],
    [{ text: LABELS.openSignals, callback_data: 'nav:signals' }, { text: LABELS.createAlert, callback_data: 'alert:start' }],
  ] };
}

export function signalKeyboard(symbol, page = 0, total = 1) {
  const rows = [[{ text: symbol + '/USDT', callback_data: 'coinpick:' + symbol }]];
  const nav = [];
  if (page > 0) nav.push({ text: LABELS.previous, callback_data: 'signals:' + (page - 1) });
  if (page + 1 < total) nav.push({ text: LABELS.next, callback_data: 'signals:' + (page + 1) });
  if (nav.length) rows.push(nav);
  rows.push([{ text: LABELS.openMarket, callback_data: 'nav:market' }, { text: LABELS.openAlerts, callback_data: 'nav:alerts' }]);
  return { inline_keyboard: rows };
}

export function coinKeyboard(symbol, saved = false) {
  return { inline_keyboard: [
    [{ text: saved ? LABELS.removeBookmark : LABELS.addBookmark, callback_data: 'bookmark:' + symbol }],
    [{ text: LABELS.createAlert, callback_data: 'alertpick:' + symbol }],
    [{ text: LABELS.openMarket, callback_data: 'nav:market' }, { text: LABELS.openSignals, callback_data: 'nav:signals' }],
  ] };
}

export function quickAlertKeyboard(symbol) {
  return { inline_keyboard: [
    [{ text: '۲٪ بالاتر', callback_data: 'alertquick:' + symbol + ':above:2' }, { text: '۵٪ بالاتر', callback_data: 'alertquick:' + symbol + ':above:5' }],
    [{ text: '۲٪ پایین‌تر', callback_data: 'alertquick:' + symbol + ':below:2' }, { text: '۵٪ پایین‌تر', callback_data: 'alertquick:' + symbol + ':below:5' }],
    [{ text: LABELS.cancel, callback_data: 'flow:cancel' }],
  ] };
}

export function alertListKeyboard(rows) {
  const buttons = rows.slice(0, 10).map((alert) => [{
    text: 'حذف ' + alert.symbol,
    callback_data: 'alertdel:' + alert.id,
  }]);
  buttons.push([{ text: LABELS.createAlert, callback_data: 'alert:start' }]);
  return { inline_keyboard: buttons };
}

export function settingsKeyboard() {
  return { inline_keyboard: [
    [{ text: 'تغییر شیوه نمایش رقم‌ها', callback_data: 'settings:digits' }],
    [{ text: 'تغییر وضعیت اعلان‌ها', callback_data: 'settings:notifications' }],
    [{ text: LABELS.cancel, callback_data: 'flow:cancel' }],
  ] };
}

export function welcomeText() {
  return '<b>نبض‌کوین؛ نبض بازار رمزارز</b>\nنمایی روشن از بازار، تحلیل تکنیکال و هشدارهای قیمت.\n\nبرای شروع یکی از گزینه‌ها را انتخاب کنید.\n' + separator();
}

export function helpText() {
  return '<b>راهنمای نبض‌کوین</b>\n/start شروع ربات\n/signals سیگنال‌های تکنیکال\n/market نمای بازار\n/coin BTC تحلیل رمزارز\n/alert BTC 65000 ثبت هشدار قیمت\n/myalerts مدیریت هشدارها\n/bookmarks نشان‌شده‌ها\n/settings تنظیمات\n\nشاخص‌ها بر پایه کندل‌های بازار محاسبه می‌شوند؛ در نبود داده کافی، سیگنال قطعی نمایش داده نمی‌شود.\n' + separator();
}

export function marketText(coins, persian = false) {
  const lines = ['<b>نمای کلی بازار · ۱۰ رمزارز برتر</b>'];
  for (const coin of coins.slice(0, 10)) {
    const change = Number(coin.price_change_percentage_24h || 0);
    const trend = change > 0 ? '🟢 صعودی' : change < 0 ? '🔴 نزولی' : 'خنثی';
    lines.push('• <code>' + ticker(coin.symbol) + '</code> · <code>' + formatPrice(coin.current_price, persian) + '</code> · <code>' + formatPercent(change, persian) + '</code> · ' + trend);
  }
  lines.push(separator());
  return lines.join('\n');
}

export function coinText(coin, signal, persian = false) {
  const lines = ['<b>' + (signal?.direction === 'buy' ? '🟢 خرید / لانگ' : signal?.direction === 'sell' ? '🔴 فروش / شورت' : '📊 اطلاعات بازار') + ' · <code>' + ticker(coin.symbol) + '</code></b>'];
  lines.push('قیمت: <code>' + formatPrice(coin.current_price, persian) + '</code>');
  lines.push('تغییر ۲۴ساعته: <code>' + formatPercent(coin.price_change_percentage_24h, persian) + '</code>');
  if (signal) {
    if (signal.confidence >= 85) lines.push('⭐ سیگنال ویژه');
    lines.push('ورود: <code>' + formatPrice(signal.entry, persian) + '</code>');
    lines.push('هدف اول: <code>' + formatPrice(signal.target1, persian) + '</code> · هدف دوم: <code>' + formatPrice(signal.target2, persian) + '</code>');
    lines.push('حد ضرر: <code>' + formatPrice(signal.stopLoss, persian) + '</code>');
    lines.push('RSI واقعی: <code>' + formatNumber(signal.rsi, 2, persian) + '</code> · MACD: <code>' + formatNumber(signal.macd, 6, persian) + '</code>');
    lines.push('امتیاز تکنیکال: <code>' + formatNumber(signal.confidence, 0, persian) + '%</code> · تعداد کندل: <code>' + formatNumber(signal.candleCount, 0, persian) + '</code>');
  } else {
    lines.push('برای این رمزارز دادهٔ کافی جهت ساخت سیگنال معتبر وجود ندارد.');
  }
  lines.push(separator());
  return lines.join('\n');
}

export function signalText(signal, persian = false) {
  const side = signal.direction === 'buy' ? '🟢 خرید / لانگ' : '🔴 فروش / شورت';
  const featured = signal.confidence >= 85 ? '⭐ سیگنال ویژه\n' : '';
  return side + ' · <code>' + ticker(signal.symbol) + '</code>\n' + featured
    + 'قیمت: <code>' + formatPrice(signal.price, persian) + '</code>\n'
    + 'ورود: <code>' + formatPrice(signal.entry, persian) + '</code>\n'
    + 'هدف اول: <code>' + formatPrice(signal.target1, persian) + '</code> · هدف دوم: <code>' + formatPrice(signal.target2, persian) + '</code>\n'
    + 'حد ضرر: <code>' + formatPrice(signal.stopLoss, persian) + '</code>\n'
    + 'RSI: <code>' + formatNumber(signal.rsi, 2, persian) + '</code> · MACD: <code>' + formatNumber(signal.macd, 6, persian) + '</code>\n'
    + 'تغییر ۲۴ساعته: <code>' + formatPercent(signal.change24h, persian) + '</code> · امتیاز تکنیکال: <code>' + formatNumber(signal.confidence, 0, persian) + '%</code>\n'
    + separator();
}

export function settingsText(user) {
  const digitMode = user?.digitStyle === 'persian' ? 'فارسی' : 'لاتین';
  const notifications = user?.notificationsEnabled ? 'روشن' : 'خاموش';
  return '<b>تنظیمات نبض‌کوین</b>\nشیوه نمایش ارقام: <code>' + digitMode + '</code>\nاعلان‌ها: <code>' + notifications + '</code>\n' + separator();
}

export function alertListText(rows, persian = false) {
  if (!rows.length) return 'هنوز هشدار فعالی ثبت نکرده‌اید.\n' + separator();
  const lines = ['<b>هشدارهای فعال شما</b>'];
  for (const alert of rows) {
    const direction = alert.direction === 'above' ? 'بالاتر از' : 'پایین‌تر از';
    lines.push('• <code>' + ticker(alert.symbol) + '</code> ' + direction + ' <code>' + formatPrice(alert.targetPrice, persian) + '</code>');
  }
  lines.push(separator());
  return lines.join('\n');
}

export function alertConfirmationText(symbol, price, persian = false) {
  return '🔔 هشدار قیمت برای <code>' + ticker(symbol) + '</code> روی <code>' + formatPrice(price, persian) + '</code> ثبت شد.\n' + separator();
}
