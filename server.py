#!/usr/bin/env python3
"""Serve the Noir Studio site and proxy Gemini requests without exposing its key."""

import json
import ipaddress
import mimetypes
import os
import re
import sys
import threading
import time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
ALLOWED_MODELS = {
    "gemini-3.8-flash": 20,
    "gemini-3.8-flash-tts": 20,
    "gemini-nano-banana-2.1": 10,
}
MAX_REQUEST_BYTES = 1 * 1024 * 1024
MAX_RESPONSE_BYTES = 30 * 1024 * 1024
RATE_WINDOW_SECONDS = 60 * 60
GLOBAL_REQUESTS_PER_HOUR = 100
GLOBAL_IMAGE_REQUESTS_PER_DAY = 30
TRUSTED_PROXY_NETWORKS = ()
INTERACTION_PATH = re.compile(r"^/api/gemini(?:/([A-Za-z0-9_-]{1,200}))?$")
STATIC_FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/styles.css": "styles.css",
    "/app.js": "app.js",
    "/video-renderer.js": "video-renderer.js",
}


class RequestLimiter:
    def __init__(self):
        self._lock = threading.Lock()
        self._requests = defaultdict(deque)
        self._image_requests = deque()

    def allow(self, client_ip, model):
        now = time.monotonic()
        with self._lock:
            global_requests = self._requests["global"]
            self._discard_expired(global_requests, now)
            client_requests = self._requests[(client_ip, model)]
            self._discard_expired(client_requests, now)
            self._discard_expired(self._image_requests, now, 24 * 60 * 60)
            limit = ALLOWED_MODELS[model]
            retry_delays = []
            if len(global_requests) >= GLOBAL_REQUESTS_PER_HOUR:
                retry_delays.append(RATE_WINDOW_SECONDS - (now - global_requests[0]))
            if len(client_requests) >= limit:
                retry_delays.append(RATE_WINDOW_SECONDS - (now - client_requests[0]))
            if model == "gemini-nano-banana-2.1" and len(self._image_requests) >= GLOBAL_IMAGE_REQUESTS_PER_DAY:
                retry_delays.append(24 * 60 * 60 - (now - self._image_requests[0]))
            if retry_delays:
                return False, max(1, int(max(retry_delays)))
            global_requests.append(now)
            client_requests.append(now)
            if model == "gemini-nano-banana-2.1":
                self._image_requests.append(now)
            return True, 0

    @staticmethod
    def _discard_expired(requests, now, window=RATE_WINDOW_SECONDS):
        while requests and now - requests[0] >= window:
            requests.popleft()


limiter = RequestLimiter()


def get_client_ip(remote_addr, forwarded_for, trusted_networks=()):
    try:
        remote_ip = ipaddress.ip_address(remote_addr)
    except ValueError:
        return remote_addr
    if not any(remote_ip in network for network in trusted_networks) or not forwarded_for:
        return remote_ip.compressed
    forwarded_ips = []
    try:
        forwarded_ips = [ipaddress.ip_address(value.strip()) for value in forwarded_for.split(",")]
    except ValueError:
        return remote_ip.compressed
    for candidate in reversed([*forwarded_ips, remote_ip]):
        if any(candidate in network for network in trusted_networks):
            continue
        return candidate.compressed
    return remote_ip.compressed


