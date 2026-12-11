function finiteSeries(values) {
  return values.map(Number).filter(Number.isFinite);
}

function ema(values, period) {
  if (values.length < period) return [];
  const multiplier = 2 / (period + 1);
  const output = [];
  let previous = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  output.push(previous);
  for (let index = period; index < values.length; index += 1) {
    previous = (values[index] - previous) * multiplier + previous;
    output.push(previous);
  }
  return output;
}

export function calculateRsi(closes, period = 14) {
  const values = finiteSeries(closes);
  if (values.length < period + 1) return null;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  let averageGain = gains / period;
  let averageLoss = losses / period;
  for (let i = period + 1; i < values.length; i += 1) {
    const change = values[i] - values[i - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
  }

  if (averageLoss === 0 && averageGain === 0) return 50;
  if (averageLoss === 0) return 100;
  if (averageGain === 0) return 0;
  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}

export function calculateMacd(closes) {
  const values = finiteSeries(closes);
  if (values.length < 35) return null;

  const fast = ema(values, 12);
  const slow = ema(values, 26);
  const offset = 26 - 12;
  const macdLine = slow.map((value, index) => fast[index + offset] - value);
  const signalLine = ema(macdLine, 9);
  if (signalLine.length === 0) return null;

  const macd = macdLine[macdLine.length - 1];
  const signal = signalLine[signalLine.length - 1];
  const previousMacd = macdLine[macdLine.length - 2];
  const previousSignal = signalLine[signalLine.length - 2];

  return {
    value: macd,
    signal,
    histogram: macd - signal,
    crossedUp: previousMacd <= previousSignal && macd > signal,
    crossedDown: previousMacd >= previousSignal && macd < signal,
  };
}

export function analyzeCandles(candles) {
  if (!Array.isArray(candles) || candles.length < 35) return null;
  const closes = candles
    .filter((candle) => Array.isArray(candle) && candle.length >= 5)
    .map((candle) => Number(candle[4]))
    .filter((value) => Number.isFinite(value) && value > 0);

  if (closes.length < 35) return null;
  const rsi = calculateRsi(closes);
  const macd = calculateMacd(closes);
  if (rsi === null || macd === null) return null;

  const lastPrice = closes[closes.length - 1];
  const previousPrice = closes[closes.length - 2];
  const change = previousPrice > 0 ? ((lastPrice - previousPrice) / previousPrice) * 100 : 0;
  const bullish = rsi < 35 || macd.crossedUp || (macd.histogram > 0 && rsi < 55);
  const bearish = rsi > 65 || macd.crossedDown || (macd.histogram < 0 && rsi > 45);
  const direction = bullish && !bearish ? 'buy' : bearish && !bullish ? 'sell' : 'neutral';

  const strength = Math.min(35, Math.abs(rsi - 50) * 0.7)
    + Math.min(30, Math.abs(macd.histogram / lastPrice) * 10000)
    + (macd.crossedUp || macd.crossedDown ? 15 : 0);
  const confidence = direction === 'neutral' ? 0 : Math.max(50, Math.min(94, Math.round(55 + strength)));

  return {
    price: lastPrice,
    change,
    rsi: Number(rsi.toFixed(2)),
    macd: Number(macd.value.toPrecision(6)),
    macdSignal: Number(macd.signal.toPrecision(6)),
    macdHistogram: Number(macd.histogram.toPrecision(6)),
    direction,
    confidence,
    candleCount: closes.length,
  };
}
