"""Verify router registration and HTTP contracts through the ASGI application."""

import json
import unittest

from main import app
from api import calculations, data, plots, project


async def request(method, path, body=b"", content_type="application/json"):
    messages = []
    delivered = False

    async def receive():
        nonlocal delivered
        if not delivered:
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        messages.append(message)

    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
             "method": method, "scheme": "http", "path": path, "raw_path": path.encode(),
             "query_string": b"", "root_path": "", "server": ("127.0.0.1", 8000),
             "client": ("127.0.0.1", 12345), "headers": [(b"host", b"127.0.0.1:8000"),
                 (b"content-type", content_type.encode())]}
    await app(scope, receive, send)
    start = next(message for message in messages if message["type"] == "http.response.start")
    content = b"".join(message.get("body", b"") for message in messages if message["type"] == "http.response.body")
    return start["status"], dict(start["headers"]), content


class RouteTests(unittest.IsolatedAsyncioTestCase):
    def test_all_existing_api_endpoints_are_registered_once(self):
        expected = {
            ("POST", "/api/data/import"), ("POST", "/api/data/export"),
            ("POST", "/api/data/validate"), ("POST", "/api/data/confirm"),
            ("POST", "/api/plots/classification/tas/prepare"), ("GET", "/api/plots/harker/fonts"),
            ("POST", "/api/plots/harker"), ("POST", "/api/plots/harker/index-preview"),
            ("POST", "/api/plots/spider/export"), ("POST", "/api/calculations/cipw"),
            ("POST", "/api/nest/snapshot"), ("GET", "/api/nest/recover"),
            ("POST", "/api/project/export-clutch"),
        }
        actual = {(method.upper(), path) for path, operations in app.openapi()["paths"].items()
                  if path.startswith("/api/") for method in operations}
        registered = [(method, route.path) for router in (data.router, plots.router, calculations.router, project.router)
                      for route in router.routes for method in route.methods]
        self.assertEqual(actual, expected)
        self.assertEqual(len(registered), len(expected))

    async def test_dataset_export_and_validation_over_http(self):
        payload = {"columns": ["Sample", "Fe"], "rows": [{"Sample": "001", "Fe": 3}], "format": "csv"}
        status, headers, body = await request("POST", "/api/data/export", json.dumps(payload).encode())
        self.assertEqual(status, 200)
        self.assertTrue(headers[b"content-type"].startswith(b"text/csv"))
        self.assertIn("001,3", body.decode("utf-8-sig"))
        status, _, body = await request("POST", "/api/data/validate", json.dumps(payload).encode())
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["success"])

    async def test_error_and_project_export_contracts_over_http(self):
        status, _, body = await request("POST", "/api/calculations/cipw", b'{}')
        self.assertEqual(status, 422)
        self.assertIn("unit", json.loads(body)["detail"])
        status, headers, body = await request("POST", "/api/project/export-clutch", b'{"dataset_name":"rocks.csv","columns":["Fe"],"rows":[{"Fe":3}]}')
        self.assertEqual(status, 200)
        self.assertIn(b"rocks.clutch", headers[b"content-disposition"])
        self.assertEqual(json.loads(body)["format"], "GeoCodile.Clutch")


if __name__ == "__main__":
    unittest.main()
