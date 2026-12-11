import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AppRoot } from '@telegram-apps/telegram-ui';
import {
  callEndpoint,
  hasServerlessBridge,
  initializeTelegram,
} from './telegram';

type UserPreferences = {
  id: number;
  firstName: string;
  digitStyle: 'latin' | 'persian';
  notificationsEnabled: boolean;
};

type MarketCoin = {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change24h: number;
};

type Signal = {
  symbol: string;
  direction: 'buy' | 'sell' | 'neutral';
  price: number;
  entry: number;
  target1: number;
  target2: number;
  stopLoss: number;
  rsi: number;
  macd: number;
  confidence: number;
  change24h: number;
  candleCount: number;
};

type PriceAlert = {
  id: number;
  symbol: string;
  targetPrice: number;
  direction: 'above' | 'below';
};

type Dashboard = {
  user: UserPreferences;
  coins: MarketCoin[];
  signals: Signal[];
  alerts: PriceAlert[];
  bookmarks: string[];
};

type CoinDetails = {
  coin: MarketCoin;
  signal: Signal | null;
  saved: boolean;
};

const DEMO: Dashboard = {
  user: { id: 0, firstName: 'پیش‌نمایش', digitStyle: 'latin', notificationsEnabled: true },
  coins: [
    { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', price: 67240, change24h: 2.4 },
    { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', price: 3520, change24h: -0.8 },
    { id: 'solana', symbol: 'SOL', name: 'Solana', price: 154.2, change24h: 3.1 },
  ],
  signals: [],
  alerts: [],
  bookmarks: ['BTC', 'ETH'],
};

function number(value: number, decimals = 2, persian = false) {
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
  return persian
    ? formatted.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
    : formatted;
}

function price(value: number, persian = false) {
  const decimals = value >= 1 ? 2 : value >= 0.1 ? 4 : value >= 0.0001 ? 6 : 8;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  }).format(value);
  const localized = persian
    ? formatted.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
    : formatted;
  return '$' + localized;
}

function change(value: number, persian = false) {
  const prefix = value >= 0 ? '+' : '';
  return prefix + number(value, 1, persian) + '%';
}

