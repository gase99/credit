import pytest

from src.db.repo import Repository


@pytest.mark.asyncio
async def test_user_settings_bookmarks_and_alerts_persist(tmp_path) -> None:
    database = tmp_path / "nabzcoin.db"
    repository = await Repository.connect(database)
    user = await repository.ensure_user(42, "Nima", "nima")
    assert user.digit_style == "latin"
    assert user.notifications_enabled is True

    await repository.set_digit_style(42, "persian")
    await repository.set_notifications(42, False)
    assert await repository.toggle_bookmark(42, "btc") is True
    assert await repository.has_bookmark(42, "BTC") is True

    alert = await repository.create_alert(42, "BTC", 70000, "above")
    assert len(await repository.list_alerts(42)) == 1
    await repository.close()

    reopened = await Repository.connect(database)
    saved_user = await reopened.get_user(42)
    assert saved_user is not None
    assert saved_user.digit_style == "persian"
    assert saved_user.notifications_enabled is False
    assert [item.symbol for item in await reopened.list_bookmarks(42)] == ["BTC"]
    assert (await reopened.get_alert(alert.id)).active is True
    assert await reopened.mark_alert_triggered(alert.id) is True
    assert await reopened.mark_alert_triggered(alert.id) is False
    assert await reopened.list_alerts(42) == []
    await reopened.close()
