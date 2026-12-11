# برنامهٔ مهاجرت NabzCoin

## فاز صفر — پایه و قواعد runtime
- [x] ثبت تصمیم استفاده از SDK رسمی Telegram Serverless
- [x] تعیین مرز کد مستقر: فقط JavaScriptهای داخل `tgcloud/`
- [x] ثبت الزام عدم تغییر پروژه Python
- [ ] افزودن تنظیمات CLI/config بر اساس قالب رسمی tgcloud و تأیید build
- [ ] اجرای یک handler آزمایشی با ابزار رسمی `tgcloud run`

## فاز یک — داده و سازگاری
- [ ] استخراج کامل مدل‌ها و قراردادهای Repository از نسخه Python
- [ ] طراحی schema SQLite مطابق DSL رسمی tgcloud
- [ ] migration و repository برای users/settings/bookmarks/alerts
- [ ] تست حفظ داده و رفتارهای موجود

## فاز دو — ربات و بازار
- [ ] پیام‌های فارسی و formatter
- [ ] /start، /help، /market، /coin
- [ ] CoinGecko client از SDK fetch با timeout، cache و 429 handling
- [ ] /signals فقط با شاخص‌های واقعی؛ عدم تولید سیگنال در کمبود داده
- [ ] /alert، /myalerts و همه callbackها
- [ ] /settings و /bookmarks
- [ ] تست رگرسیون برای هر مسیر

## فاز سه — هشدارهای پس‌زمینه
- [ ] task بررسی قیمت و تحویل هشدار
- [ ] schedule مطابق قابلیت رسمی پلتفرم
- [ ] idempotency، claim اتمیک و retry امن
- [ ] تست اجرای هم‌زمان و جلوگیری از اعلان تکراری

## فاز چهار — Mini App
- [ ] React + TypeScript + Vite در پوشهٔ جدا از runtime
- [ ] Telegram Mini App SDK و رابط فارسی RTL
- [ ] endpointهای امن با اتکا به ctx.initData تأییدشدهٔ پلتفرم
- [ ] اتصال داده و تست موبایل

## فاز پنج — AI و انتشار
- [ ] OpenRouter و Gemini fallback با quota guard قابل تنظیم
- [ ] CI برای lint/typecheck/test/build
- [ ] راهنمای فارسی setup، migrate و deploy بر اساس CLI واقعی
- [ ] بازبینی امنیت و پذیرش کاربر پیش از Deploy

## معیار پایان
هر قابلیت تنها زمانی Done است که کد، تست، نتیجهٔ اجرا و مسیر/commit مربوطه ثبت شده باشد. ساخت فایل یا نوشتن مستند به‌تنهایی به معنی تکمیل قابلیت نیست.
