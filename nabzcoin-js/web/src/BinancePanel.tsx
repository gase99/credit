import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { callEndpoint, hasServerlessBridge } from './telegram';
import PaperTradingPanel from './PaperTradingPanel';

type Market = 'spot' | 'futures';
type Interval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';

type Ticker = {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  quoteVolume: number;
  count: number;
};

type Overview = {
  market: Market;
  stale: boolean;
  symbols: Ticker[];
  unavailable: string[];
};

type Candle = {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
};

type Signal = {
  market: Market;
  symbol: string;
  action: 'BUY' | 'LONG' | 'SHORT' | 'NO_ACTION';
  score: number;
  tradable: boolean;
  signalId?: number | null;
  reason?: string | null;
  entry?: number | null;
  stopLoss?: number | null;
  takeProfit1?: number | null;
  takeProfit2?: number | null;
  timeframeScores?: Record<Interval, number>;
  timeframeDetails?: Record<string, {
    rsi: number;
    score: number;
    candleCount: number;
    macd?: { histogram: number };
    indicators?: { adx?: { adx: number }; atrPercent?: number; volumeRatio?: number | null };
  }>;
  marketContext?: { markPrice?: number; indexPrice?: number; fundingRate?: number; lastPrice?: number; stale?: boolean };
};

const INTERVALS: Interval[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'];

function money(value?: number | null) {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return '—';
  return '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: value >= 1 ? 4 : 8 }).format(value);
}

function percent(value?: number) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  return (value > 0 ? '+' : '') + value.toFixed(2) + '%';
}

function actionLabel(action: Signal['action']) {
  if (action === 'BUY') return 'خرید';
  if (action === 'LONG') return 'لانگ';
  if (action === 'SHORT') return 'شورت';
  return 'عدم اقدام';
}

