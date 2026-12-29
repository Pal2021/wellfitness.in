# Production and reviewer runbook

**For the current private-testing task use [PRIVATE_TESTING.md](PRIVATE_TESTING.md).**
It identifies the live Northflank backend, canonical www frontend and the dedicated
Vercel OAuth-origin setting. Public submission and reviewer steps below are deferred.
The older `api.wellfitness.in` proposal below is not the private-testing target:
it currently responds through Railway. Preserve it; use the separate `mcp` alias
specified in the private runbook on the existing Northflank backend.

**Manual preparation only. Keep both MCP flags false until configuration and privacy
review are approved.** Proposed backend origin below is unverified; substitute the
actual existing backend HTTPS origin everywhere, including package manifests.

## Configuration

Use the existing deployment secret store. Never paste secrets into source, ZIPs,
screenshots, commands saved in shell history or reviewer evidence.

| Variable | Production value or instruction |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `MCP_ENABLED`, `MCP_OAUTH_ENABLED` | `false` initially; enable both together after gates |
| `MCP_OAUTH_ISSUER` | Proposed `https://api.wellfitness.in`; no trailing slash/path |
| `MCP_OAUTH_FRONTEND` | `https://wellfitness.in`; same-site as backend |
| `MCP_OAUTH_CLIENT_ID` | Dedicated registered ChatGPT client ID; match `.mcp.json` |
| `MCP_OAUTH_CLIENT_SECRET` | Random secret, >=32 characters, stored privately; enter in dashboard only |
| `MCP_OAUTH_REDIRECT_URIS` | Exact comma-separated callback URIs copied from OpenAI portal; no wildcard |
| `MCP_REQUESTS_PER_MINUTE` | `60` account budget per process |
| `MCP_GLOBAL_REQUESTS_PER_MINUTE` | `600` process budget |
| `MCP_CONCURRENT_TOOLS` | `8` |
| `DB_URL`, `DB_USER`, `DB_PASS` | Existing MySQL connection; TLS verified per existing infrastructure |
| `JWT_SECRET` | Existing application JWT secret; preserve |
| `APP_CORS_ALLOWED_ORIGINS` | Explicit production frontend origins; avoid preview wildcards for launch |
| `PORT` | Existing deployment port behind trusted TLS termination |

Keep existing Google/email/provider configuration unchanged. MCP needs no LLM key.
Opaque access tokens expire in 5 minutes; refresh tokens rotate and expire after
7 days. Authentication is `client_secret_basic`, code + PKCE S256, four read scopes.
No DCR, CIMD, OIDC or Enterprise email-domain restriction support is advertised.

### Callbacks

Copy the actual URI from the connection/submission dashboard, never a guessed ID.
This server does not advertise RFC 9207 issuer identification, so new ChatGPT
connections normally use `https://chatgpt.com/connector/oauth/{callback_id}`.
Do not enable the stable callback merely by changing metadata. Allowlist only the
portal's exact URI; recreate/update the link if its callback changes.
Configure OAuth `provided` client mode, S256, resource `<issuer>/mcp`, scopes
`profile:read workouts:read nutrition:read weight:read`. Secret stays outside ZIP.

## MySQL and existing backend deployment

1. Back up the existing database and verify restore procedures. Test against a
   staging clone without real user data first.
2. Inspect `backend/sql/mcp_oauth_schema.sql`; apply its three additive SAS tables
   using a migration account on the existing database. MySQL DDL autocommits;
   transactions cannot undo schema provisioning. Do not run historical import SQL.
3. Runtime account needs SELECT/INSERT/UPDATE/DELETE on the three OAuth tables;
   retain existing application grants. Do not grant runtime schema administration.
   Protect database/backups because serialized authorization rows contain tokens.
4. Build existing backend (`backend/gradlew.bat test bootJar` from `backend`:
   use `.\gradlew.bat test bootJar`). Deploy through the existing release process.
   No additional service or dependency is required.
5. Route `/mcp`, `/oauth2/**`, `/.well-known/oauth-authorization-server` and both
   protected-resource metadata paths to this backend without rewriting paths.
   Keep `/connect/chatgpt` on the frontend. TLS certificates must be publicly trusted.
6. Proxy must preserve Authorization, Cookie, Set-Cookie, Origin, Accept,
   Content-Type, MCP-Protocol-Version and Mcp-Session-Id; expose necessary MCP
   response headers. Do not buffer SSE or cache MCP/OAuth responses. Preserve
   query parameters including `resource`, `state`, `code_challenge`.
