"""Read-only production discovery. Tokens/codes stay in memory; no tools/call exists here.

Install official mcp==2.4.1 in an isolated environment, then run with --northflank.
Uses the existing confidential client and registered HTTPS callback, manual browser
login, state validation and PKCE S256. Never changes the server/client registration.
"""
import argparse
import asyncio
import base64
import hashlib
import hmac
import json
import logging
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

SERVER = "https://mcp.wellfitness.in/mcp"
ISSUER = "https://mcp.wellfitness.in"
INSPECTOR_CALLBACK = "https://www.wellfitness.in/mcp-inspector-callback.html"
logging.disable(logging.CRITICAL)


class CallbackConfigurationError(ValueError):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request_json(url, data=None, headers=None):
    request = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=30) as response:
        body = response.read(2_000_001)
        if len(body) > 2_000_000:
            raise ValueError("Response too large")
        return json.loads(body)


def client_config(use_northflank):
    if use_northflank:
        cli = shutil.which("northflank.cmd" if os.name == "nt" else "northflank")
        if not cli:
            raise ValueError("Northflank CLI is unavailable")
        result = subprocess.run([cli, "get", "service", "--projectId", "default",
                                 "--serviceId", "wellfitness-backend", "--output", "json"],
                                capture_output=True, text=True, timeout=45, check=True)
        env = json.loads(result.stdout)["runtimeEnvironment"]
        client, secret = env["MCP_OAUTH_CLIENT_ID"], env["MCP_OAUTH_CLIENT_SECRET"]
        callbacks = [value.strip() for value in env["MCP_OAUTH_REDIRECT_URIS"].split(",")]
        if INSPECTOR_CALLBACK not in callbacks:
            raise CallbackConfigurationError("Standalone inspection needs its own registered callback. "
                "Publish the prepared WellFitness callback page and append its exact URL to "
                "MCP_OAUTH_REDIRECT_URIS with approval; preserve the existing ChatGPT callback.")
        callback = INSPECTOR_CALLBACK
    else:
        client, secret, callback = (os.environ[name] for name in
            ("WELLFITNESS_MCP_CLIENT_ID", "WELLFITNESS_MCP_CLIENT_SECRET", "WELLFITNESS_MCP_REDIRECT_URI"))
    uri = urllib.parse.urlsplit(callback)
    if uri.hostname in {"chatgpt.com", "www.chatgpt.com", "chat.openai.com"}:
        raise CallbackConfigurationError("ChatGPT's callback cannot receive a standalone inspector session. "
                                         "Use an explicitly registered callback owned by this inspector.")
    if uri.scheme != "https" or not uri.hostname or uri.username or uri.query or uri.fragment or len(secret) < 32:
        raise ValueError("Invalid registered client configuration")
    return client, secret, callback


def validate_callback(value, callback, expected_state):
    uri = urllib.parse.urlsplit(value.strip())
    if uri._replace(query="", fragment="").geturl() != callback or uri.fragment:
        raise ValueError("Paste the exact registered callback URL from the address bar.")
    query = urllib.parse.parse_qs(uri.query, keep_blank_values=True)
    if "error" in query:
        raise ValueError("Authorization was declined or failed. Restart the inspector to try again.")
    if len(query.get("state", [])) != 1 or not hmac.compare_digest(query["state"][0], expected_state):
        raise ValueError("OAuth state does not match this inspector session.")
    if "iss" in query and query["iss"] != [ISSUER]:
        raise ValueError("Unexpected authorization issuer.")
    if len(query.get("code", [])) != 1 or not 1 <= len(query["code"][0]) <= 4096:
        raise ValueError("The callback has no valid authorization code.")
    return query["code"][0]


