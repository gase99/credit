# NabzCoin JS

بازنویسی JavaScript ربات فارسی NabzCoin در کنار نسخهٔ Python موجود. کد Python در ریشهٔ مخزن مرجع است و این پروژه فقط در پوشهٔ `nabzcoin-js/` توسعه می‌یابد.

> **وضعیت فعلی:** پایهٔ داده Binance Spot و USDⓈ-M Futures، هفت تایم‌فریم، تحلیل چندشاخصی، موتور امتیازدهی چندبازه‌ای، تاریخچه سیگنال، معاملات آزمایشی، بک‌تست تک‌بازه‌ای و رابط Mini App در حال توسعه‌اند. این قابلیت‌ها هنوز در runtime واقعی Telegram Serverless اجرا نشده‌اند و هیچ Deploy تولیدی انجام نشده است.

## تصمیم runtime

Backend مستقر روی Telegram Serverless با JavaScript بومی و SDK رسمی `sdk` نوشته می‌شود. محیط runtime پکیج npm، فایل‌سیستم و Node built-ins را ارائه نمی‌کند؛ ارتباط HTTP از `sdk/fetch` و Bot API/DB/Tasks از SDK انجام می‌شود. grammY و zod در ماژول‌های مستقر قابل import نیستند. ابزارهای توسعه و Mini App می‌توانند خارج از `tgcloud/` وابستگی‌های npm داشته باشند.

## ساختار

```text
nabzcoin-js/
├── AGENTS.md
├── README.md
├── package.json
├── tgcloud.jsonc
├── docs/
├── tests/
├── web/                 # React + TypeScript + Vite Mini App
└── tgcloud/
    ├── schema.js
    ├── handlers/
    │   ├── message.js
    │   └── callback_query.js
    ├── endpoints/
    │   ├── getDashboard.js
    │   ├── getCoin.js
    │   ├── getBinanceMarket.js
    │   ├── getBinanceSignal.js
    │   ├── getSignalHistory.js
    │   ├── createPaperTrade.js
    │   ├── getPaperTrades.js
    │   ├── closePaperTrade.js
    │   ├── runBacktest.js
    │   ├── runMultiTimeframeBacktest.js
    │   ├── getBacktestRuns.js
    │   ├── getReports.js
    │   ├── getServiceHealth.js
    │   ├── setBookmark.js
    │   ├── createAlert.js
    │   └── updateSettings.js
    ├── lib/
    │   ├── binance.js
    │   ├── market-data.js
    │   ├── indicators.js
    │   ├── advanced-indicators.js
    │   ├── signal-engine.js
    │   ├── binance-signals.js
    │   ├── backtest.js
    │   ├── trading-repository.js
    │   ├── reporting.js
    │   ├── rate-limit.js
    │   ├── repository.js
    │   └── ui.js
    └── tasks/
        ├── checkAlerts.js
        ├── checkPaperTrades.js
        ├── checkServices.js
        ├── cleanupData.js
        ├── enqueuePaperTradeMonitor.js
        ├── enqueueWatchlistScan.js
        ├── scanWatchlistSignals.js
        ├── sendDailyReport.js
        ├── sendWeeklyReport.js
        └── sendPerformanceReportBatch.js
```

## پیاده‌سازی فعلی

