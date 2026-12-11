# NabzCoin JS

بازنویسی JavaScript/TypeScript ربات فارسی NabzCoin در کنار نسخهٔ Python موجود.

> وضعیت فعلی: اسکلت مستندات و قواعد runtime ایجاد شده است. این شاخه هنوز نسخهٔ کامل ربات نیست و تا تکمیل مهاجرت قابلیت‌ها نباید Deploy تولیدی شود.

## تصمیم runtime
Backend مستقر روی Telegram Serverless با JavaScript بومی و SDK رسمی `sdk` نوشته می‌شود. محیط runtime پکیج npm، فایل‌سیستم و Node built-ins را ارائه نمی‌کند؛ ارتباط HTTP از `sdk/fetch` و Bot API/DB/Tasks از SDK انجام می‌شود. grammY و zod در ماژول‌های مستقر قابل import نیستند. ابزارهای توسعه و Mini App می‌توانند خارج از `tgcloud/` وابستگی‌های npm داشته باشند.

## ساختار هدف

```text
nabzcoin-js/
├── AGENTS.md
├── README.md
├── docs/
│   └── implementation-plan.md
└── tgcloud/
    ├── schema.js
    ├── handlers/
    ├── endpoints/
    ├── lib/
    └── tasks/
```

## ویژگی‌هایی که باید حفظ شوند
- /start و منوی اصلی
- /signals، /market، /coin
- /alert و /myalerts
- /settings و /bookmarks
- مسیرهای callback و انتخاب سریع، حذف هشدار، تغییر تنظیمات و نشان‌گذاری رمزارزها
- ذخیره کاربران، تنظیمات، نشانک‌ها و هشدارها

## شاخص‌ها
نسخهٔ Python فعلی RSI را از تغییر ۲۴ ساعته تخمین می‌زند و MACD را محاسبه نمی‌کند. این رفتار نباید در نسخهٔ جدید به‌عنوان اندیکاتور واقعی معرفی شود. RSI و MACD واقعی فقط پس از دریافت کندل‌های معتبر و کافی قابل نمایش‌اند؛ در غیر این صورت سیگنال فنی باید «داده کافی نیست» باشد.

## توسعه
ابتدا مستندات رسمی Telegram Serverless و قرارداد SDK بررسی شود. سپس schema و migration طراحی، قابلیت‌ها به‌صورت مرحله‌ای منتقل، و برای هر مرحله تست رگرسیون نوشته شود. Deploy تولیدی فقط پس از تکمیل تست‌ها و تأیید کاربر انجام می‌شود.