def capture_browser_code(url, callback, state, *, headless=False, timeout_seconds=900):
    """Receive this client's registered redirect inside its own browser context.

    Observe the registered callback navigation without manual URL copying.
    The exact registered URI and PKCE flow are unchanged.
    """
    from playwright.sync_api import sync_playwright, Error
    captured, rejected = [], []
    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(channel="msedge", headless=headless, chromium_sandbox=True)
        except Error:
            browser = playwright.chromium.launch(headless=headless, chromium_sandbox=True)
        try:
            context = browser.new_context(ignore_https_errors=False)

            def observe(request):
                if (request.is_navigation_request()
                        and urllib.parse.urlsplit(request.url)._replace(query="", fragment="").geturl() == callback):
                    try:
                        code = validate_callback(request.url, callback, state)
                        if not captured:
                            captured.append(code)
                    except ValueError:
                        rejected.append(True)

            # Request events also cover redirect chains that bypass a route handler.
            context.on("request", observe)

            def receive(route):
                if not route.request.is_navigation_request():
                    route.abort(); return
                try:
                    code = validate_callback(route.request.url, callback, state)
                    if not captured:
                        captured.append(code)
                    route.fulfill(status=200, content_type="text/html", body=
                        "<html><title>WellFitness connected</title><body>Authorization received. "
                        "Retrieving read-only MCP schemas. Return to Codex.</body></html>")
                except ValueError:
                    rejected.append(True)
                    route.fulfill(status=400, content_type="text/plain", body="Authorization callback was not valid.")

            context.route(lambda value: urllib.parse.urlsplit(value)._replace(query="", fragment="").geturl() == callback, receive)
            page = context.new_page()
            print("WAITING_FOR_BROWSER: sign in and allow profile read access in the new browser window. "
                  "The callback will be captured automatically; nothing needs to be pasted.", flush=True)
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=min(45_000, timeout_seconds * 1000))
            except Error:
                if not captured:
                    raise
            deadline = time.monotonic() + timeout_seconds
            while not captured and not rejected and time.monotonic() < deadline:
                pages = [item for item in context.pages if not item.is_closed()]
                if not pages:
                    raise ValueError("Authentication browser was closed")
                pages[0].wait_for_timeout(250)
            if rejected or not captured:
                raise ValueError("Authentication callback failed or timed out")
            print("AUTH_CALLBACK_RECEIVED: validating and exchanging the single-use code.", flush=True)
            return captured[0]
        finally:
            browser.close()


def manual_browser_code(url, callback, state):
    import tkinter as tk
    from tkinter import messagebox
    root = tk.Tk()
    root.title("WellFitness — Read-only MCP schema inspector")
    root.geometry("700x390")
    code = []
    tk.Label(root, text="1. Sign in to WellFitness in your NORMAL browser, then choose Allow.\n"
             "2. On the WellFitness callback page, click Copy inspection callback.\n"
             "3. Return here and click Use copied callback below.\n\n"
             "The callback is a browser address, not an email or text message.\n"
             "Do not paste it into chat. Only read-only tool discovery will run.",
             justify="left", padx=20, pady=20).pack(anchor="w")
    tk.Label(root, text="Final callback URL (hidden for privacy)", padx=20).pack(anchor="w")
    value = tk.Entry(root, show="*", width=85)
    value.pack(padx=20, pady=10)

    def submit(callback_value=None):
        try:
            code.append(validate_callback(value.get() if callback_value is None else callback_value, callback, state))
        except ValueError as error:
            messagebox.showerror("Callback not accepted", str(error))
            return
        value.delete(0, "end")
        root.destroy()

    def use_clipboard():
        try:
            copied = root.clipboard_get()
        except tk.TclError:
            messagebox.showerror("Nothing copied", "Click Copy inspection callback on the WellFitness callback page after choosing Allow.")
            return
        submit(copied)

    tk.Button(root, text="Use copied callback — retrieve schemas", command=use_clipboard).pack(pady=5)
    tk.Button(root, text="Open sign-in in my normal browser", command=lambda: webbrowser.open(url, new=2)).pack(pady=5)
    tk.Button(root, text="Continue with pasted URL", command=submit).pack(pady=5)
    root.bind("<Return>", lambda event: submit())
    root.after(600, lambda: webbrowser.open(url, new=2))
    root.after(900_000, root.destroy)
    print("WAITING_FOR_BROWSER: use normal browser login, choose Allow, click Copy inspection callback on the WellFitness page, "
          "then click Use copied callback in the local inspector window. No email/SMS callback is sent.", flush=True)
    root.mainloop()
    if not code:
        raise ValueError("Authentication cancelled or timed out")
    return code[0]