function Sparkline({ candles }: { candles: Candle[] }) {
  const values = candles.slice(-50).map((candle) => candle.close).filter(Number.isFinite);
  if (values.length < 2) return <div className="binance-chart-empty">دادهٔ نمودار کافی نیست</div>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 320;
    const y = 88 - ((value - min) / span) * 76;
    return x.toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
  return (
    <svg className="binance-sparkline" viewBox="0 0 320 96" role="img" aria-label="نمودار قیمت کندل‌های اخیر">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function BinancePanel() {
  const [market, setMarket] = useState<Market>('spot');
  const [interval, setInterval] = useState<Interval>('1h');
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [signal, setSignal] = useState<Signal | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(!hasServerlessBridge());

  useEffect(() => {
    let active = true;
    if (!hasServerlessBridge()) {
      setPreview(true);
      setOverview(null);
      return () => { active = false; };
    }
    setLoading(true);
    setError('');
    callEndpoint<Overview>('getBinanceMarket', { market })
      .then((result) => {
        if (active) {
          setOverview(result);
          setPreview(false);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'دریافت بازار بایننس ناموفق بود.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [market]);

  async function analyze(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    let pair = symbol.trim().toUpperCase().replace(/\s+/g, '');
    if (/^[A-Z0-9]{2,20}$/.test(pair) && !pair.endsWith('USDT')) pair += 'USDT';
    if (!/^[A-Z0-9]{2,20}USDT$/.test(pair)) {
      setError('نماد را به شکل BTC یا BTCUSDT وارد کنید.');
      return;
    }
    if (!hasServerlessBridge()) {
      setError('تحلیل زنده فقط داخل Mini App تلگرام در دسترس است.');
      return;
    }
    setLoading(true);
    setError('');
    setSymbol(pair);
    try {
      const [nextSignal, marketData] = await Promise.all([
        callEndpoint<Signal>('getBinanceSignal', { market, symbol: pair }),
        callEndpoint<{ candles: Candle[]; stale: boolean }>('getBinanceMarket', { market, symbol: pair, interval }),
      ]);
      setSignal(nextSignal);
      setCandles(marketData.candles || []);
      if (marketData.stale) setError('هشدار: دادهٔ کندلی از کش قدیمی آمده است؛ این داده برای صدور سیگنال قابل معامله پذیرفته نمی‌شود.');
    } catch (cause) {
      setSignal(null);
      setCandles([]);
      setError(cause instanceof Error ? cause.message : 'تحلیل بایننس انجام نشد.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="section-block binance-panel">
      <div className="section-heading">
        <div><p className="eyebrow">BINANCE SPOT & FUTURES</p><h2>موتور تحلیل چندبازه‌ای</h2></div>
        <span className="section-count">۷ تایم‌فریم</span>
      </div>

      <div className="binance-market-switch" role="group" aria-label="انتخاب بازار">
        <button className={market === 'spot' ? 'selected' : ''} onClick={() => { setMarket('spot'); setSignal(null); }}>Spot</button>
        <button className={market === 'futures' ? 'selected' : ''} onClick={() => { setMarket('futures'); setSignal(null); }}>USDⓈ-M Futures</button>
      </div>

      {preview && <p className="binance-preview-note">پیش‌نمایش رابط؛ دادهٔ زنده فقط داخل تلگرام دریافت می‌شود.</p>}
      {error && <div className="notice error-notice">{error}</div>}

      <form className="binance-controls" onSubmit={analyze}>
        <label>
          <span>نماد جفت‌ارز</span>
          <input value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="BTCUSDT" />
        </label>
        <label>
          <span>تایم‌فریم نمودار</span>
          <select value={interval} onChange={(event) => setInterval(event.target.value as Interval)}>
            {INTERVALS.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
        <button type="submit" disabled={loading}>{loading ? 'در حال تحلیل…' : 'تحلیل بازار'}</button>
      </form>

      {overview && (
        <div className="binance-watchlist">
          <div className="binance-subheading"><b>واچ‌لیست بایننس</b><span>{overview.symbols.length} جفت‌ارز</span></div>
          <div className="binance-ticker-grid">
            {overview.symbols.slice(0, 22).map((ticker) => (
              <button key={ticker.symbol} className="binance-ticker" onClick={() => setSymbol(ticker.symbol)}>
                <b>{ticker.symbol.replace('USDT', '')}</b>
                <strong>{money(ticker.lastPrice)}</strong>
                <small className={ticker.priceChangePercent >= 0 ? 'positive' : 'negative'}>{percent(ticker.priceChangePercent)}</small>
              </button>
            ))}
          </div>
          {overview.stale && <p className="binance-stale">اطلاعات فهرست بازار از کش قدیمی است.</p>}
        </div>
      )}

      {signal && (
        <article className="binance-signal-card">
          <div className="binance-signal-head">
            <div><span className="coin-symbol">{signal.symbol}</span><h3>{market === 'spot' ? 'Spot' : 'USDⓈ-M Futures'}</h3></div>
            <span className={'binance-action ' + (signal.action === 'NO_ACTION' ? 'neutral' : signal.action === 'SHORT' ? 'negative-action' : 'positive-action')}>
              {actionLabel(signal.action)}
            </span>
          </div>
          <div className="binance-score-line">
            <span>امتیاز ترکیبی تکنیکال</span>
            <strong>{signal.score > 0 ? '+' : ''}{signal.score}</strong>
          </div>
          <div className="binance-timeframe-grid">
            {INTERVALS.map((item) => (
              <div key={item}><span>{item}</span><b>{signal.timeframeScores?.[item] ?? '—'}</b></div>
            ))}
          </div>
          {signal.timeframeDetails?.['1h'] && (
            <div className="binance-indicator-grid">
              <div><span>RSI 1h</span><b>{signal.timeframeDetails['1h'].rsi.toFixed(1)}</b></div>
              <div><span>ADX 1h</span><b>{signal.timeframeDetails['1h'].indicators?.adx?.adx.toFixed(1) ?? '—'}</b></div>
              <div><span>ATR ٪</span><b>{signal.timeframeDetails['1h'].indicators?.atrPercent?.toFixed(2) ?? '—'}</b></div>
              <div><span>حجم نسبی</span><b>{signal.timeframeDetails['1h'].indicators?.volumeRatio?.toFixed(2) ?? '—'}×</b></div>
              <div><span>MACD Hist</span><b>{signal.timeframeDetails['1h'].macd?.histogram.toFixed(5) ?? '—'}</b></div>
            </div>
          )}
          {signal.market === 'futures' && signal.marketContext?.fundingRate !== undefined && (
            <p className="binance-funding-line">Mark Price: {money(signal.marketContext.markPrice)} · نرخ Funding: {(signal.marketContext.fundingRate * 100).toFixed(4)}٪</p>
          )}
          {signal.tradable ? (
            <div className="binance-risk-grid">
              <div><span>ورود</span><b>{money(signal.entry)}</b></div>
              <div><span>حد ضرر</span><b>{money(signal.stopLoss)}</b></div>
              <div><span>حد سود ۱</span><b>{money(signal.takeProfit1)}</b></div>
              <div><span>حد سود ۲</span><b>{money(signal.takeProfit2)}</b></div>
            </div>
          ) : <p className="binance-no-trade">شرایط کامل نیست؛ فعلاً معامله‌ای پیشنهاد نمی‌شود.</p>}
          <p className="binance-disclaimer">امتیاز الگوریتمی است، نه احتمال موفقیت. این خروجی سفارش واقعی ثبت نمی‌کند.</p>
          <PaperTradingPanel signal={signal} />
        </article>
      )}

      {candles.length > 1 && (
        <div className="binance-chart-card">
          <div className="binance-subheading"><b>{symbol} · {interval}</b><span>{candles.length} کندل بسته‌شده</span></div>
          <Sparkline candles={candles} />
          <div className="binance-chart-stats"><span>آخرین قیمت بسته‌شدن</span><b>{money(candles[candles.length - 1].close)}</b></div>
        </div>
      )}
    </section>
  );
}
