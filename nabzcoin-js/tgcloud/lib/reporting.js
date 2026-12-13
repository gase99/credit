import { api } from 'sdk';
import {
  listClosedPaperTrades,
  listReportRecipients,
  saveUserReport,
} from './trading-repository.js';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function formatNumber(value, digits = 2, persian = false) {
  const formatted = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(Number.isFinite(Number(value)) ? Number(value) : 0);
  return persian ? formatted.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]) : formatted;
}

function summarize(trades) {
  const values = trades.map((trade) => Number(trade.realizedPnl)).filter(Number.isFinite);
  const wins = values.filter((value) => value > 0);
  const losses = values.filter((value) => value < 0);
  const netProfit = values.reduce((sum, value) => sum + value, 0);
  const grossProfit = wins.reduce((sum, value) => sum + value, 0);
  const grossLoss = Math.abs(losses.reduce((sum, value) => sum + value, 0));
  const fees = trades.reduce((sum, trade) => sum + (Number(trade.feesPaid) || 0), 0);
  const byMarket = {
    spot: values.reduce((sum, value, index) => sum + (trades[index]?.market === 'spot' ? value : 0), 0),
    futures: values.reduce((sum, value, index) => sum + (trades[index]?.market === 'futures' ? value : 0), 0),
  };
  return {
    totalTrades: values.length,
    wins: wins.length,
    losses: losses.length,
    winRate: values.length ? (wins.length / values.length) * 100 : 0,
    netProfit,
    grossProfit,
    grossLoss,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
    fees,
    averageTrade: values.length ? netProfit / values.length : 0,
    byMarket,
  };
}

export async function sendPerformanceReport({ period, startTime, endTime }) {
  if (period !== 'daily' && period !== 'weekly') throw new TypeError('دوره گزارش معتبر نیست.');
  const start = Number(startTime);
  const end = Number(endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new TypeError('بازه گزارش معتبر نیست.');

  const recipients = await listReportRecipients();
  let sent = 0;
  let failed = 0;
  for (const user of recipients) {
    try {
      const trades = await listClosedPaperTrades(user.userId, start, end);
      const metrics = summarize(trades);
      await saveUserReport({
        userId: user.userId,
        period,
        periodStart: start,
        periodEnd: end,
        payload: metrics,
      });

      const persian = user.digitStyle === 'persian';
      const periodLabel = period === 'daily' ? 'روزانه' : 'هفتگی';
      const profitPrefix = metrics.netProfit > 0 ? '+' : '';
      const profitFactor = metrics.profitFactor === null ? '—' : formatNumber(metrics.profitFactor, 2, persian);
      const body = [
        '<b>گزارش عملکرد آزمایشی نبض‌کوین · ' + periodLabel + '</b>',
        '<code>────────────────</code>',
        'تعداد معاملات بسته‌شده: <b>' + formatNumber(metrics.totalTrades, 0, persian) + '</b>',
        'معاملات سودده / زیان‌ده: <b>' + formatNumber(metrics.wins, 0, persian) + ' / ' + formatNumber(metrics.losses, 0, persian) + '</b>',
        'نرخ برد: <b>' + formatNumber(metrics.winRate, 1, persian) + '٪</b>',
        'سود و زیان خالص: <b>' + profitPrefix + formatNumber(metrics.netProfit, 2, persian) + ' USDT</b>',
        'میانگین هر معامله: <b>' + formatNumber(metrics.averageTrade, 2, persian) + ' USDT</b>',
        'Profit Factor: <b>' + profitFactor + '</b>',
        'کارمزد پرداخت‌شده در شبیه‌سازی: <b>' + formatNumber(metrics.fees, 2, persian) + ' USDT</b>',
        'Spot: <b>' + formatNumber(metrics.byMarket.spot, 2, persian) + '</b> · Futures: <b>' + formatNumber(metrics.byMarket.futures, 2, persian) + '</b>',
        '<code>────────────────</code>',
        '<i>این گزارش فقط معاملات آزمایشی را پوشش می‌دهد و نشان‌دهنده سود واقعی نیست.</i>',
      ].join('\n');
      await api.sendMessage({
        chat_id: user.userId,
        text: body,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });
      sent += 1;
    } catch (error) {
      failed += 1;
      console.warn('Performance report failed for user', user.userId, error?.message || error);
    }
  }
  return { period, recipients: recipients.length, sent, failed };
}