def authenticate(client, secret, callback, *, manual_callback=True, authorization_link_file=None):
    metadata = request_json(ISSUER + "/.well-known/oauth-authorization-server")
    if (metadata.get("issuer") != ISSUER or metadata.get("authorization_endpoint") != ISSUER + "/oauth2/authorize"
            or metadata.get("token_endpoint") != ISSUER + "/oauth2/token"
            or "S256" not in metadata.get("code_challenge_methods_supported", [])
            or "client_secret_basic" not in metadata.get("token_endpoint_auth_methods_supported", [])):
        raise ValueError("Unexpected OAuth discovery metadata")
    verifier, state = secrets.token_urlsafe(64), secrets.token_urlsafe(32)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    authorization = ISSUER + "/oauth2/authorize?" + urllib.parse.urlencode({
        "response_type": "code", "client_id": client, "redirect_uri": callback,
        "scope": "profile:read", "resource": SERVER, "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256"})
    if authorization_link_file:
        # Optional public launch URL only; never write the verifier, code, client secret or tokens.
        authorization_link_file.write_text(authorization + "\n", encoding="utf-8")
    code = (manual_browser_code if manual_callback else capture_browser_code)(authorization, callback, state)
    credentials = ":".join(urllib.parse.quote(value, safe="") for value in (client, secret))
    response = request_json(metadata["token_endpoint"], urllib.parse.urlencode({
        "grant_type": "authorization_code", "code": code, "redirect_uri": callback,
        "code_verifier": verifier, "resource": SERVER}).encode(), {
        "Content-Type": "application/x-www-form-urlencoded",
        "Authorization": "Basic " + base64.b64encode(credentials.encode()).decode()})
    if (response.get("token_type", "").lower() != "bearer" or not response.get("access_token")
            or set(response.get("scope", "").split()) - {"profile:read"}):
        raise ValueError("Unexpected access-token response or permissions")
    return response["access_token"]


def rpc_result(raw, content_type, identifier):
    if len(raw) > 8_000_000:
        raise ValueError("MCP response too large")
    if "text/event-stream" in content_type:
        messages, data = [], []
        for line in raw.decode().splitlines() + [""]:
            if line.startswith("data:"):
                data.append(line[5:].lstrip())
            elif not line and data:
                messages.append(json.loads("\n".join(data))); data = []
        result = next((message for message in messages if message.get("id") == identifier), None)
    else:
        result = json.loads(raw)
    if not result or result.get("id") != identifier or "error" in result:
        raise ValueError("MCP discovery request failed")
    return result["result"]


async def sdk_discovery(token):
    from mcp import ClientSession
    from mcp.types import PaginatedRequestParams
    from mcp.client.streamable_http import streamable_http_client
    try:
        import httpx2 as http
    except ImportError:
        import httpx as http
    raw_pages = []

    async def capture_discovery(response):
        # Preserve complete wire descriptors: SDK models omit nonstandard top-level securitySchemes.
        if response.request.method == "POST" and response.status_code == 200:
            payload = json.loads(response.request.content)
            if payload.get("method") == "tools/list":
                raw_pages.append(rpc_result(await response.aread(), response.headers.get("Content-Type", ""), payload["id"]))

    async with http.AsyncClient(headers={"Authorization": "Bearer " + token}, timeout=30, follow_redirects=False,
                                event_hooks={"response": [capture_discovery]}) as client:
        async with streamable_http_client(SERVER, http_client=client, terminate_on_close=False) as streams:
            async with ClientSession(streams[0], streams[1], read_timeout_seconds=45) as session:
                await session.initialize()
                tools, cursor = [], None
                for _ in range(20):
                    await session.list_tools(params=PaginatedRequestParams(cursor=cursor) if cursor else None)
                    if not raw_pages:
                        raise ValueError("Raw discovery capture unavailable")
                    page = raw_pages.pop(0)
                    tools.extend(page["tools"])
                    cursor = page.get("nextCursor")
                    if not cursor:
                        return {"tools": tools}
    raise ValueError("Tool pagination did not terminate")


