from __future__ import annotations

import os
import secrets
from importlib import import_module
from typing import Any
from uuid import uuid4

from .config import SERVICE_NAME

LOCAL_MACHINE_PERSISTENCE = 2  # CRED_PERSIST_LOCAL_MACHINE
COOKIE_NAMES = ("ltuid_v2", "ltoken_v2")


class CredentialStoreError(RuntimeError):
    pass


def _load_win_vault_type() -> Any:
    if os.name != "nt":
        raise CredentialStoreError("Windows Credential Manager is required.")
    try:
        from keyring.backends.Windows import WinVaultKeyring
    except Exception as exc:
        raise CredentialStoreError(
            "The Windows Credential Manager backend is unavailable."
        ) from exc
    return WinVaultKeyring


def _load_win_credential_api() -> Any:
    if os.name != "nt":
        raise CredentialStoreError("Windows Credential Manager is required.")
    try:
        windows_backend = import_module("keyring.backends.Windows")
        win32cred = getattr(windows_backend, "win32cred")
    except Exception as exc:
        raise CredentialStoreError(
            "Could not access the Windows Credential Manager API."
        ) from exc
    return win32cred


class CredentialStore:
    """Strict WinVault-only credential access with persistence verification."""

    def __init__(
        self,
        backend: Any = None,
        expected_backend_type: Any = None,
        diagnostic_api: Any = None,
    ) -> None:
        if backend is None:
            try:
                import keyring

                backend = keyring.get_keyring()
            except Exception as exc:
                raise CredentialStoreError("Could not load the configured keyring backend.") from exc
        expected_type = expected_backend_type or _load_win_vault_type()
        if not isinstance(backend, expected_type):
            raise CredentialStoreError(
                "Unsafe keyring backend. WinVaultKeyring is required; no fallback is allowed."
            )
        self.backend = backend
        self._diagnostic_api = diagnostic_api
        try:
            self.backend.persist = "local machine"
        except Exception as exc:
            raise CredentialStoreError("Could not configure LOCAL_MACHINE persistence.") from exc

    @staticmethod
    def _username(account_key: str, cookie_name: str) -> str:
        if cookie_name not in COOKIE_NAMES:
            raise CredentialStoreError("Unknown credential field.")
        return f"{account_key}:{cookie_name}"

    def store_cookie(self, account_key: str, cookie_name: str, value: str) -> None:
        if not value:
            raise CredentialStoreError("Credential value cannot be empty.")
        try:
            self.backend.persist = "local machine"
            self.backend.set_password(
                SERVICE_NAME, self._username(account_key, cookie_name), value
            )
        except Exception as exc:
            raise CredentialStoreError("Could not save the credential in Windows Credential Manager.") from exc

    def get_cookie(self, account_key: str, cookie_name: str) -> str:
        try:
            value = self.backend.get_password(
                SERVICE_NAME, self._username(account_key, cookie_name)
            )
        except Exception as exc:
            raise CredentialStoreError("Could not read the saved credential.") from exc
        if not isinstance(value, str) or not value:
            raise CredentialStoreError("A required credential is missing from the Windows vault.")
        return value

    def has_account_credentials(self, account_key: str) -> bool:
        try:
            return all(
                self.backend.get_password(
                    SERVICE_NAME, self._username(account_key, cookie_name)
                )
                is not None
                for cookie_name in COOKIE_NAMES
            )
        except Exception:
            return False

    def delete_account(self, account_key: str) -> None:
        delete_error_type = None
        try:
            from keyring.errors import PasswordDeleteError

            delete_error_type = PasswordDeleteError
        except Exception:
            pass
        for cookie_name in COOKIE_NAMES:
            try:
                self.backend.delete_password(
                    SERVICE_NAME, self._username(account_key, cookie_name)
                )
            except Exception as exc:
                if delete_error_type is not None and isinstance(exc, delete_error_type):
                    continue
                raise CredentialStoreError(
                    "Could not remove all credentials from Windows Credential Manager."
                ) from exc

    def self_test(self) -> bool:
        """Write, directly read, verify LOCAL_MACHINE, compare, and delete a canary."""
        api = self._diagnostic_api or _load_win_credential_api()
        target = f"{SERVICE_NAME}:diagnostic:{uuid4()}"
        username = f"diagnostic:{uuid4()}"
        expected_secret = secrets.token_urlsafe(32)
        saved = False
        verified = False
        try:
            self.backend.persist = "local machine"
            self.backend.set_password(target, username, expected_secret)
            saved = True
            record = self.backend._read_credential(target)
            if record is None:
                raise CredentialStoreError("Windows vault self-test could not read its canary.")
            if int(record["Persist"]) != int(api.CRED_PERSIST_LOCAL_MACHINE):
                raise CredentialStoreError("Windows vault did not persist the canary locally.")
            if record.value != expected_secret:
                raise CredentialStoreError("Windows vault canary value did not match.")
            verified = True
        except CredentialStoreError:
            raise
        except Exception as exc:
            raise CredentialStoreError("Windows Credential Manager self-test failed.") from exc
        finally:
            if saved:
                try:
                    self.backend.delete_password(target, username)
                    if self.backend._read_credential(target) is not None:
                        raise CredentialStoreError(
                            "Windows vault self-test could not confirm canary deletion."
                        )
                except CredentialStoreError:
                    raise
                except Exception as exc:
                    raise CredentialStoreError(
                        "Windows vault self-test could not delete its canary."
                    ) from exc
        if not verified:
            raise CredentialStoreError("Windows Credential Manager self-test failed.")
        return True
