"""M4 tests: IST timezone config, atomic dedup, dead push token cleanup, retries, and pruning."""
from unittest.mock import MagicMock, patch

import notifier


def test_celery_timezone_and_beat_schedule():
    assert notifier.celery_app.conf.timezone == "Asia/Kolkata"
    assert "prune-old-notifications-daily" in notifier.celery_app.conf.beat_schedule
    assert "check-session-expiry-every-minute" in notifier.celery_app.conf.beat_schedule
    assert "check-session-over-every-minute" in notifier.celery_app.conf.beat_schedule
    assert "upcoming-session-reminder-every-5-minutes" in notifier.celery_app.conf.beat_schedule


def test_atomic_dedup_key():
    fake_redis = MagicMock()
    fake_redis.set.side_effect = [True, False]
    assert notifier._claim_dedup_key(fake_redis, "k:1", 7200) is True
    assert notifier._claim_dedup_key(fake_redis, "k:1", 7200) is False
    fake_redis.set.assert_called_with("k:1", "1", ex=7200, nx=True)


def test_send_expo_push_clears_device_not_registered():
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "data": [
            {"status": "ok"},
            {"status": "error", "details": {"error": "DeviceNotRegistered"}},
        ]
    }
    mock_client = MagicMock()
    mock_client.__enter__.return_value.post.return_value = mock_resp

    with patch("notifier.httpx.Client", return_value=mock_client), \
         patch("notifier._clear_dead_push_tokens") as clear_mock:
        results = notifier.send_expo_push(
            ["ExponentPushToken[good]", "ExponentPushToken[stale]"],
            "Test",
            "Body",
        )
        assert len(results) == 2
        clear_mock.assert_called_once_with(["ExponentPushToken[stale]"])


def test_send_expo_push_retries_on_500():
    fail_resp = MagicMock()
    fail_resp.status_code = 503
    ok_resp = MagicMock()
    ok_resp.status_code = 200
    ok_resp.json.return_value = {"data": [{"status": "ok"}]}

    mock_client = MagicMock()
    mock_client.__enter__.return_value.post.side_effect = [fail_resp, ok_resp]

    with patch("notifier.httpx.Client", return_value=mock_client), \
         patch("notifier.time.sleep"):
        results = notifier.send_expo_push(["ExponentPushToken[abc]"], "Hi", "There", max_retries=2)
        assert results == [{"status": "ok"}]
        assert mock_client.__enter__.return_value.post.call_count == 2


def test_format_time_12h():
    assert notifier._format_time_12h("06:00:00") == "6:00 AM"
    assert notifier._format_time_12h("12:30:00") == "12:30 PM"
    assert notifier._format_time_12h("19:00:00") == "7:00 PM"
    assert notifier._format_time_12h("00:15:00") == "12:15 AM"
