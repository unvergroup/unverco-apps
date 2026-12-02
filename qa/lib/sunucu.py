#!/usr/bin/env python3
"""Yerel statik sunucu (QA): `python -m http.server` yerine.
Kullanim: python sunucu.py <port> <bind> <kok_dizin>

Neden: http.server HTTP/1.0 konusur (her dosya icin yeni TCP baglantisi) ve baglanti kuyrugu 5'tir.
Windows runner'da cok modullu uygulamalarda (paycheckplan, challenge-studio...) bu, yerel port tukenmesine
(Edge/Chrome: net::ERR_NO_BUFFER_SPACE) ve reddedilen baglantilara (Firefox: goto/wait 8-20 sn zaman asimi) yol aciyordu
(qa-windows kosusu 46734031518, 1 Ara 2026). Burada: HTTP/1.1 kalici baglanti + 512'lik kuyruk + sabit MIME turleri
(Windows kayit defteri .js'i text/plain gosterebilir; ES modulleri o zaman yuklenmez)."""
import functools
import http.server
import sys

MIME = {
    ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".html": "text/html",
    ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon",
    ".wasm": "application/wasm", ".woff2": "font/woff2", ".txt": "text/plain", ".pdf": "application/pdf",
}


class Isleyici(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **MIME}

    def log_message(self, *a):
        pass


class Sunucu(http.server.ThreadingHTTPServer):
    request_queue_size = 512
    daemon_threads = True


def main():
    port, bind, kok = int(sys.argv[1]), sys.argv[2], sys.argv[3]
    Sunucu((bind, port), functools.partial(Isleyici, directory=kok)).serve_forever()


if __name__ == "__main__":
    main()
