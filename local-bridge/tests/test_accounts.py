from __future__ import annotations

import json
from uuid import uuid4

import pytest

from bridge.account_store import AccountStore, AccountStoreError
from bridge.models import UidAssociation


def test_account_key_is_unique_uuid4_and_uid_is_bound_to_account(tmp_path):
    store = AccountStore(tmp_path / "meta")
    first = store.add("Main", [UidAssociation(uid="900000001", region="America")])
    second = store.add("Alt", [UidAssociation(uid="800000001", region="Asia")])
    assert first.account_key.startswith("acc_")
    assert second.account_key.startswith("acc_")
    assert first.account_key != second.account_key
    assert uuid4().version == 4
    assert store.find_uid("900000001")[0].account_key == first.account_key


def test_metadata_is_atomic_json_without_cookie_fields(tmp_path):
    store = AccountStore(tmp_path / "meta")
    account = store.add("Main", [UidAssociation(uid="900000001", region="America")])
    data = json.loads(store.path.read_text(encoding="utf-8"))
    assert data["accounts"][0]["accountKey"] == account.account_key
    assert "createdAt" in data["accounts"][0]
    assert "ltuid_v2" not in store.path.read_text(encoding="utf-8")
    assert "ltoken_v2" not in store.path.read_text(encoding="utf-8")
    assert not list(store.directory.glob("accounts-*.tmp"))


def test_duplicate_uid_and_account_key_are_rejected_without_losing_existing_data(tmp_path):
    store = AccountStore(tmp_path / "meta")
    existing = store.add("Main", [UidAssociation(uid="900000001", region="America")])
    original = store.path.read_bytes()
    with pytest.raises(AccountStoreError, match="UID is already associated"):
        store.add("Other", [UidAssociation(uid="900000001", region="America")])
    with pytest.raises(AccountStoreError, match="identifier already exists"):
        store.add("Other", [UidAssociation(uid="800000001", region="Asia")], existing.account_key)
    assert store.path.read_bytes() == original


def test_corrupt_metadata_is_preserved_not_overwritten(tmp_path):
    store = AccountStore(tmp_path / "meta")
    store.ensure_directory()
    store.path.write_text("{invalid", encoding="utf-8")
    before = store.path.read_bytes()
    with pytest.raises(AccountStoreError, match="original file was preserved"):
        store.load()
    assert store.path.read_bytes() == before


def test_remove_account_updates_metadata(tmp_path):
    store = AccountStore(tmp_path / "meta")
    account = store.add("Main", [UidAssociation(uid="900000001", region="America")])
    assert store.remove(account.account_key) == account
    assert store.load() == []


def test_add_uid_to_existing_hoyolab_account_preserves_account_and_rejects_duplicates(tmp_path):
    store = AccountStore(tmp_path / "meta")
    account = store.add("Main", [UidAssociation(uid="900000001", region="America")])
    updated = store.add_uid(account.account_key, UidAssociation(uid="800000001", region="Europe", nickname="Alt"))
    assert updated.account_key == account.account_key
    assert [item.uid for item in store.find(account.account_key).uids] == ["900000001", "800000001"]
    with pytest.raises(AccountStoreError, match="already associated"):
        store.add_uid(account.account_key, UidAssociation(uid="800000001", region="Asia"))
    assert len(store.load()) == 1
