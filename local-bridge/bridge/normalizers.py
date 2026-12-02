from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Any
from urllib.parse import urlsplit, urlunsplit

from .models import SyncResponse, SyncStatus


def to_json_value(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Enum):
        return to_json_value(value.value)
    if hasattr(value, "model_dump") and callable(value.model_dump):
        return to_json_value(value.model_dump(mode="json", by_alias=True))
    if isinstance(value, dict):
        return {str(key): to_json_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_json_value(item) for item in value]
    if hasattr(value, "__dict__"):
        return to_json_value(vars(value))
    raise TypeError(f"Unsupported data type in HoYoLAB response: {type(value).__name__}")


def sanitize_image_urls(value: Any) -> Any:
    """Correct only the exact duplicated .png.png path suffix; preserve other URLs."""
    if isinstance(value, dict):
        return {key: sanitize_image_urls(item) for key, item in value.items()}
    if isinstance(value, list):
        return [sanitize_image_urls(item) for item in value]
    if not isinstance(value, str) or not value.startswith(("https://", "http://")):
        return value
    parsed = urlsplit(value)
    if not parsed.path.lower().endswith(".png.png"):
        return value
    return urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path[:-4], parsed.query, parsed.fragment)
    )


def normalize_full_user(
    full_user: Any, account_key: str, uid: str
) -> SyncResponse:
    raw_data: dict[str, Any] = {}
    fields = (
        ("stats", getattr(full_user, "stats", None)),
        ("explorations", getattr(full_user, "explorations", None)),
        ("characters", getattr(full_user, "characters", None)),
        ("abyss", getattr(full_user, "abyss", None)),
    )
    missing: list[str] = []
    for key, value in fields:
        if value is None:
            missing.append(key)
            continue
        raw_data[key] = to_json_value(value)
    normalized = sanitize_image_urls(raw_data)
    if not isinstance(normalized, dict):
        raise TypeError("Normalized HoYoLAB payload must be an object.")
    status: SyncStatus = "partial_data" if missing else "ok"
    message = f"Dados ausentes na resposta: {', '.join(missing)}." if missing else None
    return SyncResponse(
        status=status,
        accountKey=account_key,
        uid=uid,
        data=normalized,
        message=message,
    )
