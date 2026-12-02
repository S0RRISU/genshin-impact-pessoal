from __future__ import annotations

from types import SimpleNamespace

import keyring
import pytest

from bridge.credential_store import CredentialStore, CredentialStoreError
from conftest import FakeWinVaultKeyring


def make_store(backend=None):
    return CredentialStore(
        backend=backend or FakeWinVaultKeyring(),
        expected_backend_type=FakeWinVaultKeyring,
        diagnostic_api=SimpleNamespace(CRED_PERSIST_LOCAL_MACHINE=2),
    )


def test_backend_must_be_win_vault(monkeypatch):
    monkeypatch.setattr(keyring, "get_keyring", lambda: object())
    with pytest.raises(CredentialStoreError, match="WinVaultKeyring"):
        CredentialStore(expected_backend_type=FakeWinVaultKeyring)


def test_win_vault_is_configured_for_local_machine_before_save():
    backend = FakeWinVaultKeyring()
    store = make_store(backend)
    assert backend.persist == 2
    store.store_cookie("acc_test", "ltuid_v2", "test-only-secret")
    record = backend._read_credential("sorrisu-hoyolab-bridge")
    assert record is not None
    assert record["Persist"] == 2
    assert record["CredentialBlob"] == "test-only-secret"


def test_canary_self_test_reads_persistence_value_and_deletes_entry():
    backend = FakeWinVaultKeyring()
    store = make_store(backend)
    assert store.self_test() is True
    assert backend._entries == {}


def test_canary_fails_closed_when_persistence_is_not_local_machine():
    class WrongPersistence(FakeWinVaultKeyring):
        def set_password(self, service, username, password):
            super().set_password(service, username, password)
            self._entries[(service, username)]["Persist"] = 3

    backend = WrongPersistence()
    store = make_store(backend)
    with pytest.raises(CredentialStoreError, match="did not persist"):
        store.self_test()
    assert backend._entries == {}


def test_canary_failure_does_not_log_its_temporary_value(caplog):
    store = make_store()
    store.self_test()
    assert "test-only-secret" not in caplog.text


def test_secret_is_not_returned_from_existence_check():
    store = make_store()
    store.store_cookie("acc_test", "ltoken_v2", "test-only-secret")
    assert store.has_account_credentials("acc_test") is False
    assert store.get_cookie("acc_test", "ltoken_v2") == "test-only-secret"
