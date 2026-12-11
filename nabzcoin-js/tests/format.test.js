import test from 'node:test';
import assert from 'node:assert/strict';
import { digits, escapeHtml, formatNumber, formatPercent, formatPrice, ticker } from '../tgcloud/lib/format.js';

test('HTML formatter escapes dynamic text', () => {
  assert.equal(escapeHtml('<b>BTC & ETH</b>'), '&lt;b&gt;BTC &amp; ETH&lt;/b&gt;');
});

test('Persian digit conversion leaves non-digit characters unchanged', () => {
  assert.equal(digits('BTC/USDT 123.45', true), 'BTC/USDT ۱۲۳.۴۵');
});

test('number formatter handles invalid values safely', () => {
  assert.equal(formatNumber(Number.NaN), '—');
});

test('price formatter includes USD currency and legacy precision', () => {
  assert.equal(formatPrice(1234.5), '$1,234.50');
  assert.equal(formatPrice(0.123456), '$0.1235');
  assert.equal(formatPrice(0), '—');
  assert.equal(formatPrice(-10), '—');
});

test('percentage formatter includes an explicit plus sign for gains', () => {
  assert.equal(formatPercent(2.5), '+2.5%');
  assert.equal(formatPercent(-2.5), '-2.5%');
});

test('ticker normalizes and escapes symbols', () => {
  assert.equal(ticker('btc/usdt'), 'BTC/USDT');
  assert.equal(ticker('ETH'), 'ETH/USDT');
});
