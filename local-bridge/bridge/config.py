from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env", override=False)

SERVICE_NAME = "sorrisu-hoyolab-bridge"
HOST = "127.0.0.1"
PORT = 8765
VERSION = "1.1.0"
ALLOWED_HOSTS = frozenset({"127.0.0.1:8765", "localhost:8765"})
DEVELOPMENT_ORIGINS = frozenset(
    {"http://127.0.0.1:5173", "http://localhost:5173"}
)


def allowed_origins() -> frozenset[str]:
    origins = set(DEVELOPMENT_ORIGINS)
    production = os.getenv("SORRISU_ALLOWED_ORIGIN", "").strip()
    if production:
        parsed = urlsplit(production)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.netloc
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
            or "*" in production
        ):
            raise ValueError("SORRISU_ALLOWED_ORIGIN must be one exact origin.")
        origins.add(f"{parsed.scheme}://{parsed.netloc}")
    return frozenset(origins)


def data_directory() -> Path:
    if os.name != "nt":
        raise RuntimeError("The Local Bridge is supported only on Windows.")
    local_app_data = os.getenv("LOCALAPPDATA")
    if not local_app_data:
        raise RuntimeError("LOCALAPPDATA is not configured for this Windows user.")
    return Path(local_app_data) / "SorrisuBridge"
