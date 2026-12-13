import { db } from 'sdk';
import { and, asc, desc, eq } from 'sdk/db';
import { alerts, bookmarks, users } from '../schema.js';

const MAX_ACTIVE_ALERTS_PER_USER = 10;

function normalizeUserId(value) {
  const userId = Number(value);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new TypeError('شناسه کاربر تلگرام معتبر نیست.');
  }
  return userId;
}

function normalizeSymbol(value) {
  const symbol = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,15}$/.test(symbol)) {
    throw new TypeError('نماد رمزارز معتبر نیست.');
  }
  return symbol;
}

export async function ensureUser(from) {
  const userId = normalizeUserId(from?.id);
  await db.run(
    `INSERT INTO users (user_id, first_name, username)
     VALUES (:user_id, :first_name, :username)
     ON CONFLICT(user_id) DO UPDATE SET
       first_name = excluded.first_name,
       username = excluded.username,
       updated_at = unixepoch()`,
    {
      ':user_id': userId,
      ':first_name': String(from.first_name || '').slice(0, 255),
      ':username': from.username ? String(from.username).slice(0, 255) : null,
    },
  );

  return db.select().from(users).where(eq(users.userId, userId)).get();
}

export async function getUser(userId) {
  return db.select().from(users).where(eq(users.userId, normalizeUserId(userId))).get();
}

export async function setDigitStyle(userId, digitStyle) {
  const id = normalizeUserId(userId);
  if (digitStyle !== 'latin' && digitStyle !== 'persian') {
    throw new TypeError('شیوه نمایش رقم معتبر نیست.');
  }
  await db.update(users)
    .set({ digitStyle, updatedAt: new Date() })
    .where(eq(users.userId, id))
    .run();
  return getUser(id);
}

export async function setNotifications(userId, enabled) {
  const id = normalizeUserId(userId);
  if (typeof enabled !== 'boolean') {
    throw new TypeError('وضعیت اعلان‌ها معتبر نیست.');
  }
  await db.update(users)
    .set({ notificationsEnabled: enabled, updatedAt: new Date() })
    .where(eq(users.userId, id))
    .run();
  return getUser(id);
}

export async function listBookmarks(userId) {
  return db.select().from(bookmarks)
    .where(eq(bookmarks.userId, normalizeUserId(userId)))
    .orderBy(desc(bookmarks.createdAt), desc(bookmarks.id))
    .all();
}

export async function hasBookmark(userId, symbol) {
  const row = await db.select({ id: bookmarks.id }).from(bookmarks)
    .where(and(
      eq(bookmarks.userId, normalizeUserId(userId)),
      eq(bookmarks.symbol, normalizeSymbol(symbol)),
    ))
    .get();
  return Boolean(row);
}

export async function addBookmark(userId, symbol) {
  const id = normalizeUserId(userId);
  const normalized = normalizeSymbol(symbol);
  await db.run(
    `INSERT INTO bookmarks (user_id, symbol)
     VALUES (:user_id, :symbol)
     ON CONFLICT(user_id, symbol) DO NOTHING`,
    { ':user_id': id, ':symbol': normalized },
  );
  return hasBookmark(id, normalized);
}

export async function removeBookmark(userId, symbol) {
  await db.delete(bookmarks).where(and(
    eq(bookmarks.userId, normalizeUserId(userId)),
    eq(bookmarks.symbol, normalizeSymbol(symbol)),
  )).run();
}

export async function createAlert(userId, symbol, targetPrice, direction) {
  const id = normalizeUserId(userId);
  const price = Number(targetPrice);
  const normalized = normalizeSymbol(symbol);
  if (!Number.isFinite(price) || price <= 0) throw new TypeError('قیمت هشدار معتبر نیست.');
  if (direction !== 'above' && direction !== 'below') throw new TypeError('جهت هشدار معتبر نیست.');

  // A single conditional INSERT enforces the per-user cap atomically.
  const result = await db.run(
    `INSERT INTO alerts (user_id, symbol, target_price, direction)
     SELECT :user_id, :symbol, :target_price, :direction
     WHERE (SELECT COUNT(*) FROM alerts WHERE user_id = :user_id AND active = 1) < :max_active`,
    {
      ':user_id': id,
      ':symbol': normalized,
      ':target_price': price,
      ':direction': direction,
      ':max_active': MAX_ACTIVE_ALERTS_PER_USER,
    },
  );
  if (result.rowsAffected !== 1) {
    throw new RangeError('حداکثر ۱۰ هشدار فعال می‌توانید داشته باشید. ابتدا یکی از هشدارهای قبلی را حذف کنید.');
  }
  return db.select().from(alerts).where(eq(alerts.id, Number(result.lastInsertRowid))).get();
}

export async function listAlerts(userId, limit = 10) {
  return db.select().from(alerts)
    .where(and(eq(alerts.userId, normalizeUserId(userId)), eq(alerts.active, true)))
    .orderBy(desc(alerts.id))
    .limit(Math.max(1, Math.min(Number(limit) || 10, 50)))
    .all();
}

export async function deactivateAlert(userId, alertId) {
  const id = normalizeUserId(userId);
  const alert = Number(alertId);
  if (!Number.isSafeInteger(alert) || alert <= 0) return false;
  const result = await db.update(alerts)
    .set({ active: false, triggeredAt: null })
    .where(and(eq(alerts.id, alert), eq(alerts.userId, id), eq(alerts.active, true)))
    .run();
  return result.rowsAffected > 0;
}

export async function listActiveAlerts() {
  return db.select().from(alerts).where(eq(alerts.active, true)).orderBy(asc(alerts.id)).all();
}

export async function claimAlert(alertId) {
  const id = Number(alertId);
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  const result = await db.run(
    `UPDATE alerts
     SET active = 0, triggered_at = unixepoch()
     WHERE id = :id AND active = 1`,
    { ':id': id },
  );
  return result.rowsAffected === 1;
}

export async function retryAlert(alertId) {
  const id = Number(alertId);
  if (!Number.isSafeInteger(id) || id <= 0) return;
  await db.run(
    `UPDATE alerts SET active = 1, triggered_at = NULL
     WHERE id = :id AND active = 0 AND triggered_at IS NOT NULL`,
    { ':id': id },
  );
}