- دستورات `/start`, `/help`, `/signals`, `/market`, `/futures`, `/signal`, `/coin`, `/alert`, `/myalerts`, `/settings`, `/bookmarks`.
- منوی پاسخ و callbackهای بازار Spot/Futures، تاریخچه سیگنال، انتخاب رمزارز، نشان‌گذاری، ثبت هشدار سریع، حذف هشدار و تنظیمات.
- جداول کاربران، تنظیمات، نشان‌شده‌ها و هشدارها؛ بدون Foreign Key، مطابق محدودیت tgcloud.
- Binance public market data برای Spot و USDⓈ-M Futures، فهرست بازارهای فعال، ticker 24h و کندل‌های OHLCV.
- هفت بازهٔ زمانی 1m، 5m، 15m، 1h، 4h، 1d و 1w؛ واچ‌لیست پیش‌فرض ۲۲ جفت‌ارز USDT و قابل تغییر در پیکربندی.
- اعتبارسنجی کندل، حذف کندل باز، حذف تکراری‌ها، کش، timeout، مدیریت 429/418 و برچسب‌گذاری دادهٔ stale.
- شاخص‌های RSI، MACD، EMA، SMA، Bollinger Bands، ATR، ADX، OBV و نسبت حجم.
- موتور امتیازدهی چندبازه‌ای: Spot فقط BUY/NO_ACTION و Futures شامل LONG/SHORT/NO_ACTION؛ حد ضرر و حد سود بر پایه ATR.
- ذخیرهٔ تاریخچه سیگنال با نسخه موتور و کلید یکتا برای جلوگیری از ثبت تکراری.
- معاملات آزمایشی از روی سیگنال ذخیره‌شده، با کارمزد فرضی؛ هیچ سفارش واقعی یا کلید معاملاتی استفاده نمی‌شود.
- بک‌تست هفت‌بازه‌ای با همان موتور زنده و هم‌ترازسازی زمانی بدون look-ahead؛ علاوه بر حالت تک‌بازه‌ای آزمایشی، ورود در کندل بعدی، کارمزد، لغزش و اولویت محافظه‌کارانه حد ضرر در برخورد هم‌زمان.
- مسیرهای اصلی بازار، سیگنال، هشدار و داشبورد اکنون از Binance استفاده می‌کنند؛ وابستگی‌های CoinGecko از runtime حذف شده‌اند.
- بررسی هشدارها و سلامت Binance هر پنج دقیقه؛ پایش معاملات آزمایشی هر دقیقه؛ گزارش روزانه و هفتگی عملکرد کاغذی.
- محدودیت درخواست اتمیک به‌ازای هر کاربر برای endpointهای بازار، تاریخچه، بک‌تست و معاملات آزمایشی.
- Mini App فارسی RTL با React 18، TypeScript و Vite؛ شامل پنل Binance Spot/Futures، انتخاب تایم‌فریم، امتیاز هفت‌بازه‌ای، نمودار خطی، معاملات آزمایشی و فرم بک‌تست، علاوه بر امکانات قبلی.
- endpointهای `getDashboard`, `getCoin`, `setBookmark`, `createAlert`, `updateSettings`؛ هویت کاربر از `ctx.initData.user` تأییدشدهٔ پلتفرم گرفته می‌شود.

## موارد باقی‌مانده پیش از انتشار

1. تکمیل تست یکپارچه و اعتبارسنجی Binance API در runtime واقعی.
2. تکمیل بک‌تست هفت‌بازه‌ای مطابق همان موتور سیگنال زنده و paper-trade auto-exit.
3. تکمیل گزارش روزانه/هفتگی و پایش سلامت سرویس.
4. تعیین روش رسمی و امن secret injection برای OpenRouter/Gemini؛ تا آن زمان AI فعال نمی‌شود.
5. تکمیل پوشش runtime و حذف کامل کدهای باقیماندهٔ بلااستفاده.
6. تست موبایل واقعی Mini App و آزمون‌های امنیتی و بار.
7. بررسی schema و migration آزمایشی، بدون اعمال روی تولید تا زمان تأیید.
8. اجرای `tgcloud push` و `tgcloud migrate` فقط پس از تأیید صریح کاربر.

## راهنمای راه‌اندازی

راهنمای فارسی اتصال CLI، اجرای آزمایشی، انتشار و migration در [`docs/deployment.md`](docs/deployment.md) قرار دارد. این راهنما هنوز روی ربات واقعی اجرا نشده است.

## توسعه

از داخل این پوشه:

```bash
npm install
npm test
npm run dev
npm run build
npx tgcloud status
npx tgcloud diff
```

در مرورگر عادی، برنامه با داده‌های نمونه در حالت پیش‌نمایش نمایش داده می‌شود. در Telegram، endpointهای Serverless دادهٔ واقعی را برمی‌گردانند. خروجی Vite در `dist` ساخته می‌شود و در `tgcloud.jsonc` به‌عنوان static app معرفی شده است.

برای اجرای آزمایشی handler یا endpoint از `npx tgcloud run` استفاده می‌شود. اجرای `push` و `migrate` روی ربات واقعی تا زمان تأیید کاربر انجام نمی‌شود.

## نکتهٔ تحلیلی

سیگنال‌ها خروجی الگوریتم تکنیکال‌اند و توصیهٔ سرمایه‌گذاری نیستند. امتیاز ترکیبی یک معیار heuristic توضیح‌پذیر از چند اندیکاتور و هفت تایم‌فریم است، نه احتمال آماری موفقیت معامله. بک‌تست چندبازه‌ای با داده تاریخی و کندل‌های بسته‌شده اجرا می‌شود، اما هنوز walk-forward و out-of-sample validation و هزینه funding/liquidation Futures را مدل نمی‌کند.
