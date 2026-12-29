# WellFitness MCP integration

**Current phase: Phase 4 local verification and draft publication package prepared; live review blocked.** Both MCP and OAuth remain disabled
by default. The Phase 1 notes below describe the retained local probe; the Phase 2
configuration supersedes its local-only restriction only when OAuth is enabled.

**Private production testing:** follow [Northflank/Vercel setup](mcp-publication/PRIVATE_TESTING.md).
Public directory submission and reviewer provisioning are deferred. Production
SQL/configuration/deployment are manual; no live account linking is claimed.

## Phase 1 architecture

The existing Spring Boot backend hosts an official Java SDK Streamable HTTP servlet at `/mcp`.
There is no additional deployment, database change, LLM call, or fitness-data access.
Server identity: **WellFitness**, version `0.1.0`.

This phase uses the SDK's established session-based API with the `initialize`,
`notifications/initialized`, `tools/list`, and `tools/call` lifecycle. It does not
enable the newer, incompatible handshake-free protocol API.

The only tool is `wellfitness_connection_test`: no arguments, static connection
status, read-only/non-destructive/idempotent/closed-world annotations. It has no
references to account repositories, fitness services, or AI providers.

## Dependencies and compatibility

- Existing Spring Boot **3.3.5**, Java **17**, and Gradle **8.8** are retained.
- `io.modelcontextprotocol.sdk:mcp-core:2.2.1`
- `io.modelcontextprotocol.sdk:mcp-json-jackson2:2.2.1`
- Use the existing embedded Tomcat and Jackson 2 mapper; no Spring AI starter,
  Jackson 3, extra web server, or Spring Boot upgrade.
- Select the current stable 2.x SDK release with its upstream security fixes.
  Do not equate this with a security audit of the entire existing application.
- Gradle's resolved runtime retains Spring Framework **6.1.14**, embedded Tomcat
  **10.1.31** (Servlet 6.0), Jackson **2.17.2**, and Reactor **3.6.11**. Although
  upstream SDK development uses newer versions, no overrides to Boot's managed
  libraries were needed for the Phase 1 compile and real HTTP tests. This is
  verified Phase 1 compatibility, not a claim that every SDK feature was tested.

## Configuration and safety boundary

`app.mcp.enabled=${MCP_ENABLED:false}` defaults to **disabled**. No MCP servlet or
server is instantiated while disabled, and `/mcp` plus `/mcp/**` return HTTP 403,
including for authenticated app users.

For a local development instance only, set:

```properties
MCP_ENABLED=true
server.address=127.0.0.1
```

For example, from `backend` with the existing local development database configured:

```powershell
.\gradlew.bat bootRun --args="--app.mcp.enabled=true --server.address=127.0.0.1"
```

The loopback bind applies to the entire backend during this opt-in local run.
`::1` is also accepted. An unspecified/public bind or an active `prod`/`production`
profile fails startup if MCP is enabled. Leave `MCP_ENABLED` unset in deployments.
Do not forward or publicly proxy this phase's local endpoint.

A separate, higher-priority security chain matches only MCP paths. It permits
enabled connections only from loopback; existing REST authentication remains in
its original chain. The SDK additionally validates Host/Origin, allows local MCP
Inspector origins on port 6274, and caps request bodies at 16 KiB. No OAuth or
anonymous access to user data is implemented. MCP session IDs are protocol state,
not authentication credentials.

## Validation

Tests use H2 and a random local HTTP port, with external authentication/email
services mocked. They do not connect to production or mutate production accounts.

```powershell
cd backend
.\gradlew.bat test --tests "com.wellfitness.features.mcp.*" --console=plain
```

Checks cover disabled defaults, startup guards, real HTTP initialization, tool
discovery/call, invalid arguments, session deletion, Host/Origin rejection,
non-loopback denial, and preservation of REST authentication.

Validation completed on 2026-12-29:

- `gradlew.bat compileJava`: passed using Java 17 and Gradle 8.8.
- `gradlew.bat dependencyInsight --dependency mcp-core --configuration runtimeClasspath`:
  confirmed both SDK modules resolve to 2.2.1. The runtime dependency report
  confirmed the managed framework/container/JSON/reactor versions above.
- Targeted MCP tests: **10/10 passed**.
- Full `gradlew.bat test`: **167/167 tests passed**, 27 suites, no skipped tests.
- Real embedded-Tomcat HTTP round trip: negotiated `2025-11-25`; returned server
  identity WellFitness; discovered only `wellfitness_connection_test`; returned
  its exact static text and structured status; rejected extra arguments; deleted
  the protocol session successfully.
