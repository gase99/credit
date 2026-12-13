import { useEffect, useState } from 'react';
import { callEndpoint, hasServerlessBridge } from './telegram';

type Signal = {
  signalId?: number | null;
  market: 'spot' | 'futures';
  symbol: string;
  action: 'BUY' | 'LONG' | 'SHORT' | 'NO_ACTION';
  tradable: boolean;
};

type PaperTrade = {
  id: number;
  market: 'spot' | 'futures';
  symbol: string;
  side: 'long' | 'short';
  entryPrice: number;
  quantity: number;
  stopLoss: number | null;
  takeProfit1: number | null;
  status: string;
  openedAt: string | number | Date;
};

function price(value: number | null) {
  if (value === null || !Number.isFinite(value) || value <= 0) return '—';
  return '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: value >= 1 ? 4 : 8 }).format(value);
}

export default function PaperTradingPanel({ signal }: { signal: Signal | null }) {
  const [trades, setTrades] = useState<PaperTrade[]>([]);
  const [quantity, setQuantity] = useState('0.001');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refresh() {
    if (!hasServerlessBridge()) return;
    const result = await callEndpoint<{ trades: PaperTrade[] }>('getPaperTrades', { status: 'open', limit: 30 });
    setTrades(result.trades || []);
  }

  useEffect(() => {
    refresh().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'دریافت معاملات آزمایشی ناموفق بود.'));
  }, []);

  async function openTrade() {
    if (!signal?.signalId || !signal.tradable) return;
    const size = Number(quantity);
    if (!Number.isFinite(size) || size <= 0) {
      setError('حجم معامله باید عددی مثبت باشد.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await callEndpoint('createPaperTrade', { signalId: signal.signalId, quantity: size });
      setMessage('معامله آزمایشی ثبت شد؛ هیچ سفارشی به بایننس ارسال نشده است.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت معامله آزمایشی ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function closeTrade(tradeId: number) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await callEndpoint('closePaperTrade', { tradeId });
      setMessage('معامله آزمایشی با قیمت فعلی بازار بسته شد.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'بستن معامله ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  if (!hasServerlessBridge()) {
    return <div className="paper-trading-note">معاملات آزمایشی پس از اتصال Mini App به ربات فعال می‌شوند؛ هیچ معامله واقعی انجام نمی‌شود.</div>;
  }

  return (
    <div className="paper-trading-panel">
      <div className="paper-trading-heading">
        <b>معاملات آزمایشی</b>
        <span>بدون پول واقعی</span>
      </div>
      {signal?.tradable && signal.signalId && (
        <div className="paper-open-form">
          <label>
            <span>حجم {signal.symbol.replace('USDT', '')}</span>
            <input value={quantity} onChange={(event) => setQuantity(event.target.value)} inputMode="decimal" />
          </label>
          <button onClick={openTrade} disabled={busy}>شروع معامله {signal.action === 'SHORT' ? 'شورت' : 'لانگ'}</button>
        </div>
      )}
      {error && <p className="paper-error">{error}</p>}
      {message && <p className="paper-success">{message}</p>}
      {trades.length ? (
        <div className="paper-trade-list">
          {trades.map((trade) => (
            <article className="paper-trade-row" key={trade.id}>
              <div>
                <b>{trade.symbol} · {trade.side === 'long' ? 'لانگ' : 'شورت'}</b>
                <small>{trade.market === 'spot' ? 'Spot' : 'Futures'} · {trade.quantity}</small>
              </div>
              <div className="paper-trade-price">
                <b>{price(trade.entryPrice)}</b>
                <small>ورود</small>
              </div>
              <button onClick={() => closeTrade(trade.id)} disabled={busy}>بستن</button>
            </article>
          ))}
        </div>
      ) : <p className="paper-trading-empty">معاملهٔ باز آزمایشی ندارید.</p>}
      <p className="paper-trading-disclaimer">کارمزد با نرخ فرضی شبیه‌سازی می‌شود. سود و زیان این بخش واقعی نیست و سفارش معاملاتی ارسال نمی‌شود.</p>
    </div>
  );
}
