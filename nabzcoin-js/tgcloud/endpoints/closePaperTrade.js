import { EndpointError } from 'sdk';
import { getFuturesPremium, getTicker24h } from '../lib/binance.js';
import { closePaperTrade, getPaperTrade } from '../lib/trading-repository.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

const PAPER_FEE_RATE = Object.freeze({ spot: 0.001, futures: 0.0005 });

export default async function (input, ctx) {
  const userId = Number(ctx?.initData?.user?.id);
  const tradeId = Number(input?.tradeId);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new EndpointError('اطلاعات کاربر تلگرام معتبر نیست.');
  await enforceRateLimit('paper_close', userId, 10);
  if (!Number.isSafeInteger(tradeId) || tradeId <= 0) throw new EndpointError('شناسه معامله معتبر نیست.');

  try {
    const trade = await getPaperTrade(userId, tradeId);
    if (!trade || trade.status !== 'open') throw new EndpointError('معامله باز متعلق به شما پیدا نشد.');
    let marketPrice;
    if (trade.market === 'futures') {
      const premium = await getFuturesPremium(trade.symbol);
      if (premium.stale) throw new EndpointError('قیمت Mark قدیمی است؛ بستن معامله را کمی بعد تکرار کنید.');
      marketPrice = premium.markPrice;
    } else {
      const snapshot = await getTicker24h('spot', trade.symbol);
      const ticker = snapshot.tickers[0];
      if (snapshot.stale) throw new EndpointError('قیمت Spot قدیمی است؛ بستن معامله را کمی بعد تکرار کنید.');
      marketPrice = Number(ticker?.lastPrice);
    }
    if (!Number.isFinite(marketPrice) || marketPrice <= 0) {
      throw new EndpointError('قیمت فعلی برای بستن معامله در دسترس نیست.');
    }
    const closed = await closePaperTrade({
      userId,
      tradeId,
      exitPrice: marketPrice,
      exitFeeRate: PAPER_FEE_RATE[trade.market],
    });
    if (!closed) throw new EndpointError('این معامله قبلاً بسته شده یا دیگر باز نیست.');
    return { trade: closed, simulatedOnly: true, marketPrice };
  } catch (error) {
    if (error instanceof EndpointError) throw error;
    console.error('Close paper trade failed:', error?.message || error);
    throw new EndpointError('بستن معامله آزمایشی انجام نشد.');
  }
}