- Default-disabled behavior, unsafe bind/production startup guards, DNS rebinding
  Host rejection, untrusted Origin rejection, non-loopback/forwarded-header
  rejection, and existing anonymous/authenticated REST rules passed.
- `git diff --check`: passed. Existing historical SQL edits were not modified.

Status: Phase 1 complete locally. Browser/ChatGPT account-linking tests are not
applicable before OAuth; no public endpoint was enabled or deployed.

## Remaining phases

1. Real ChatGPT interoperability, production configuration, privacy/security review,
   publication metadata and directory submission. No publishing is done automatically.

Phase 1 is not ready for a public ChatGPT connection or directory submission.
No OAuth, fitness tools, quota changes, commits, pushes, or deployments are part
of this implementation phase. Existing SQL edits remain outside this work.

## Official references

- [SDK 2.2.1 release](https://github.com/modelcontextprotocol/java-sdk/releases/tag/v2.2.1)
- [Java SDK quickstart](https://java.sdk.modelcontextprotocol.io/2.2.0/quickstart/)
- [SDK security advisories](https://github.com/modelcontextprotocol/java-sdk/security/advisories)
- [OpenAI MCP server integration](https://developers.openai.com/plugins/build/mcp-server)
- [OpenAI OAuth requirements](https://developers.openai.com/plugins/build/auth)

## Phase 2 — OAuth account linking

### Architecture and dependencies

- Spring Authorization Server **1.3.7**, Java **17**, Boot **3.3.5**, Gradle **8.8**.
  Its compatible patch baselines are Spring Security **6.3.10** and Spring
  Framework **6.1.21**; explicit BOM properties align these without upgrading Boot.
  MCP SDK **2.2.1** and the existing Jackson 2/Tomcat integration remain.
- Direct authorization-server and resource-server modules avoid an automatic
  replacement of existing REST authentication. OAuth and MCP have separate filter
  chains; legacy app JWTs cannot authenticate MCP, and OAuth tokens/sessions cannot
  authenticate REST. Google/local login and email verification still use AuthService.
- A browser authorization request is saved in a short-lived server session. The
  `/connect/chatgpt` frontend route reuses the existing login, then exchanges its
  existing app JWT through a CSRF-protected bridge for a UUID-only OAuth session.
  The session ID rotates; no app tokens are placed in URLs or stored in OAuth grants.
- Standalone, responsive consent at `/oauth2/consent` uses the approved black/white,
  rounded surface and lime hierarchy, system typography, native checkboxes,
  keyboard focus, reduced-motion support, and system dark/light appearance.
- Four independently selectable read-only scopes: `profile:read`, `workouts:read`,
  `nutrition:read`, `weight:read`. Phase 2 still exposes **only the static connectivity
  tool**, requiring `profile:read`; granting other scopes exposes no fitness data.

### Protocol and persistence

- Predefined confidential ChatGPT client, exact portal-provided HTTPS callbacks,
  `client_secret_basic`, authorization code + mandatory PKCE **S256**. No anonymous
  client registration, implicit, password, or client-credentials grant is offered.
- Authorization code TTL: **2 minutes**. Opaque access token TTL: **5 minutes**.
  Refresh tokens: **7 days**, replaced on refresh; old refresh tokens are rejected.
  Replaying an authorization code is rejected by SAS, which also invalidates its grant.
- Every authorization and code/refresh exchange requires the exact canonical
  `resource=<issuer>/mcp`. Access-token metadata is audience-bound to that resource.
  Each MCP request looks up the token locally and checks active state, expiry,
  issuer, audience, subject, configured client, verified account and scopes.
  Identity comes only from that validated UUID principal, copied into SDK context.
- JDBC persists clients, authorizations and consent in the existing MySQL database.
  Apply the additive `backend/sql/mcp_oauth_schema.sql` manually **before** enabling
  OAuth. It uses upstream SAS schemas with MySQL MEDIUMBLOB, InnoDB and a unique
  client ID. No production SQL was executed; no automatic production schema init
  was enabled. Existing historical SQL is unrelated and remains untouched.
- A database client-row lock serializes token issue/refresh/revocation/disconnect.
  This prevents parallel refresh reuse and a racing refresh restoring a disconnected
  grant; it intentionally serializes this single client's token operations.
- `/oauth2/revoke` removes the entire owning grant (access and refresh tokens).
  `GET /api/profile/connected-apps` and `DELETE /api/profile/connected-apps/chatgpt`
  use existing app JWT authentication and exclusively the authenticated account.
  Profile provides Disconnect; account deletion also removes OAuth grants/consent.
- MCP protocol sessions are additionally bound to both the subject and grant.
  Another user's valid token cannot reuse a session ID. Restart/reconnect is safe;
  session state remains in-process, as in Phase 1.

### Discovery and challenges

- `/.well-known/oauth-authorization-server`: SAS metadata with S256, real endpoint
  URLs, read scopes and supported client authentication/grants.
- `/.well-known/oauth-protected-resource` and
  `/.well-known/oauth-protected-resource/mcp`: fixed resource and issuer metadata.
- MCP responds **401** with `WWW-Authenticate: Bearer resource_metadata="...",
  scope="profile:read"`; insufficient scope responds **403**. Tool discovery has
  top-level `securitySchemes` and the compatibility `_meta` mirror. Only the MCP
  transport mapper is extended; application REST JSON is unchanged.
- RFC 9207 `authorization_response_iss_parameter_supported` is deliberately not
  advertised, since SAS 1.3 does not guarantee it on every error callback. Register
  the exact callback identifier supplied by the ChatGPT portal.
- No OIDC scopes or UserInfo are advertised. Workspace policies that require OIDC
  verified-email identification require a later explicitly approved OIDC extension.

### Configuration and enablement

Leave `MCP_ENABLED` and `MCP_OAUTH_ENABLED` unset/false until provisioning is complete.
To opt in, configure these environment variable **names**, never commit their values:

| Variable | Meaning |
| --- | --- |
| `MCP_ENABLED` | `true` enables the transport |
| `MCP_OAUTH_ENABLED` | `true` selects the authenticated boundary |
| `MCP_OAUTH_ISSUER` | Fixed public backend HTTPS origin, no trailing slash/path |
| `MCP_OAUTH_FRONTEND` | Exact frontend HTTPS origin |
| `MCP_OAUTH_CLIENT_ID` | Stable predefined client identifier configured in ChatGPT |
| `MCP_OAUTH_CLIENT_SECRET` | Strong random secret, at least 32 characters; stored BCrypt-hashed |
| `MCP_OAUTH_REDIRECT_URIS` | Comma-separated exact HTTPS callbacks supplied by ChatGPT |

Local development permits an HTTP loopback issuer/frontend only. Production profiles
require HTTPS. Configure `VITE_API_URL` to the same public backend origin plus `/api`.
Frontend and backend must be **same-site** (for example `wellfitness.in` and
`api.wellfitness.in`) or use a same-origin proxy that forwards the OAuth routes.
Cross-site third-party-cookie deployments are not supported by this session bridge.
OAuth session cookies are HttpOnly, SameSite=Lax, Secure for HTTPS, with a ten-minute
idle timeout; consent and bridge POSTs require CSRF. Bridge CORS permits only the
configured frontend origin. Trust forwarding headers only at a controlled proxy;
issuer/resource/callbacks are never inferred from them.

Database tokens and authorization blobs are sensitive: retain existing database
access controls, encrypted storage/backups and token-free request logging. Provision
secrets through the existing hosting environment. Expired authorization-row retention
and multi-instance session affinity need operational configuration before scale-out.

### Validation and remaining work

Phase 1's ten tests were rerun successfully before editing. Phase 2 tests use only
isolated H2 databases and synthetic accounts, including the actual SQL DDL under
H2's MySQL compatibility mode. No production data, SQL execution, publishing or
additional LLM calls are involved.

Validation on 2026-12-29:

- Full backend Gradle tests: **183 passed**, 29 suites, zero failures/errors/skips.
  Includes **26 MCP/OAuth checks**: initialization/discovery/execution, metadata,
  PKCE/resource/client validation, real existing-JWT session bridge, CSRF, verification,
  consent/denial and consent isolation, single-use codes, rotating/concurrent refresh,
  revocation, disconnect and account-deletion isolation, invalid issuer/audience/expiry,
  legacy-JWT rejection, REST preservation, scope reduction, and MCP-session isolation.
- Frontend ESLint and Vite production build passed; **47 Node tests passed**,
  including fixed OAuth login-resume routing and preserved guest/onboarding behavior.
- Consent HTML rendered in headless Chrome at 390px and 1440px in dark/light:
  no horizontal overflow, visible keyboard outlines, separate scope-free Cancel
  form. Screenshots saved in the OS temporary directory (`wellfitness-oauth-*.png`).
  This checks server-generated consent HTML, not a real ChatGPT account-link flow.
- `git diff --check` passed. Existing historical SQL edits were preserved.

Phase 2 changed files (paths relative to the repository):

- `backend/build.gradle`, `backend/sql/mcp_oauth_schema.sql`,
  `backend/src/main/resources/application.properties`.
- `backend/src/main/java/com/wellfitness/features/mcp/`: `McpConfiguration.java`,
  `McpSessionBindingFilter.java`, `OAuthConfiguration.java`, `OAuthSettings.java`,
  `OAuthGrantService.java`, `OAuthLinkController.java`, `OAuthMetadataController.java`,
  `ConnectedAppsController.java`.
- `backend/src/main/java/com/wellfitness/common/security/JwtAuthFilter.java`;
  `backend/src/main/java/com/wellfitness/features/profile/AccountDeletionService.java`.
- `backend/src/test/java/com/wellfitness/features/mcp/`: `OAuthIntegrationTest.java`,
  `OAuthSettingsTest.java`; `backend/src/test/java/com/wellfitness/features/profile/AccountDeletionIntegrationTest.java`.
- `frontend/src/App.jsx`, `frontend/src/common/guestIntent.js`,
  `frontend/src/common/guestIntent.test.js`,
  `frontend/src/features/auth/pages/ConnectChatGptPage.jsx`,
  `frontend/src/features/profile/components/ConnectedApps.jsx`,
  `frontend/src/features/profile/pages/ProfileScreen.jsx`, and this document.

After the final consent encoding and connection-status refinements, all **26**
targeted MCP/OAuth tests passed again; frontend lint/build and the diff check passed.

Before a public ChatGPT connection: provision MySQL tables, real HTTPS origins,
the exact portal callback/client credentials, verify deployed MySQL behavior and
complete a real ChatGPT linking test. Public privacy/policy review and publication
remain later work. No personal fitness tools are implemented in Phase 2.

Additional references:

- [SAS 1.3 requirements](https://docs.spring.io/spring-authorization-server/reference/1.3/getting-started.html)
- [SAS 1.3.7 compatibility baselines](https://github.com/spring-projects/spring-authorization-server/blob/1.3.7/gradle/libs.versions.toml)
- [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

## Phase 3 — authenticated read-only fitness tools

Registered only when the existing OAuth integration is enabled. The unauthenticated
local Phase 1 probe still has no fitness tools; default-disabled behavior is retained.
No dependencies, schema changes, paid APIs, AI quota calls, writes, or frontend changes
are introduced by Phase 3. Consent now describes the actual read-only connection.

| Tool | Required scope | Read model |
| --- | --- | --- |
| `get_fitness_profile` | `profile:read` | Goals, experience, height, training frequency and preferred units |
| `get_training_plan` | `workouts:read` | Active split's real day names, exercises and prescribed sets/reps |
| `get_workout_history` | `workouts:read` | Completed session headers; optional `session_id` pages completed sets |
| `get_exercise_performance` | `workouts:read` | Exercise's dated completed sets and separately paged compatible imports |
| `get_personal_records` | `workouts:read` | Existing merged all-time PR read model, including undated historical bests |
| `get_progressive_overload` | `workouts:read` | Existing deterministic suggestion for a hypothetical set; never logs it |
| `get_diet_history` | `nutrition:read` | Saved meals/macros, range totals and currently saved daily targets |
| `get_body_weight_history` | `weight:read` | Dated measurements and actual all-time starting/latest/target weight |
| `get_fitness_summary` | All four read scopes | Compact profile, dated completed-workout totals, nutrition and latest weight |

The connectivity probe remains available and continues to require `profile:read`
in OAuth mode. All ten descriptors declare read-only, non-destructive, idempotent,
closed-world behavior and publish matching OAuth security schemes.

### Security and data contracts

- HTTP ingress validates the existing opaque OAuth token. Each tool independently
  revalidates that token and its required scopes. The SDK request context carries
  the token only in memory; tools never trust `subject`, account IDs or scopes
  supplied by clients. Caller-provided identity arguments are rejected.
- The HTTP transport accepts any granted read scope, so nutrition/weight-only
  connections can initialize. Each tool enforces its own permissions. Missing
  scopes return `isError` and `_meta["mcp/www_authenticate"]` for reauthorization;
  expired/revoked tokens are rejected. Summary requires every scope before reading.
- All repository queries use the token-derived account UUID. Exercise access is
  restricted to the shared catalog or that account's custom exercises; session IDs
  cannot reveal another account's sets. No account entity, contact details, OTP,
  password, notes, meal remarks, raw plan JSON or token is returned.
- Raw entity graphs are never serialized. Workout/session projections prevent
  eager-loaded workout sets expanding a paginated response. Responses use compact
  allowlisted JSON with a brief text fallback and a **32 KiB** structured-data cap.
  Dates/UUIDs are normalized before the SDK's independent output-schema validation.
- Database read transactions have a **5-second timeout**. Existing PR merge and
  progression services remain the source of their calculations; their internal
  all-time reads are retained rather than recalculating bests from partial pages.
- All loads are explicitly **kg**. Preferred display units are returned separately;
  dumbbells are never doubled and a bar weight is never guessed. Compatible imports
  retain original names, genuine repeated observations, source and nullable dates.
  Barbell plate-only loads never become total-load progression baselines. PRs keep
  incompatible conventions separate. Imports never count as sessions, streaks or
  dated volume. Unknown values stay null; no food/macro/target estimation occurs.
- Meal totals sum saved known values over the whole requested range, independently
  of the current page. Missing-macro counts identify partial totals. Targets are
  current saved targets, not purported historical target snapshots.

### Input bounds and pagination

- History, diet, weight and summary accept `start_date` / `end_date` in strict
  `YYYY-MM-DD` form. Dates are inclusive, server-local, no earlier than 1900 and no
  later than today. Maximum span is **366 days**; default is the last **30 days**.
- Lists use `page=0` by default, `limit=10`, maximum limit **25**, page **0–399**.
  Envelopes return `items`, `page`, `limit`, `has_more`, `next_page` and
  `narrow_range_required`. At the page cap, narrow the range rather than requesting
  an invalid next page. Ordering includes stable ID/source-key tie-breakers.
- `get_exercise_performance` requires `exercise_id`. Live and imported pages are
  independent; `historical_page` defaults to 0 and uses the same limit.
  `include_undated=true` is the default; undated imports are explicitly separate
  from the date range. Set false to request dated data only.
- PRs default to all existing all-time bests and optional `exercise_id`.
  Optional dates filter **achievement dates**, not best performances during a
  period. `include_undated` controls null achievement dates.
- Training plans paginate schedule/exercise rows; profile and hypothetical
  progression are singleton reads. Progression requires `exercise_id`,
  `set_number` (1–100), `current_weight_kg` (0–1000, two decimals max), and
  `current_reps` (1–100). No usable prior baseline returns `suggestion: null`.
- Unknown properties, malformed UUIDs, invalid types and out-of-bound values are
  rejected. Errors are sanitized; database details and tokens are not exposed.

### Separate MCP limits

| Environment variable | Default | Scope |
| --- | --- | --- |
| `MCP_REQUESTS_PER_MINUTE` | 60 | Authenticated account, shared across its tokens |
| `MCP_GLOBAL_REQUESTS_PER_MINUTE` | 600 | All MCP requests, checked before token introspection |
| `MCP_CONCURRENT_TOOLS` | 8 | Concurrent MCP tool executions |

Budgets use fixed UTC-minute windows per backend process. Excess HTTP requests
return **429** with `Retry-After: 60`; saturated tool execution returns `mcp_busy`.
The existing **16 KiB** transport request-body limit remains. REST calls and AI quota
tracking do not consume these budgets. Limits are in-process, as are SDK sessions;
multiple replicas need operational affinity and coordinated budgets before scaling.

### Phase 3 files and verification

- Added under `backend/src/main/java/com/wellfitness/features/mcp/`:
  `McpInput.java`, `McpRequestLimits.java`, `McpFitnessReadService.java`, `McpFitnessTools.java`.
- Updated there: `McpConfiguration.java`, `OAuthLinkController.java`.
- Added bounded read methods to existing `WorkoutSessionRepository.java`,
  `WorkoutSetRepository.java`, `HistoricalExercisePerformanceRepository.java`,
  `MealEntryRepository.java`, and `BodyMeasurementRepository.java`.
- Updated `backend/src/main/resources/application.properties`,
  `backend/src/test/java/com/wellfitness/features/mcp/OAuthIntegrationTest.java`,
  and this document. Added `McpReadLimitsTest.java` alongside MCP tests.
- Validation uses synthetic accounts and isolated H2 only. Real HTTP tests cover
  discovery/execution, values, pagination, dates, undated repeats, compatible
  historical progression, missing data, account/consent/session isolation,
  per-tool scopes, token expiry/revocation, invalid arguments and request budgets.

Validation on 2026-12-29:

- Full `gradlew.bat test`: **192 tests passed**, 30 suites, zero failures/errors/skips.
- Final `gradlew.bat test --tests "com.wellfitness.features.mcp.*"`: **35 passed**,
  including every tool under each individual scope, real HTTP structured output,
  saved nutrition targets/weight goals, historical compatibility and the existing
  OAuth/REST regression checks. No production accounts or services were used.
- `git diff --check`: passed. MCP/OAuth remain disabled by default; historical SQL
  and other pre-existing uncommitted changes were preserved.
- Frontend lint/build were not rerun: Phase 3 changes only backend Java,
  configuration, tests and documentation.

Production enablement still requires the Phase 2 MySQL provisioning, real HTTPS
origins, portal callback/client credentials and real ChatGPT linking verification.
No production SQL, writes, commits, pushes, deployment or publication were performed.

## Private production setup preparation (2026-12-30)

- Live public assets identify the current Northflank backend at
  `https://http--wellfitness-backend--kcnmwq8vgsvy.code.run`; frontend canonical
  origin is `https://www.wellfitness.in`. Existing `api.wellfitness.in` responds
  through Railway: do not overwrite it. New private target is
  **`https://mcp.wellfitness.in/mcp`**, with a manually configured same-site alias
  on the existing Northflank service. No IPv4 DNS record resolved for `mcp` during
  this check; verify ownership and availability in the DNS dashboard first.
- Added `VITE_MCP_OAUTH_ORIGIN` handling in `ConnectChatGptPage.jsx`, with strict
  origin validation in `frontend/src/services/oauthOrigin.js` and three Node tests.
  This lets linking use the new same-site host while preserving the existing
  REST `VITE_API_URL`. With no new setting, the earlier API-origin fallback remains.
- Existing `backend/sql/mcp_oauth_schema.sql` is the additive manual provisioning
  script. Added `backend/sql/mcp_oauth_verify.sql` for read-only schema/index checks;
  it never selects tokens, grants, secrets or fitness records.
- Added a credentialed linking-CORS regression test: configured frontend allowed,
  other origins forbidden. Token, CSRF, scope, isolation and revocation controls
  remain intact. Both runtime flags still default false.
- [Private runbook](mcp-publication/PRIVATE_TESTING.md) contains exact Northflank
  runtime/Vercel build variables, TLS/DNS steps, exact callback setup, nine-tool
  verification, sample prompts and rollback. Publication/reviewer setup is deferred.

Validation: **40 targeted backend tests passed** (37 MCP + 3 account-deletion),
**50 Node tests passed**, frontend lint and production build passed;
the final three origin tests also passed after the target-host test adjustment.
`git diff --check` passed. The public www homepage returned 200; an anonymous
existing backend API call remained protected (403). Authenticated live website
flows and ChatGPT linking are not verified: no production settings/SQL/deployment
were changed. Existing api-domain MCP discovery returned 404, not an active MCP.
No secrets were added; historical SQL and all existing work were preserved.

## Phase 4 — publication preparation (2026-12-30)

Prepared [publication package and release gates](mcp-publication/README.md),
[production/OAuth/MySQL runbook](mcp-publication/PRODUCTION.md),
[nine realistic review queries](mcp-publication/review-cases.json),
[synthetic reviewer SQL](mcp-publication/reviewer-fixtures.sql), and privacy, terms
and support drafts under `mcp-publication/legal/`. The generated
`mcp-publication/wellfitness-draft.zip` contains only manifests and the existing
WellFitness brand mark, enlarged to a compliant 64px square SVG. It excludes SQL,
credentials, configuration and unpublished legal drafts. Rebuild with
`python mcp-publication/build_package.py`; check with `python mcp-publication/test_package.py`.

Current supported compatibility format: `.codex-plugin/plugin.json` plus `.mcp.json`.
The public server URL and provided-client OAuth endpoints/mode are included;
client secret must be supplied privately in the dashboard. Publisher/client fields
are explicitly pending and `api.wellfitness.in` is a proposed, unverified origin.
This is a **draft, not an upload-ready release**. The portable MCP schema's rejection
of server extension fields conflicts with OpenAI's documented OAuth examples;
using the supported compatibility package avoids that mismatch.

Consent now explicitly explains selected data transfer to OpenAI, non-clinical
purpose, sensitivity, and that disconnect does not delete previously shared copies.
No scopes, APIs, tool writes, quotas or authentication behavior changed.

### Official requirements checked

- [Submission](https://developers.openai.com/plugins/deploy/submission): verified
  publisher/domain, public HTTPS endpoint, matching OAuth settings, published legal
  and support URLs, private synthetic reviewer credentials, review cases and portal
  scans. Approval and publication are separate manual actions.
- [Guidelines](https://developers.openai.com/plugins/plugin-guidelines): PHI is
  prohibited. Other legally sensitive data requires necessity, adequate consent and
  prominent disclosure. Fitness data is not automatically exempt: owner privacy
  review, approved retention/deletion schedules and operating support are blockers.
- [Authentication](https://developers.openai.com/plugins/build/auth): predefined
  clients remain supported. Use the actual portal callback; this implementation
  does not claim RFC 9207 issuer identification or OIDC/Enterprise-domain support.
- [Connection](https://developers.openai.com/plugins/deploy/connect-chatgpt) and
  [current help](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt):
  Plugins → Add custom MCP server; Developer Mode is no longer a prerequisite.
- [Security/privacy](https://developers.openai.com/plugins/guides/security-privacy):
  minimal outputs and scoped authorization; production logging, retention and
  deletion controls must be checked. No full conversation inputs or chat archive.

### Verification and limits

Automated integration tests exercise discovery, initialization, consent, refresh,
revocation, individual scopes, cross-account/session isolation, malformed inputs,
expiry and all nine structured read responses. The new reviewer test executes the
prepared fixture SQL **only in isolated H2**, verifies two normal password logins,
replays the nine review-case arguments, checks known totals/undated records and
rejects access to the other account's private exercise. Synthetic fixture dates
are generated relative to the test/provisioning day; real imported dates remain null.
The provisioning file retains final **ROLLBACK**; private BCrypt hashes are required.
No reviewer account has been provisioned in production.

Actual ChatGPT tool selection, desktop/mobile behavior, live HTTPS callbacks and
production MySQL remain **unverified**. Run the documented cases after manual
configuration, approval and deployment; record sanitized results and a walkthrough.
No browser session or production account was used for this phase. Frontend is
unchanged, so frontend lint/build were not rerun.

Validation on 2026-12-30:

- Targeted `gradlew.bat test --tests "com.wellfitness.features.mcp.*"`: **36 passed**.
- Full `gradlew.bat test`: **193 passed**, 30 suites; zero failures/errors/skips.
- `python mcp-publication/test_package.py`: **6 passed**; ZIP allowlist, nine review
  cases, OAuth-only configuration, secret/header rejection and dry-run fixture guard.
- `git diff --check` and new-publication-file whitespace check: **passed**.
- Existing Gradle deprecation/JVM class-sharing warnings remain; builds succeeded.
- Historical SQL diffs retain their prior sizes (1/1 and 6/5 lines respectively).
  Existing uncommitted application changes were preserved. No commit, push, deploy,
  production SQL execution, live reviewer provisioning or submission performed.

### Consent callback CSP correction (2026-12-30)

- Chromium applies `form-action` to redirects after consent. A self-only policy
  blocked the registered ChatGPT callback after the server issued a code; retrying
  consumed consent state could then produce HTTP 400.
- Both consent page policies now allow `'self'` and only callback origins derived
  from configured redirect URIs. Exact OAuth callback validation, CSRF, PKCE,
  nonce-protected scripts and submit-once protection remain enforced.
- Regression coverage checks every returned CSP header, configured callback
  origins and the real HTTP consent response. Local headless Chromium reproduced
  the original block and reached a synthetic cross-origin callback for Allow and
  Cancel with the corrected policy and rendered consent HTML.
- Validation: 41 targeted MCP tests passed; local Chromium checks and
  `git diff --check` passed.
- Deploy the backend fix and start a fresh connection from ChatGPT. Previously
  issued codes/consent tabs cannot be reused. No environment or SQL changes needed.
