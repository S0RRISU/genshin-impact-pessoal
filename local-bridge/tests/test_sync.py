from __future__ import annotations

import asyncio
from types import SimpleNamespace

import aiohttp
import genshin
from bridge.hoyolab_service import HoyolabService
from bridge.models import UidAssociation
from bridge.normalizers import normalize_full_user, sanitize_image_urls


class FakeClient:
    def __init__(self, payload=None, error=None):
        self.payload = payload
        self.error = error
        self.calls = []
        self.closed = False

    async def get_full_genshin_user(self, uid):
        self.calls.append(uid)
        if self.error:
            raise self.error
        return self.payload

    async def close(self):
        self.closed = True


def full_user(**overrides):
    defaults = {
        "stats": {"achievements": 123},
        "explorations": [{"id": 1, "exploration": 42}],
        "characters": [{"id": 10000126, "name": "Zibai"}],
        "abyss": {"season": 1, "total_stars": 36},
    }
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


def test_sync_uses_installed_genshin_api_and_normalizes_real_response(account, credentials):
    client = FakeClient(payload=full_user())
    captured = {}

    def client_factory(cookies, **kwargs):
        captured["cookies"] = cookies
        captured.update(kwargs)
        return client

    async def updater():
        captured["updated_catalog"] = True

    result = asyncio.run(HoyolabService(credentials, client_factory, updater).sync(account, "900000001"))
    assert result.status == "ok"
    assert result.data == {
        "stats": {"achievements": 123},
        "explorations": [{"id": 1, "exploration": 42}],
        "characters": [{"id": 10000126, "name": "Zibai"}],
        "abyss": {"season": 1, "total_stars": 36},
    }
    assert captured["uid"] == 900000001
    assert captured["lang"] == "pt-pt"
    assert captured["game"] == genshin.Game.GENSHIN
    assert captured["region"] == genshin.Region.OVERSEAS
    assert captured["updated_catalog"] is True
    assert client.calls == [900000001]
    assert client.closed is True


def test_sync_uses_chinese_region_only_when_association_says_china(account, credentials):
    china_account = account.model_copy(
        update={"uids": [UidAssociation(uid="100000001", region="China")]}
    )
    client = FakeClient(payload=full_user())
    captured = {}

    def factory(cookies, **kwargs):
        captured.update(kwargs)
        return client

    result = asyncio.run(HoyolabService(credentials, factory, lambda: _noop()).sync(china_account, "100000001"))
    assert result.status == "ok"
    assert captured["region"] == genshin.Region.CHINESE


async def _noop():
    return None


def test_unassociated_uid_returns_account_mismatch_without_reading_cookies(account):
    class NoReadCredentials:
        def get_cookie(self, *_):
            raise AssertionError("credentials must not be read for an unassociated UID")

    result = asyncio.run(HoyolabService(NoReadCredentials(), updater=_noop).sync(account, "800000001"))
    assert result.status == "account_mismatch"


def test_auth_exception_becomes_auth_expired_without_exception_text(
    account, credentials, monkeypatch
):
    class ExpiredCookies(Exception):
        pass

    monkeypatch.setattr(genshin.errors, "InvalidCookies", ExpiredCookies)
    client = FakeClient(error=ExpiredCookies("test-only-secret-token"))
    result = asyncio.run(HoyolabService(
        credentials,
        lambda cookies, **kwargs: client,
        _noop,
    ).sync(account, "900000001"))
    assert result.status == "auth_expired"
    assert result.errorCode == "auth_expired"
    assert "test-only-secret-token" not in str(result.model_dump())


def test_network_error_is_sanitized(account, credentials):
    client = FakeClient(error=aiohttp.ClientConnectionError("test-only-secret-token"))
    result = asyncio.run(HoyolabService(
        credentials,
        lambda cookies, **kwargs: client,
        _noop,
    ).sync(account, "900000001"))
    assert result.status == "error"
    assert result.errorCode == "network_error"
    assert "test-only-secret-token" not in str(result.model_dump())


def test_normalization_failure_is_reported_without_payload_leak(account, credentials):
    client = FakeClient(payload=full_user(stats=object()))
    result = asyncio.run(HoyolabService(
        credentials,
        lambda cookies, **kwargs: client,
        _noop,
    ).sync(account, "900000001"))
    assert result.status == "error"
    assert result.errorCode == "parse_error"


def test_partial_response_preserves_present_fields_and_marks_absence():
    result = normalize_full_user(
        full_user(stats={"days_active": 2}, abyss=None), "acc_test", "900000001"
    )
    assert result.status == "partial_data"
    assert result.data == {
        "stats": {"days_active": 2},
        "explorations": [{"id": 1, "exploration": 42}],
        "characters": [{"id": 10000126, "name": "Zibai"}],
    }
    assert "abyss" in result.message


def test_image_url_normalization_changes_only_duplicated_png_suffix():
    data = {
        "icon": "https://cdn.example/avatar.png.png?size=small#img",
        "other": "https://cdn.example/valid.png?copy=.png.png",
        "nested": ["https://cdn.example/valid.webp", "local.png.png"],
    }
    assert sanitize_image_urls(data) == {
        "icon": "https://cdn.example/avatar.png?size=small#img",
        "other": "https://cdn.example/valid.png?copy=.png.png",
        "nested": ["https://cdn.example/valid.webp", "local.png.png"],
    }
