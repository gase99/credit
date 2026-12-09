"""Small asynchronous repository layer backed by aiosqlite."""

from __future__ import annotations

import asyncio
import math
from pathlib import Path
from typing import Any

import aiosqlite

from src.db.models import SCHEMA, Alert, Bookmark, User


def _user(row: aiosqlite.Row) -> User:
    return User(
        user_id=int(row["user_id"]),
        first_name=str(row["first_name"] or ""),
        username=row["username"],
        digit_style=str(row["digit_style"]),
        notifications_enabled=bool(row["notifications_enabled"]),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def _alert(row: aiosqlite.Row) -> Alert:
    return Alert(
        id=int(row["id"]),
        user_id=int(row["user_id"]),
        symbol=str(row["symbol"]),
        target_price=float(row["target_price"]),
        direction=str(row["direction"]),
        active=bool(row["active"]),
        created_at=str(row["created_at"]),
        triggered_at=row["triggered_at"],
    )


def _bookmark(row: aiosqlite.Row) -> Bookmark:
    return Bookmark(
        user_id=int(row["user_id"]),
        symbol=str(row["symbol"]),
        created_at=str(row["created_at"]),
    )


class Repository:
    """Database access for users, saved symbols, and price alerts."""

    def __init__(self, connection: aiosqlite.Connection) -> None:
        self._connection = connection
        self._lock = asyncio.Lock()
        self._closed = False

    @classmethod
    async def connect(cls, path: Path | str) -> Repository:
        database_path = Path(path)
        if str(database_path) != ":memory:":
            database_path.parent.mkdir(parents=True, exist_ok=True)
        connection = await aiosqlite.connect(str(database_path))
        connection.row_factory = aiosqlite.Row
        await connection.execute("PRAGMA foreign_keys = ON")
        await connection.execute("PRAGMA busy_timeout = 5000")
        if str(database_path) != ":memory:":
            await connection.execute("PRAGMA journal_mode = WAL")
        await connection.executescript(SCHEMA)
        await connection.commit()
        return cls(connection)

    async def close(self) -> None:
        if not self._closed:
            self._closed = True
            await self._connection.close()

    async def ensure_user(
        self, user_id: int, first_name: str = "", username: str | None = None
    ) -> User:
        async with self._lock:
            await self._connection.execute(
                """
                INSERT INTO users (user_id, first_name, username)
                VALUES (?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    first_name = excluded.first_name,
                    username = excluded.username,
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                """,
                (int(user_id), first_name[:255], username[:255] if username else None),
            )
            await self._connection.commit()
        user = await self.get_user(user_id)
        if user is None:
            raise RuntimeError("User upsert completed without a readable row")
        return user

    async def get_user(self, user_id: int) -> User | None:
        async with self._connection.execute(
            "SELECT * FROM users WHERE user_id = ?", (int(user_id),)
        ) as cursor:
            row = await cursor.fetchone()
        return _user(row) if row is not None else None

    async def set_digit_style(self, user_id: int, digit_style: str) -> User | None:
        if digit_style not in {"latin", "persian"}:
            raise ValueError("digit_style must be 'latin' or 'persian'")
        async with self._lock:
            await self._connection.execute(
                "UPDATE users SET digit_style = ?, "
                "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') "
                "WHERE user_id = ?",
                (digit_style, int(user_id)),
            )
            await self._connection.commit()
        return await self.get_user(user_id)

    async def set_notifications(self, user_id: int, enabled: bool) -> User | None:
        async with self._lock:
            await self._connection.execute(
                "UPDATE users SET notifications_enabled = ?, "
                "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') "
                "WHERE user_id = ?",
                (int(enabled), int(user_id)),
            )
            await self._connection.commit()
        return await self.get_user(user_id)

    async def toggle_bookmark(self, user_id: int, symbol: str) -> bool:
        normalized = symbol.strip().upper()
        async with self._lock:
            async with self._connection.execute(
                "SELECT 1 FROM bookmarks WHERE user_id = ? AND symbol = ?",
                (int(user_id), normalized),
            ) as cursor:
                exists = await cursor.fetchone() is not None
            if exists:
                await self._connection.execute(
                    "DELETE FROM bookmarks WHERE user_id = ? AND symbol = ?",
                    (int(user_id), normalized),
                )
                saved = False
            else:
                await self._connection.execute(
                    "INSERT INTO bookmarks (user_id, symbol) VALUES (?, ?)",
                    (int(user_id), normalized),
                )
                saved = True
            await self._connection.commit()
        return saved

    async def has_bookmark(self, user_id: int, symbol: str) -> bool:
        async with self._connection.execute(
            "SELECT 1 FROM bookmarks WHERE user_id = ? AND symbol = ?",
            (int(user_id), symbol.strip().upper()),
        ) as cursor:
            return await cursor.fetchone() is not None

    async def list_bookmarks(self, user_id: int) -> list[Bookmark]:
        async with self._connection.execute(
            "SELECT * FROM bookmarks WHERE user_id = ? "
            "ORDER BY created_at DESC, symbol ASC",
            (int(user_id),),
        ) as cursor:
            rows = await cursor.fetchall()
        return [_bookmark(row) for row in rows]

    async def create_alert(
        self,
        user_id: int,
        symbol: str,
        target_price: float,
        direction: str,
    ) -> Alert:
        try:
            numeric_target = float(target_price)
        except (TypeError, ValueError) as exc:
            raise ValueError(
                "Alert target price must be a positive finite number"
            ) from exc
        if (
            direction not in {"above", "below"}
            or not math.isfinite(numeric_target)
            or numeric_target <= 0
        ):
            raise ValueError("Alert direction and target price are invalid")
        normalized = symbol.strip().upper()
        async with self._lock:
            cursor = await self._connection.execute(
                """
                INSERT INTO alerts (user_id, symbol, target_price, direction)
                VALUES (?, ?, ?, ?)
                """,
                (int(user_id), normalized, numeric_target, direction),
            )
            alert_id = int(cursor.lastrowid)
            await cursor.close()
            await self._connection.commit()
        alert = await self.get_alert(alert_id)
        if alert is None:
            raise RuntimeError("Alert insert completed without a readable row")
        return alert

    async def get_alert(self, alert_id: int) -> Alert | None:
        async with self._connection.execute(
            "SELECT * FROM alerts WHERE id = ?", (int(alert_id),)
        ) as cursor:
            row = await cursor.fetchone()
        return _alert(row) if row is not None else None

    async def list_alerts(self, user_id: int, limit: int = 50) -> list[Alert]:
        async with self._connection.execute(
            "SELECT * FROM alerts WHERE user_id = ? AND active = 1 "
            "ORDER BY id DESC LIMIT ?",
            (int(user_id), max(1, min(int(limit), 100))),
        ) as cursor:
            rows = await cursor.fetchall()
        return [_alert(row) for row in rows]

    async def active_alerts(self) -> list[Alert]:
        async with self._connection.execute(
            "SELECT * FROM alerts WHERE active = 1 ORDER BY id ASC"
        ) as cursor:
            rows = await cursor.fetchall()
        return [_alert(row) for row in rows]

    async def deactivate_alert(self, user_id: int, alert_id: int) -> bool:
        async with self._lock:
            cursor = await self._connection.execute(
                "UPDATE alerts SET active = 0, triggered_at = NULL "
                "WHERE id = ? AND user_id = ? "
                "AND (active = 1 OR triggered_at IS NOT NULL)",
                (int(alert_id), int(user_id)),
            )
            changed = cursor.rowcount > 0
            await cursor.close()
            await self._connection.commit()
        return changed

    async def mark_alert_triggered(self, alert_id: int) -> bool:
        """Atomically claim an active alert so overlapping workers cannot resend it."""
        async with self._lock:
            cursor = await self._connection.execute(
                """
                UPDATE alerts
                SET active = 0, triggered_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                WHERE id = ? AND active = 1
                """,
                (int(alert_id),),
            )
            changed = cursor.rowcount > 0
            await cursor.close()
            await self._connection.commit()
        return changed

    async def reactivate_alert(self, alert_id: int) -> None:
        """Make a claimed alert retryable when Telegram delivery fails."""
        async with self._lock:
            await self._connection.execute(
                "UPDATE alerts SET active = 1, triggered_at = NULL "
                "WHERE id = ? AND active = 0 AND triggered_at IS NOT NULL",
                (int(alert_id),),
            )
            await self._connection.commit()

    async def get_preferences(self, user_id: int) -> dict[str, Any]:
        user = await self.get_user(user_id)
        if user is None:
            return {"digit_style": "latin", "notifications_enabled": True}
        return {
            "digit_style": user.digit_style,
            "notifications_enabled": user.notifications_enabled,
        }
