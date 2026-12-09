"""SQLite schema and immutable database model objects."""

from __future__ import annotations

from dataclasses import dataclass

SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY,
    first_name TEXT NOT NULL DEFAULT '',
    username TEXT,
    digit_style TEXT NOT NULL DEFAULT 'latin'
        CHECK (digit_style IN ('latin', 'persian')),
    notifications_enabled INTEGER NOT NULL DEFAULT 1
        CHECK (notifications_enabled IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS bookmarks (
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, symbol)
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    target_price REAL NOT NULL CHECK (target_price > 0),
    direction TEXT NOT NULL CHECK (direction IN ('above', 'below')),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    triggered_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(active, symbol);
CREATE INDEX IF NOT EXISTS idx_alerts_user_active ON alerts(user_id, active, id DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, created_at DESC);
"""


@dataclass(frozen=True, slots=True)
class User:
    user_id: int
    first_name: str
    username: str | None
    digit_style: str
    notifications_enabled: bool
    created_at: str
    updated_at: str


@dataclass(frozen=True, slots=True)
class Alert:
    id: int
    user_id: int
    symbol: str
    target_price: float
    direction: str
    active: bool
    created_at: str
    triggered_at: str | None


@dataclass(frozen=True, slots=True)
class Bookmark:
    user_id: int
    symbol: str
    created_at: str
