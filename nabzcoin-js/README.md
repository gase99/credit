# NabzCoin JS

بازنویسی JavaScript ربات فارسی NabzCoin در کنار نسخهٔ Python موجود. کد Python در ریشهٔ مخزن مرجع است و این پروژه فقط در پوشهٔ `nabzcoin-js/` توسعه می‌یابد.

> **وضعیت فعلی:** دستورات اصلی، callbackها، ذخیره‌سازی، دریافت بازار، تحلیل RSI/MACD واقعی، هشدارهای زمان‌بندی‌شده، endpointهای امن و رابط اولیهٔ Mini App پیاده‌سازی شده‌اند. CI شامل بررسی syntax، تست واحد و build/typecheck فرانت‌اند موفق شده است. هنوز روی محیط واقعی tgcloud اجرا یا Deploy نشده است.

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
    │   ├── setBookmark.js
    │   ├── createAlert.js
    │   └── updateSettings.js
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
- CoinGecko با timeout دوازده‌ثانیه‌ای، cache کوتاه، fallback دادهٔ stale محدود و مدیریت پاسخ 429.
- RSI با روش Wilder و MACD با EMAهای 12/26 و خط سیگنال 9، از OHLC واقعی ۱۴ روزه.
- در نبود حداقل دادهٔ کندلی، سیگنال ساخته نمی‌شود.
- بررسی هشدارها هر پنج دقیقه از طریق schedule؛ اعلان‌های خاموش نادیده گرفته می‌شوند و خطای ارسال باعث فعال‌سازی مجدد هشدار می‌شود.
- Mini App فارسی RTL با React 18، TypeScript، Vite، Telegram UI و `@tma.js/sdk-react`؛ شامل بازار، تحلیل، نشان‌شده‌ها، هشدارها و تنظیمات.
- endpointهای `getDashboard`, `getCoin`, `setBookmark`, `createAlert`, `updateSettings`؛ هویت کاربر از `ctx.initData.user` تأییدشدهٔ پلتفرم گرفته می‌شود.

## موارد باقی‌مانده پیش از انتشار

1. اجرای `npx tgcloud run` برای handlerها و endpointها و اعتبارسنجی schema/queryها با محیط واقعی SDK.
2. اعمال migration آزمایشی و بررسی repository روی پایگاه‌داده tgcloud.
3. بازبینی منطق alert worker، محدودیت CoinGecko و رفتار retry در شرایط خطا.
4. تست موبایل واقعی Mini App در Telegram و بهبود تجربهٔ کاربری.
5. تکمیل تست‌های یکپارچه، AI با secretهای امن، CI کامل و راهنمای استقرار.
6. اجرای `tgcloud push` و `tgcloud migrate` فقط پس از تأیید صریح کاربر.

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

سیگنال‌ها خروجی الگوریتم تکنیکال‌اند و توصیهٔ سرمایه‌گذاری نیستند. مقدار اطمینان یک امتیاز داخلی مبتنی بر RSI و MACD است، نه احتمال آماری موفقیت معامله.
