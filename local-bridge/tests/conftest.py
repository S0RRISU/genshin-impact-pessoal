from __future__ import annotations

from uuid import uuid4

import pytest

from bridge.account_store import AccountStore
from bridge.app import BridgeServices
from bridge.hoyolab_service import HoyolabService
from bridge.models import UidAssociation


class FakeCredentialRecord(dict):
    @property
    def value(self) -> str:
        return str(self["CredentialBlob"])


class FakeWinVaultKeyring:
    def __init__(self) -> None:
        self._persist = 3
        self._entries: dict[tuple[str, str], FakeCredentialRecord] = {}

    @property
    def persist(self) -> int:
        return self._persist

    @persist.setter
    def persist(self, value) -> None:
        self._persist = 2 if value == "local machine" else int(value)

    def set_password(self, service: str, username: str, password: str) -> None:
        self._entries[(service, username)] = FakeCredentialRecord(
            Persist=self._persist, CredentialBlob=password, UserName=username
        )

    def get_password(self, service: str, username: str) -> str | None:
        record = self._entries.get((service, username))
        return record.value if record else None

    def delete_password(self, service: str, username: str) -> None:
        if self._entries.pop((service, username), None) is None:
            raise LookupError("not found")

    def _read_credential(self, target: str) -> FakeCredentialRecord | None:
        return next(
            (record for (service, _), record in self._entries.items() if service == target),
            None,
        )


class FakeCredentials:
    def __init__(self) -> None:
        self.values: dict[tuple[str, str], str] = {}
        self.backend = FakeWinVaultKeyring()
        self.deleted: list[str] = []

    def get_cookie(self, account_key: str, name: str) -> str:
        return self.values[(account_key, name)]

    def has_account_credentials(self, account_key: str) -> bool:
        return all((account_key, name) in self.values for name in ("ltuid_v2", "ltoken_v2"))

    def delete_account(self, account_key: str) -> None:
        for name in ("ltuid_v2", "ltoken_v2"):
            self.values.pop((account_key, name), None)
        self.deleted.append(account_key)


class FakeHoyolab:
    def __init__(self, result=None) -> None:
        self.result = result
        self.calls: list[tuple[str, str]] = []

    async def sync(self, account, uid):
        self.calls.append((account.account_key, uid))
        return self.result


@pytest.fixture
def account_store(tmp_path):
    return AccountStore(tmp_path / "SorrisuBridge")


@pytest.fixture
def account(account_store):
    return account_store.add(
        "Test account",
        [UidAssociation(uid="900000001", region="America", nickname="Local test")],
        account_key=f"acc_{uuid4()}",
    )


@pytest.fixture
def credentials(account):
    fake = FakeCredentials()
    fake.values[(account.account_key, "ltuid_v2")] = "test-only-ltuid-cookie"
    fake.values[(account.account_key, "ltoken_v2")] = "test-only-ltoken-cookie"
    return fake


@pytest.fixture
def bridge_services(account_store, credentials):
    return BridgeServices(account_store, credentials, FakeHoyolab())
