from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

RegionName = Literal["America", "Europe", "Asia", "TW_HK_MO", "China"]
SyncStatus = Literal["ok", "auth_expired", "partial_data", "account_mismatch", "error"]


class UidAssociation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    uid: str = Field(pattern=r"^\d{6,12}$")
    region: RegionName
    nickname: str | None = Field(default=None, max_length=80)


class AccountMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    account_key: str = Field(alias="accountKey", pattern=r"^acc_[0-9a-fA-F-]{36}$")
    label: str = Field(min_length=1, max_length=100)
    uids: list[UidAssociation] = Field(min_length=1)
    created_at: datetime = Field(alias="createdAt")

    @field_validator("account_key")
    @classmethod
    def validate_uuid_suffix(cls, value: str) -> str:
        try:
            parsed = UUID(value.removeprefix("acc_"))
        except ValueError as exc:
            raise ValueError("accountKey must contain a UUIDv4.") from exc
        if parsed.version != 4:
            raise ValueError("accountKey must contain a UUIDv4.")
        return value

    @field_validator("created_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("createdAt must include a timezone offset.")
        return value

    @field_validator("uids")
    @classmethod
    def unique_uids(cls, value: list[UidAssociation]) -> list[UidAssociation]:
        identifiers = [entry.uid for entry in value]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("UIDs must be unique within an account.")
        return value


class AccountFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    accounts: list[AccountMetadata] = Field(default_factory=list)


class SyncRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    uid: str = Field(pattern=r"^\d{6,12}$")


class SyncResponse(BaseModel):
    status: SyncStatus
    source: Literal["HoYoLAB"] = "HoYoLAB"
    accountKey: str
    uid: str
    updatedAt: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    data: dict[str, Any] | None = None
    errorCode: str | None = None
    message: str | None = None
