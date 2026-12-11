const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function digits(value, persian = false) {
  const text = String(value);
  return persian
    ? text.replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)])
    : text;
}

export function formatNumber(value, decimals = 2, persian = false) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.max(0, Math.min(8, decimals)),
  }).format(number);
  return digits(formatted, persian);
}

export function formatPrice(value, persian = false) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '—';
  const decimals = number >= 1000 ? 2 : number >= 1 ? 4 : 8;
  return formatNumber(number, decimals, persian);
}

export function formatPercent(value, persian = false) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const sign = number > 0 ? '+' : '';
  return digits(sign + formatNumber(number, 2, false) + '%', persian);
}

export function ticker(symbol) {
  const raw = String(symbol ?? '').trim().toUpperCase().replace(/[^A-Z0-9/]/g, '');
  const base = (raw.split('/', 1)[0] || '').replace(/(USDT|USD)$/, '');
  return escapeHtml(base || 'UNKNOWN') + '/USDT';
}

export function separator() {
  return '<code>──────────</code>';
}
