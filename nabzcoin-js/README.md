# NabzCoin JS

بازنویسی JavaScript ربات فارسی NabzCoin در کنار نسخهٔ Python موجود. کد Python در ریشهٔ مخزن مرجع است و این پروژه فقط در پوشهٔ `nabzcoin-js/` توسعه می‌یابد.

> **وضعیت فعلی:** اسکلت اولیه به نسخهٔ کاربردی نزدیک شده است؛ دستورات پایه، callbackها، ذخیره‌سازی، دریافت بازار، تحلیل RSI/MACD واقعی و worker هشدار قیمت پیاده‌سازی شده‌اند. با این حال هنوز روی محیط tgcloud اجرا یا Deploy نشده و Mini App و آزمون یکپارچهٔ runtime باقی مانده‌اند.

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
└── tgcloud/
    ├── schema.js
    ├── handlers/
    │   ├── message.js
    │   └── callback_query.js
    ├── lib/
    │   ├── coingecko.js
    │   ├── format.js
    │   ├── indicators.js
    │   ├── repository.js
    │   ├── signals.js
    │   └── ui.js
    └── tasks/
        └── checkAlerts.js
```

## پیاده‌سازی فعلی

- دستورات `/start`, `/help`, `/signals`, `/market`, `/coin`, `/alert`, `/myalerts`, `/settings`, `/bookmarks`.
- منوی پاسخ و callbackهای بازار، صفحه‌بندی سیگنال، انتخاب رمزارز، نشان‌گذاری، ثبت هشدار سریع، حذف هشدار و تنظیمات.
- جداول کاربران، تنظیمات، نشان‌شده‌ها و هشدارها؛ بدون Foreign Key، مطابق محدودیت tgcloud.
- CoinGecko با cache کوتاه و fallback دادهٔ stale محدود.
- RSI با روش Wilder و MACD با EMAهای 12/26 و خط سیگنال 9، از OHLC واقعی ۱۴ روزه.
- در نبود حداقل دادهٔ کندلی، سیگنال ساخته نمی‌شود.
- بررسی هشدارها هر پنج دقیقه از طریق schedule؛ اعلان‌های خاموش نادیده گرفته می‌شوند و خطای ارسال باعث فعال‌سازی مجدد هشدار می‌شود.\n- Mini App فارسی RTL با React 18، TypeScript، Vite، Telegram UI و `@tma.js/sdk-react`؛ شامل بازار، تحلیل، نشان‌شده‌ها، هشدارها و تنظیمات.\n- endpointهای `getDashboard`، `getCoin`، `setBookmark`، `createAlert` و `updateSettings`؛ هویت کاربر از `ctx.initData.user` تأییدشدهٔ پلتفرم گرفته می‌شود.

## موارد باقی‌مانده پیش از انتشار

1. اجرای `npm install` و تست‌های محلی و رفع هر خطای احتمالی.
2. اعتبارسنجی schema و queryها با `npx tgcloud run` و محیط واقعی SDK.
3. بازبینی منطق alert worker، محدودیت CoinGecko و رفتار retry در شرایط خطا.
4. ساخت Mini App فارسی React/TypeScript و endpointهای آن.
5. تکمیل تست‌های یکپارچه، CI و راهنمای استقرار.
6. اجرای `tgcloud push` و `tgcloud migrate` فقط پس از تأیید صریح کاربر.

## توسعه

از داخل این پوشه:

```bash
npm install
npm test
npx tgcloud status
npx tgcloud diff
```

برای اجرای آزمایشی یک handler از `npx tgcloud run` استفاده می‌شود. اجرای `push` و `migrate` روی ربات واقعی تا زمان تأیید کاربر انجام نمی‌شود.

## Mini App\n\n- اجرای محلی: `npm run dev`\n- بررسی TypeScript و ساخت: `npm run build`\n- در مرورگر عادی، برنامه با داده‌های نمونه در حالت پیش‌نمایش نمایش داده می‌شود. در Telegram، endpointهای Serverless دادهٔ واقعی را برمی‌گردانند.\n- `tgcloud.jsonc` خروجی `dist` را به‌عنوان static app معرفی می‌کند.\n\n## نکتهٔ تحلیلی

سیگنال‌ها خروجی الگوریتم تکنیکال‌اند و توصیهٔ سرمایه‌گذاری نیستند. مقدار اطمینان یک امتیاز داخلی مبتنی بر RSI و MACD است، نه احتمال آماری موفقیت معامله.
