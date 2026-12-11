# برنامهٔ مهاجرت NabzCoin

## فاز صفر — پایه و قواعد runtime
- [x] ثبت تصمیم استفاده از SDK رسمی Telegram Serverless
- [x] تعیین مرز کد مستقر: فقط JavaScriptهای داخل `tgcloud/`
- [x] ثبت الزام عدم تغییر پروژه Python
- [x] ایجاد `package.json` و `tgcloud.jsonc` با schedule رسمی
- [ ] اعتبارسنجی config و schema با CLI نصب‌شده
- [ ] اجرای handler آزمایشی با ابزار رسمی `tgcloud run`

## فاز یک — داده و سازگاری
- [x] بررسی مدل‌ها و قراردادهای اصلی users/settings/bookmarks/alerts در نسخه Python
- [x] طراحی اولیه schema SQLite مطابق DSL رسمی tgcloud و بدون Foreign Key
- [x] پیاده‌سازی repository برای کاربران، تنظیمات، نشان‌شده‌ها و هشدارها
- [ ] اعمال migration آزمایشی و بررسی رفتار پایگاه‌داده
- [ ] تست حفظ داده و رفتارهای موجود

## فاز دو — ربات و بازار
- [x] پیام‌های فارسی و formatter پایه
- [x] پیاده‌سازی دستورات /start، /help، /market، /coin
- [x] CoinGecko client با SDK fetch، cache، fallback محدود دادهٔ stale و پیام اختصاصی 429
- [x] محاسبه RSI واقعی (Wilder) و MACD واقعی (EMA 12/26 و Signal 9) از OHLC
- [x] عدم تولید سیگنال در صورت ناکافی بودن داده کندلی
- [x] پیاده‌سازی /signals، /alert، /myalerts و callbackهای اصلی
- [x] پیاده‌سازی /settings و /bookmarks
- [ ] تست رگرسیون همهٔ مسیرهای ربات و بررسی خطاهای runtime

## فاز سه — هشدارهای پس‌زمینه
- [x] task بررسی قیمت و تحویل هشدار
- [x] schedule پنج‌دقیقه‌ای مطابق قابلیت رسمی پلتفرم
- [x] claim اتمیک هشدار و retry در صورت شکست ارسال
- [ ] تست اجرای هم‌زمان و اثبات رفتار عدم ارسال تکراری

## فاز چهار — Mini App
- [ ] React + TypeScript + Vite در پوشهٔ جدا از runtime
- [ ] Telegram Mini App SDK و رابط فارسی RTL
- [ ] endpointهای امن با اتکا به ctx.initData تأییدشدهٔ پلتفرم
- [ ] اتصال داده و تست موبایل

## فاز پنج — AI و انتشار
- [ ] OpenRouter و Gemini fallback با quota guard قابل تنظیم
- [x] CI پایه برای اجرای تست‌های واحد JavaScript
- [ ] lint/typecheck/build و تست‌های یکپارچه
- [ ] راهنمای فارسی setup، migrate و deploy بر اساس CLI واقعی
- [ ] بازبینی امنیت و پذیرش کاربر پیش از Deploy

## وضعیت فعلی و محدودیت‌ها
- شاخهٔ توسعه: `feature/nabzcoin-js-rewrite`
- نسخهٔ Python در ریشهٔ مخزن تغییر نکرده است.
- CI واحد برای محاسبات اندیکاتور در GitHub Actions موفق شده است؛ این نتیجه اجرای کد روی tgcloud نیست.
- هیچ `tgcloud push` یا `tgcloud migrate` تولیدی انجام نشده است.
- task هشدار و schedule هنوز باید با `tgcloud run` و در محیط آزمایشی پلتفرم اعتبارسنجی شوند.
- ادعای «احتمال موفقیت» برای confidence وجود ندارد؛ confidence فقط امتیاز داخلی الگوریتم است.

## معیار پایان
هر قابلیت تنها زمانی Done است که کد، تست، نتیجهٔ اجرا و مسیر/commit مربوطه ثبت شده باشد. ساخت فایل یا نوشتن مستند به‌تنهایی به معنی تکمیل قابلیت نیست.