7. Existing same-site frontend/backend are necessary for the CSRF login bridge.
   Use HTTPS throughout; verify Secure/HttpOnly/SameSite=Lax cookies and existing
   CORS credentials behavior in a browser. Do not trust arbitrary forwarded hosts.
8. Start with one replica. MCP session binding and limits are in-process; affinity
   and coordinated budgets require review before multiple replicas. Restart may
   require a fresh MCP initialization; OAuth grants persist in MySQL.
9. Enable flags only after all gates. Verify anonymous MCP returns 401 with resource
   metadata challenge; discovery issuer/resource/endpoints exactly match public URLs.
   Initialize, discover and call using privately obtained OAuth tokens. Never put
   access/refresh tokens in query strings, logs or screenshots.
10. Review proxy/application/DB logging: no tokens, passwords, meals, weights, raw
    payloads or full chats. Set documented retention and access controls. Monitor
    counts/errors without identifiable payloads; disclose any retained security logs.

Rollback: disable both MCP flags and restart existing backend; disconnect/revoke
grants as necessary. Leave additive tables intact. Existing REST/JWT/AI stay unchanged.
No new paid service is required; ordinary backend storage/traffic may increase.

## Synthetic reviewer provisioning

`reviewer-fixtures.sql` prepares two verified LOCAL accounts on reserved `.test`
addresses, separate private exercises, workouts/sets, undated imports, PRs, split,
meals, targets and weights. Names/values are invented for testing, not real health data.
The default script ends ROLLBACK. Do not place reviewer data in the public ZIP.

- Generate two strong, different passwords privately and BCrypt hashes using the
  existing Spring password encoder. In a private copy of the SQL replace only the
  two hash placeholders. Do not store plaintext passwords or hash copies in Git.
- Review schema against staging first; run without MySQL `--force` so any error
  stops execution. Reserved IDs/emails intentionally fail on repeat/collision;
  never overwrite an existing account. Inspect selected counts, then ROLLBACK.
- Only an operator, after checking the target database, may replace final ROLLBACK
  with COMMIT in the private copy. No fixture SQL was run by this task.
- Test ordinary email/password login, no signup/OTP/MFA, then all tool cases on A.
  B has different data for isolation checks. Keep accounts valid through review.
- Enter credentials privately in OpenAI Review details, together with frontend
  login URL, consent steps, expected data and support contact. Credentials are not
  real-user accounts. Reset passwords/revoke grants after review as appropriate.

## ChatGPT connection (formerly developer-mode testing)

Current interface: Plugins → + → Add custom MCP server. Developer Mode need not be
enabled first; workspace creation permissions still apply. For older interfaces,
follow the account's available Apps/developer settings rather than changing auth.

1. Use approved public HTTPS endpoint, or an already available Secure MCP Tunnel
   for private testing. No tunnel/service is installed by this task. Tunnel issuer,
   frontend, callback and cookie architecture must also remain valid.
2. Enter WellFitness, draft description, `<issuer>/mcp`, OAuth provided client,
   public client ID and private secret. Copy exact displayed callback into config.
3. Create as a plugin; log into synthetic account A, inspect scope descriptions,
   deny once, reconnect and allow selected scopes. Install; new chat → @WellFitness.
4. Review discovery: nine fitness read tools + retained non-sensitive connectivity
   probe, all authenticated/read-only. Run `review-cases.json`; follow exercise/session
   IDs returned by the account's plan/history. Narrow scopes to verify denials.
5. Leave connected beyond access expiry; verify refresh. Disconnect under WellFitness
   Profile → Connected Apps; subsequent requests/refresh must fail. Reconnect B;
   replaying A's session/IDs must never return A's data. Do not capture token values.
6. Record actual tool names/arguments, sanitized outputs, desktop/mobile behavior,
   consent/expiry/errors and date. Refresh connection metadata after server changes.
   Automated tests validate RPC, not ChatGPT's natural-language selection.

## Submission (manual only)

Approve/publish legal drafts, support page and brand ownership; confirm actual
dashboard category/countries. Replace pending publisher/client values and planned
origins in package source. Rebuild; inspect ZIP. Verify developer identity and domain
in OpenAI's dashboard. Upload ZIP, connect OAuth, host the exact domain challenge,
scan tools, add private reviewer credentials and a synthetic-data walkthrough video.
Resolve findings, rerun cases, then request review. Publication is a later explicit
operator action. Do not claim compliance or approval based on local validation.
