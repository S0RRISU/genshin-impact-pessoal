from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Any, AsyncIterator, cast

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .account_store import AccountStore
from .config import HOST, PORT, VERSION, allowed_origins
from .credential_store import CredentialStore, CredentialStoreError
from .hoyolab_service import HoyolabService
from .models import AccountMetadata, SyncRequest, SyncResponse
from .security import enforce_request_security

logger = logging.getLogger("sorrisu.bridge")


@dataclass
class BridgeServices:
    accounts: AccountStore
    credentials: CredentialStore
    hoyolab: HoyolabService


def default_services() -> BridgeServices:
    credentials = CredentialStore()
    accounts = AccountStore()
    return BridgeServices(
        accounts=accounts,
        credentials=credentials,
        hoyolab=HoyolabService(credentials),
    )


def create_app(
    services: BridgeServices | None = None, vault_verified: bool | None = None
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        if application.state.services is None:
            application.state.services = default_services()
        current: BridgeServices = application.state.services
        verified = application.state.vault_verified
        try:
            current.accounts.ensure_directory()
            current.accounts.load()  # Validate existing metadata without replacing it.
            if verified is None:
                verified = current.credentials.self_test()
        except Exception as exc:
            logger.error("Bridge startup check failed: exception_type=%s", type(exc).__name__)
            verified = False
        application.state.vault_verified = bool(verified)
        yield

    application = FastAPI(
        title="SORRISU Local Bridge",
        version=VERSION,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    application.state.services = services
    application.state.vault_verified = vault_verified

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(allowed_origins()),
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Sorrisu-Bridge"],
        allow_credentials=False,
        max_age=300,
    )
    application.middleware("http")(enforce_request_security)

    @application.exception_handler(RequestValidationError)
    async def validation_error(_: Request, __: RequestValidationError) -> JSONResponse:
        return JSONResponse({"error": "invalid_request"}, status_code=422)

    @application.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception) -> JSONResponse:
        logger.error("Bridge request failed: exception_type=%s", type(exc).__name__)
        return JSONResponse({"error": "internal_error"}, status_code=500)

    def get_services(request: Request) -> BridgeServices:
        if not request.app.state.vault_verified:
            raise HTTPException(status_code=503, detail={"error": "credential_vault_unverified"})
        return cast(BridgeServices, request.app.state.services)

    @application.get("/v1/health")
    async def health(request: Request) -> Any:
        if not request.app.state.vault_verified:
            return JSONResponse(
                {"status": "error", "error": "credential_vault_unverified"},
                status_code=503,
            )
        current = cast(BridgeServices, request.app.state.services)
        return {
            "status": "ok",
            "version": VERSION,
            "keyringBackend": type(current.credentials.backend).__name__,
            "windowsCredentialManagerVerified": True,
            "persistence": "LOCAL_MACHINE",
        }

    @application.get("/v1/accounts")
    async def list_accounts(request: Request) -> Any:
        current = get_services(request)
        return {
            "accounts": [
                {
                    "accountKey": account.account_key,
                    "label": account.label,
                    "uids": [entry.model_dump(mode="json") for entry in account.uids],
                    "createdAt": account.created_at.isoformat(),
                    "credentialExists": current.credentials.has_account_credentials(
                        account.account_key
                    ),
                }
                for account in current.accounts.load()
            ]
        }

    @application.post("/v1/accounts/{account_key}/sync")
    async def sync_account(account_key: str, payload: SyncRequest, request: Request) -> Any:
        current = get_services(request)
        account: AccountMetadata | None = current.accounts.find(account_key)
        if account is None:
            raise HTTPException(status_code=404, detail={"error": "account_not_found"})
        if not any(entry.uid == payload.uid for entry in account.uids):
            response = SyncResponse(
                status="account_mismatch",
                accountKey=account_key,
                uid=payload.uid,
                errorCode="account_mismatch",
                message="The requested UID is not associated with this local account.",
            )
            return JSONResponse(response.model_dump(mode="json", exclude_none=True), status_code=409)
        response = await current.hoyolab.sync(account, payload.uid)
        status_code = 401 if response.status == "auth_expired" else 502 if response.status == "error" else 200
        return JSONResponse(
            response.model_dump(mode="json", exclude_none=True), status_code=status_code
        )

    @application.delete("/v1/accounts/{account_key}")
    async def delete_account(account_key: str, request: Request) -> Any:
        current = get_services(request)
        account = current.accounts.find(account_key)
        if account is None:
            raise HTTPException(status_code=404, detail={"error": "account_not_found"})
        try:
            current.credentials.delete_account(account_key)
        except CredentialStoreError:
            raise HTTPException(status_code=503, detail={"error": "credential_removal_failed"}) from None
        current.accounts.remove(account_key)
        return {
            "status": "removed",
            "accountKey": account_key,
            "message": "Local credentials removed; the remote HoYoLAB session was not terminated.",
        }

    return application


app = create_app()
