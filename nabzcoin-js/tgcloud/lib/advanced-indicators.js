function candlesOf(input) {
  if (!Array.isArray(input)) return [];
  return input.map((item) => {
    if (Array.isArray(item)) {
      return { high: Number(item[2]), low: Number(item[3]), close: Number(item[4]), volume: Number(item[5]) };
    }
    return {
      high: Number(item?.high),
      low: Number(item?.low),
      close: Number(item?.close),
      volume: Number(item?.volume),
    };
  }).filter((candle) => (
    [candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite)
    && candle.high > 0 && candle.low > 0 && candle.close > 0 && candle.volume >= 0
    && candle.high >= Math.max(candle.low, candle.close)
    && candle.low <= Math.min(candle.high, candle.close)
  ));
}

export function emaSeries(values, period) {
  const input = values.map(Number);
  if (!Number.isInteger(period) || period < 1 || input.length < period || !input.every(Number.isFinite)) {
    return [];
  }
  const output = Array(input.length).fill(null);
  const multiplier = 2 / (period + 1);
  let previous = input.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  output[period - 1] = previous;
  for (let index = period; index < input.length; index += 1) {
    previous += (input[index] - previous) * multiplier;
    output[index] = previous;
  }
  return output;
}

export function sma(values, period) {
  const input = values.map(Number);
  if (!Number.isInteger(period) || period < 1 || input.length < period || !input.every(Number.isFinite)) return null;
  return input.slice(-period).reduce((sum, value) => sum + value, 0) / period;
}

export function bollingerBands(closes, period = 20, multiplier = 2) {
  const input = closes.map(Number);
  if (!Number.isInteger(period) || period < 2 || input.length < period || !input.every(Number.isFinite)) return null;
  const sample = input.slice(-period);
  const middle = sample.reduce((sum, value) => sum + value, 0) / period;
  const variance = sample.reduce((sum, value) => sum + ((value - middle) ** 2), 0) / period;
  const deviation = Math.sqrt(variance);
  const upper = middle + multiplier * deviation;
  const lower = middle - multiplier * deviation;
  const close = input[input.length - 1];
  return {
    upper, middle, lower,
    bandwidth: middle !== 0 ? (upper - lower) / middle : null,
    percentB: upper !== lower ? (close - lower) / (upper - lower) : 0.5,
  };
}

export function averageTrueRange(input, period = 14) {
  const candles = candlesOf(input);
  if (!Number.isInteger(period) || period < 1 || candles.length < period + 1) return null;
  const trueRanges = [];
  for (let index = 1; index < candles.length; index += 1) {
    const current = candles[index];
    const previousClose = candles[index - 1].close;
    trueRanges.push(Math.max(
      current.high - current.low,
      Math.abs(current.high - previousClose),
      Math.abs(current.low - previousClose),
    ));
  }
  let value = trueRanges.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  for (let index = period; index < trueRanges.length; index += 1) {
    value = ((value * (period - 1)) + trueRanges[index]) / period;
  }
  return value;
}

export function averageDirectionalIndex(input, period = 14) {
  const candles = candlesOf(input);
  if (!Number.isInteger(period) || period < 2 || candles.length < (period * 2) + 1) return null;

  const trueRanges = [];
  const plusMoves = [];
  const minusMoves = [];
  for (let index = 1; index < candles.length; index += 1) {
    const current = candles[index];
    const previous = candles[index - 1];
    const upMove = current.high - previous.high;
    const downMove = previous.low - current.low;
    trueRanges.push(Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close),
    ));
    plusMoves.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusMoves.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }

  let tr = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0);
  let plus = plusMoves.slice(0, period).reduce((sum, value) => sum + value, 0);
  let minus = minusMoves.slice(0, period).reduce((sum, value) => sum + value, 0);
  const dx = [];

  for (let index = period - 1; index < trueRanges.length; index += 1) {
    if (index >= period) {
      tr = tr - (tr / period) + trueRanges[index];
      plus = plus - (plus / period) + plusMoves[index];
      minus = minus - (minus / period) + minusMoves[index];
    }
    const plusDi = tr > 0 ? (100 * plus) / tr : 0;
    const minusDi = tr > 0 ? (100 * minus) / tr : 0;
    const denominator = plusDi + minusDi;
    dx.push({
      value: denominator > 0 ? (100 * Math.abs(plusDi - minusDi)) / denominator : 0,
      plusDi,
      minusDi,
    });
  }

  if (dx.length < period) return null;
  let adx = dx.slice(0, period).reduce((sum, item) => sum + item.value, 0) / period;
  for (let index = period; index < dx.length; index += 1) {
    adx = ((adx * (period - 1)) + dx[index].value) / period;
  }
  const latest = dx[dx.length - 1];
  return { adx, plusDi: latest.plusDi, minusDi: latest.minusDi };
}

export function onBalanceVolume(input) {
  const candles = candlesOf(input);
  if (candles.length < 2) return null;
  const values = [0];
  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1].close;
    const current = candles[index];
    const delta = current.close > previous ? current.volume
      : current.close < previous ? -current.volume : 0;
    values.push(values[values.length - 1] + delta);
  }
  const recent = values.slice(-6);
  return {
    value: values[values.length - 1],
    change5: recent.length > 1 ? recent[recent.length - 1] - recent[0] : 0,
  };
}

export function volumeRatio(input, period = 20) {
  const candles = candlesOf(input);
  if (candles.length < period + 1) return null;
  const previous = candles.slice(-(period + 1), -1).map((candle) => candle.volume);
  const average = previous.reduce((sum, value) => sum + value, 0) / period;
  const current = candles[candles.length - 1].volume;
  return average > 0 ? current / average : null;
}

export function analyzeAdvancedCandles(input) {
  const candles = candlesOf(input);
  if (candles.length < 60) return null;
  const closes = candles.map((candle) => candle.close);
  const last = closes[closes.length - 1];
  const ema20Series = emaSeries(closes, 20);
  const ema50Series = emaSeries(closes, 50);
  const ema200Series = emaSeries(closes, 200);
  const ema20 = ema20Series.at(-1);
  const ema50 = ema50Series.at(-1);
  const ema200 = ema200Series.at(-1);
  const bands = bollingerBands(closes, 20, 2);
  const atr = averageTrueRange(candles, 14);
  const adx = averageDirectionalIndex(candles, 14);
  const obv = onBalanceVolume(candles);
  const volume = volumeRatio(candles, 20);
  if (![ema20, ema50, bands, atr, adx, obv].every((value) => value !== null && value !== undefined)) return null;

  return {
    close: last,
    ema20, ema50, ema200: Number.isFinite(ema200) ? ema200 : null,
    sma20: sma(closes, 20),
    bands,
    atr,
    atrPercent: (atr / last) * 100,
    adx,
    obv,
    volumeRatio: volume,
    candleCount: candles.length,
  };
}
