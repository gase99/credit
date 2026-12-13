import { EndpointError } from 'sdk';
import { getTicker24h } from '../lib/binance.js';
import { closePaperTrade, getPaperTrade } from '../lib/trading-repository.js';

const PAPER_FEE_RATE = Object.freeze({ spot: 0.001, futures: 0.0005 });

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  const tradeId = Number(input?.tradeId);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  if (!Number.isSafeInteger(tradeId) || tradeId <= 0) throw new EndpointError('شناسه معامله معتبر نیست.');

  try {
    const trade = await getPaperTrade(userId, tradeId);
    if (!trade || trade.status !== 'open') throw new EndpointError('معامله باز متعلق به شما پیدا نشد.');
    const snapshot = await getTicker24h(trade.market, trade.symbol);
    const ticker = snapshot.tickers[0];
    if (!ticker || !Number.isFinite(ticker.lastPrice) || ticker.lastPrice <= 0) {
      throw new EndpointError('قیمت فعلی برای بستن معامله در دسترس نیست.');
    }
    const closed = await closePaperTrade({
      userId,
      tradeId,
      exitPrice: ticker.lastPrice,
      exitFeeRate: PAPER_FEE_RATE[trade.market],
    });
    if (!closed) throw new EndpointError('این معامله قبلاً بسته شده یا دیگر باز نیست.');
    return { trade: closed, simulatedOnly: true, marketPrice: ticker.lastPrice };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Close paper trade failed:', error?.message || error);
    throw new EndpointError('بستن معامله آزمایشی انجام نشد.');
  }
}
