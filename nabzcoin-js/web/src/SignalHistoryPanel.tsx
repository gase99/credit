import { useEffect, useState } from 'react';
import { callEndpoint, hasServerlessBridge } from './telegram';

type Market = 'spot' | 'futures';
type HistoryRow = {
  id: number;
  market: Market;
  symbol: string;
  action: 'BUY' | 'LONG' | 'SHORT' | 'NO_ACTION';
  score: number;
  entry: number | null;
  stopLoss: number | null;
  takeProfit1: number | null;
  takeProfit2: number | null;
  engineVersion: string;
  createdAt: string | number | Date;
};

function price(value: number | null) {
  if (value === null || !Number.isFinite(value) || value <= 0) return '—';
  return '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: value >= 1 ? 3 : 7 }).format(value);
}

function label(action: HistoryRow['action']) {
  return action === 'BUY' ? 'خرید' : action === 'LONG' ? 'لانگ' : action === 'SHORT' ? 'شورت' : 'عدم اقدام';
}

function timestamp(value: string | number | Date) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export default function SignalHistoryPanel() {
  const [market, setMarket] = useState<Market>('spot');
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!hasServerlessBridge()) return () => { active = false; };
    setBusy(true);
    callEndpoint<HistoryRow[]>('getSignalHistory', { market, limit: 20 })
      .then((result) => { if (active) setRows(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'تاریخچه سیگنال دریافت نشد.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [market]);

  return (
    <section className="section-block signal-history-panel">
      <div className="section-heading">
        <div><p className="eyebrow">SIGNAL ARCHIVE</p><h2>تاریخچه سیگنال‌ها</h2></div>
        <span className="section-count">{busy ? '…' : rows.length + ' مورد'}</span>
      </div>
      <div className="binance-market-switch" role="group" aria-label="فیلتر تاریخچه">
        <button className={market === 'spot' ? 'selected' : ''} onClick={() => setMarket('spot')}>Spot</button>
        <button className={market === 'futures' ? 'selected' : ''} onClick={() => setMarket('futures')}>Futures</button>
      </div>
      {error && <p className="paper-error">{error}</p>}
      {rows.length ? (
        <div className="signal-history-list">
          {rows.map((row) => (
            <article className="signal-history-row" key={row.id}>
              <div className="signal-history-title">
                <b>{row.symbol}</b>
                <span className={row.action === 'SHORT' ? 'negative' : row.action === 'NO_ACTION' ? 'muted' : 'positive'}>{label(row.action)}</span>
              </div>
              <div className="signal-history-prices">
                <span>امتیاز <b>{row.score > 0 ? '+' : ''}{row.score}</b></span>
                <span>ورود <b>{price(row.entry)}</b></span>
                <span>SL <b>{price(row.stopLoss)}</b></span>
                <span>TP <b>{price(row.takeProfit1)}</b></span>
              </div>
              <small>{timestamp(row.createdAt)} · {row.engineVersion}</small>
            </article>
          ))}
        </div>
      ) : <p className="muted small-copy">{busy ? 'در حال دریافت تاریخچه…' : 'هنوز تاریخچه‌ای برای این بازار ذخیره نشده است.'}</p>}
    </section>
  );
}
