#!/usr/bin/env python3
"""Temporary server for the image import: serves tmp/ (catalog-images/, editorial-images/, covers/) and answers 200 to webhook POSTs
(body logged to tmp/webhook.log). Expose it with `cloudflared tunnel --url http://localhost:8791`."""
import os
import http.server
import functools
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOG = ROOT / "tmp" / "webhook.log"
PORT = int(os.environ.get("PORT", "8791"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n).decode("utf-8", "replace")
        with LOG.open("a") as f:
            f.write(body + "\n")
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()


if __name__ == "__main__":
    h = functools.partial(Handler, directory=str(ROOT / "tmp"))
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
