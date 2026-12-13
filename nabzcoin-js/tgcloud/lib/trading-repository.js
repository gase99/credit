import { db } from 'sdk';
import { and, asc, desc, eq, gt, gte, lt } from 'sdk/db';
import { backtestRuns, paperTrades, serviceHealth, signalHistory, userReports, users } from '../schema.js';

const MAX_OPEN_PAPER_TRADES_PER_USER = 10;

function userIdOf(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('شناسه کاربر معتبر نیست.');
  return id;
}

function marketOf(value) {
  const market = String(value ?? '').toLowerCase();
  if (market !== 'spot' && market !== 'futures') throw new TypeError('بازار معتبر نیست.');
  return market;
}

function pairOf(value) {
  const symbol = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,20}USDT$/.test(symbol)) throw new TypeError('جفت‌ارز USDT معتبر نیست.');
  return symbol;
}

function positive(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new TypeError(label + ' باید عددی مثبت باشد.');
  return number;
}

function optionalPositive(value, label) {
  if (value === null || value === undefined || value === '') return null;
  return positive(value, label);
}

function json(value) {
  return JSON.stringify(value ?? {});
}

export async function saveSignalHistory(signal, sourceKey) {
  const market = marketOf(signal?.market);
  const symbol = pairOf(signal?.symbol);
  const action = String(signal?.action || '');
  if (!['BUY', 'LONG', 'SHORT', 'NO_ACTION'].includes(action)) throw new TypeError('نوع سیگنال معتبر نیست.');
  if (market === 'spot' && action === 'SHORT') throw new TypeError('سیگنال فروش استقراضی برای Spot مجاز نیست.');
  const score = Number(signal?.score);
  if (!Number.isInteger(score) || score < -100 || score > 100) throw new TypeError('امتیاز سیگنال معتبر نیست.');
  const key = String(sourceKey ?? '').trim();
  if (!key || key.length > 200) throw new TypeError('کلید یکتای سیگنال معتبر نیست.');

  await db.run(
    `INSERT INTO signal_history (
      source_key, market, symbol, action, score, entry, stop_loss,
      take_profit_1, take_profit_2, engine_version, timeframe_scores_json, snapshot_json
    ) VALUES (
      :source_key, :market, :symbol, :action, :score, :entry, :stop_loss,
      :take_profit_1, :take_profit_2, :engine_version, :timeframe_scores_json, :snapshot_json
    ) ON CONFLICT(source_key) DO UPDATE SET
      action = excluded.action,
      score = excluded.score,
      entry = excluded.entry,
      stop_loss = excluded.stop_loss,
      take_profit_1 = excluded.take_profit_1,
      take_profit_2 = excluded.take_profit_2,
      timeframe_scores_json = excluded.timeframe_scores_json,
      snapshot_json = excluded.snapshot_json`,
    {
      ':source_key': key,
      ':market': market,
      ':symbol': symbol,
      ':action': action,
      ':score': score,
      ':entry': optionalPositive(signal.entry, 'قیمت ورود'),
      ':stop_loss': optionalPositive(signal.stopLoss, 'حد ضرر'),
      ':take_profit_1': optionalPositive(signal.takeProfit1, 'حد سود اول'),
      ':take_profit_2': optionalPositive(signal.takeProfit2, 'حد سود دوم'),
      ':engine_version': String(signal.engineVersion || 'unknown').slice(0, 40),
      ':timeframe_scores_json': json(signal.timeframeScores),
      ':snapshot_json': json(signal.timeframeDetails),
    },
  );
  return db.select().from(signalHistory).where(eq(signalHistory.sourceKey, key)).get();
}

export async function listSignalHistory({ market, symbol, limit = 30 } = {}) {
  const conditions = [];
  if (market) conditions.push(eq(signalHistory.market, marketOf(market)));
  if (symbol) conditions.push(eq(signalHistory.symbol, pairOf(symbol)));
  let query = db.select().from(signalHistory);
  if (conditions.length === 1) query = query.where(conditions[0]);
  else if (conditions.length > 1) query = query.where(and(...conditions));
  return query.orderBy(desc(signalHistory.createdAt), desc(signalHistory.id))
    .limit(Math.max(1, Math.min(Number(limit) || 30, 100)))
    .all();
}

