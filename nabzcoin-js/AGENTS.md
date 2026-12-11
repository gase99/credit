# NabzCoin JS implementation guide

## Scope and invariants
- This directory is the JavaScript/TypeScript rewrite. The existing Python project at the repository root is the behavioral reference and must not be modified by work in this directory.
- Deployable Telegram Serverless modules live only under `tgcloud/` and must be plain JavaScript modules.
- Runtime imports are restricted to `sdk` and relative imports within `tgcloud/`; do not import npm packages in deployed modules (including grammY, zod, axios, node built-ins, or filesystem/network APIs).
- Relative module imports must include the `.js` extension.
- Keep front-end/build tooling and all developer-only dependencies outside `tgcloud/`.

## Platform rules
- One flat module per Telegram update type under `tgcloud/handlers/`.
- Mini App backend functions live flat under `tgcloud/endpoints/`; background functions live flat under `tgcloud/tasks/`.
- Use the platform SDK for Bot API, database, outbound HTTP, cache/KV, and task queue.
- Mini App endpoints receive platform-verified Telegram init data in `ctx.initData`; do not reimplement or bypass platform verification.
- Database calls are asynchronous. Schema declarations are in the single `tgcloud/schema.js`; schema deployment and database migration are separate operations.
- Never commit bot tokens, CLI credentials, API keys, or secrets.

## Product requirements
- Preserve the Python bot's user-facing features: /start, /signals, /market, /coin, /alert, /myalerts, /settings, /bookmarks, help, menu actions, and callback flows.
- Persian-only UX, RTL, semantic green/red signals, saffron only for confidence >= 85, and monospace/code formatting for prices, symbols, percentages, and indicators.
- Do not claim a technical indicator is calculated unless it uses real historical candle data. If data is insufficient, explicitly return unavailable/no signal.
- Alert processing must be idempotent and safe under retries/concurrent task execution.
- CoinGecko integration must handle timeouts, 429/rate limits, cache and bounded stale fallback.
- AI provider fallback and quota limits must be configurable; never assume free-tier quotas.

## Required verification
- For every migrated feature, add tests/fixtures and document the corresponding Python behavior.
- Before a task is marked complete, verify the code against the current official Telegram Serverless SDK docs and run the platform's local/module test command where possible.
- Do not deploy or run real Bot API sends until the user explicitly authorizes production access.
- Keep changes inside `nabzcoin-js/` unless a change to root project files is explicitly approved.
