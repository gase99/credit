import { analyzeAdvancedCandles } from './advanced-indicators.js';
import { calculateMacd, calculateRsi } from './indicators.js';
import { SUPPORTED_INTERVALS, normalizeMarketType } from './market-data.js';

export const SIGNAL_ENGINE_VERSION = 'mtf-v1';

export const TIMEFRAME_WEIGHTS = Object.freeze({
  '1m': 0.05,
  '5m': 0.10,
  '15m': 0.15,
  '1h': 0.20,
  '4h': 0.20,
  '1d': 0.20,
  '1w': 0.10,
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

export function analyzeTimeframe(candles) {
  const advanced = analyzeAdvancedCandles(candles);
  if (!advanced) return null;
  const closes = candles.map((candle) => Number(Array.isArray(candle) ? candle[4] : candle.close));
  const rsi = calculateRsi(closes, 14);
  const macd = calculateMacd(closes);
  if (rsi === null || !macd) return null;

  let score = 0;
  const reasons = [];

  if (advanced.close > advanced.ema20) {
    score += 8;
    reasons.push('price_above_ema20');
  } else {
    score -= 8;
    reasons.push('price_below_ema20');
  }

  if (advanced.ema20 > advanced.ema50) {
    score += 15;
    reasons.push('ema20_above_ema50');
  } else {
    score -= 15;
    reasons.push('ema20_below_ema50');
  }

  if (advanced.ema200 !== null) {
    if (advanced.ema50 > advanced.ema200) {
      score += 12;
      reasons.push('ema50_above_ema200');
    } else {
      score -= 12;
      reasons.push('ema50_below_ema200');
    }
  }

  if (rsi >= 52 && rsi <= 68) score += 10;
  else if (rsi > 75) score -= 8;
  else if (rsi <= 30) score += 7;
  else if (rsi < 48) score -= 8;

  if (macd.histogram > 0) score += 10;
  else if (macd.histogram < 0) score -= 10;
  if (macd.crossedUp) score += 5;
  if (macd.crossedDown) score -= 5;

  const directional = advanced.adx.plusDi - advanced.adx.minusDi;
  if (advanced.adx.adx >= 25) {
    score += directional > 0 ? 8 : directional < 0 ? -8 : 0;
    reasons.push('adx_trend_confirmed');
  } else if (advanced.adx.adx < 18) {
    score *= 0.7;
    reasons.push('adx_weak_trend');
  }

  if (advanced.bands.percentB > 1.05) score -= 7;
  else if (advanced.bands.percentB < -0.05) score += 7;
  else if (advanced.bands.percentB >= 0.5) score += 3;
  else score -= 3;

  if (advanced.volumeRatio !== null && advanced.volumeRatio >= 1.25) {
    if (advanced.obv.change5 > 0) score += 5;
    else if (advanced.obv.change5 < 0) score -= 5;
    reasons.push('volume_confirmation');
  }

  return {
    score: round(clamp(score, -100, 100), 0),
    rsi: round(rsi),
    macd: {
      value: round(macd.value, 8),
      signal: round(macd.signal, 8),
      histogram: round(macd.histogram, 8),
      crossedUp: macd.crossedUp,
      crossedDown: macd.crossedDown,
    },
    indicators: advanced,
    reasons,
  };
}

export function buildMultiTimeframeSignal({ market, symbol, analyses }) {
  const type = normalizeMarketType(market);
  if (!analyses || typeof analyses !== 'object') return null;
  const missing = SUPPORTED_INTERVALS.filter((interval) => !analyses[interval]);
  if (missing.length) {
    return { market: type, symbol, action: 'NO_ACTION', score: 0, tradable: false, reason: 'insufficient_timeframes', missingTimeframes: missing, engineVersion: SIGNAL_ENGINE_VERSION };
  }

  let weightedScore = 0;
  let totalWeight = 0;
  const timeframeScores = {};
  for (const interval of SUPPORTED_INTERVALS) {
    const item = analyses[interval];
    const weight = TIMEFRAME_WEIGHTS[interval];
    const score = Number(item.score);
    if (!Number.isFinite(score) || item.stale === true || item.closedCandles === false) {
      return { market: type, symbol, action: 'NO_ACTION', score: 0, tradable: false, reason: 'invalid_or_stale_timeframe', missingTimeframes: [interval], engineVersion: SIGNAL_ENGINE_VERSION };
    }
    weightedScore += score * weight;
    totalWeight += weight;
    timeframeScores[interval] = round(score, 0);
  }

  const score = round(weightedScore / totalWeight, 0);
  const daily = timeframeScores['1d'];
  const weekly = timeframeScores['1w'];
  const bullishHigherTrend = daily >= 10 && weekly >= 0;
  const bearishHigherTrend = daily <= -10 && weekly <= 0;
  let action = 'NO_ACTION';

  if (type === 'spot') {
    if (score >= 32 && bullishHigherTrend) action = 'BUY';
  } else if (score >= 32 && bullishHigherTrend) {
    action = 'LONG';
  } else if (score <= -32 && bearishHigherTrend) {
    action = 'SHORT';
  }

  const oneHour = analyses['1h'].indicators;
  const entry = Number(oneHour?.close);
  const atr = Number(oneHour?.atr);
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(atr) || atr <= 0) {
    return { market: type, symbol, action: 'NO_ACTION', score, tradable: false, reason: 'invalid_risk_data', timeframeScores, engineVersion: SIGNAL_ENGINE_VERSION };
  }

  const risk = atr * 1.5;
  const direction = action === 'SHORT' ? -1 : 1;
  const active = action !== 'NO_ACTION';
  const stopLoss = entry - (direction * risk);
  const takeProfit1 = entry + (direction * risk * 1.5);
  const takeProfit2 = entry + (direction * risk * 3);
  if (active && [stopLoss, takeProfit1, takeProfit2].some((level) => !Number.isFinite(level) || level <= 0)) {
    return { market: type, symbol, action: 'NO_ACTION', score, tradable: false, reason: 'risk_levels_out_of_range', timeframeScores, engineVersion: SIGNAL_ENGINE_VERSION };
  }
  return {
    market: type,
    symbol,
    action,
    score,
    scoreMeaning: 'heuristic_score_not_probability',
    tradable: active,
    reason: active ? null : 'score_threshold_or_higher_timeframe_conflict',
    entry: active ? round(entry, 10) : null,
    stopLoss: active ? round(stopLoss, 10) : null,
    takeProfit1: active ? round(takeProfit1, 10) : null,
    takeProfit2: active ? round(takeProfit2, 10) : null,
    riskReward1: active ? 1.5 : null,
    riskReward2: active ? 3 : null,
    atr: round(atr, 10),
    timeframeScores,
    higherTimeframeAlignment: { daily, weekly, bullish: bullishHigherTrend, bearish: bearishHigherTrend },
    engineVersion: SIGNAL_ENGINE_VERSION,
    generatedAt: new Date().toISOString(),
  };
}
