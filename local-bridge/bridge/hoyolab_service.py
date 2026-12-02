from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any

import aiohttp
import genshin

from .credential_store import CredentialStore, CredentialStoreError
from .models import AccountMetadata, SyncResponse
from .normalizers import normalize_full_user

logger = logging.getLogger("sorrisu.bridge.sync")


class HoyolabService:
    def __init__(
        self,
        credentials: CredentialStore,
        client_factory: Callable[..., Any] | None = None,
        updater: Callable[..., Any] | None = None,
    ) -> None:
        self.credentials = credentials
        self.client_factory = client_factory or genshin.Client
        self.updater = updater or genshin.utility.update_characters_any

    async def sync(self, account: AccountMetadata, uid: str) -> SyncResponse:
        association = next((entry for entry in account.uids if entry.uid == uid), None)
        if association is None:
            return SyncResponse(
                status="account_mismatch",
                accountKey=account.account_key,
                uid=uid,
                errorCode="account_mismatch",
                message="The requested UID is not associated with this local account.",
            )

        try:
            cookies = {
                "ltuid_v2": self.credentials.get_cookie(account.account_key, "ltuid_v2"),
                "ltoken_v2": self.credentials.get_cookie(account.account_key, "ltoken_v2"),
            }
        except CredentialStoreError:
            return self._error(account.account_key, uid, "credential_unavailable")

        client = None
        try:
            await self.updater()
            region = (
                genshin.Region.CHINESE
                if association.region == "China"
                else genshin.Region.OVERSEAS
            )
            # genshin.py 1.7.32 needs the game enum when assigning a UID.
            client = self.client_factory(
                cookies,
                uid=int(uid),
                lang="pt-pt",
                game=genshin.Game.GENSHIN,
                region=region,
            )
            user = await client.get_full_genshin_user(int(uid))
            response = normalize_full_user(user, account.account_key, uid)
            response.updatedAt = datetime.now(timezone.utc).isoformat()
            return response
        except (genshin.errors.InvalidCookies, genshin.errors.CookieException, genshin.errors.AccountLoginFail):
            return SyncResponse(
                status="auth_expired",
                accountKey=account.account_key,
                uid=uid,
                errorCode="auth_expired",
                message="The saved HoYoLAB session was rejected. Re-register the account in the local CLI.",
            )
        except (aiohttp.ClientError, TimeoutError, OSError):
            logger.warning("HoYoLAB synchronization failed: network error")
            return self._error(account.account_key, uid, "network_error")
        except (TypeError, ValueError):
            logger.warning("HoYoLAB synchronization failed: response parsing error")
            return self._error(account.account_key, uid, "parse_error")
        except Exception as exc:
            # Log only the exception class; upstream messages may contain request details.
            logger.warning(
                "HoYoLAB synchronization failed: exception_type=%s",
                type(exc).__name__,
            )
            return self._error(account.account_key, uid, "upstream_error")
        finally:
            close = getattr(client, "close", None) if client is not None else None
            if callable(close):
                try:
                    result = close()
                    if hasattr(result, "__await__"):
                        await result
                except Exception as exc:
                    logger.warning(
                        "HoYoLAB client cleanup failed: exception_type=%s",
                        type(exc).__name__,
                    )

    @staticmethod
    def _error(account_key: str, uid: str, error_code: str) -> SyncResponse:
        messages = {
            "credential_unavailable": "A HoYoLAB credential is unavailable in Windows Credential Manager.",
            "network_error": "HoYoLAB could not be reached. Check the network and retry.",
            "parse_error": "The HoYoLAB response could not be normalized.",
            "upstream_error": "HoYoLAB synchronization failed without exposing private request details.",
        }
        return SyncResponse(
            status="error",
            accountKey=account_key,
            uid=uid,
            errorCode=error_code,
            message=messages[error_code],
        )
