import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import app_launcher


class FakeReleaseResponse:
    def __init__(self, payload):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _limit=-1):
        return json.dumps(self.payload).encode("utf-8")


class UpdateCheckTests(unittest.TestCase):
    def test_parse_version_accepts_optional_v_prefix(self):
        self.assertEqual(app_launcher.parse_version("v1.2.3"), (1, 2, 3))
        self.assertEqual(app_launcher.parse_version("1.2.3"), (1, 2, 3))

    def test_parse_version_rejects_unexpected_tags(self):
        with self.assertRaises(ValueError):
            app_launcher.parse_version("release-1.2")

    def test_fetch_latest_release_validates_github_release(self):
        release = {
            "tag_name": "v1.1.0",
            "html_url": "https://github.com/viniciusprogrammerpy-hub/video_generator/releases/tag/v1.1.0",
        }
        with patch.object(app_launcher, "urlopen", return_value=FakeReleaseResponse(release)) as urlopen:
            result = app_launcher.fetch_latest_release()
        self.assertEqual(result["tag"], "v1.1.0")
        self.assertEqual(result["version"], (1, 1, 0))
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, app_launcher.LATEST_RELEASE_API)
        self.assertEqual(request.get_header("User-agent"), f"NoirStudio/{app_launcher.APP_VERSION}")

    def test_fetch_latest_release_reports_no_published_release(self):
        error = HTTPError(app_launcher.LATEST_RELEASE_API, 404, "Not Found", None, io.BytesIO())
        with patch.object(app_launcher, "urlopen", side_effect=error):
            self.assertIsNone(app_launcher.fetch_latest_release())

    def test_fetch_latest_release_rejects_non_repository_urls(self):
        release = {
            "tag_name": "v1.1.0",
            "html_url": "https://attacker.example/download",
        }
        with patch.object(app_launcher, "urlopen", return_value=FakeReleaseResponse(release)):
            with self.assertRaises(ValueError):
                app_launcher.fetch_latest_release()


if __name__ == "__main__":
    unittest.main()
