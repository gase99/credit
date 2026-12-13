import { api } from 'sdk';
import { getTicker24h } from '../lib/binance.js';
import { closePaperTrade, listAllOpenPaperTrades } from '../lib/trading-repository.js';
import { getUser } from '../lib/repository.js';

const PAPER_FEE_RATE = Object.freeze({ spot: 0.001, futures: 0.0005 });

function format(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(number);
}

export default async function () {
  const trades = await listAllOpenPaperTrades(1000);
  if (!trades.length) return { checked: 0, closed: 0 };

  const snapshots = new Map();
  for (const market of ['spot', 'futures']) {
    if (!trades.some((trade) => trade.market === market)) continue;
    try {
      snapshots.set(market, await getTicker24h(market));
    } catch (error) {
      console.warn('Paper trade market snapshot unavailable', market, error?.message || error);
      snapshots.set(market, null);
    }
  }

  let closedCount = 0;
  for (const trade of trades) {
    const snapshot = snapshots.get(trade.market);
    if (!snapshot || snapshot.stale) continue;
    const ticker = snapshot.tickers.find((item) => item.symbol === trade.symbol);
    const current = Number(ticker?.lastPrice);
    if (!Number.isFinite(current) || current <= 0) continue;

    let reason = null;
    if (trade.side === 'long') {
      if (trade.stopLoss !== null && current <= Number(trade.stopLoss)) reason = 'stop_loss';
      else if (trade.takeProfit1 !== null && current >= Number(trade.takeProfit1)) reason = 'take_profit_1';
    } else {
      if (trade.stopLoss !== null && current >= Number(trade.stopLoss)) reason = 'stop_loss';
      else if (trade.takeProfit1 !== null && current <= Number(trade.takeProfit1)) reason = 'take_profit_1';
    }
    if (!reason) continue;

    try {
      const closed = await closePaperTrade({
        userId: trade.userId,
        tradeId: trade.id,
        exitPrice: current,
        exitFeeRate: PAPER_FEE_RATE[trade.market],
      });
      if (!closed) continue;
      closedCount += 1;

      const user = await getUser(trade.userId);
      if (user?.notificationsEnabled) {
        const pnl = Number(closed.realizedPnl);
        const label = reason === 'stop_loss' ? 'حد ضرر' : 'حد سود اول';
        await api.sendMessage({
          chat_id: trade.userId,
          text: [
            '<b>معامله آزمایشی بسته شد</b>',
            '<code>' + trade.symbol + '</code> · ' + (trade.side === 'long' ? 'لانگ' : 'شورت'),
            'علت: <b>' + label + '</b>',
            'قیمت خروج: <code>' + format(current) + ' USDT</code>',
            'سود/زیان خالص: <b>' + (pnl > 0 ? '+' : '') + format(pnl) + ' USDT</b>',
            '<i>این نتیجه شبیه‌سازی است و سفارش واقعی ارسال نشده است.</i>',
          ].join('\n'),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        });
      }
    } catch (error) {
      console.warn('Paper trade auto-close failed', trade.id, error?.message || error);
    }
  }

  return { checked: trades.length, closed: closedCount };
}