export async function openPaperTrade({
  userId, signalId, market, symbol, side, quantity, entryFeeRate = 0.001,
}) {
  const owner = userIdOf(userId);
  const type = marketOf(market);
  const pair = pairOf(symbol);
  const direction = String(side ?? '').toLowerCase();
  if (!['long', 'short'].includes(direction)) throw new TypeError('جهت معامله معتبر نیست.');
  if (type === 'spot' && direction !== 'long') throw new TypeError('در معاملات Spot فقط موقعیت خرید مجاز است.');
  const size = positive(quantity, 'حجم معامله');
  const feeRate = Number(entryFeeRate);
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 0.01) throw new TypeError('نرخ کارمزد ورود معتبر نیست.');

  const signalKey = Number(signalId);
  if (!Number.isSafeInteger(signalKey) || signalKey <= 0) throw new TypeError('شناسه سیگنال معتبر نیست.');
  const signal = await db.select().from(signalHistory).where(eq(signalHistory.id, signalKey)).get();
  const validActions = direction === 'long' ? ['BUY', 'LONG'] : ['SHORT'];
  if (!signal || signal.market !== type || signal.symbol !== pair || !validActions.includes(signal.action)) {
    throw new TypeError('سیگنال معتبر و سازگار برای شروع معامله آزمایشی پیدا نشد.');
  }
  const entry = positive(signal.entry, 'قیمت ورود سیگنال');
  const stop = optionalPositive(signal.stopLoss, 'حد ضرر سیگنال');
  const target1 = optionalPositive(signal.takeProfit1, 'حد سود اول سیگنال');
  const target2 = optionalPositive(signal.takeProfit2, 'حد سود دوم سیگنال');
  if (entry * size > 1_000_000_000_000) throw new RangeError('ارزش اسمی معامله آزمایشی بیش از حد مجاز است.');
  const fee = entry * size * feeRate;
  if (direction === 'long') {
    if (stop !== null && stop >= entry) throw new TypeError('حد ضرر خرید باید پایین‌تر از ورود باشد.');
    if (target1 !== null && target1 <= entry) throw new TypeError('حد سود خرید باید بالاتر از ورود باشد.');
    if (target2 !== null && target1 !== null && target2 <= target1) throw new TypeError('حد سود دوم باید از حد سود اول بالاتر باشد.');
  } else {
    if (stop !== null && stop <= entry) throw new TypeError('حد ضرر فروش باید بالاتر از ورود باشد.');
    if (target1 !== null && target1 >= entry) throw new TypeError('حد سود فروش باید پایین‌تر از ورود باشد.');
    if (target2 !== null && target1 !== null && target2 >= target1) throw new TypeError('حد سود دوم باید از حد سود اول پایین‌تر باشد.');
  }

  const result = await db.run(
    `INSERT INTO paper_trades (
      user_id, signal_id, market, symbol, side, entry_price, quantity,
      stop_loss, take_profit_1, take_profit_2, fees_paid
    )
    SELECT
      :user_id, :signal_id, :market, :symbol, :side, :entry_price, :quantity,
      :stop_loss, :take_profit_1, :take_profit_2, :fees_paid
    WHERE (
      SELECT COUNT(*) FROM paper_trades
      WHERE user_id = :user_id AND status = 'open'
    ) < :max_open`,
    {
      ':user_id': owner,
      ':signal_id': signalKey,
      ':market': type,
      ':symbol': pair,
      ':side': direction,
      ':entry_price': entry,
      ':quantity': size,
      ':stop_loss': stop,
      ':take_profit_1': target1,
      ':take_profit_2': target2,
      ':fees_paid': fee,
      ':max_open': MAX_OPEN_PAPER_TRADES_PER_USER,
    },
  );
  if (result.rowsAffected !== 1) {
    throw new RangeError('حداکثر ۱۰ معامله آزمایشی باز می‌توانید داشته باشید.');
  }
  return db.select().from(paperTrades).where(eq(paperTrades.id, Number(result.lastInsertRowid))).get();
}

export async function closePaperTrade({ userId, tradeId, exitPrice, exitFeeRate = 0.001 }) {
  const owner = userIdOf(userId);
  const id = Number(tradeId);
  const exit = positive(exitPrice, 'قیمت خروج');
  const feeRate = Number(exitFeeRate);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('شناسه معامله معتبر نیست.');
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 0.01) throw new TypeError('نرخ کارمزد خروج معتبر نیست.');

  const result = await db.run(
    `UPDATE paper_trades
     SET status = 'closed',
         exit_price = :exit_price,
         realized_pnl = CASE
           WHEN side = 'long' THEN ((:exit_price - entry_price) * quantity)
           ELSE ((entry_price - :exit_price) * quantity)
         END - fees_paid - (:exit_price * quantity * :exit_fee_rate),
         fees_paid = fees_paid + (:exit_price * quantity * :exit_fee_rate),
         closed_at = unixepoch()
     WHERE id = :id AND user_id = :user_id AND status = 'open'`,
    { ':exit_price': exit, ':exit_fee_rate': feeRate, ':id': id, ':user_id': owner },
  );
  if (result.rowsAffected !== 1) return null;
  return db.select().from(paperTrades).where(and(
    eq(paperTrades.id, id),
    eq(paperTrades.userId, owner),
  )).get();
}

