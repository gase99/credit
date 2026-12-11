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
