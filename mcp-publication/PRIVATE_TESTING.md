# Private ChatGPT testing — Northflank + Vercel

Prepared 2026-12-30. No production configuration, SQL or deployment was executed.
This runbook supersedes publication/reviewer steps for **private testing only**.

## Existing deployment and necessary change

The public frontend redirects to `https://www.wellfitness.in` and its deployed
bundle uses `https://http--wellfitness-backend--kcnmwq8vgsvy.code.run` (Northflank).
`frontend/vercel.json` provides SPA rewrites; `backend/Dockerfile` builds Java 17
and runs the existing backend. Dashboard project IDs/configuration are unverified. The existing api.wellfitness.in
responds through Railway and must not be repointed or overwritten. Check that the
new mcp subdomain is unused before adding it.

Add `mcp.wellfitness.in` to the **same existing Northflank backend service**. OAuth
login uses Secure, HttpOnly, SameSite=Lax cookies; `www.wellfitness.in` → `code.run`
fetches are cross-site. Do not weaken cookie/CSRF controls. The new
`VITE_MCP_OAUTH_ORIGIN` selects the same-site origin for linking only. Keep the
existing Vercel `VITE_API_URL` and ordinary website API calls unchanged.

## 1. Required SQL — manual only

1. Back up the existing MySQL database and confirm the selected database/restore
   process. Test the schema in staging first. No new database is needed.
2. With a schema-admin connection, run **only**
   `backend/sql/mcp_oauth_schema.sql`. It adds the three SAS tables with
   `CREATE TABLE IF NOT EXISTS`; it does not seed users or modify fitness tables.
   MySQL DDL autocommits, so ROLLBACK cannot undo schema provisioning.
3. Run `backend/sql/mcp_oauth_verify.sql` and compare the table/column/index metadata
   with the schema file. Existing incompatible tables are not repaired by
   `IF NOT EXISTS`; stop if they differ. No OAuth credential values are selected.
4. Runtime DB user requires SELECT/INSERT/UPDATE/DELETE on these three tables in
   addition to existing grants. Use the existing private DB connection or your
   host's database access mechanism. Do not publish MySQL or share DB credentials.
5. Do not run historical import or reviewer fixture SQL. Do not manually insert an
   OAuth client: the existing backend registers/updates it from environment config.

## 2. Northflank settings

In the existing project, open the backend service matching the deployed code.run
host. Preserve its source/build/port/environment settings. Use its existing HTTP
port (Docker default 8080; retain a configured `PORT` override).

- Account/team Domains: add/verify `wellfitness.in` if necessary; add subdomain
  `mcp.wellfitness.in`, linked to the backend HTTP port. Copy the **exact** TXT/CNAME
  values shown by Northflank into the current DNS provider. Do not change apex/www
  records. Wait for successful DNS verification and the automatic TLS certificate.
- Keep one instance for initial testing; MCP sessions and limits are in-process.
- In the backend runtime variables or its existing secret group, **add/merge**:

```dotenv
SPRING_PROFILES_ACTIVE=prod
MCP_ENABLED=false
MCP_OAUTH_ENABLED=false
MCP_OAUTH_ISSUER=https://mcp.wellfitness.in
MCP_OAUTH_FRONTEND=https://www.wellfitness.in
MCP_OAUTH_CLIENT_ID=wellfitness-chatgpt-private
MCP_OAUTH_CLIENT_SECRET=<GENERATE_PRIVATELY_AT_LEAST_32_RANDOM_CHARACTERS>
MCP_OAUTH_REDIRECT_URIS=<EXACT_CHATGPT_CONNECTION_CALLBACK>
MCP_REQUESTS_PER_MINUTE=60
MCP_GLOBAL_REQUESTS_PER_MINUTE=600
MCP_CONCURRENT_TOOLS=8
SERVER_FORWARD_HEADERS_STRATEGY=native
```

`native` lets Tomcat honor HTTPS forwarding from trusted internal ingress; verify
Northflank preserves Host and correctly sets forwarded scheme. Do not configure
all client IPs as trusted proxies. Keep existing DB_URL/DB_USER/DB_PASS, JWT_SECRET,
Google, email, AI and CORS variables. Ensure the existing CORS allowlist includes
`https://www.wellfitness.in`; merge rather than replace other valid origins.
The dedicated OAuth CORS policy accepts only MCP_OAUTH_FRONTEND with credentials.
Store the secret privately in Northflank and the ChatGPT connection form only.

Keep `/mcp`, `/oauth2/**` and `/.well-known/**` routed directly to the backend;
no path rewrite or Vercel proxy is needed. Do not buffer SSE/cache OAuth responses
or strip Authorization, Cookie, Set-Cookie, Origin, MCP protocol/session headers.
Do not protect these routes with an additional interactive host login that ChatGPT
cannot complete; existing OAuth token enforcement remains mandatory.

## 3. Vercel settings and release order

In the existing frontend project → Settings → Environment Variables → Production:

```dotenv
VITE_MCP_OAUTH_ORIGIN=https://mcp.wellfitness.in
```

Keep `VITE_API_URL` unchanged. This new public origin is not a secret. Vite embeds
it at build time, so redeploy the frontend after setting it. Keep the existing
frontend root/build/output and production domain settings.

Manual release order:

1. Review the current working diff on `redesign/apple-fitness-ui`. Preserve existing
   uncommitted work, especially historical SQL; do not blindly stage every file.
   Merge reviewed MCP/backend/frontend dependencies together into main using your
   normal process. Nothing has been staged, committed or pushed by this task.
