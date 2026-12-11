import { db } from 'sdk';
import { and, desc, eq } from 'sdk/db';
import { alerts, bookmarks, users } from '../schema.js';

export async function ensureUser(from) {
  const userId = Number(from?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new TypeError('شناسه کاربر تلگرام معتبر نیست.');
  }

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
  return db.select().from(users).where(eq(users.userId, Number(userId))).get();
}

export async function setDigitStyle(userId, digitStyle) {
  if (digitStyle !== 'latin' && digitStyle !== 'persian') {
    throw new TypeError('شیوه نمایش رقم معتبر نیست.');
  }
  await db.update(users)
    .set({ digitStyle, updatedAt: new Date() })
    .where(eq(users.userId, Number(userId)))
    .run();
  return getUser(userId);
}

export async function setNotifications(userId, enabled) {
  await db.update(users)
    .set({ notificationsEnabled: Boolean(enabled), updatedAt: new Date() })
    .where(eq(users.userId, Number(userId)))
    .run();
  return getUser(userId);
}

export async function listBookmarks(userId) {
  return db.select().from(bookmarks)
    .where(eq(bookmarks.userId, Number(userId)))
    .orderBy(desc(bookmarks.createdAt), desc(bookmarks.id))
    .all();
}

export async function hasBookmark(userId, symbol) {
  const row = await db.select({ id: bookmarks.id }).from(bookmarks)
    .where(and(
      eq(bookmarks.userId, Number(userId)),
      eq(bookmarks.symbol, String(symbol).trim().toUpperCase()),
    ))
    .get();
  return Boolean(row);
}

export async function addBookmark(userId, symbol) {
  const normalized = String(symbol).trim().toUpperCase();
  await db.run(
    `INSERT INTO bookmarks (user_id, symbol)
     VALUES (:user_id, :symbol)
     ON CONFLICT(user_id, symbol) DO NOTHING`,
    { ':user_id': Number(userId), ':symbol': normalized },
  );
  return hasBookmark(userId, normalized);
}

export async function removeBookmark(userId, symbol) {
  await db.delete(bookmarks).where(and(
    eq(bookmarks.userId, Number(userId)),
    eq(bookmarks.symbol, String(symbol).trim().toUpperCase()),
  )).run();
}

export async function createAlert(userId, symbol, targetPrice, direction) {
  const price = Number(targetPrice);
  const normalized = String(symbol).trim().toUpperCase();
  if (!Number.isFinite(price) || price <= 0) throw new TypeError('قیمت هشدار معتبر نیست.');
  if (direction !== 'above' && direction !== 'below') throw new TypeError('جهت هشدار معتبر نیست.');

  const result = await db.run(
    `INSERT INTO alerts (user_id, symbol, target_price, direction)
     VALUES (:user_id, :symbol, :target_price, :direction)`,
    { ':user_id': Number(userId), ':symbol': normalized, ':target_price': price, ':direction': direction },
  );
  return db.select().from(alerts).where(eq(alerts.id, Number(result.lastInsertRowid))).get();
}

export async function listAlerts(userId, limit = 10) {
  return db.select().from(alerts)
    .where(and(eq(alerts.userId, Number(userId)), eq(alerts.active, true)))
    .orderBy(desc(alerts.id))
    .limit(Math.max(1, Math.min(Number(limit) || 10, 50)))
    .all();
}

export async function deactivateAlert(userId, alertId) {
  const result = await db.update(alerts)
    .set({ active: false, triggeredAt: null })
    .where(and(eq(alerts.id, Number(alertId)), eq(alerts.userId, Number(userId)), eq(alerts.active, true)))
    .run();
  return result.rowsAffected > 0;
}

export async function listActiveAlerts() {
  return db.select().from(alerts).where(eq(alerts.active, true)).orderBy(ascAlertId()).all();
}

function ascAlertId() {
  return alerts.id;
}

export async function claimAlert(alertId) {
  const result = await db.run(
    `UPDATE alerts
     SET active = 0, triggered_at = unixepoch()
     WHERE id = :id AND active = 1`,
    { ':id': Number(alertId) },
  );
  return result.rowsAffected === 1;
}

export async function retryAlert(alertId) {
  await db.run(
    `UPDATE alerts SET active = 1, triggered_at = NULL
     WHERE id = :id AND active = 0 AND triggered_at IS NOT NULL`,
    { ':id': Number(alertId) },
  );
}
