"""Loopback-only dashboard. No file serving outside a fixed asset list."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path

from .offline import SCRIPTS, STYLES, document
from .trace import parse_json

STATIC = Path(__file__).parent / "web"
ASSETS = {
    "/": ("index.html", "text/html"),
    **{"/" + name: (name, "text/javascript") for name in SCRIPTS},
    **{"/" + name: (name, "text/css") for name in STYLES},
    "/signal.svg": ("signal.svg", "image/svg+xml"),
}
LIMIT = 65536
CSP = ("default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")


class _Handler(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *args):
        pass  # Do not log request paths, payloads or client details.

    def reply(self, status, data=b"", mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(data)

    def local(self):
        return self.headers.get_all("Host") == [self.server.authority]

    def do_GET(self):
        if not self.local():
            return self.reply(403)
        if self.path not in ASSETS:
            return self.reply(404)
        file, mime = ASSETS[self.path]
        self.reply(200, (STATIC / file).read_bytes(), mime)

    def do_POST(self):
        if "Transfer-Encoding" in self.headers or len(self.headers.get_all("Content-Length", [])) != 1:
            return self.reply(400)
        try:
            size = int(self.headers["Content-Length"])
            # Drain a bounded body before closing to avoid Windows resetting the response.
            raw = self.rfile.read(min(max(0, size), LIMIT + 1))
            if not 0 < size <= LIMIT:
                return self.reply(413)
            if len(raw) != size:
                return self.reply(400)
            if not self.local() or self.headers.get_all("Origin") != ["http://" + self.server.authority]:
                return self.reply(403)
            if self.path not in ("/api", "/viewer"):
                return self.reply(404)
            if self.headers.get_content_type() != "application/json":
                return self.reply(415)
            request = parse_json(raw.decode("utf-8"))
            if self.path == "/viewer":
                if isinstance(request, dict) and set(request) == {"trace", "position"}:
                    if not isinstance(request["position"], list):
                        raise ValueError
                    html = document(request["trace"], position=request["position"])
                else:
                    html = document(request)
                return self.reply(200, html.encode("utf-8"), "application/octet-stream")
            response = self.server.monitor.handle(request)
            self.reply(200, json.dumps(response, separators=(",", ":")).encode())
        except (ValueError, TypeError, RecursionError, OverflowError):
            self.reply(400, b'{"error":"invalid"}')


class _Server(ThreadingHTTPServer):
    allow_reuse_address = False
    # A cold page requests the whole asset set in parallel. The default
    # five pending sockets can reject part of that first load on Windows.
    request_queue_size = 32

    def handle_error(self, request, client_address):
        # Closing the browser mid-response should not produce a crash dump.
        import sys
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            print("A request failed. Refresh the dashboard.", file=sys.stderr)


def local_server(monitor, port=0):
    server = _Server(("127.0.0.1", port), _Handler)
    server.authority = "127.0.0.1:%d" % server.server_port
    server.monitor = monitor
    return server