def direct_discovery(token):
    """Compatibility fallback: allowlisted MCP methods only, JSON or SSE responses."""
    session, protocol = None, "2025-11-25"

    def rpc(method, params, identifier=None):
        nonlocal session
        if method not in {"initialize", "notifications/initialized", "tools/list"}:
            raise ValueError("Non-discovery method forbidden")
        payload = {"jsonrpc": "2.0", "method": method, "params": params}
        if identifier is not None:
            payload["id"] = identifier
        headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json",
                   "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": protocol}
        if session:
            headers["Mcp-Session-Id"] = session
        request = urllib.request.Request(SERVER, data=json.dumps(payload).encode(), headers=headers)
        with urllib.request.build_opener(NoRedirect).open(request, timeout=30) as response:
            session = response.headers.get("Mcp-Session-Id", session)
            if identifier is None:
                return None
            return rpc_result(response.read(8_000_001), response.headers.get("Content-Type", ""), identifier)

    initialized = rpc("initialize", {"protocolVersion": protocol, "capabilities": {},
                                     "clientInfo": {"name": "WellFitness schema inspector", "version": "1.0"}}, 1)
    protocol = initialized["protocolVersion"]
    rpc("notifications/initialized", {})
    tools, cursor = [], None
    for index in range(20):
        page = rpc("tools/list", {"cursor": cursor} if cursor else {}, index + 2)
        tools.extend(page["tools"]); cursor = page.get("nextCursor")
        if not cursor:
            return {"tools": tools}
    raise ValueError("Tool pagination did not terminate")


def problematic_steps(node, path=""):
    found = []
    if isinstance(node, dict):
        for key, value in node.items():
            current = path + "/" + key
            if key == "multipleOf" and isinstance(value, (int, float)) and value == 0.1:
                found.append(current)
            found.extend(problematic_steps(value, current))
    elif isinstance(node, list):
        for index, value in enumerate(node):
            found.extend(problematic_steps(value, path + "/" + str(index)))
    return found


def comparison(production, local):
    local = local.get("result", local)
    production_tools = {tool["name"]: tool for tool in production["tools"]}
    local_tools = {tool["name"]: tool for tool in local["tools"]}
    differences = [name for name in sorted(set(production_tools) | set(local_tools))
                   if production_tools.get(name, {}).get("inputSchema") != local_tools.get(name, {}).get("inputSchema")]
    return {"production_tool_count": len(production_tools),
            "production_multipleOf_0_1": problematic_steps(production),
            "local_multipleOf_0_1": problematic_steps(local), "different_input_schemas": differences,
            "micronutrients_supported": all("nutrients" in production_tools.get(name, {}).get("inputSchema", {}).get("properties", {})
                for name in ("add_meal_entry", "update_meal_entry"))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--northflank", action="store_true", help="Read existing client configuration securely using saved CLI login")
    browser_options = parser.add_mutually_exclusive_group()
    browser_options.add_argument("--manual-callback", action="store_true", help="Use normal browser login and local callback entry (default)")
    browser_options.add_argument("--automated-browser", action="store_true", help="Diagnostic browser capture; Google sign-in may reject automated browsers")
    parser.add_argument("--local-schema", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("wellfitness-tools.json"))
    parser.add_argument("--authorization-link-file", type=Path, help="Export this session's public browser launch URL (contains no credentials)")
    args = parser.parse_args()
    local = json.loads(args.local_schema.read_text(encoding="utf-8"))
    token = authenticate(*client_config(args.northflank), manual_callback=not args.automated_browser,
                         authorization_link_file=args.authorization_link_file)
    print("READING_TOOLS: authenticated discovery only; no fitness tools will be called.", flush=True)
    try:
        result = asyncio.run(sdk_discovery(token))
        transport = "official SDK"
    except Exception:
        print("SDK transport unavailable/incompatible; using allowlisted direct HTTP discovery.", flush=True)
        result = direct_discovery(token)
        transport = "direct HTTP compatibility fallback"
    token = None
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    report = comparison(result, local)
    report["transport"] = transport
    args.output.with_name(args.output.stem + "-comparison.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report), flush=True)
    print("Saved production tool schemas to " + str(args.output.resolve()), flush=True)


if __name__ == "__main__":
    try:
        main()
    except CallbackConfigurationError as error:
        print("CONFIGURATION_BLOCKER: " + str(error), file=sys.stderr, flush=True)
        sys.exit(2)
    except Exception as error:
        # Never dump OAuth errors, HTTP request bodies/headers, tokens or callback URLs.
        status = error.code if isinstance(error, urllib.error.HTTPError) else None
        print("Inspection stopped: " + type(error).__name__ + (" (HTTP " + str(status) + ")" if status else "")
              + ". Credentials were not saved.", file=sys.stderr, flush=True)
        sys.exit(1)
