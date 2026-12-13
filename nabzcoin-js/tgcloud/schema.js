import { table, integer, text, real, boolean, index, uniqueIndex, check, sql } from 'sdk/db';

export const users = table('users', {
  userId: integer('user_id').primaryKey(),
  firstName: text('first_name').notNull().default(''),
  username: text('username'),
  digitStyle: text('digit_style').notNull().default('latin'),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  digitStyleCheck: check('users_digit_style_check', sql`${t.digitStyle} IN ('latin', 'persian')`),
}));

export const bookmarks = table('bookmarks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  symbol: text('symbol').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  userSymbolUnique: uniqueIndex('bookmarks_user_symbol_uq').on(t.userId, t.symbol),
  userCreatedIndex: index('bookmarks_user_created_idx').on(t.userId, t.createdAt),
}));

export const alerts = table('alerts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  symbol: text('symbol').notNull(),
  targetPrice: real('target_price').notNull(),
  direction: text('direction').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  triggeredAt: integer('triggered_at', { mode: 'timestamp' }),
}, (t) => ({
  targetPriceCheck: check('alerts_target_price_check', sql`${t.targetPrice} > 0`),
  directionCheck: check('alerts_direction_check', sql`${t.direction} IN ('above', 'below')`),
  activeSymbolIndex: index('alerts_active_symbol_idx').on(t.active, t.symbol),
  userActiveIndex: index('alerts_user_active_idx').on(t.userId, t.active, t.id),
}));

// Relationships are enforced by application code: tgcloud's SQLite runtime
// intentionally does not support foreign-key constraints or cascades.

 
export const signalHistory = table('signal_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sourceKey: text('source_key').notNull(),
  market: text('market').notNull(),
  symbol: text('symbol').notNull(),
  action: text('action').notNull(),
  score: integer('score').notNull(),
  entry: real('entry'),
  stopLoss: real('stop_loss'),
  takeProfit1: real('take_profit_1'),
  takeProfit2: real('take_profit_2'),
  engineVersion: text('engine_version').notNull(),
  timeframeScoresJson: text('timeframe_scores_json').notNull().default('{}'),
  snapshotJson: text('snapshot_json').notNull().default('{}'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  sourceKeyUnique: uniqueIndex('signal_history_source_key_uq').on(t.sourceKey),
  marketSymbolCreatedIndex: index('signal_history_market_symbol_created_idx').on(t.market, t.symbol, t.createdAt),
  marketCreatedIndex: index('signal_history_market_created_idx').on(t.market, t.createdAt),
  marketCheck: check('signal_history_market_check', sql`${t.market} IN ('spot', 'futures')`),
  actionCheck: check('signal_history_action_check', sql`${t.action} IN ('BUY', 'LONG', 'SHORT', 'NO_ACTION')`),
  scoreCheck: check('signal_history_score_check', sql`${t.score} BETWEEN -100 AND 100`),
  spotActionCheck: check('signal_history_spot_action_check', sql`${t.market} != 'spot' OR ${t.action} != 'SHORT'`),
}));

export const paperTrades = table('paper_trades', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  signalId: integer('signal_id'),
  market: text('market').notNull(),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(),
  entryPrice: real('entry_price').notNull(),
  quantity: real('quantity').notNull(),
  stopLoss: real('stop_loss'),
  takeProfit1: real('take_profit_1'),
  takeProfit2: real('take_profit_2'),
  status: text('status').notNull().default('open'),
  exitPrice: real('exit_price'),
  realizedPnl: real('realized_pnl'),
  feesPaid: real('fees_paid').notNull().default(0),
  openedAt: integer('opened_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  closedAt: integer('closed_at', { mode: 'timestamp' }),
}, (t) => ({
  userStatusOpenedIndex: index('paper_trades_user_status_opened_idx').on(t.userId, t.status, t.openedAt),
  symbolMarketStatusIndex: index('paper_trades_symbol_market_status_idx').on(t.symbol, t.market, t.status),
  sideCheck: check('paper_trades_side_check', sql`${t.side} IN ('long', 'short')`),
  statusCheck: check('paper_trades_status_check', sql`${t.status} IN ('open', 'closed', 'cancelled')`),
  entryPriceCheck: check('paper_trades_entry_price_check', sql`${t.entryPrice} > 0`),
  quantityCheck: check('paper_trades_quantity_check', sql`${t.quantity} > 0`),
  feesCheck: check('paper_trades_fees_check', sql`${t.feesPaid} >= 0`),
  marketCheck: check('paper_trades_market_check', sql`${t.market} IN ('spot', 'futures')`),
  spotSideCheck: check('paper_trades_spot_side_check', sql`${t.market} != 'spot' OR ${t.side} = 'long'`),
}));

export const backtestRuns = table('backtest_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  market: text('market').notNull(),
  symbol: text('symbol').notNull(),
  interval: text('interval').notNull(),
  strategyVersion: text('strategy_version').notNull(),
  startTime: integer('start_time', { mode: 'timestamp' }).notNull(),
  endTime: integer('end_time', { mode: 'timestamp' }).notNull(),
  initialCapital: real('initial_capital').notNull(),
  finalEquity: real('final_equity'),
  metricsJson: text('metrics_json').notNull().default('{}'),
  status: text('status').notNull().default('completed'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  userCreatedIndex: index('backtest_runs_user_created_idx').on(t.userId, t.createdAt),
  symbolMarketIntervalIndex: index('backtest_runs_symbol_market_interval_idx').on(t.symbol, t.market, t.interval),
  statusCheck: check('backtest_runs_status_check', sql`${t.status} IN ('queued', 'running', 'completed', 'failed')`),
  capitalCheck: check('backtest_runs_capital_check', sql`${t.initialCapital} > 0`),
  timeRangeCheck: check('backtest_runs_time_range_check', sql`${t.endTime} > ${t.startTime}`),
  marketCheck: check('backtest_runs_market_check', sql`${t.market} IN ('spot', 'futures')`),
  intervalCheck: check('backtest_runs_interval_check', sql`${t.interval} IN ('1m', '5m', '15m', '1h', '4h', '1d', '1w')`),
}));

export const userReports = table('user_reports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  period: text('period').notNull(),
  periodStart: integer('period_start', { mode: 'timestamp' }).notNull(),
  periodEnd: integer('period_end', { mode: 'timestamp' }).notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  userPeriodStartUnique: uniqueIndex('user_reports_user_period_start_uq').on(t.userId, t.period, t.periodStart),
  periodCheck: check('user_reports_period_check', sql`${t.period} IN ('daily', 'weekly')`),
  periodRangeCheck: check('user_reports_period_range_check', sql`${t.periodEnd} > ${t.periodStart}`),
}));

export const serviceHealth = table('service_health', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  service: text('service').notNull(),
  status: text('status').notNull(),
  latencyMs: integer('latency_ms'),
  errorCode: text('error_code'),
  details: text('details').notNull().default(''),
  checkedAt: integer('checked_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
}, (t) => ({
  serviceCheckedIndex: index('service_health_service_checked_idx').on(t.service, t.checkedAt),
  statusCheck: check('service_health_status_check', sql`${t.status} IN ('ok', 'degraded', 'down')`),
}));
