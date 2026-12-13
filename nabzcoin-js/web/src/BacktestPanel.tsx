import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { callEndpoint, hasServerlessBridge } from './telegram';

type Market = 'spot' | 'futures';
type Interval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';
type BacktestMode = 'multi' | 'single';

type BacktestResult = {
  runId: number;
  market: Market;
  symbol: string;
  interval: Interval;
  candlesUsed: number;
  strategyVersion: string;
  simulatedOnly: boolean;
  noLookahead: boolean;
  initialCapital: number;
  finalEquity: number;
  netProfit: number;
  netReturnPercent: number;
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number | null;
  expectancy: number;
  maxDrawdownPercent: number;
  feesTotal: number;
};

type BacktestRun = {
  id: number;
  market: Market;
  symbol: string;
  interval: Interval;
  finalEquity: number | null;
  metrics: { netReturnPercent?: number; totalTrades?: number; winRate?: number; maxDrawdownPercent?: number };
  status: string;
};

function money(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}

function pct(value: number | undefined) {
  return value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(2) + '%';
}

export default function BacktestPanel() {
  const [market, setMarket] = useState<Market>('spot');
  const [mode, setMode] = useState<BacktestMode>('multi');
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [interval, setInterval] = useState<Interval>('1h');
  const [capital, setCapital] = useState('10000');
  const [limit, setLimit] = useState('250');
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [history, setHistory] = useState<BacktestRun[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadHistory() {
    if (!hasServerlessBridge()) return;
    const rows = await callEndpoint<BacktestRun[]>('getBacktestRuns', { limit: 5 });
    setHistory(rows);
  }

  useEffect(() => {
    loadHistory().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'دریافت تاریخچه بک‌تست ناموفق بود.'));
  }, []);

  async function execute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasServerlessBridge()) {
      setError('اجرای بک‌تست فقط داخل Mini App تلگرام فعال است.');
      return;
    }
    const pair = symbol.trim().toUpperCase().replace(/\s+/g, '');
    const virtualCapital = Number(capital);
    const candleLimit = Number(limit);
    if (!/^[A-Z0-9]{2,20}USDT$/.test(pair)) {
      setError('نماد را به شکل BTCUSDT وارد کنید.');
      return;
    }
    const maximumCandles = mode === 'multi' ? 250 : 500;
    if (!Number.isFinite(virtualCapital) || virtualCapital <= 0 || !Number.isInteger(candleLimit) || candleLimit < 100 || candleLimit > maximumCandles) {
      setError('سرمایه مجازی یا تعداد کندل‌ها معتبر نیست. برای حالت چندبازه‌ای حداکثر ۲۵۰ کندل قابل انتخاب است.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const endpoint = mode === 'multi' ? 'runMultiTimeframeBacktest' : 'runBacktest';
      const next = await callEndpoint<BacktestResult>(endpoint, {
        market, symbol: pair, interval: mode === 'multi' ? '1h' : interval,
        initialCapital: virtualCapital, limit: candleLimit,
      });
      setResult(next);
      await loadHistory();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'اجرای بک‌تست ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  if (!hasServerlessBridge()) {
    return (
      <section className="section-block backtest-panel">
        <div className="section-heading"><div><p className="eyebrow">STRATEGY TESTING</p><h2>بک‌تست و ارزیابی</h2></div></div>
        <p className="muted small-copy">بک‌تست با داده‌های تاریخی بایننس در نسخه متصل تلگرام اجرا می‌شود. سرمایهٔ این بخش مجازی است.</p>
      </section>
    );
  }

  return (
    <section className="section-block backtest-panel">
      <div className="section-heading"><div><p className="eyebrow">STRATEGY TESTING</p><h2>بک‌تست و ارزیابی</h2></div><span className="section-count">بدون سفارش واقعی</span></div>
      <form className="backtest-form" onSubmit={execute}>
        <div className="backtest-field-row">
          <label><span>روش بک‌تست</span><select value={mode} onChange={(event) => setMode(event.target.value as BacktestMode)}><option value="multi">هفت تایم‌فریم · موتور زنده</option><option value="single">تک تایم‌فریم · آزمایشی</option></select></label>
          <label><span>بازار</span><select value={market} onChange={(event) => setMarket(event.target.value as Market)}><option value="spot">Spot</option><option value="futures">Futures</option></select></label>
          <label><span>نماد</span><input value={symbol} onChange={(event) => setSymbol(event.target.value)} /></label>
          <label><span>تایم‌فریم اجرا</span><select value={interval} disabled={mode === 'multi'} onChange={(event) => setInterval(event.target.value as Interval)}>{(['1m', '5m', '15m', '1h', '4h', '1d', '1w'] as Interval[]).map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
        <div className="backtest-field-row">
          <label><span>سرمایه مجازی (USDT)</span><input value={capital} onChange={(event) => setCapital(event.target.value)} inputMode="decimal" /></label>
          <label><span>تعداد کندل تاریخی (۱۰۰ تا {mode === 'multi' ? '۲۵۰' : '۵۰۰'})</span><input value={limit} onChange={(event) => setLimit(event.target.value)} inputMode="numeric" /></label>
          <button type="submit" disabled={busy}>{busy ? 'در حال محاسبه…' : 'اجرای بک‌تست'}</button>
        </div>
      </form>
      {error && <div className="notice error-notice">{error}</div>}
      {result && (
        <article className="backtest-result">
          <div className="backtest-result-heading"><b>{result.symbol} · {result.market.toUpperCase()} · {result.interval}</b><span>#{result.runId}</span></div>
          <div className="backtest-primary-metrics">
            <div><span>بازده خالص</span><b className={result.netReturnPercent >= 0 ? 'positive' : 'negative'}>{pct(result.netReturnPercent)}</b></div>
            <div><span>ارزش نهایی</span><b>{money(result.finalEquity)}</b></div>
          </div>
          <div className="backtest-metric-grid">
            <div><span>تعداد معاملات</span><b>{result.totalTrades}</b></div>
            <div><span>نرخ برد</span><b>{pct(result.winRate)}</b></div>
            <div><span>حداکثر افت سرمایه</span><b>{pct(result.maxDrawdownPercent)}</b></div>
            <div><span>Profit Factor</span><b>{result.profitFactor === null ? '—' : result.profitFactor.toFixed(2)}</b></div>
            <div><span>سود خالص</span><b>{money(result.netProfit)}</b></div>
            <div><span>کارمزد شبیه‌سازی</span><b>{money(result.feesTotal)}</b></div>
          </div>
          <p className="backtest-disclaimer">نسخه استراتژی: {result.strategyVersion}. از {result.candlesUsed} کندل بسته‌شده استفاده شد. هزینه‌ها شامل کارمزد و لغزش فرضی هستند؛ funding، اهرم و liquidation شبیه‌سازی نمی‌شوند. {result.strategyVersion === 'multi-timeframe-v1' ? 'تصمیم‌ها با همان موتور هفت‌تایم‌فریمی زنده و فقط با کندل‌های بسته‌شده ساخته شده‌اند.' : 'این حالت تک‌بازه‌ای و برای مقایسه آزمایشی است.'}</p>
        </article>
      )}
      <div className="backtest-history">
        <div className="binance-subheading"><b>آخرین اجراها</b><span>{history.length} مورد</span></div>
        {history.length ? history.map((run) => (
          <div className="backtest-history-row" key={run.id}>
            <b>{run.symbol} · {run.market.toUpperCase()} · {run.interval}</b>
            <span>{pct(run.metrics?.netReturnPercent)}</span>
            <small>{run.status}</small>
          </div>
        )) : <p className="muted small-copy">هنوز بک‌تستی ثبت نشده است.</p>}
      </div>
    </section>
  );
}