class StudioHandler(BaseHTTPRequestHandler):
    server_version = "NoirStudio/1.0"
    sys_version = ""

    def do_GET(self):
        if self.path == "/api/status":
            self._send_json(200, {
                "geminiConfigured": bool(os.environ.get("GEMINI_API_KEY", "").strip())
            })
            return
        match = INTERACTION_PATH.fullmatch(self.path)
        if match and match.group(1):
            if not self._check_origin():
                return
            self._proxy_gemini("GET", match.group(1))
            return
        if self.path in STATIC_FILES:
            self._serve_static(STATIC_FILES[self.path])
            return
        self._send_json(404, {"error": {"message": "Recurso não encontrado."}})

    def do_HEAD(self):
        if self.path in STATIC_FILES:
            self._serve_static(STATIC_FILES[self.path], head_only=True)
            return
        self._send_json(404, {"error": {"message": "Recurso não encontrado."}})

    def do_POST(self):
        match = INTERACTION_PATH.fullmatch(self.path)
        if not match or match.group(1):
            self._send_json(404, {"error": {"message": "Endpoint não encontrado."}})
            return
        if not self._check_origin():
            return
        if self.headers.get_content_type() != "application/json":
            self._send_json(415, {"error": {"message": "Envie uma solicitação JSON."}})
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            self._send_json(411, {"error": {"message": "Content-Length inválido."}})
            return
        if length < 1 or length > MAX_REQUEST_BYTES:
            self._send_json(413, {"error": {"message": "A solicitação está vazia ou excede o limite permitido."}})
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send_json(400, {"error": {"message": "O JSON enviado é inválido."}})
            return
        if not isinstance(payload, dict) or payload.get("model") not in ALLOWED_MODELS:
            self._send_json(400, {"error": {"message": "O modelo solicitado não está habilitado."}})
            return
        if not self._valid_model_input(payload):
            self._send_json(400, {"error": {"message": "A entrada não corresponde ao formato ou tamanho permitido para este modelo."}})
            return
        if not os.environ.get("GEMINI_API_KEY", "").strip():
            self._send_json(503, {"error": {"message": "O serviço ainda não foi configurado pelo administrador."}})
            return
        client_ip = get_client_ip(
            self.client_address[0],
            self.headers.get("X-Forwarded-For"),
            TRUSTED_PROXY_NETWORKS,
        )
        allowed, retry_after = limiter.allow(client_ip, payload["model"])
        if not allowed:
            self._send_json(
                429,
                {"error": {"message": "Limite temporário de uso do site atingido. Tente novamente mais tarde."}},
                retry_after=retry_after,
            )
            return
        self._proxy_gemini("POST", body=json.dumps(payload).encode("utf-8"))

    @staticmethod
    def _valid_model_input(payload):
        model = payload["model"]
        value = payload.get("input")
        if model == "gemini-3.8-flash-tts":
            if not isinstance(value, list):
                return False
            text_length = 0
            for item in value:
                if not isinstance(item, dict) or not isinstance(item.get("content"), list):
                    return False
                for part in item["content"]:
                    if not isinstance(part, dict):
                        return False
                    if "text" in part:
                        if not isinstance(part["text"], str):
                            return False
                        text_length += len(part["text"])
                        if text_length > 10_000:
                            return False
            return text_length > 0
        return isinstance(value, str) and 0 < len(value) <= 10_000

    def do_DELETE(self):
        match = INTERACTION_PATH.fullmatch(self.path)
        if not match or not match.group(1):
            self._send_json(404, {"error": {"message": "Endpoint não encontrado."}})
            return
        if not self._check_origin():
            return
        if not os.environ.get("GEMINI_API_KEY", "").strip():
            self._send_json(503, {"error": {"message": "O serviço ainda não foi configurado pelo administrador."}})
            return
        self._proxy_gemini("DELETE", match.group(1))

    def _check_origin(self):
        origin = self.headers.get("Origin")
        if origin:
            host = self.headers.get("Host", "").lower()
            try:
                parsed_origin = urlsplit(origin)
            except ValueError:
                self._send_json(403, {"error": {"message": "Solicitação de outra origem não permitida."}})
                return False
            if parsed_origin.scheme not in {"http", "https"} or parsed_origin.netloc.lower() != host or parsed_origin.path not in {"", "/"} or parsed_origin.query or parsed_origin.fragment or parsed_origin.username:
                self._send_json(403, {"error": {"message": "Solicitação de outra origem não permitida."}})
                return False
        if self.headers.get("Sec-Fetch-Site", "").lower() in {"cross-site", "same-site"}:
            self._send_json(403, {"error": {"message": "Solicitação de outra origem não permitida."}})
            return False
        return True

    def _proxy_gemini(self, method, interaction_id=None, body=None):
        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            self._send_json(503, {"error": {"message": "O serviço ainda não foi configurado pelo administrador."}})
            return
        url = GEMINI_URL
        if interaction_id:
            url = f"{url}/{interaction_id}"
        headers = {"x-goog-api-key": api_key}
        if body is not None:
            headers["Content-Type"] = "application/json"
        request = Request(url, data=body, headers=headers, method=method)
        upstream_headers = None
        try:
            with urlopen(request, timeout=180) as response:
                status = response.status
                upstream_headers = response.headers
                content_type = upstream_headers.get("Content-Type", "application/json")
                response_body = response.read(MAX_RESPONSE_BYTES + 1)
        except HTTPError as error:
            status = error.code
            upstream_headers = error.headers
            content_type = upstream_headers.get("Content-Type", "application/json")
            response_body = error.read(MAX_RESPONSE_BYTES + 1)
        except (TimeoutError, URLError, OSError) as error:
            self.log_error(f"Gemini upstream request failed: {type(error).__name__}")
            self._send_json(502, {"error": {"message": "Não foi possível conectar ao serviço Gemini. Tente novamente."}})
            return
        if len(response_body) > MAX_RESPONSE_BYTES:
            self._send_json(502, {"error": {"message": "A resposta do Gemini excedeu o limite permitido."}})
            return
        self.send_response(status)
        self._security_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(response_body)))
        retry_after = upstream_headers.get("Retry-After") if upstream_headers else None
        if status == 429 and retry_after:
            self.send_header("Retry-After", retry_after)
        self.end_headers()
        if response_body:
            self.wfile.write(response_body)

    def _serve_static(self, filename, head_only=False):
        path = ROOT / filename
        try:
            content = path.read_bytes()
        except OSError:
            self._send_json(404, {"error": {"message": "Arquivo não encontrado."}})
            return
        self.send_response(200)
        self._security_headers()
        self.send_header("Content-Type", mimetypes.guess_type(filename)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        if not head_only:
            self.wfile.write(content)

    def _security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self' https://commons.wikimedia.org https://upload.wikimedia.org https://thumb.wikimedia.org; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")

    def _send_json(self, status, payload, retry_after=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._security_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if retry_after:
            self.send_header("Retry-After", str(retry_after))
        self.end_headers()
        self.wfile.write(body)

    def log_error(self, message, *args):
        print(f"[server] {message % args if args else message}", flush=True)

    def log_message(self, message, *args):
        print(f"[http] {self.address_string()} {message % args}", flush=True)


def main():
    global TRUSTED_PROXY_NETWORKS
    port = int(os.environ.get("PORT", "8000"))
    trusted_proxies = os.environ.get("TRUSTED_PROXIES", "").strip()
    try:
        TRUSTED_PROXY_NETWORKS = tuple(
            ipaddress.ip_network(value.strip(), strict=False)
            for value in trusted_proxies.split(",") if value.strip()
        )
    except ValueError as error:
        raise SystemExit(f"Invalid TRUSTED_PROXIES value: {error}") from error
    if not os.environ.get("GEMINI_API_KEY", "").strip():
        print("[server] GEMINI_API_KEY is not set; the site will load but Gemini features are disabled.", flush=True)
    server = ThreadingHTTPServer(("0.0.0.0", port), StudioHandler)
    print(f"[server] Noir Studio listening on port {port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[server] Shutting down.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
