# برنامهٔ تکمیل NabzCoin JS

## اصول غیرقابل مذاکره
- تمام توسعه فقط در `nabzcoin-js/`؛ نسخه Python در ریشهٔ مخزن مرجع و دست‌نخورده می‌ماند.
- هیچ API سفارش واقعی Binance، کلید معامله یا اجرای معامله واقعی در دامنه این پروژه نیست.
- هیچ TGCloud push، migration یا انتشار تولیدی تا پایان معیارهای پذیرش و تأیید جداگانه انجام نمی‌شود.
- سیگنال و امتیاز تکنیکال توصیه سرمایه‌گذاری یا احتمال آماری موفقیت نیست.

## فاز صفر — پایه و ایمنی
- [x] Telegram Serverless JavaScript SDK به‌عنوان runtime رسمی
- [x] جداسازی پروژه جدید از نسخه Python
- [x] CI برای Python و JavaScript، syntax، unit tests، TypeScript و build
- [x] سقف ۱۰ هشدار فعال برای هر کاربر و اعتبارسنجی repository
- [ ] تست runtime واقعی handlerها و endpointها با حساب آزمایشی
- [ ] بازبینی کامل migration و سازگاری schema با DB واقعی

## فاز یک — Binance market data
- [x] کلاینت public Spot و USDⓈ-M Futures
- [x] فهرست بازار فعال، ticker 24h و کندل OHLCV
- [x] هفت بازه 1m، 5m، 15m، 1h، 4h، 1d، 1w
- [x] واچ‌لیست پیش‌فرض BTC/ETH + ۲۰ جفت‌ارز دیگر
- [x] اعتبارسنجی OHLCV، حذف کندل باز و deduplication
- [x] timeout، cache، stale fallback با flag و مدیریت 418/429
- [ ] تست زنده API از Telegram Serverless و ارزیابی rate-limit در بار واقعی
- [ ] سیاست دقیق fallback و freshness per timeframe

## فاز دو — شاخص‌ها و موتور سیگنال
- [x] RSI Wilder و MACD EMA12/26/9
- [x] EMA20/50/200، SMA20، Bollinger Bands، ATR، ADX، DI+/DI-، OBV و Volume Ratio
- [x] امتیازدهی توضیح‌پذیر و وزن‌دهی هفت تایم‌فریم
- [x] Spot فقط BUY/NO_ACTION
- [x] Futures شامل LONG/SHORT/NO_ACTION
- [x] Entry، SL، TP1، TP2 بر اساس ATR و رد کردن داده stale/ناقص
- [x] endpoint امن Mini App برای داده و سیگنال Binance
- [ ] کالیبراسیون score با داده out-of-sample؛ تا آن زمان score probability نیست
- [x] دریافت mark price و funding rate برای Futures و استفاده از mark price در paper monitoring
- [ ] مدیریت شرایط gap، volatility spikes و liquidity
- [ ] بک‌تست چندبازه‌ای دقیقاً با همین موتور live

## فاز سه — تاریخچه و Paper Trading
- [x] schema تاریخچه سیگنال با source key یکتا و نسخه موتور
- [x] schema معاملات آزمایشی و محدودیت‌های جهت/قیمت/حجم
- [x] شروع معامله فقط از سیگنال ذخیره‌شده؛ قیمت و risk levels از سمت سرور خوانده می‌شوند
- [x] محاسبه کارمزد فرضی و بستن معامله با قیمت بازار
- [x] endpointهای history/open/close و UI اولیه معاملات آزمایشی
- [x] پایش خودکار حد ضرر و TP1 و بستن معاملات آزمایشی باز
- [ ] تنظیمات قابل تغییر fee/slippage و اندازه موقعیت per-user
- [ ] گزارش equity curve و آمار کامل معاملات کاغذی

## فاز چهار — Backtesting
- [x] موتور بک‌تست تک‌بازه‌ای نسخه اول
- [x] ورود در open کندل بعدی پس از تصمیم بر اساس کندل‌های بسته قبلی
- [x] عدم look-ahead و اولویت SL در برخورد هم‌زمان SL/TP
- [x] fee، slippage، position sizing و metrics پایه
- [x] ذخیره اجرای بک‌تست و endpointهای run/history
- [x] فرم و نتایج بک‌تست در Mini App
- [x] بک‌تست هفت‌بازه‌ای با همان موتور سیگنال زنده و فیلتر زمانی کندل‌های بسته‌شده
- [ ] گزارش نتایج بر اساس symbol، market، interval و strategy version
- [ ] walk-forward و out-of-sample validation

## فاز پنج — AI
- [ ] تعیین روش رسمی و امن secret injection در Telegram Serverless
- [ ] Provider abstraction برای OpenRouter
- [ ] Gemini fallback
- [ ] quota guard، timeout، retry/backoff و هزینه‌سنجی
- [ ] AI فقط توضیح‌دهنده داده/سیگنال محاسبه‌شده باشد؛ حق تولید قیمت یا سیگنال مستقل ندارد
- [ ] تست prompt injection و جلوگیری از افشای secrets
- [ ] اگر secret management امن مستند/قابل استفاده نباشد، AI تا زمان فراهم شدن راه امن خاموش می‌ماند

## فاز شش — گزارش و عملیات
- [ ] گزارش روزانه و هفتگی per-user
- [ ] گزارش نرخ برد، expectancy، profit factor، max drawdown، fees/slippage و تفکیک نماد/بازار/تایم‌فریم
- [x] پایش Binance Spot/Futures و ثبت latency/status
- [ ] پایش AI provider و Telegram Bot API پس از فعال‌سازی امن
- [ ] هشدار خرابی، recovery و stale data
- [x] rate limiting اتمیک per-user برای endpointهای سنگین
- [ ] circuit breaker سراسری و quota guard برای providerها
- [ ] پاک‌سازی داده‌های قدیمی و retention policy

## فاز هفت — پذیرش و انتشار
- [ ] integration tests روی runtime رسمی Telegram Serverless
- [ ] migration dry-run و بازبینی دستی؛ عدم اجرای migration تولیدی تا تأیید جداگانه
- [ ] تست Mini App روی موبایل واقعی Telegram
- [ ] تست concurrency، duplicate callbacks، task retry و schedule behavior
- [ ] security review و privacy review
- [ ] runbook، rollback plan و گزارش نهایی QA
- [ ] انتشار فقط بعد از تأیید صریح کاربر

## وضعیت فعلی
- شاخهٔ کار: `feat/nabzcoin-binance-engine`
- PR: #4 به شاخه `feature/nabzcoin-js-rewrite`، هنوز باز و draft است.
- Issue اصلی: #3.
- نسخه Python در ریشه تغییر نکرده است.
- فاز یک داده Binance، شاخص‌ها و موتور چندبازه‌ای، persistence اولیه، بک‌تست تک‌بازه‌ای، paper-trade monitor، گزارش‌های زمان‌بندی‌شده و UI اولیه در کد اضافه شده‌اند.
- تست‌های JavaScript و build در GitHub Actions تا مرحله فعلی موفق بوده‌اند؛ CI نهایی commitهای اخیر باید دوباره تأیید شود.
- هیچ runtime test روی ربات واقعی، migration، push یا production deployment انجام نشده است.
- روش امن تزریق secrets برای AI هنوز تأیید نشده است.

## معیار تکمیل
قابلیت فقط وقتی Done محسوب می‌شود که کد، تست، نتیجهٔ اجرا، محدودیت‌های شناخته‌شده و commit مربوطه ثبت شده باشند. وجود فایل یا موفقیت build به‌تنهایی به معنی تکمیل عملیاتی نیست.
