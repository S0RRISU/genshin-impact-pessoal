from __future__ import annotations

import importlib.metadata
import socket
import sys
from dataclasses import dataclass
from .account_store import AccountStore
from .credential_store import CredentialStore


@dataclass(frozen=True)
class Check:
    name: str
    ok: bool
    detail: str


@dataclass(frozen=True)
class DoctorReport:
    checks: tuple[Check, ...]

    @property
    def safe_to_serve(self) -> bool:
        required = {"python", "dependencies", "backend", "persistence", "credential_vault", "data_directory"}
        return all(check.ok for check in self.checks if check.name in required)

    @property
    def ok(self) -> bool:
        return all(check.ok for check in self.checks)


def run_doctor(
    credentials: CredentialStore | None = None,
    accounts: AccountStore | None = None,
    verify_vault: bool = True,
) -> DoctorReport:
    checks: list[Check] = []
    checks.append(
        Check(
            "python",
            sys.version_info[:2] == (3, 13),
            f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        )
    )

    missing: list[str] = []
    for package in ("genshin", "keyring", "fastapi", "uvicorn"):
        try:
            importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError:
            missing.append(package)
    installed_genshin = None
    try:
        installed_genshin = importlib.metadata.version("genshin")
    except importlib.metadata.PackageNotFoundError:
        pass
    dependencies_ok = not missing and installed_genshin == "1.7.32"
    dependency_detail = (
        f"genshin {installed_genshin}; required runtime packages installed"
        if dependencies_ok
        else f"missing or incompatible packages: {', '.join(missing) or 'genshin != 1.7.32'}"
    )
    checks.append(Check("dependencies", dependencies_ok, dependency_detail))

    try:
        credential_store = credentials or CredentialStore()
        checks.append(Check("backend", True, type(credential_store.backend).__name__))
        checks.append(
            Check(
                "persistence",
                int(credential_store.backend.persist) == 2,
                "LOCAL_MACHINE" if int(credential_store.backend.persist) == 2 else "not LOCAL_MACHINE",
            )
        )
    except Exception:
        credential_store = None
        checks.append(Check("backend", False, "WinVaultKeyring unavailable or not selected"))
        checks.append(Check("persistence", False, "Could not configure LOCAL_MACHINE"))

    if credential_store is None or not verify_vault:
        checks.append(Check("credential_vault", False, "Canary self-test was not run"))
    else:
        try:
            credential_store.self_test()
            checks.append(
                Check("credential_vault", True, "Canary read, LOCAL_MACHINE persistence and deletion verified")
            )
        except Exception:
            checks.append(Check("credential_vault", False, "Credential Manager canary self-test failed"))

    try:
        account_store = accounts or AccountStore()
        account_store.ensure_directory()
        account_store.load()
        checks.append(Check("data_directory", True, str(account_store.directory)))
    except Exception:
        checks.append(Check("data_directory", False, "Local metadata directory is unavailable or invalid"))

    try:
        socket.getaddrinfo("api-takumi.mihoyo.com", 443, type=socket.SOCK_STREAM)
        checks.append(Check("network", True, "HoYoLAB API hostname resolves"))
    except OSError:
        checks.append(Check("network", False, "Could not resolve the HoYoLAB API hostname"))

    return DoctorReport(tuple(checks))
