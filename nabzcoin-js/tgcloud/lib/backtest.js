import { analyzeTimeframe, buildMultiTimeframeSignal } from './signal-engine.js';
import { normalizeMarketType, normalizePair, SUPPORTED_INTERVALS } from './market-data.js';

function validateCandles(input) {
  if (!Array.isArray(input) || input.length < 61) throw new TypeError('برای بک‌تست حداقل ۶۱ کندل لازم است.');
  const candles = input.map((item) => ({
    openTime: Number(item.openTime),
    closeTime: item.closeTime === undefined || item.closeTime === null ? null : Number(item.closeTime),
    open: Number(item.open),
    high: Number(item.high),
    low: Number(item.low),
    close: Number(item.close),
    volume: Number(item.volume),
  }));
  for (let index = 0; index < candles.length; index += 1) {
    const candle = candles[index];
    if (![candle.openTime, candle.open, candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite)
      || (candle.closeTime !== null && (!Number.isFinite(candle.closeTime) || candle.closeTime <= candle.openTime))
      || candle.open <= 0 || candle.high <= 0 || candle.low <= 0 || candle.close <= 0 || candle.volume < 0
      || candle.high < Math.max(candle.open, candle.close, candle.low)
      || candle.low > Math.min(candle.open, candle.close, candle.high)) {
      throw new TypeError('داده کندل برای بک‌تست معتبر نیست.');
    }
    if (index > 0 && candle.openTime <= candles[index - 1].openTime) {
      throw new TypeError('ترتیب زمانی کندل‌ها باید صعودی و بدون تکرار باشد.');
    }
  }
  return candles;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function closePosition(position, rawExit, feeRate, slippageRate, reason) {
  const exitPrice = position.side === 'long'
    ? rawExit * (1 - slippageRate)
    : rawExit * (1 + slippageRate);
  const grossPnl = position.side === 'long'
    ? (exitPrice - position.entryPrice) * position.quantity
    : (position.entryPrice - exitPrice) * position.quantity;
  const exitFee = exitPrice * position.quantity * feeRate;
  return {
    exitPrice,
    grossPnl,
    exitFee,
    netPnl: grossPnl - position.entryFee - exitFee,
    fees: position.entryFee + exitFee,
    reason,
  };
}

export function createIndicatorStrategy({ market = 'spot', threshold = 35 } = {}) {
  const type = normalizeMarketType(market);
  const minimumScore = clamp(Number(threshold) || 35, 20, 80);
  return function strategy(history) {
    const analysis = analyzeTimeframe(history);
    if (!analysis) return { action: 'NO_ACTION' };
    const { indicators } = analysis;
    let action = 'NO_ACTION';
    if (type === 'spot') {
      if (analysis.score >= minimumScore && indicators.ema50 > indicators.ema200 && indicators.close > indicators.ema20) {
        action = 'BUY';
      }
    } else if (analysis.score >= minimumScore) {
      action = 'LONG';
    } else if (analysis.score <= -minimumScore) {
      action = 'SHORT';
    }
    if (action === 'NO_ACTION') return { action, score: analysis.score };
    const entry = indicators.close;
    const risk = indicators.atr * 1.5;
    const direction = action === 'SHORT' ? -1 : 1;
    return {
      action,
      score: analysis.score,
      entry,
      stopLoss: entry - (direction * risk),
      takeProfit1: entry + (direction * risk * 1.5),
    };
  };
}

export function createMultiTimeframeStrategy({ market = 'spot', symbol, candlesByInterval } = {}) {
  const type = normalizeMarketType(market);
  const pair = normalizePair(symbol);
  if (!candlesByInterval || typeof candlesByInterval !== 'object') {
    throw new TypeError('داده هفت تایم‌فریم برای بک‌تست موجود نیست.');
  }
  for (const interval of SUPPORTED_INTERVALS) {
    if (!Array.isArray(candlesByInterval[interval]) || candlesByInterval[interval].length < 60) {
      throw new TypeError('تاریخچه کافی برای تایم‌فریم ' + interval + ' وجود ندارد.');
    }
  }

  return function strategy(history) {
    const lastClosedExecutionCandle = history[history.length - 1];
    if (!lastClosedExecutionCandle || !Number.isFinite(lastClosedExecutionCandle.closeTime)) {
      return { action: 'NO_ACTION' };
    }
    const asOf = lastClosedExecutionCandle.closeTime + 1;
    const analyses = {};
    for (const interval of SUPPORTED_INTERVALS) {
      const closed = candlesByInterval[interval]
        .filter((candle) => Number(candle.closeTime) < asOf)
        .slice(-250);
      const analysis = analyzeTimeframe(closed);
      if (!analysis) continue;
      analyses[interval] = { ...analysis, stale: false, closedCandles: true };
    }

    const signal = buildMultiTimeframeSignal({ market: type, symbol: pair, analyses });
    if (!signal.tradable) return { action: 'NO_ACTION', score: signal.score };
    return {
      action: signal.action,
      score: signal.score,
      entry: signal.entry,
      stopLoss: signal.stopLoss,
      takeProfit1: signal.takeProfit1,
    };
  };
}

export function runBacktest({
  candles: input,
  strategy,
  market = 'spot',
  initialCapital = 10_000,
  feeRate = 0.001,
  slippageRate = 0.0005,
  positionFraction = 0.1,
  minimumHistory = 60,
} = {}) {
  const type = normalizeMarketType(market);
  const candles = validateCandles(input);
  if (typeof strategy !== 'function') throw new TypeError('استراتژی بک‌تست باید تابع باشد.');
  const capital = Number(initialCapital);
  const fees = Number(feeRate);
  const slippage = Number(slippageRate);
  const allocation = Number(positionFraction);
  const minHistory = Number(minimumHistory);
  if (!Number.isFinite(capital) || capital <= 0) throw new TypeError('سرمایه مجازی باید مثبت باشد.');
  if (!Number.isFinite(fees) || fees < 0 || fees > 0.02) throw new TypeError('نرخ کارمزد خارج از محدوده است.');
  if (!Number.isFinite(slippage) || slippage < 0 || slippage > 0.02) throw new TypeError('لغزش قیمت خارج از محدوده است.');
  if (!Number.isFinite(allocation) || allocation <= 0 || allocation > 1) throw new TypeError('سهم سرمایه هر معامله باید بین صفر و یک باشد.');
  if (!Number.isInteger(minHistory) || minHistory < 60 || minHistory >= candles.length) throw new TypeError('حداقل تاریخچه برای بک‌تست معتبر نیست.');

  let equity = capital;
  let peak = capital;
  let maxDrawdown = 0;
  let position = null;
  let grossWins = 0;
  let grossLosses = 0;
  let feesTotal = 0;
  const trades = [];
  const equityCurve = [{ time: candles[minHistory - 1].openTime, equity: capital }];

  for (let index = minHistory; index < candles.length; index += 1) {
    const candle = candles[index];
    let exitedThisBar = false;

    if (position) {
      let exit = null;
      if (position.side === 'long') {
        if (candle.low <= position.stopLoss) exit = { price: position.stopLoss, reason: 'stop_loss' };
        else if (candle.high >= position.takeProfit) exit = { price: position.takeProfit, reason: 'take_profit' };
      } else {
        if (candle.high >= position.stopLoss) exit = { price: position.stopLoss, reason: 'stop_loss' };
        else if (candle.low <= position.takeProfit) exit = { price: position.takeProfit, reason: 'take_profit' };
      }

      if (exit) {
        const closed = closePosition(position, exit.price, fees, slippage, exit.reason);
        equity += closed.grossPnl - closed.exitFee;
        feesTotal += closed.exitFee;
        if (closed.netPnl > 0) grossWins += closed.netPnl;
        else if (closed.netPnl < 0) grossLosses += Math.abs(closed.netPnl);
        trades.push({
          side: position.side,
          entryTime: position.entryTime,
          exitTime: candle.openTime,
          entryPrice: position.entryPrice,
          exitPrice: closed.exitPrice,
          quantity: position.quantity,
          netPnl: closed.netPnl,
          fees: closed.fees,
          reason: closed.reason,
        });
        position = null;
        exitedThisBar = true;
      }
    }

    if (!position && !exitedThisBar && equity > 0) {
      // The strategy sees only bars that closed before this execution bar.
      const history = candles.slice(0, index);
      const signal = strategy(history);
      const action = signal?.action;
      const side = action === 'BUY' || action === 'LONG' ? 'long'
        : action === 'SHORT' ? 'short' : null;
      if (side && (type === 'futures' || side === 'long')) {
        const referenceEntry = Number(signal.entry);
        const stopReference = Number(signal.stopLoss);
        const targetReference = Number(signal.takeProfit1);
        const valid = [referenceEntry, stopReference, targetReference].every(Number.isFinite)
          && referenceEntry > 0 && stopReference > 0 && targetReference > 0
          && (side === 'long'
            ? stopReference < referenceEntry && targetReference > referenceEntry
            : stopReference > referenceEntry && targetReference < referenceEntry);
        if (valid) {
          const entryPrice = side === 'long'
            ? candle.open * (1 + slippage)
            : candle.open * (1 - slippage);
          const riskDistance = Math.abs(referenceEntry - stopReference);
          const rewardDistance = Math.abs(targetReference - referenceEntry);
          const stopLoss = side === 'long' ? entryPrice - riskDistance : entryPrice + riskDistance;
          const takeProfit = side === 'long' ? entryPrice + rewardDistance : entryPrice - rewardDistance;
          if (stopLoss > 0 && takeProfit > 0) {
            const notional = equity * allocation;
            const quantity = notional / entryPrice;
            const entryFee = notional * fees;
            equity -= entryFee;
            feesTotal += entryFee;
            position = {
              side, entryTime: candle.openTime, entryPrice, quantity,
              stopLoss, takeProfit, entryFee,
            };
          }
        }
      }
    }

    // If a position opens at this candle's open, evaluate its intrabar stop/target too.
    if (position && position.entryTime === candle.openTime) {
      let sameBarExit = null;
      if (position.side === 'long') {
        if (candle.low <= position.stopLoss) sameBarExit = { price: position.stopLoss, reason: 'stop_loss' };
        else if (candle.high >= position.takeProfit) sameBarExit = { price: position.takeProfit, reason: 'take_profit' };
      } else {
        if (candle.high >= position.stopLoss) sameBarExit = { price: position.stopLoss, reason: 'stop_loss' };
        else if (candle.low <= position.takeProfit) sameBarExit = { price: position.takeProfit, reason: 'take_profit' };
      }
      if (sameBarExit) {
        const closed = closePosition(position, sameBarExit.price, fees, slippage, sameBarExit.reason);
        equity += closed.grossPnl - closed.exitFee;
        feesTotal += closed.exitFee;
        if (closed.netPnl > 0) grossWins += closed.netPnl;
        else if (closed.netPnl < 0) grossLosses += Math.abs(closed.netPnl);
        trades.push({
          side: position.side,
          entryTime: position.entryTime,
          exitTime: candle.openTime,
          entryPrice: position.entryPrice,
          exitPrice: closed.exitPrice,
          quantity: position.quantity,
          netPnl: closed.netPnl,
          fees: closed.fees,
          reason: closed.reason,
        });
        position = null;
      }
    }

    let markedEquity = equity;
    if (position) {
      const unrealized = position.side === 'long'
        ? (candle.close - position.entryPrice) * position.quantity
        : (position.entryPrice - candle.close) * position.quantity;
      markedEquity += unrealized;
    }
    peak = Math.max(peak, markedEquity);
    if (peak > 0) maxDrawdown = Math.max(maxDrawdown, (peak - markedEquity) / peak);
    equityCurve.push({ time: candle.openTime, equity: markedEquity });
  }

  if (position) {
    const last = candles[candles.length - 1];
    const closed = closePosition(position, last.close, fees, slippage, 'end_of_data');
    equity += closed.grossPnl - closed.exitFee;
    feesTotal += closed.exitFee;
    if (closed.netPnl > 0) grossWins += closed.netPnl;
    else if (closed.netPnl < 0) grossLosses += Math.abs(closed.netPnl);
    trades.push({
      side: position.side,
      entryTime: position.entryTime,
      exitTime: last.openTime,
      entryPrice: position.entryPrice,
      exitPrice: closed.exitPrice,
      quantity: position.quantity,
      netPnl: closed.netPnl,
      fees: closed.fees,
      reason: closed.reason,
    });
    position = null;
    peak = Math.max(peak, equity);
    if (peak > 0) maxDrawdown = Math.max(maxDrawdown, (peak - equity) / peak);
    equityCurve[equityCurve.length - 1] = { time: last.openTime, equity };
  }

  const wins = trades.filter((trade) => trade.netPnl > 0).length;
  const losses = trades.filter((trade) => trade.netPnl < 0).length;
  const netProfit = equity - capital;
  const averageTrade = trades.length ? netProfit / trades.length : 0;
  return {
    market: type,
    strategyVersion: 'single-timeframe-indicator-v1',
    initialCapital: capital,
    finalEquity: equity,
    netProfit,
    netReturnPercent: (netProfit / capital) * 100,
    totalTrades: trades.length,
    wins,
    losses,
    winRate: trades.length ? (wins / trades.length) * 100 : 0,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : null,
    expectancy: averageTrade,
    averageWin: wins ? grossWins / wins : 0,
    averageLoss: losses ? -(grossLosses / losses) : 0,
    maxDrawdownPercent: maxDrawdown * 100,
    feesTotal,
    feeRate: fees,
    slippageRate: slippage,
    positionFraction: allocation,
    trades,
    equityCurve,
    noLookahead: true,
  };
}