export async function listPaperTrades(userId, status = 'open', limit = 50) {
  const owner = userIdOf(userId);
  if (!['open', 'closed', 'cancelled', 'all'].includes(status)) throw new TypeError('وضعیت معاملات معتبر نیست.');
  const conditions = [eq(paperTrades.userId, owner)];
  if (status !== 'all') conditions.push(eq(paperTrades.status, status));
  return db.select().from(paperTrades)
    .where(and(...conditions))
    .orderBy(desc(paperTrades.openedAt), desc(paperTrades.id))
    .limit(Math.max(1, Math.min(Number(limit) || 50, 100)))
    .all();
}

export async function createBacktestRun({
  userId, market, symbol, interval, strategyVersion, startTime, endTime, initialCapital,
}) {
  const owner = userIdOf(userId);
  const type = marketOf(market);
  const pair = pairOf(symbol);
  const timeframe = String(interval ?? '');
  const start = Number(startTime);
  const end = Number(endTime);
  const capital = positive(initialCapital, 'سرمایه مجازی');
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new TypeError('بازه زمانی بک‌تست معتبر نیست.');
  const result = await db.run(
    `INSERT INTO backtest_runs (
      user_id, market, symbol, interval, strategy_version, start_time, end_time, initial_capital, status
    ) VALUES (
      :user_id, :market, :symbol, :interval, :strategy_version, :start_time, :end_time, :initial_capital, 'queued'
    )`,
    {
      ':user_id': owner,
      ':market': type,
      ':symbol': pair,
      ':interval': timeframe,
      ':strategy_version': String(strategyVersion || 'unknown').slice(0, 40),
      ':start_time': Math.floor(start / 1000),
      ':end_time': Math.floor(end / 1000),
      ':initial_capital': capital,
    },
  );
  return db.select().from(backtestRuns).where(eq(backtestRuns.id, Number(result.lastInsertRowid))).get();
}

