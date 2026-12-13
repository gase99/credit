import { useEffect, useState } from 'react';
import { callEndpoint, hasServerlessBridge } from './telegram';

type Health = { service: string; status: 'ok' | 'degraded' | 'down'; latencyMs: number | null; checkedAt: string | number | Date };
type Report = {
  id: number;
  period: 'daily' | 'weekly';
  periodStart: string | number | Date;
  payload: { totalTrades?: number; netProfit?: number; winRate?: number; profitFactor?: number | null; fees?: number };
};

function money(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value) + ' USDT';
}

function serviceLabel(value: string) {
  return value === 'binance_spot' ? 'Binance Spot' : value === 'binance_usdm_futures' ? 'Binance Futures' : value;
}

function statusLabel(status: Health['status']) {
  return status === 'ok' ? 'سالم' : status === 'degraded' ? 'کند / ناپایدار' : 'قطع';
}

export default function ReportsPanel() {
  const [health, setHealth] = useState<Health[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!hasServerlessBridge()) return;
    let active = true;
    Promise.all([
      callEndpoint<Health[]>('getServiceHealth', {}),
      callEndpoint<Report[]>('getReports', { limit: 6 }),
    ]).then(([nextHealth, nextReports]) => {
      if (active) {
        setHealth(nextHealth);
        setReports(nextReports);
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'دریافت گزارش‌ها انجام نشد.');
    });
    return () => { active = false; };
  }, []);

  return (
    <section className="section-block reports-panel">
      <div className="section-heading"><div><p className="eyebrow">OPERATIONS & REPORTS</p><h2>گزارش و سلامت سرویس</h2></div></div>
      {error && <p className="paper-error">{error}</p>}
      <div className="service-health-list">
        {health.length ? health.map((item) => (
          <div className="service-health-row" key={item.service}>
            <span className={'health-dot ' + item.status}></span>
            <b>{serviceLabel(item.service)}</b>
            <span>{statusLabel(item.status)}</span>
            <small>{item.latencyMs === null ? '—' : item.latencyMs + ' ms'}</small>
          </div>
        )) : <p className="muted small-copy">{hasServerlessBridge() ? 'هنوز نتیجه پایش ثبت نشده است.' : 'وضعیت زنده سرویس‌ها پس از اتصال ربات نمایش داده می‌شود.'}</p>}
      </div>
      <div className="binance-subheading"><b>گزارش‌های ذخیره‌شده</b><span>{reports.length} مورد</span></div>
      {reports.length ? (
        <div className="saved-report-list">
          {reports.map((report) => (
            <article key={report.id} className="saved-report-row">
              <div><b>{report.period === 'daily' ? 'گزارش روزانه' : 'گزارش هفتگی'}</b><small>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(report.periodStart))}</small></div>
              <div><b className={(report.payload.netProfit || 0) >= 0 ? 'positive' : 'negative'}>{money(report.payload.netProfit)}</b><small>{report.payload.totalTrades || 0} معامله · نرخ برد {(report.payload.winRate || 0).toFixed(1)}٪</small></div>
            </article>
          ))}
        </div>
      ) : <p className="muted small-copy">با شروع معاملات آزمایشی، گزارش‌های روزانه و هفتگی اینجا ذخیره می‌شوند.</p>}
      <p className="backtest-disclaimer">گزارش‌ها فقط عملکرد معاملات آزمایشی را نشان می‌دهند. پایش خودکار با schedule اجرا می‌شود.</p>
    </section>
  );
}