2. Complete DNS/TLS and additive SQL; save config with both flags false.
3. Push/deploy manually through the existing Northflank/Vercel main workflow.
   Keep previous image/frontend deployment IDs privately for rollback.
4. Prepare the private ChatGPT connection and copy its exact callback URI. This
   server does not advertise issuer identification: callback normally has shape
   `https://chatgpt.com/connector/oauth/{callback_id}`; **never guess its ID**.
   If the interface needs discovery before showing its callback, obtain the exact
   URI from connection management; do not allow wildcard/fake callbacks to bypass it.
5. Set MCP_OAUTH_REDIRECT_URIS to that URI. Enable **both** flags and apply/redeploy
   the existing backend. The client is registered automatically at startup.
6. Complete private OAuth linking and the checks below. Do not submit publicly.

## 4. ChatGPT connection

Current official UI: **Plugins → + → Add custom MCP server**. Developer Mode is no
longer a prerequisite; workspace permissions may still restrict creation. If your
account retains legacy Apps/Advanced/Developer Mode controls, use its available
custom-MCP creation entry point, with the same settings below.

1. Name: WellFitness Private. Description: Read my saved fitness records.
2. Server URL: `https://mcp.wellfitness.in/mcp`; authentication: OAuth, provided
   client. Client ID: `wellfitness-chatgpt-private`; secret: private value above.
3. Discovery should resolve authorization `/oauth2/authorize`, token `/oauth2/token`,
   PKCE S256, `client_secret_basic`, resource `https://mcp.wellfitness.in/mcp`.
   Request scopes `profile:read workouts:read nutrition:read weight:read`.
4. Copy/allowlist the exact displayed callback as described above. Create/connect,
   sign into your existing verified WellFitness account at the canonical www
   frontend, continue and approve selected read permissions. Do not paste app JWTs
   into ChatGPT. OAuth access is separate from the normal website session.
5. Install the private connection; new chat → @WellFitness Private. Discovery should
   show nine fitness reads plus the retained non-sensitive connectivity probe.
6. Sample queries:
   - “Summarize my completed workouts in the last 30 days and show my latest sets.”
   - “Compare my logged calories and macros this week with my saved targets.”
   - “Show my personal records, labeling undated imports and weight conventions.”
   - “Summarize my body weight change and fitness progress using recorded data.”
   Exercise follow-ups must use exercise IDs returned by your plan/history. Empty
   results are valid when no records exist; imports are not fabricated sessions.

## 5. Deployment verification

Public, read-only checks (no credentials/personal data in output):

```powershell
curl.exe --fail https://mcp.wellfitness.in/.well-known/oauth-authorization-server
curl.exe --fail https://mcp.wellfitness.in/.well-known/oauth-protected-resource
curl.exe -i -X POST https://mcp.wellfitness.in/mcp -H "Content-Type: application/json" -d "{}"
```

Metadata issuer must be `https://mcp.wellfitness.in`; resource must append `/mcp`;
S256 and four scopes must appear. Anonymous MCP must return **401** with the
protected-resource metadata challenge, not HTML/redirect/success fitness data.

In the browser verify OAuth cookies are Secure/HttpOnly/SameSite=Lax, linking fetches
use mcp.wellfitness.in, and consent/CORS/CSRF pass only from configured www origin.
Check normal login/Google login, Summary, Workout, Nutrition, weight and Connected
Apps still work through the unchanged REST URL. Check no console errors.

Run all nine tools with your saved records; compare totals/units/dates with the
website. Deny consent once, approve only profile once (other reads must fail),
allow access to expire (>5 minutes) to check refresh, then disconnect under Profile
→ Connected Apps: further access/refresh must fail. Reconnect as another account:
foreign session/exercise IDs must not return the first account's data. Never put
tokens or personal response payloads in shared logs/screenshots. Live checks are
not established by the isolated automated tests.

## 6. Rollback

Set MCP_ENABLED=false and MCP_OAUTH_ENABLED=false and apply/restart the backend.
Remove the private ChatGPT connection. Disabled endpoints stop fitness access;
stored grants are not automatically erased. Disconnect before disabling when
possible; if disabling urgently, revoke/delete the affected grant through the
existing controlled process before re-enabling. Never wipe fitness tables.

Leave additive OAuth tables, DNS alias and existing REST configuration intact.
If the release itself fails, redeploy the recorded prior backend image and Vercel
deployment. If rolling back just the origin setting, remove VITE_MCP_OAUTH_ORIGIN
and rebuild; the earlier API-origin fallback remains. No database down-migration
or JWT/AI secret rotation is required for a normal configuration rollback.

## Official references

Local verification: 40 targeted backend tests (37 MCP + 3 account deletion), 50
Node tests, frontend lint/build and git diff --check passed. These cover all nine
tool responses, OAuth lifecycle/scopes/isolation, the new origin selection and
credentialed CORS. Live www returned 200 and the existing anonymous API remained
protected (403). The new mcp hostname had no resolvable IPv4 record. No production
MySQL, authenticated browser flows or ChatGPT connection was tested/deployed.

- [Northflank domain setup](https://northflank.com/docs/v1/application/domains/add-a-domain-to-your-account)
- [Northflank networking](https://northflank.com/docs/v1/application/network/networking-on-northflank)
- [ChatGPT private connection](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- [OAuth and exact callbacks](https://developers.openai.com/plugins/build/auth)