export async function startBacktestRun({ runId, userId }) {
  const owner = userIdOf(userId);
  const id = Number(runId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('شناسه بک‌تست معتبر نیست.');
  const result = await db.update(backtestRuns).set({ status: 'running' }).where(and(
    eq(backtestRuns.id, id),
    eq(backtestRuns.userId, owner),
    eq(backtestRuns.status, 'queued'),
  )).run();
  if (result.rowsAffected !== 1) return null;
  return db.select().from(backtestRuns).where(and(
    eq(backtestRuns.id, id),
    eq(backtestRuns.userId, owner),
  )).get();
}

export async function finishBacktestRun({ runId, userId, finalEquity, metrics, status = 'completed' }) {
  const owner = userIdOf(userId);
  const id = Number(runId);
  const equity = Number(finalEquity);
  if (!Number.isFinite(equity) || equity < 0) throw new TypeError('ارزش نهایی باید عددی غیرمنفی باشد.');
  if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('شناسه بک‌تست معتبر نیست.');
  if (!['completed', 'failed'].includes(status)) throw new TypeError('وضعیت بک‌تست معتبر نیست.');
  const result = await db.update(backtestRuns).set({
    finalEquity: equity,
    metricsJson: json(metrics),
    status,
  }).where(and(
    eq(backtestRuns.id, id),
    eq(backtestRuns.userId, owner),
    eq(backtestRuns.status, 'running'),
  )).run();
  if (result.rowsAffected !== 1) return null;
  return db.select().from(backtestRuns).where(and(
    eq(backtestRuns.id, id),
    eq(backtestRuns.userId, owner),
  )).get();
}

export async function listBacktestRuns(userId, limit = 20) {
  return db.select().from(backtestRuns)
    .where(eq(backtestRuns.userId, userIdOf(userId)))
    .orderBy(desc(backtestRuns.createdAt), desc(backtestRuns.id))
    .limit(Math.max(1, Math.min(Number(limit) || 20, 50)))
    .all();
}

export async function saveUserReport({ userId, period, periodStart, periodEnd, payload }) {
  const owner = userIdOf(userId);
  if (!['daily', 'weekly'].includes(period)) throw new TypeError('دوره گزارش معتبر نیست.');
  const start = Number(periodStart);
  const end = Number(periodEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new TypeError('بازه گزارش معتبر نیست.');
  await db.run(
    `INSERT INTO user_reports (user_id, period, period_start, period_end, payload_json)
     VALUES (:user_id, :period, :period_start, :period_end, :payload_json)
     ON CONFLICT(user_id, period, period_start) DO UPDATE SET
       period_end = excluded.period_end,
       payload_json = excluded.payload_json`,
    {
      ':user_id': owner,
      ':period': period,
      ':period_start': Math.floor(start / 1000),
      ':period_end': Math.floor(end / 1000),
      ':payload_json': json(payload),
    },
  );
  return db.select().from(userReports).where(and(
    eq(userReports.userId, owner),
    eq(userReports.period, period),
    eq(userReports.periodStart, new Date(Math.floor(start / 1000) * 1000)),
  )).get();
}


export async function getSignalHistoryById(signalId) {
  const id = Number(signalId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return db.select().from(signalHistory).where(eq(signalHistory.id, id)).get();
}

export async function getPaperTrade(userId, tradeId) {
  const owner = userIdOf(userId);
  const id = Number(tradeId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return db.select().from(paperTrades).where(and(
    eq(paperTrades.id, id),
    eq(paperTrades.userId, owner),
  )).get();
}


export async function listReportRecipients(afterUserId = 0, limit = 25) {
  const cursor = Number(afterUserId);
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new TypeError('نشانگر گزارش معتبر نیست.');
  return db.select({
    userId: users.userId,
    firstName: users.firstName,
    digitStyle: users.digitStyle,
  }).from(users).where(and(
    eq(users.notificationsEnabled, true),
    gt(users.userId, cursor),
  )).orderBy(asc(users.userId))
    .limit(Math.max(1, Math.min(Number(limit) || 25, 50)))
    .all();
}

export async function listClosedPaperTrades(userId, startTime, endTime) {
  const owner = userIdOf(userId);
  const start = new Date(Number(startTime));
  const end = new Date(Number(endTime));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
    throw new TypeError('بازه گزارش معتبر نیست.');
  }
  return db.select().from(paperTrades).where(and(
    eq(paperTrades.userId, owner),
    eq(paperTrades.status, 'closed'),
    gte(paperTrades.closedAt, start),
    lt(paperTrades.closedAt, end),
  )).orderBy(desc(paperTrades.closedAt), desc(paperTrades.id)).all();
}

export async function recordServiceHealth({ service, status, latencyMs = null, errorCode = null, details = '' }) {
  const name = String(service ?? '').trim().slice(0, 80);
  if (!name) throw new TypeError('نام سرویس معتبر نیست.');
  if (!['ok', 'degraded', 'down'].includes(status)) throw new TypeError('وضعیت سلامت معتبر نیست.');
  const latency = latencyMs === null ? null : Number(latencyMs);
  if (latency !== null && (!Number.isFinite(latency) || latency < 0)) throw new TypeError('زمان پاسخ معتبر نیست.');
  await db.run(
    `INSERT INTO service_health (service, status, latency_ms, error_code, details)
     VALUES (:service, :status, :latency_ms, :error_code, :details)`,
    {
      ':service': name,
      ':status': status,
      ':latency_ms': latency,
      ':error_code': errorCode ? String(errorCode).slice(0, 80) : null,
      ':details': String(details || '').slice(0, 500),
    },
  );
}

export async function listRecentServiceHealth(limit = 50) {
    return db.select().from(serviceHealth)
    .orderBy(desc(serviceHealth.checkedAt), desc(serviceHealth.id))
    .limit(Math.max(1, Math.min(Number(limit) || 50, 200)))
    .all();
}


export async function listAllOpenPaperTrades(afterTradeId = 0, limit = 100) {
  const cursor = Number(afterTradeId);
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new TypeError('نشانگر معاملات معتبر نیست.');
  return db.select().from(paperTrades)
    .where(and(eq(paperTrades.status, 'open'), gt(paperTrades.id, cursor)))
    .orderBy(asc(paperTrades.id))
    .limit(Math.max(1, Math.min(Number(limit) || 100, 200)))
    .all();
}


export async function listUserReports(userId, limit = 20) {
  const owner = userIdOf(userId);
  return db.select().from(userReports)
    .where(eq(userReports.userId, owner))
    .orderBy(desc(userReports.createdAt), desc(userReports.id))
    .limit(Math.max(1, Math.min(Number(limit) || 20, 50)))
    .all();
}
