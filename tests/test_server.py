import json
import sys
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen as client_urlopen


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


class FakeGeminiResponse:
    status = 200
    headers = {"Content-Type": "application/json"}

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _limit=-1):
        return b'{"status":"completed"}'


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.StudioHandler)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.httpd.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=2)

    def request(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        request_headers = dict(headers or {})
        if data is not None:
            request_headers.setdefault("Content-Type", "application/json")
        request = Request(f"{self.base_url}{path}", data=data, headers=request_headers, method=method)
        try:
            return client_urlopen(request, timeout=3)
        except HTTPError as error:
            self.addCleanup(error.close)
            return error

    def test_status_does_not_disclose_configured_key(self):
        with patch.dict("os.environ", {"GEMINI_API_KEY": "server-secret"}):
            response = self.request("GET", "/api/status")
        payload = json.loads(response.read())
        self.assertEqual(response.status, 200)
        self.assertEqual(payload, {"geminiConfigured": True})
        self.assertNotIn(b"server-secret", json.dumps(payload).encode())

    def test_status_reports_missing_server_key_without_disclosing_details(self):
        with patch.dict("os.environ", {"GEMINI_API_KEY": ""}):
            response = self.request("GET", "/api/status")
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(response.read()), {"geminiConfigured": False})

    def test_gemini_key_is_added_only_by_server_proxy(self):
        request_body = {"model": "gemini-3.8-flash", "input": "Write a short script."}

        def fake_upstream(upstream_request, timeout):
            headers = {key.lower(): value for key, value in upstream_request.header_items()}
            self.assertEqual(upstream_request.full_url, server.GEMINI_URL)
            self.assertEqual(upstream_request.get_method(), "POST")
            self.assertEqual(headers["x-goog-api-key"], "server-secret")
            self.assertNotIn("x-goog-api-key", {key.lower() for key in request_body})
            self.assertEqual(timeout, 180)
            return FakeGeminiResponse()

        with patch.dict("os.environ", {"GEMINI_API_KEY": "server-secret"}):
            with patch.object(server, "urlopen", side_effect=fake_upstream):
                response = self.request(
                    "POST",
                    "/api/gemini",
                    body=request_body,
                    headers={"Origin": self.base_url},
                )
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(response.read()), {"status": "completed"})

    def test_interaction_poll_and_delete_use_the_server_key(self):
        seen = []

        def fake_upstream(upstream_request, timeout):
            headers = {key.lower(): value for key, value in upstream_request.header_items()}
            seen.append((upstream_request.get_method(), upstream_request.full_url, headers.get("x-goog-api-key")))
            return FakeGeminiResponse()

        with patch.dict("os.environ", {"GEMINI_API_KEY": "server-secret"}):
            with patch.object(server, "urlopen", side_effect=fake_upstream):
                polled = self.request("GET", "/api/gemini/interaction_test-id")
                deleted = self.request("DELETE", "/api/gemini/interaction_test-id")
        self.assertEqual(polled.status, 200)
        self.assertEqual(deleted.status, 200)
        self.assertEqual(seen, [
            ("GET", f"{server.GEMINI_URL}/interaction_test-id", "server-secret"),
            ("DELETE", f"{server.GEMINI_URL}/interaction_test-id", "server-secret"),
        ])

    def test_unapproved_models_and_cross_origin_requests_are_rejected(self):
        body = {"model": "another-model", "input": "Anything"}
        with patch.object(server, "urlopen") as upstream:
            rejected_model = self.request("POST", "/api/gemini", body=body)
            rejected_origin = self.request(
                "POST",
                "/api/gemini",
                body={"model": "gemini-3.8-flash", "input": "Anything"},
                headers={"Origin": "https://attacker.example"},
            )
        self.assertEqual(rejected_model.status, 400)
        self.assertEqual(rejected_origin.status, 403)
        upstream.assert_not_called()

    def test_site_serves_only_public_frontend_files(self):
        self.assertEqual(self.request("GET", "/").status, 200)
        self.assertEqual(self.request("GET", "/server.py").status, 404)
        self.assertEqual(self.request("GET", "/.git/config").status, 404)

    def test_missing_server_key_disables_gemini_calls(self):
        with patch.dict("os.environ", {"GEMINI_API_KEY": ""}):
            response = self.request(
                "POST",
                "/api/gemini",
                body={"model": "gemini-3.8-flash", "input": "Anything"},
            )
        self.assertEqual(response.status, 503)
        self.assertIn("administrador", json.loads(response.read())["error"]["message"])

    def test_image_generation_has_a_shared_daily_limit(self):
        limiter = server.RequestLimiter()
        for index in range(server.GLOBAL_IMAGE_REQUESTS_PER_DAY):
            allowed, _ = limiter.allow(f"client-{index}", "gemini-nano-banana-2.1")
            self.assertTrue(allowed)
        allowed, retry_after = limiter.allow("another-client", "gemini-nano-banana-2.1")
        self.assertFalse(allowed)
        self.assertGreater(retry_after, 60 * 60)

    def test_forwarded_client_ip_is_used_only_through_trusted_proxies(self):
        trusted_networks = (server.ipaddress.ip_network("10.0.0.0/8"),)
        self.assertEqual(
            server.get_client_ip("10.0.0.2", "203.0.113.99, 198.51.100.27", trusted_networks),
            "198.51.100.27",
        )
        self.assertEqual(
            server.get_client_ip("198.51.100.10", "203.0.113.99", ()),
            "198.51.100.10",
        )


if __name__ == "__main__":
    unittest.main()
