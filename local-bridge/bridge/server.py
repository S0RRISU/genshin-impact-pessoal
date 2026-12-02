from __future__ import annotations

import logging

import uvicorn

from .config import HOST, PORT


def serve() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    from .app import create_app

    uvicorn.run(
        create_app(),
        host=HOST,
        port=PORT,
        access_log=False,
        log_level="warning",
    )
