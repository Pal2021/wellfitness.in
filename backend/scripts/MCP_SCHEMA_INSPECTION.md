# Read-only production schema inspection

Uses official `mcp==2.4.1` in a temporary virtual environment; application dependencies are unchanged. The SDK transport is verified with a synthetic local HTTP server. Raw response capture preserves descriptor extensions that SDK models otherwise omit. A direct Streamable HTTP compatibility fallback permits only initialization, initialized notification and `tools/list`.

## Run

Latest authenticated run (2027-01-01): normal-browser login and owned callback succeeded. Official SDK exported 18 production tools; every input schema matches the local snapshot, no `multipleOf: 0.1` remains, meal micronutrients and decimal min/max bounds are present. Outputs: repository-root `wellfitness-tools.json` and `wellfitness-tools-comparison.json`. No fitness tools were called. Discovery/unauthenticated MCP checks returned 200/401 after the automatic backend restart.

### Production callback — approved and applied 2027-01-01

The previous standalone flow incorrectly reused ChatGPT's callback. ChatGPT has no pending state for that independent session and redirects to `/skills`, losing the callback query. Copying the final ChatGPT page cannot recover it. The inspector now refuses that configuration before opening a browser.

Published static assets: `frontend/public/mcp-inspector-callback.html` and `.js`, with scoped no-store, no-referrer and CSP headers in `frontend/vercel.json`. Vercel deployment `dpl_7Jrf4jWMf1KBfrykS3oAmcadU7uP` uses committed production frontend `bc4038a` plus these callback files/configuration only. Unrelated working-tree changes were excluded. Callback HTML/JS bytes and headers, homepage and `/login` returned 200 before promotion; the custom-domain callback also returned 200 afterward.

The exact callback was appended to the existing Northflank client's redirect environment. All 28 environment values were read back and compared; only the redirect list changed, preserving ChatGPT's callback and credentials. Northflank rolled the same backend image automatically. Prerequisites for future environments:

1. Publish those frontend assets to the existing Vercel site and verify `https://www.wellfitness.in/mcp-inspector-callback.html` serves the standalone page, not the SPA fallback. Check its response headers.
2. In the existing Northflank service, **append** `https://www.wellfitness.in/mcp-inspector-callback.html` to `MCP_OAUTH_REDIRECT_URIS`; preserve all existing ChatGPT callbacks, client ID, client secret and scopes. Restart/redeploy the backend only with approval so its existing registration bean updates that client's exact redirect allowlist. No SQL or backend source change is needed.
3. Keep using the existing client. `OAuthGrantService` rejects tokens issued to other client IDs; creating a separate database client would not solve this.
4. Rerun the inspector below. No further Google login attempts should be requested before this prerequisite is fulfilled.

Rollback: stop the inspector, remove only the appended callback URI and restart with approval. Promote previous Vercel deployment `dpl_9v5bYF42Hh1VpA7VYZKQ4tPsELB3` to remove the callback assets/headers. Leave the existing ChatGPT connection configuration intact. A local Windows DPAPI-encrypted environment backup and deployment rollback metadata are under `%TEMP%/wellfitness-mcp-callback-release`; no secrets belong in this repository.

1. Export current local schemas with the existing isolated H2 discovery test:

   ```powershell
   $env:WELLFITNESS_MCP_SCHEMA_SNAPSHOT = "$env:TEMP\wellfitness-tools-local.json"
   # From backend:
   .\gradlew.bat test --tests "com.wellfitness.features.mcp.OAuthIntegrationTest.discoveryPublishesOptionalMicronutrientsWithoutChangingExistingToolPermissions"
   ```

2. From the repository root, using the isolated environment prepared for this inspection:

   ```powershell
   & "$env:TEMP\wellfitness-mcp-inspector-venv\Scripts\python.exe" backend/scripts/inspect_mcp_schema.py --northflank --local-schema "$env:TEMP\wellfitness-tools-local.json"
   ```

3. Complete login and **profile read-only** consent in your **normal browser**, opened using its ordinary system launcher. Google rejects automated browser sign-in, so automation is no longer the default. On the WellFitness callback page, click **Copy inspection callback**, then return to the local inspector and click **Use copied callback**. This reads the clipboard once, only when clicked, then validates the exact registered URI and OAuth state. The callback page removes the query from the address bar and holds it in memory only; do not copy the cleaned address or paste credentials into chat. Complete the handoff within two minutes of consent; the overall login window waits up to 15 minutes.
4. Inspect `wellfitness-tools.json` (complete production descriptors) and `wellfitness-tools-comparison.json` (constraints and local schema differences). These contain schemas, not fitness records or credentials. Neither file exists until successful authentication/discovery; do not substitute a local export for a production result.

The existing Northflank CLI login supplies client configuration in memory without printing it. Alternatively supply `WELLFITNESS_MCP_CLIENT_ID`, `WELLFITNESS_MCP_CLIENT_SECRET` and `WELLFITNESS_MCP_REDIRECT_URI` securely in the process environment and omit `--northflank`. No secrets belong in command arguments, source, reports or chat. Tokens are never persisted. Requests use the registered confidential client, state, S256 PKCE, fixed issuer/resource and minimal scope. Normal OAuth authorization/consent records may be created by explicit user approval; no meal/fitness writes or production SQL are executed. Closing the inspector cancels authentication.

Normal browser login and local callback entry are the default (`--manual-callback` is an explicit alias). **Open sign-in in my normal browser** retries opening the same pending request if needed. `--automated-browser` is retained for synthetic diagnostics only; Google may refuse it. No automation-disguising flags, browser security bypass or production callback changes are used. Six inspector tests cover callback validation, schema parsing/comparison, synthetic redirect capture and an SDK discovery-only transport fixture.

No commit, push, deployment, client registration or security configuration change is performed.

Reference: [official MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk), [Streamable HTTP client](https://py.sdk.modelcontextprotocol.io/client/transports/).