export default function App() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<CoinDetails | null>(null);
  const [symbolInput, setSymbolInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false);

  const persian = dashboard?.user.digitStyle === 'persian';
  const signals = useMemo(() => dashboard?.signals ?? [], [dashboard]);

  async function loadDashboard() {
    setError('');
    if (!hasServerlessBridge()) {
      setDashboard(DEMO);
      setPreview(true);
      return;
    }
    const result = await callEndpoint<Dashboard>('getDashboard');
    setDashboard(result);
    setPreview(false);
  }

  useEffect(() => {
    initializeTelegram();
    loadDashboard().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'دریافت اطلاعات ناموفق بود.');
    });
  }, []);

  async function refresh() {
    setBusy(true);
    setNotice('');
    try {
      await loadDashboard();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'به‌روزرسانی ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function searchCoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const symbol = symbolInput.trim().toUpperCase();
    if (!symbol) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (preview) {
        const coin = DEMO.coins.find((item) => item.symbol === symbol);
        if (!coin) throw new Error('در پیش‌نمایش فقط BTC، ETH و SOL موجود است.');
        setSelectedCoin({ coin, signal: null, saved: DEMO.bookmarks.includes(symbol) });
      } else {
        const result = await callEndpoint<CoinDetails>('getCoin', { symbol });
        setSelectedCoin(result);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'رمزارز پیدا نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBookmark() {
    if (!selectedCoin) return;
    const saved = !selectedCoin.saved;
    setBusy(true);
    try {
      if (!preview) {
        await callEndpoint('setBookmark', { symbol: selectedCoin.coin.symbol, saved });
        await loadDashboard();
      }
      setSelectedCoin({ ...selectedCoin, saved });
      setNotice(saved ? 'به نشان‌شده‌ها اضافه شد.' : 'از نشان‌شده‌ها حذف شد.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره تغییرات ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function createPriceAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCoin) {
      setError('ابتدا یک رمزارز را جست‌وجو کنید.');
      return;
    }
    const targetPrice = Number(targetInput.replace(/,/g, ''));
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
      setError('قیمت هشدار باید عددی مثبت باشد.');
      return;
    }
    if (preview) {
      setNotice('ثبت هشدار در پیش‌نمایش غیرفعال است.');
      return;
    }
    setBusy(true);
    try {
      await callEndpoint('createAlert', { symbol: selectedCoin.coin.symbol, targetPrice });
      setTargetInput('');
      setNotice('هشدار قیمت با موفقیت ثبت شد.');
      await loadDashboard();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت هشدار ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function updatePreference(input: Partial<Pick<UserPreferences, 'digitStyle' | 'notificationsEnabled'>>) {
    if (!dashboard || preview) {
      setNotice('تنظیمات در پیش‌نمایش ذخیره نمی‌شوند.');
      return;
    }
    setBusy(true);
    try {
      const updated = await callEndpoint<Pick<UserPreferences, 'digitStyle' | 'notificationsEnabled'>>('updateSettings', input);
      setDashboard({ ...dashboard, user: { ...dashboard.user, ...updated } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره تنظیمات ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppRoot>
      <main className="app-shell" dir="rtl">
        <header className="topbar">
          <div className="brand-lockup">
            <div className="brand-mark">ن</div>
            <div>
              <p className="eyebrow">CRYPTO MARKET INTELLIGENCE</p>
              <h1>نبض‌کوین</h1>
            </div>
          </div>
          <button className="icon-button" onClick={refresh} disabled={busy} aria-label="به‌روزرسانی">↻</button>
        </header>

        {preview && <div className="preview-banner">حالت پیش‌نمایش · داده‌های نمونه، بدون اتصال به ربات</div>}
        {error && <div className="notice error-notice">{error}</div>}
        {notice && <div className="notice success-notice">{notice}</div>}

        <section className="hero-panel">
          <div>
            <p className="eyebrow">داشبورد بازار</p>
            <h2>سلام {dashboard?.user.firstName || 'همراه بازار'} 👋</h2>
            <p className="muted">نبض بازار را با داده‌های زنده دنبال کن.</p>
          </div>
          <div className="hero-orbit"><span>₿</span><i>◆</i><b>Ξ</b></div>
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div><p className="eyebrow">LIVE MARKET</p><h2>نمای بازار</h2></div>
            <span className="section-count">{dashboard?.coins.length ?? 0} دارایی</span>
          </div>
          <div className="market-grid">
            {(dashboard?.coins ?? []).slice(0, 10).map((coin, index) => (
              <button className="market-card" key={coin.id} onClick={() => { setSymbolInput(coin.symbol); }}>
                <div className="coin-heading">
                  <span className="coin-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="coin-symbol">{coin.symbol}</span>
                </div>
                <strong>{price(coin.price, persian)}</strong>
                <span className={coin.change24h >= 0 ? 'positive' : 'negative'}>{change(coin.change24h, persian)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div><p className="eyebrow">ASSET EXPLORER</p><h2>تحلیل رمزارز</h2></div>
          </div>
          <form className="search-form" onSubmit={searchCoin}>
            <input value={symbolInput} onChange={(event) => setSymbolInput(event.target.value)} placeholder="نماد را وارد کن؛ مثلاً BTC" aria-label="نماد رمزارز" />
            <button type="submit" disabled={busy}>تحلیل</button>
          </form>
          {selectedCoin && (
            <article className="detail-card">
              <div className="detail-top">
                <div><span className="coin-symbol">{selectedCoin.coin.symbol}/USDT</span><h3>{selectedCoin.coin.name}</h3></div>
                <button className="bookmark-button" onClick={toggleBookmark} disabled={busy}>{selectedCoin.saved ? '★ ذخیره‌شده' : '☆ نشان‌کردن'}</button>
              </div>
              <strong className="detail-price">{price(selectedCoin.coin.price, persian)}</strong>
              <span className={selectedCoin.coin.change24h >= 0 ? 'positive' : 'negative'}>{change(selectedCoin.coin.change24h, persian)} در ۲۴ ساعت</span>
              {selectedCoin.signal ? (
                <div className="signal-metrics">
                  <div><span>جهت</span><b>{selectedCoin.signal.direction === 'buy' ? 'خرید' : selectedCoin.signal.direction === 'sell' ? 'فروش' : 'خنثی'}</b></div>
                  <div><span>RSI</span><b>{number(selectedCoin.signal.rsi, 2, persian)}</b></div>
                  <div><span>MACD</span><b>{number(selectedCoin.signal.macd, 5, persian)}</b></div>
                  <div><span>اطمینان</span><b className={selectedCoin.signal.confidence >= 85 ? 'featured-signal' : ''}>{number(selectedCoin.signal.confidence, 0, persian)}٪</b></div>
                </div>
              ) : <p className="muted small-copy">برای این دارایی دادهٔ کافی جهت ساخت سیگنال معتبر وجود ندارد.</p>}
              <form className="alert-form" onSubmit={createPriceAlert}>
                <input inputMode="decimal" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} placeholder="قیمت هدف به دلار" aria-label="قیمت هدف هشدار" />
                <button type="submit" disabled={busy}>ثبت هشدار</button>
              </form>
            </article>
          )}
        </section>

        <section className="section-block">
          <div className="section-heading"><div><p className="eyebrow">TECHNICAL SETUPS</p><h2>سیگنال‌های تکنیکال</h2></div><span className="section-count">{signals.length} مورد</span></div>
          {signals.length ? (
            <div className="stack-list">
              {signals.slice(0, 5).map((signal) => (
                <article className="signal-row" key={signal.symbol}>
                  <div className="signal-side"><span className={signal.direction === 'buy' ? 'signal-dot buy-dot' : 'signal-dot sell-dot'} /><div><b>{signal.symbol}/USDT</b><small>{signal.candleCount} کندل معتبر</small></div></div>
                  <div className="signal-value"><b className={signal.confidence >= 85 ? 'featured-signal' : ''}>{number(signal.confidence, 0, persian)}٪</b><small>{signal.direction === 'buy' ? 'خرید' : 'فروش'} {signal.confidence >= 85 && <em className="featured-label">⭐ ویژه</em>}</small></div>
                </article>
              ))}
            </div>
          ) : <div className="empty-state">در حال حاضر سیگنال تکنیکال معتبری موجود نیست.</div>}
        </section>

        <section className="section-block two-column">
          <article className="sub-panel">
            <div className="section-heading compact-heading"><h2>نشان‌شده‌ها</h2><span>{dashboard?.bookmarks.length ?? 0}</span></div>
            {(dashboard?.bookmarks ?? []).length ? dashboard?.bookmarks.map((symbol) => <button className="simple-row" key={symbol} onClick={() => setSymbolInput(symbol)}>{symbol}<span>←</span></button>) : <p className="muted small-copy">هنوز رمزارزی ذخیره نشده است.</p>}
          </article>
          <article className="sub-panel">
            <div className="section-heading compact-heading"><h2>هشدارهای فعال</h2><span>{dashboard?.alerts.length ?? 0}</span></div>
            {(dashboard?.alerts ?? []).length ? dashboard?.alerts.slice(0, 4).map((alert) => <div className="simple-row" key={alert.id}><span>{alert.symbol}</span><b>{alert.direction === 'above' ? '↑' : '↓'} {price(alert.targetPrice, persian)}</b></div>) : <p className="muted small-copy">هشدار فعالی ندارید.</p>}
          </article>
        </section>

        <section className="section-block preferences-panel">
          <div className="section-heading"><div><p className="eyebrow">PREFERENCES</p><h2>تنظیمات</h2></div></div>
          <div className="preference-row"><span>نمایش ارقام فارسی</span><button className={persian ? 'toggle active' : 'toggle'} onClick={() => updatePreference({ digitStyle: persian ? 'latin' : 'persian' })} disabled={busy}><i /></button></div>
          <div className="preference-row"><span>اعلان هشدار قیمت</span><button className={dashboard?.user.notificationsEnabled ? 'toggle active' : 'toggle'} onClick={() => updatePreference({ notificationsEnabled: !dashboard?.user.notificationsEnabled })} disabled={busy}><i /></button></div>
        </section>

        <footer className="app-footer"><span>نبض‌کوین</span><span>اطلاعات بازار توصیهٔ سرمایه‌گذاری نیست.</span></footer>
      </main>
    </AppRoot>
  );
}
;
}

function change(value: number, persian = false) {
  const prefix = value > 0 ? '+' : '';
  return prefix + number(value, 2, persian) + '%';
}

export default function App() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<CoinDetails | null>(null);
  const [symbolInput, setSymbolInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false);

  const persian = dashboard?.user.digitStyle === 'persian';
  const signals = useMemo(() => dashboard?.signals ?? [], [dashboard]);

  async function loadDashboard() {
    setError('');
    if (!hasServerlessBridge()) {
      setDashboard(DEMO);
      setPreview(true);
      return;
    }
    const result = await callEndpoint<Dashboard>('getDashboard');
    setDashboard(result);
    setPreview(false);
  }

  useEffect(() => {
    initializeTelegram();
    loadDashboard().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'دریافت اطلاعات ناموفق بود.');
    });
  }, []);

  async function refresh() {
    setBusy(true);
    setNotice('');
    try {
      await loadDashboard();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'به‌روزرسانی ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function searchCoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const symbol = symbolInput.trim().toUpperCase();
    if (!symbol) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (preview) {
        const coin = DEMO.coins.find((item) => item.symbol === symbol);
        if (!coin) throw new Error('در پیش‌نمایش فقط BTC، ETH و SOL موجود است.');
        setSelectedCoin({ coin, signal: null, saved: DEMO.bookmarks.includes(symbol) });
      } else {
        const result = await callEndpoint<CoinDetails>('getCoin', { symbol });
        setSelectedCoin(result);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'رمزارز پیدا نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBookmark() {
    if (!selectedCoin) return;
    const saved = !selectedCoin.saved;
    setBusy(true);
    try {
      if (!preview) {
        await callEndpoint('setBookmark', { symbol: selectedCoin.coin.symbol, saved });
        await loadDashboard();
      }
      setSelectedCoin({ ...selectedCoin, saved });
      setNotice(saved ? 'به نشان‌شده‌ها اضافه شد.' : 'از نشان‌شده‌ها حذف شد.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره تغییرات ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function createPriceAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCoin) {
      setError('ابتدا یک رمزارز را جست‌وجو کنید.');
      return;
    }
    const targetPrice = Number(targetInput.replace(/,/g, ''));
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
      setError('قیمت هشدار باید عددی مثبت باشد.');
      return;
    }
    if (preview) {
      setNotice('ثبت هشدار در پیش‌نمایش غیرفعال است.');
      return;
    }
    setBusy(true);
    try {
      await callEndpoint('createAlert', { symbol: selectedCoin.coin.symbol, targetPrice });
      setTargetInput('');
      setNotice('هشدار قیمت با موفقیت ثبت شد.');
      await loadDashboard();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت هشدار ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function updatePreference(input: Partial<Pick<UserPreferences, 'digitStyle' | 'notificationsEnabled'>>) {
    if (!dashboard || preview) {
      setNotice('تنظیمات در پیش‌نمایش ذخیره نمی‌شوند.');
      return;
    }
    setBusy(true);
    try {
      const updated = await callEndpoint<Pick<UserPreferences, 'digitStyle' | 'notificationsEnabled'>>('updateSettings', input);
      setDashboard({ ...dashboard, user: { ...dashboard.user, ...updated } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره تنظیمات ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppRoot>
      <main className="app-shell" dir="rtl">
        <header className="topbar">
          <div className="brand-lockup">
            <div className="brand-mark">ن</div>
            <div>
              <p className="eyebrow">CRYPTO MARKET INTELLIGENCE</p>
              <h1>نبض‌کوین</h1>
            </div>
          </div>
          <button className="icon-button" onClick={refresh} disabled={busy} aria-label="به‌روزرسانی">↻</button>
        </header>

        {preview && <div className="preview-banner">حالت پیش‌نمایش · داده‌های نمونه، بدون اتصال به ربات</div>}
        {error && <div className="notice error-notice">{error}</div>}
        {notice && <div className="notice success-notice">{notice}</div>}

        <section className="hero-panel">
          <div>
            <p className="eyebrow">داشبورد بازار</p>
            <h2>سلام {dashboard?.user.firstName || 'همراه بازار'} 👋</h2>
            <p className="muted">نبض بازار را با داده‌های زنده دنبال کن.</p>
          </div>
          <div className="hero-orbit"><span>₿</span><i>◆</i><b>Ξ</b></div>
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div><p className="eyebrow">LIVE MARKET</p><h2>نمای بازار</h2></div>
            <span className="section-count">{dashboard?.coins.length ?? 0} دارایی</span>
          </div>
          <div className="market-grid">
            {(dashboard?.coins ?? []).slice(0, 10).map((coin, index) => (
              <button className="market-card" key={coin.id} onClick={() => { setSymbolInput(coin.symbol); }}>
                <div className="coin-heading">
                  <span className="coin-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="coin-symbol">{coin.symbol}</span>
                </div>
                <strong>{price(coin.price, persian)}</strong>
                <span className={coin.change24h >= 0 ? 'positive' : 'negative'}>{change(coin.change24h, persian)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div><p className="eyebrow">ASSET EXPLORER</p><h2>تحلیل رمزارز</h2></div>
          </div>
          <form className="search-form" onSubmit={searchCoin}>
            <input value={symbolInput} onChange={(event) => setSymbolInput(event.target.value)} placeholder="نماد را وارد کن؛ مثلاً BTC" aria-label="نماد رمزارز" />
            <button type="submit" disabled={busy}>تحلیل</button>
          </form>
          {selectedCoin && (
            <article className="detail-card">
              <div className="detail-top">
                <div><span className="coin-symbol">{selectedCoin.coin.symbol}/USDT</span><h3>{selectedCoin.coin.name}</h3></div>
                <button className="bookmark-button" onClick={toggleBookmark} disabled={busy}>{selectedCoin.saved ? '★ ذخیره‌شده' : '☆ نشان‌کردن'}</button>
              </div>
              <strong className="detail-price">{price(selectedCoin.coin.price, persian)}</strong>
              <span className={selectedCoin.coin.change24h >= 0 ? 'positive' : 'negative'}>{change(selectedCoin.coin.change24h, persian)} در ۲۴ ساعت</span>
              {selectedCoin.signal ? (
                <div className="signal-metrics">
                  <div><span>جهت</span><b>{selectedCoin.signal.direction === 'buy' ? 'خرید' : selectedCoin.signal.direction === 'sell' ? 'فروش' : 'خنثی'}</b></div>
                  <div><span>RSI</span><b>{number(selectedCoin.signal.rsi, 2, persian)}</b></div>
                  <div><span>MACD</span><b>{number(selectedCoin.signal.macd, 5, persian)}</b></div>
                  <div><span>اطمینان</span><b className={selectedCoin.signal.confidence >= 85 ? 'featured-signal' : ''}>{number(selectedCoin.signal.confidence, 0, persian)}٪</b></div>
                </div>
              ) : <p className="muted small-copy">برای این دارایی دادهٔ کافی جهت ساخت سیگنال معتبر وجود ندارد.</p>}
              <form className="alert-form" onSubmit={createPriceAlert}>
                <input inputMode="decimal" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} placeholder="قیمت هدف به دلار" aria-label="قیمت هدف هشدار" />
                <button type="submit" disabled={busy}>ثبت هشدار</button>
              </form>
            </article>
          )}
        </section>

        <section className="section-block">
          <div className="section-heading"><div><p className="eyebrow">TECHNICAL SETUPS</p><h2>سیگنال‌های تکنیکال</h2></div><span className="section-count">{signals.length} مورد</span></div>
          {signals.length ? (
            <div className="stack-list">
              {signals.slice(0, 5).map((signal) => (
                <article className="signal-row" key={signal.symbol}>
                  <div className="signal-side"><span className={signal.direction === 'buy' ? 'signal-dot buy-dot' : 'signal-dot sell-dot'} /><div><b>{signal.symbol}/USDT</b><small>{signal.candleCount} کندل معتبر</small></div></div>
                  <div className="signal-value"><b className={signal.confidence >= 85 ? 'featured-signal' : ''}>{number(signal.confidence, 0, persian)}٪</b><small>{signal.direction === 'buy' ? 'خرید' : 'فروش'} {signal.confidence >= 85 && <em className="featured-label">⭐ ویژه</em>}</small></div>
                </article>
              ))}
            </div>
          ) : <div className="empty-state">در حال حاضر سیگنال تکنیکال معتبری موجود نیست.</div>}
        </section>

        <section className="section-block two-column">
          <article className="sub-panel">
            <div className="section-heading compact-heading"><h2>نشان‌شده‌ها</h2><span>{dashboard?.bookmarks.length ?? 0}</span></div>
            {(dashboard?.bookmarks ?? []).length ? dashboard?.bookmarks.map((symbol) => <button className="simple-row" key={symbol} onClick={() => setSymbolInput(symbol)}>{symbol}<span>←</span></button>) : <p className="muted small-copy">هنوز رمزارزی ذخیره نشده است.</p>}
          </article>
          <article className="sub-panel">
            <div className="section-heading compact-heading"><h2>هشدارهای فعال</h2><span>{dashboard?.alerts.length ?? 0}</span></div>
            {(dashboard?.alerts ?? []).length ? dashboard?.alerts.slice(0, 4).map((alert) => <div className="simple-row" key={alert.id}><span>{alert.symbol}</span><b>{alert.direction === 'above' ? '↑' : '↓'} {price(alert.targetPrice, persian)}</b></div>) : <p className="muted small-copy">هشدار فعالی ندارید.</p>}
          </article>
        </section>

        <section className="section-block preferences-panel">
          <div className="section-heading"><div><p className="eyebrow">PREFERENCES</p><h2>تنظیمات</h2></div></div>
          <div className="preference-row"><span>نمایش ارقام فارسی</span><button className={persian ? 'toggle active' : 'toggle'} onClick={() => updatePreference({ digitStyle: persian ? 'latin' : 'persian' })} disabled={busy}><i /></button></div>
          <div className="preference-row"><span>اعلان هشدار قیمت</span><button className={dashboard?.user.notificationsEnabled ? 'toggle active' : 'toggle'} onClick={() => updatePreference({ notificationsEnabled: !dashboard?.user.notificationsEnabled })} disabled={busy}><i /></button></div>
        </section>

        <footer className="app-footer"><span>نبض‌کوین</span><span>اطلاعات بازار توصیهٔ سرمایه‌گذاری نیست.</span></footer>
      </main>
    </AppRoot>
  );
}
