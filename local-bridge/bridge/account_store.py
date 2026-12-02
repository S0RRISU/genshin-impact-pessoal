from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from threading import RLock
from uuid import uuid4

from pydantic import ValidationError

from .config import data_directory
from .models import AccountFile, AccountMetadata, UidAssociation


class AccountStoreError(RuntimeError):
    pass


class AccountStore:
    """Atomic metadata-only account store. It never accepts credential values."""

    def __init__(self, directory: Path | None = None) -> None:
        self.directory = directory if directory is not None else data_directory()
        self.path = self.directory / "accounts.json"
        self._lock = RLock()

    def ensure_directory(self) -> None:
        try:
            self.directory.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise AccountStoreError("Could not prepare the local metadata directory.") from exc

    def load(self) -> list[AccountMetadata]:
        with self._lock:
            if not self.path.exists():
                return []
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8"))
                return AccountFile.model_validate(raw).accounts
            except (OSError, json.JSONDecodeError, ValidationError) as exc:
                raise AccountStoreError(
                    "Account metadata is unreadable or invalid; the original file was preserved."
                ) from exc

    def add(
        self, label: str, uids: list[UidAssociation], account_key: str | None = None
    ) -> AccountMetadata:
        accounts = self.load()
        key = account_key or f"acc_{uuid4()}"
        if any(account.account_key == key for account in accounts):
            raise AccountStoreError("The generated account identifier already exists.")
        known_uids = {entry.uid for account in accounts for entry in account.uids}
        if any(entry.uid in known_uids for entry in uids):
            raise AccountStoreError("A UID is already associated with a saved account.")
        account = AccountMetadata(
            accountKey=key,
            label=label.strip(),
            uids=uids,
            createdAt=datetime.now(timezone.utc),
        )
        self.save([*accounts, account])
        return account

    def find(self, account_key: str) -> AccountMetadata | None:
        return next((item for item in self.load() if item.account_key == account_key), None)

    def find_uid(self, uid: str) -> tuple[AccountMetadata, UidAssociation] | None:
        for account in self.load():
            for association in account.uids:
                if association.uid == uid:
                    return account, association
        return None

    def add_uid(
        self, account_key: str, association: UidAssociation
    ) -> AccountMetadata:
        accounts = self.load()
        selected = next((item for item in accounts if item.account_key == account_key), None)
        if selected is None:
            raise AccountStoreError("The selected HoYoLAB account does not exist.")
        if any(entry.uid == association.uid for account in accounts for entry in account.uids):
            raise AccountStoreError("A UID is already associated with a saved account.")
        updated = selected.model_copy(update={"uids": [*selected.uids, association]})
        self.save([updated if item.account_key == account_key else item for item in accounts])
        return updated

    def remove(self, account_key: str) -> AccountMetadata | None:
        accounts = self.load()
        selected = next((item for item in accounts if item.account_key == account_key), None)
        if selected is None:
            return None
        self.save([item for item in accounts if item.account_key != account_key])
        return selected

    def save(self, accounts: list[AccountMetadata]) -> None:
        document = AccountFile(accounts=accounts)
        payload = json.dumps(
            document.model_dump(mode="json", by_alias=True),
            ensure_ascii=False,
            indent=2,
        )
        self.ensure_directory()
        temporary_path: Path | None = None
        with self._lock:
            try:
                with tempfile.NamedTemporaryFile(
                    mode="w",
                    encoding="utf-8",
                    newline="\n",
                    dir=self.directory,
                    prefix="accounts-",
                    suffix=".tmp",
                    delete=False,
                ) as temporary:
                    temporary_path = Path(temporary.name)
                    temporary.write(payload)
                    temporary.flush()
                    os.fsync(temporary.fileno())
                os.replace(temporary_path, self.path)
            except OSError as exc:
                if temporary_path is not None:
                    temporary_path.unlink(missing_ok=True)
                raise AccountStoreError("Could not atomically save account metadata.") from exc
