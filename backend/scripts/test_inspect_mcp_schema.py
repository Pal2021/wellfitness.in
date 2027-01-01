import unittest
import importlib.util
import inspect_mcp_schema as inspector


class InspectorTests(unittest.TestCase):
    def test_standalone_client_rejects_chatgpt_callback_and_accepts_owned_callback(self):
        from unittest.mock import patch
        env = {"WELLFITNESS_MCP_CLIENT_ID": "synthetic", "WELLFITNESS_MCP_CLIENT_SECRET": "s" * 32,
               "WELLFITNESS_MCP_REDIRECT_URI": "https://chatgpt.com/connector/oauth/example"}
        with patch.dict("os.environ", env):
            with self.assertRaises(inspector.CallbackConfigurationError):
                inspector.client_config(False)
        env["WELLFITNESS_MCP_REDIRECT_URI"] = inspector.INSPECTOR_CALLBACK
        with patch.dict("os.environ", env):
            self.assertEqual(inspector.client_config(False)[2], inspector.INSPECTOR_CALLBACK)

    @unittest.skipUnless(importlib.util.find_spec("playwright"), "Requires existing Playwright")
    def test_owned_callback_page_hides_query_and_copies_only_on_user_action(self):
        import threading
        from pathlib import Path
        from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
        from playwright.sync_api import sync_playwright

        class Handler(SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(Path(__file__).resolve().parents[2] / "frontend" / "public"), **kwargs)

            def log_message(self, *args):
                pass

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            try:
                with sync_playwright() as playwright:
                    browser = playwright.chromium.launch(channel="msedge", headless=True, chromium_sandbox=True)
                    try:
                        page = browser.new_page()
                        callback = "http://127.0.0.1:" + str(server.server_port) + "/mcp-inspector-callback.html?code=synthetic-code&state=expected"
                        page.goto(callback)
                        self.assertEqual(page.evaluate("location.search"), "")
                        self.assertNotIn("synthetic-code", page.locator("body").inner_text())
                        page.evaluate("Object.defineProperty(navigator, 'clipboard', {value:{writeText:async value=>{window.copied=value;}}})")
                        self.assertIsNone(page.evaluate("window.copied"))
                        page.locator("#copy").click()
                        self.assertEqual(page.evaluate("window.copied"), callback)
                        page.goto(callback.split("?")[0])
                        self.assertTrue(page.locator("#copy").is_disabled())
                    finally:
                        browser.close()
            finally:
                server.shutdown(); thread.join(timeout=2)

    @unittest.skipUnless(importlib.util.find_spec("playwright"), "Requires the existing Playwright installation")
    def test_browser_captures_registered_redirect_without_manual_paste(self):
        import threading
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        callback = "https://chatgpt.com/connector/oauth/synthetic"

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                self.send_response(302)
                self.send_header("Location", callback + "?code=synthetic&state=expected")
                self.end_headers()

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            try:
                code = inspector.capture_browser_code("http://127.0.0.1:" + str(server.server_port),
                                                      callback, "expected", headless=True, timeout_seconds=15)
                self.assertEqual(code, "synthetic")
            finally:
                server.shutdown(); thread.join(timeout=2)

    @unittest.skipUnless(importlib.util.find_spec("mcp"), "Run SDK transport test in the isolated MCP environment")
    def test_sdk_performs_discovery_only_and_preserves_wire_schema(self):
        import asyncio
        import json
        import threading
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        from unittest.mock import patch
        methods = []
        result = {"tools": [{"name": "synthetic", "description": "Fixture", "securitySchemes": [{"type": "oauth2"}],
                            "inputSchema": {"type": "object", "properties": {"grams": {"type": "number", "minimum": 0.1}}}}]}

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                self.send_error(405)

            def do_POST(self):
                request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                methods.append(request["method"])
                if request["method"] == "notifications/initialized":
                    self.send_response(202); self.end_headers(); return
                payload = result if request["method"] == "tools/list" else {
                    "protocolVersion": "2025-11-25", "capabilities": {"tools": {}},
                    "serverInfo": {"name": "Synthetic", "version": "1"}}
                body = json.dumps({"jsonrpc": "2.0", "id": request["id"], "result": payload}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Mcp-Session-Id", "synthetic-session")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers(); self.wfile.write(body)

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            try:
                with patch.object(inspector, "SERVER", "http://127.0.0.1:" + str(server.server_port) + "/mcp"):
                    self.assertEqual(asyncio.run(inspector.sdk_discovery("synthetic-token")), result)
                self.assertEqual(methods, ["initialize", "notifications/initialized", "tools/list"])
            finally:
                server.shutdown(); thread.join(timeout=2)

    def test_discovery_parser_preserves_raw_schema_extensions_for_json_and_sse(self):
        import json
        result = {"tools": [{"name": "test", "securitySchemes": [{"type": "oauth2"}],
                            "inputSchema": {"properties": {"grams": {"multipleOf": 0.1}}}}]}
        body = json.dumps({"jsonrpc": "2.0", "id": 3, "result": result})
        self.assertEqual(inspector.rpc_result(body.encode(), "application/json", 3), result)
        self.assertEqual(inspector.rpc_result(("event: message\r\ndata: " + body + "\r\n\r\n").encode(),
                                             "text/event-stream", 3), result)
        with self.assertRaises(ValueError):
            inspector.rpc_result(body.encode(), "application/json", 4)

    def test_callback_requires_matching_registered_uri_state_and_issuer(self):
        callback = "https://chatgpt.com/connector/oauth/example"
        self.assertEqual(inspector.validate_callback(callback + "?code=synthetic&state=expected", callback, "expected"), "synthetic")
        for url in (callback + "?code=synthetic&state=wrong",
                    callback + "?code=synthetic&state=expected&state=expected",
                    callback + "?code=synthetic&state=expected&iss=https://other.test",
                    "https://other.test/?code=synthetic&state=expected",
                    callback + "?error=access_denied&state=expected"):
            with self.assertRaises(ValueError):
                inspector.validate_callback(url, callback, "expected")

    def test_finds_fractional_step_without_confusing_minimum_or_workout_precision(self):
        schema = {"tools": [{"inputSchema": {"minimum": 0.1, "multipleOf": 0.01}},
                            {"inputSchema": {"properties": {"grams": {"multipleOf": 0.1}}}}]}
        self.assertEqual(inspector.problematic_steps(schema), ["/tools/1/inputSchema/properties/grams/multipleOf"])

    def test_compares_actual_input_schemas_and_micronutrient_support(self):
        tools = [{"name": name, "inputSchema": {"properties": {"nutrients": {"type": "object"}}}}
                 for name in ("add_meal_entry", "update_meal_entry")]
        report = inspector.comparison({"tools": tools}, {"result": {"tools": tools}})
        self.assertTrue(report["micronutrients_supported"])
        self.assertEqual(report["different_input_schemas"], [])
        self.assertEqual(report["production_multipleOf_0_1"], [])


if __name__ == "__main__":
    unittest.main()
