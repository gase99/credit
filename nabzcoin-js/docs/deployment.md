# راهنمای راه‌اندازی NabzCoin روی Telegram Serverless

> این راهنما بر اساس مستندات جاری Telegram Serverless نوشته شده، اما هنوز روی ربات واقعی اجرا نشده است. تا پایان تست آزمایشی، هیچ فرمان انتشار یا migration را اجرا نکنید.

## پیش‌نیازها

- Node.js نسخه 22 یا جدیدتر (برای Vite 7 و ابزارهای توسعه).
- دسترسی مالک یا مدیر به ربات در @BotFather.
- فعال‌سازی Telegram Serverless برای همان ربات.
- CLI Access Token مخصوص Serverless؛ این توکن با Bot Token معمولی تلگرام فرق دارد.

## نصب محلی

از ریشهٔ مخزن وارد پوشهٔ پروژه شوید:

```bash
cd nabzcoin-js
npm install
npm test
npm run build
```

برای اجرای پیش‌نمایش رابط:

```bash
npm run dev
```

مرورگر عادی رابط را با داده‌های نمونه باز می‌کند. اتصال به داده‌های واقعی فقط داخل Mini App میزبانی‌شده در Telegram Serverless فعال می‌شود.

## اتصال CLI به ربات

1. در @BotFather ربات موردنظر را باز کنید.
2. وارد بخش **Serverless** شوید و آن را فعال کنید.
3. از بخش **CLI Access** توکن دسترسی CLI را دریافت کنید.
4. در ترمینال داخل پوشهٔ `nabzcoin-js` اجرا کنید:

```bash
npx tgcloud login
```

5. توکن CLI را در prompt محلی وارد کنید؛ آن را در مخزن، فایل کد یا گفت‌وگوی عمومی قرار ندهید.

## بررسی پیش از انتشار

```bash
npx tgcloud status
npx tgcloud diff
```

ابتدا یک شناسهٔ عددی متعلق به حساب آزمایشی خودتان را در ترمینال محلی تنظیم کنید؛ آن را در گفت‌وگو یا مخزن منتشر نکنید:

```bash
export TG_TEST_USER_ID=123456789  # این عدد را با شناسهٔ واقعی حساب آزمایشی خود جایگزین کنید
npx tgcloud run handlers/message "{ chat: { id: $TG_TEST_USER_ID }, from: { id: $TG_TEST_USER_ID, first_name: 'Test' }, text: '/start' }"
```

این اجرا پیام واقعی `/start` را به همان حساب می‌فرستد. برای endpoint نیز context را با شناسهٔ همان حساب بسازید:

```bash
npx tgcloud run endpoints/getDashboard '{}' --ctx "{ initData: { user: { id: $TG_TEST_USER_ID, first_name: 'Test' } } }"
```

**هشدار:** `tgcloud run` کد محلی را اجرا می‌کند، اما عملیاتش واقعی است؛ از پایگاه‌دادهٔ متصل به ربات و Bot API واقعی استفاده می‌کند. نمونهٔ بالا ردیف کاربر را در دیتابیس ایجاد/به‌روزرسانی می‌کند و handler پیام واقعی می‌فرستد. از حساب آزمایشی خودتان استفاده کنید و این فرمان‌ها را فقط وقتی اجرا کنید که این اثرها را می‌پذیرید.

## انتشار کنترل‌شده

پس از بررسی کامل `diff`، تأیید کاربر و اطمینان از اینکه CLI به ربات درست متصل است:

```bash
npm run build
npx tgcloud push
```

این فرمان کدهای `tgcloud/`، scheduleها و فایل‌های استاتیک `dist` را منتشر می‌کند. اجرای `push` به‌تنهایی migration پایگاه‌داده را اعمال نمی‌کند.

بعد از بررسی تغییرات schema و فقط با تأیید جداگانه:

```bash
npx tgcloud migrate
```

Migrationها مرحله‌ای و تعاملی‌اند؛ پیش از تأیید، نام جدول‌ها و تغییرات پیشنهادی را بخوانید.

## اتصال Mini App به BotFather

پس از push موفق، CLI نشانی دقیق برنامه را چاپ می‌کند. همان نشانی `https://app<app_id>.tgcloud.ai/` را در تنظیمات Mini App/Menu Button ربات در BotFather ثبت کنید. شناسهٔ برنامه را حدس نزنید؛ فقط از URL چاپ‌شده توسط CLI استفاده کنید.

## امنیت و نگهداری

- نسخهٔ Python در ریشهٔ مخزن مرجع است و این پروژه نباید آن را تغییر دهد.
- فایل `.tgcloud/credentials` و کلیدهای سرویس‌ها نباید commit شوند.
- کلیدهای OpenRouter/Gemini تا زمان مشخص شدن روش رسمی و امن مدیریت secret در Telegram Serverless به runtime اضافه نشده‌اند.
- قبل از فعال کردن schedule هشدارها، اجرای task و رفتار retry را در محیط آزمایشی بررسی کنید.
- سیگنال‌ها توصیهٔ سرمایه‌گذاری نیستند و confidence احتمال آماری موفقیت نیست.
