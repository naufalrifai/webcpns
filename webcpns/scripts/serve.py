"""Silent static HTTP server safe for pythonw.exe on Windows."""

from __future__ import annotations

import functools
import http.server
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = 8000


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return


class ReusableThreadingTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    try:
        with ReusableThreadingTCPServer(("127.0.0.1", PORT), handler) as httpd:
            httpd.serve_forever()
    except OSError:
        # Port sudah aktif (server sudah berjalan)
        pass


if __name__ == "__main__":
    main()
