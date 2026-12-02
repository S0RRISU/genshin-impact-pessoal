from __future__ import annotations

from collections.abc import Iterable
from starlette.middleware.base import RequestResponseEndpoint

from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from .config import ALLOWED_HOSTS, allowed_origins

MUTATION_HEADER = "x-sorrisu-bridge"


def host_is_allowed(host: str | None) -> bool:
    return bool(host and host.strip().lower() in ALLOWED_HOSTS)


def origin_is_allowed(origin: str | None, origins: Iterable[str] | None = None) -> bool:
    if not origin:
        return False
    return origin in (origins if origins is not None else allowed_origins())


async def enforce_request_security(
    request: Request, call_next: RequestResponseEndpoint
) -> Response:
    if not host_is_allowed(request.headers.get("host")):
        return JSONResponse({"error": "invalid_host"}, status_code=403)

    origin = request.headers.get("origin")
    origins = allowed_origins()
    if origin and not origin_is_allowed(origin, origins):
        return JSONResponse({"error": "origin_not_allowed"}, status_code=403)

    if request.method in {"POST", "DELETE"}:
        if not origin_is_allowed(origin, origins):
            return JSONResponse({"error": "origin_required"}, status_code=403)
        if request.headers.get(MUTATION_HEADER) != "1":
            return JSONResponse({"error": "bridge_header_required"}, status_code=403)
        content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            return JSONResponse({"error": "json_content_type_required"}, status_code=415)

    return await call_next(request)
