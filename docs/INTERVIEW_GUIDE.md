# WellFitness: Interview Guide

Reviewed **1 January 2027**, against `44f03a6` and the working tree. This describes inspected code, not proof of deployment or public-directory approval. Examples are illustrative. Application code was not changed.

## 1. Explain the project simply

WellFitness helps users plan training, log workouts and food, and understand progress. Its strongest engineering stories are deterministic fitness rules, compatible historical data, bounded AI retrieval, and OAuth-protected ChatGPT writes.

**Technical shape:** React SPA -> Spring Boot modular monolith -> MySQL. The in-app coach calls Azure OpenAI; MCP exposes the same services to ChatGPT without additional backend LLM calls.

| Layer | Actual stack |
| --- | --- |
| Frontend | React 19/JSX, Router 7, Vite 8, Tailwind 4, Axios, Lucide; hooks/context and custom SVG/CSS charts |
| Backend | Java 17, Boot 3.3.5, MVC, JPA/Hibernate, Bean Validation; Security 6.3.10 and Framework 6.1.21 pinned |
| Identity | BCrypt, JJWT 0.12.6, Google ID-token verification; Authorization Server 1.3.7 |
| Integration | MCP Java SDK 2.2.1/Streamable HTTP, Azure Responses API, Open Food Facts, optional USDA, ZXing |
| Deployment | Vercel frontend; Northflank backend/MySQL; Gradle and multi-stage Docker backend build |

[Frontend dependencies](../frontend/package.json#L12) / [Backend dependencies](../backend/build.gradle#L3) declare versions; frontend ranges can resolve newer patches. WebFlux is included, while inspected handlers/provider calls primarily use blocking MVC/RestClient.

```mermaid
flowchart LR
    UI[React / Vercel] -->|App JWT / REST| API[Spring Boot / Northflank]
    GPT[ChatGPT] -->|OAuth / MCP| API
    API --> Services[Feature services and rules]
    Services --> DB[(MySQL)]
    Services -->|In-app AI| Azure[Azure OpenAI]
    API --> Food[Food databases]
```

[App routes](../frontend/src/App.jsx#L125) owns dashboard, workout/log/history, exercises, splits, diet/add, progress, weight, coach, profile and onboarding/auth routes. Guest previews are UI behavior; backend authorization protects private records. [AuthContext](../frontend/src/common/context/AuthContext.jsx#L101) restores identity through the profile API; Axios attaches tokens. Theme context, semantic CSS variables and shared primitives provide dark/light UI; route lazy loading is selective.

Backend packages follow features: `auth`, `planning`, `workout`, `pr`, `diet`, `profile`, `split`, `streak`, `ai`, `mcp`. Controllers handle transport, services enforce rules, repositories persist, and DTOs/`ApiResponse` shape REST results. MCP returns structured data.

## 2. Database design

```mermaid
erDiagram
    USERS ||--o{ USER_SPLITS : owns
    USER_SPLITS ||--o{ SPLIT_DAYS : contains
    SPLIT_DAYS ||--o{ SPLIT_DAY_EXERCISES : prescribes
    EXERCISES ||--o{ SPLIT_DAY_EXERCISES : references
    USERS ||--o{ WORKOUT_SESSIONS : starts
    WORKOUT_SESSIONS ||--o{ WORKOUT_SETS : contains
    EXERCISES ||--o{ WORKOUT_SETS : identifies
    USERS ||--o{ MEAL_ENTRIES : logs
    USERS ||--o{ BODY_MEASUREMENTS : records
    USERS ||--o{ HISTORICAL_EXERCISE_PERFORMANCES : imports
```

These are logical relationships: several models use scalar UUIDs rather than physical foreign keys/JPA associations.

| Records | Important invariant/trade-off |
| --- | --- |
| Sessions, sets, PRs | Status controls analytics; volume derives from completed sets. Stored PR unique key: user/exercise. |
| Historical performances | Unique user/source key; nullable exercise/date; original label and load convention retained. |
| Meals/nutrients | User/date index; decimal macros; `nutrients_json` holds amount/unit/source/reference. Targets/preferences are current settings. |
| Measurements | Unique user/date, metric storage; history and profile snapshot are distinct. |
| Personalized plans | Activation ID, request hash, rules version and preferences/approved JSON preserve decisions. |
| AI usage | Unique user/day; reserved tokens are separate from settled usage. |
| MCP/OAuth | JDBC `oauth2_*` tables; receipts unique per user/request key. `users.time_zone` stores an IANA preference. |

JSON snapshots preserve decisions with reduced relational query flexibility. Some relationships are eager. SQL migrations are manual; migration files do not prove production application.

## 3. Complex features: simple explanation, then internals

### A. Personalized plans and onboarding

**Simple:** calculate a starting plan, let the user review it, then activate approved choices.

[Plan preview](../backend/src/main/java/com/wellfitness/features/planning/PersonalizedPlanService.java#L44) validates/screen inputs and derives training/nutrition. [Plan activation](../backend/src/main/java/com/wellfitness/features/planning/PersonalizedPlanService.java#L86) locks the user, recomputes the preview, validates overrides and atomically saves profile, targets, split and approved snapshot. Activation ID + request hash makes identical retries safe; changed arguments cannot reuse the ID.

- [Fitness assessment](../backend/src/main/java/com/wellfitness/features/planning/FitnessAssessmentService.java#L10) screens BMI/context and uses Mifflin-St Jeor: `BMR = 10*kg + 6.25*cm - 5*age + sex coefficient`; activity multiplier gives TDEE.
- [Nutrition calculation](../backend/src/main/java/com/wellfitness/features/planning/NutritionRecommendationService.java#L12) applies goal adjustment, protein/fat allocation and remaining carbohydrate energy. Defaults include a 15% deficit/8% surplus; rules are configurable. [Plan validation](../backend/src/main/java/com/wellfitness/features/planning/PlanValidationService.java#L28) checks complete macros and `4P + 4C + 9F` consistency.
- [Training rules](../backend/src/main/java/com/wellfitness/features/planning/TrainingRecommendationService.java#L23) selects a template by frequency, then filters/substitutes exercises using equipment, experience, weekdays and session constraints.
- AI-enhanced mode adds an explanation through [Onboarding AI enhancement](../frontend/src/features/onboarding/pages/IntelligentOnboarding.jsx#L328). Core calculations remain deterministic. Manual mode withholds automatic nutrition targets; specialist/unsupported contexts retain manual tracking.

```mermaid
flowchart LR
    Input[Profile/preferences] --> Check[Screen and validate]
    Check --> Rules[Deterministic nutrition/training]
    Rules --> Review[Editable preview / optional AI explanation]
    Review --> Approval[Explicit approval + activation ID]
    Approval --> Tx[User lock / validation / transaction]
    Tx --> Saved[Targets, split, versioned snapshot]
```

**Limits:** estimates are not medical prescriptions. Missing equation inputs can leave calories unset. This strength catalog does not generate a complete cardio prescription; current target tables are not historical target versions.

### B. AI Coach and budget control

**Simple:** give the model saved facts and narrowly defined database questions.

[Coach generation loop](../backend/src/main/java/com/wellfitness/features/ai/CoachService.java#L100) obtains an overview from [Coach data tools](../backend/src/main/java/com/wellfitness/features/ai/CoachDataTools.java#L44), accepts up to eight short user/assistant history messages and calls Azure Responses. It bounds the loop to three model rounds and three tool calls per round, with no tool execution on the final round. Four allowlisted functions retrieve diet, workouts, body history and exercise history. Authentication supplies identity; unknown tools/invalid arguments are rejected. Saved names/notes are untrusted data.

[AI quota session](../backend/src/main/java/com/wellfitness/features/ai/quota/AiQuotaService.java#L86) reserves before provider calls and settles afterward. [Quota reservations](../backend/src/main/java/com/wellfitness/features/ai/quota/AiQuotaLedger.java#L34) uses short `REQUIRES_NEW` transactions and a pessimistic user-row lock, including concurrent first-counter creation. One user action can contain several model calls. Missing provider usage retains conservative charging. Verified configured exempt accounts still have usage tracked and per-request/action safeguards.

```mermaid
sequenceDiagram
    participant U as User
    participant C as Coach
    participant Q as Quota ledger
    participant A as Azure
    participant D as Scoped data tools
    U->>C: Question
    C->>Q: Reserve action/token budget
    C->>A: Bounded context / allowlisted tools
    A-->>C: Answer or function calls
    C->>Q: Settle usage
    opt More context within round budget
        C->>D: Query authenticated user's records
        D-->>C: Bounded data
        C->>A: Tool results after another reservation
    end
    C-->>U: Answer or explicit failure
```

**Limits:** blocking provider latency; conservative byte-based input estimate rather than a tokenizer; client-supplied conversation history rather than durable chat storage. Missing logs are unknown. Process death between reservation and settlement can leave outstanding reserved budget.

### C. Workouts, progression and historical PRs

**Simple:** persist sets, compare compatible prior performance, summarize completed sessions.

[Set logging](../backend/src/main/java/com/wellfitness/features/workout/WorkoutService.java#L93) locks the session, checks ownership/active status, rejects duplicate exercise/set numbers and saves weight/reps/RPE. It returns PR status, previous-set data and overload suggestion. Completed volume is `SUM(weight_kg * reps)`; corrections update affected volume/PRs.

[Progressive overload](../backend/src/main/java/com/wellfitness/features/workout/ProgressiveOverloadService.java#L28) selects the most recent completed matching set number. Meeting/exceeding both weight and reps proposes `+2.5 kg` for a positive load; otherwise retain the current weight. Missing numbered sets use [Historical baseline selection](../backend/src/main/java/com/wellfitness/features/workout/history/HistoricalPerformanceService.java#L32)'s best compatible baseline. A matching set can come from an older completed session, so do not always call it the immediately previous session.

[PR detection](../backend/src/main/java/com/wellfitness/features/pr/PRDetectionService.java#L35) uses Brzycki: `estimated1RM = weight / (1.0278 - 0.0278*reps)`, rounded with `BigDecimal`; invalid loads/denominators are excluded. [Merged PR response](../backend/src/main/java/com/wellfitness/features/pr/PersonalRecordQueryService.java#L20) merges dated PRs and historical bests by identity/convention. Undated imports never become fabricated sessions, streaks or dated volume. Per-hand dumbbells, machine stacks and bar-excluded barbells remain distinct.

[Forgotten-session completion](../backend/src/main/java/com/wellfitness/features/workout/WorkoutService.java#L212) runs every minute, locks expired active sessions, preserves sets and caps end time at start + three hours. [Elapsed-time clock](../frontend/src/features/workout/utils/sessionMetrics.js#L9) advances server-reported elapsed duration using wall time; resume events resynchronize with the backend.

**Limits:** fixed 2.5 kg progression is equipment-agnostic; estimated 1RM is not a measured maximum. Starting sessions checks for an active session without a unique-active-session database constraint; avoid claiming every race is eliminated.

### D. Nutrition, provenance and calendars

**Simple:** save the consumed serving once and scale known nutrition when quantity changes.

[Serving scaling](../frontend/src/features/diet/pages/AddFoodScreen.jsx#L61) scales saved per-serving/per-100g values without another AI request. [Shared diet service](../backend/src/main/java/com/wellfitness/features/diet/DietService.java#L44) owns shared REST/MCP rows; editing replaces an entry, so totals derive from current records instead of accumulating corrections. Barcode lookup uses available Open Food Facts values; optional server-side USDA search requires configuration. Manual entry remains available for unknown products/unavailable cameras. MCP verified-product writes perform server lookup and disallow caller overrides.

[Nutrient insights](../backend/src/main/java/com/wellfitness/features/diet/nutrients/NutrientInsightsService.java#L67) preserves amount/unit/source and distinguishes unknown from measured zero. Nutrient normalization converts supported mass units. Averages use days containing recorded data; coverage qualifies conclusions. References depend on adult/reference settings and specialist screening. Current references are not historical prescriptions; low recorded intake is not diagnosed deficiency, and sodium is a limit.

[Account-local calendar](../backend/src/main/java/com/wellfitness/common/time/UserDates.java#L39) derives MCP date validation/default ranges from account timezone, UTC if unset. Date-only meals remain unchanged; timestamp query boundaries translate to the existing storage convention. Decimal schemas omit `multipleOf: 0.1`; backend decimal-text/`BigDecimal` checks preserve precision/min/max validation.

**Limits:** timezone preference/backfill must actually be saved. Legacy streak/body-measurement code still uses server dates; this was not a whole-platform timezone rewrite. Food-database availability and missing values limit displayed composition.

### E. Authentication and MCP OAuth

**Simple:** browser login identifies the user; OAuth separately grants ChatGPT limited access.

[Application login](../backend/src/main/java/com/wellfitness/features/auth/AuthService.java#L84) checks BCrypt passwords and verified email; Google login verifies its ID token server-side. [JWT boundary filter](../backend/src/main/java/com/wellfitness/common/security/JwtAuthFilter.java#L30) validates app token signature/expiry, loads the UUID subject and skips MCP/OAuth routes. The browser stores app JWTs in localStorage; REST authentication is stateless.

[OAuth configuration](../backend/src/main/java/com/wellfitness/features/mcp/OAuthConfiguration.java#L47) uses JDBC-backed clients, authorizations and consent; exact HTTPS callbacks; authorization code + PKCE S256; two-minute codes, five-minute **opaque** access tokens and seven-day rotating refresh tokens. Login bridging reuses verified WellFitness identity with session/CSRF protection. [Token validation](../backend/src/main/java/com/wellfitness/features/mcp/OAuthGrantService.java#L38) validates active grants, issuer, audience/resource, expiry, subject, client and approved scopes. Disconnect removes owned grants/consent while coordinating with token operations.

```mermaid
sequenceDiagram
    participant G as ChatGPT
    participant O as OAuth server
    participant W as WellFitness login
    participant M as MCP
    G->>O: Authorize / state / PKCE / resource
    O->>W: Verified login and session bridge
    W-->>O: Account + CSRF-protected consent
    O-->>G: Code to registered callback
    G->>O: Code / verifier / client authentication
    O-->>G: Access token / rotating refresh token
    G->>M: Bearer token / tool call
    M->>O: Validate token and scopes
    M-->>G: Own-account result
```

**Limits:** app JWT logout clears browser storage; OAuth revocation is a separate mechanism. [OTP implementation](../backend/src/main/java/com/wellfitness/features/auth/EmailOtpService.java#L23) currently uses `Random`, stores OTP values directly and exposes no attempt counter there. Do not claim enterprise-grade OTP protection or a complete security audit.

### F. Read/write MCP and idempotency

[MCP HTTP boundary](../backend/src/main/java/com/wellfitness/features/mcp/McpConfiguration.java#L47) mounts `/mcp` in the existing backend, disabled by default or local-only before OAuth. The implemented set includes connectivity, ten data/context reads and seven writes: meal add/update, target update, exercise create/update and set log/update. There is no arbitrary SQL or generic profile/body-weight-write tool.

Read scopes: `profile:read`, `workouts:read`, `nutrition:read`, `weight:read`. Write scopes: `nutrition:write`, `workouts:write`. [Tool authorization/annotations](../backend/src/main/java/com/wellfitness/features/mcp/McpFitnessTools.java#L37) revalidates token identity/scopes per tool. Read-only/destructive/idempotent/open-world annotations describe behavior; server enforcement remains mandatory.

[Transactional MCP writes](../backend/src/main/java/com/wellfitness/features/mcp/McpFitnessWriteService.java#L45) processes each write intent:

1. Validate fields and required UUID `request_id`; lock the authenticated user.
2. Canonicalize nested maps and hash tool + arguments; find that user's receipt.
3. Same key/hash returns its stored response; changed arguments reusing the key fail.
4. Mutate through owned services and commit the receipt in the **same transaction**.

This prevents duplicate effects for a repeated request key across instances. A new key represents a new intent; similar meals are not globally deduplicated. Failed writes roll back mutation and receipt together.

[MCP request limits](../backend/src/main/java/com/wellfitness/features/mcp/McpRequestLimits.java#L16) provides separate in-memory account/global budgets and a concurrency semaphore. Reads bound dates/pagination; historical results retain nullable dates/conventions. MCP handlers do not call paid LLMs or consume the app's Azure quota.

**Limits:** rate limits/session bindings are process-local. Annotations are not permissions. Product provenance is not clinical verification.

### G. Supporting features

[Dated weight tracking](../backend/src/main/java/com/wellfitness/features/profile/BodyMeasurementService.java#L40) supports dated metric measurements, edits/deletes, preserved history and current profile synchronization. Display conversion does not replace canonical kg/cm; target weight comes from planning preferences. Dashboard/history/split screens aggregate existing services. Guest fixtures, theme primitives and loading/empty/error states support usability without duplicating fitness rules.

## 4. Deployment and real production challenges

[Backend container](../backend/Dockerfile#L2) builds an executable Java 17 jar in a multi-stage image; Vercel serves the Vite bundle. Root `docker-compose.yml` defines MySQL/backend/frontend for local container operation; its presence does not prove production uses Compose. [CI workflow](../.github/workflows/deploy.yml#L11) validates smoke/build paths and builds artifacts/images; hosting deployment configuration is separate.

| Observed issue | Engineering lesson |
| --- | --- |
| OAuth CORS/consent errors | Diagnose method/origin; align login bridge, CSRF and proxy HTTPS handling before widening policies. |
| CSP blocked a valid callback | Form-action can affect the consent redirect. Allow configured callback origins while retaining exact redirect validation. |
| Inspector lost callback state | An independent OAuth request needs its own callback, not ChatGPT's unrelated pending connection state. |
| Decimal schema rejection | Fractional `multipleOf` can disagree with valid decimals. Validate backend precision and inspect authenticated live `tools/list`. |
| Timer lag after phone lock | Suspension makes callback counts unreliable; use elapsed wall time plus server resynchronization. |
| India/UTC mismatch | Account day and server day differ; persist timezone and test midnight boundaries. |

Evidence: [MCP integration notes](../MCP_INTEGRATION.md). The timezone change needs its column **and account backfill**; automatic column creation alone does not set the preference. Apply migrations deliberately; rollback can retain additive columns while restoring the previous backend. Verify running revision and workflows separately from a successful Git push. No throughput/cost-saving/availability benchmark or public-directory approval is established here.

## 5. Top 30 project-specific interview questions

1. **What is the architecture?** React SPA and feature-organized Spring Boot monolith share MySQL; REST/MCP reuse services. **Follow-up:** Where should a cross-feature transaction live?
2. **Why a modular monolith?** Simple deployment and single-database transactions suit plan activation and write receipts. **Follow-up:** Which module boundaries are actually enforced?
3. **How is frontend state managed?** Hooks/context handle identity, theme and feature state; Axios attaches authentication. **Follow-up:** What happens on reload or a 401?
4. **Do guest previews secure records?** Backend authentication/ownership checks protect records; previews govern UI behavior. **Follow-up:** What if React guards are bypassed?
5. **How are calories calculated?** Mifflin-St Jeor BMR, activity multiplier, goal adjustment and configured bounds. **Follow-up:** Which missing/specialist inputs withhold an estimate?
6. **How are macros validated?** Planner targets must be complete and match `4P + 4C + 9F` within tolerance. **Follow-up:** Why do logging and planning bounds differ?
7. **How is training personalized?** Frequency selects a template; equipment/experience filters the catalog and selected weekdays. **Follow-up:** What if no compatible exercise exists?
8. **What does AI planning generate?** Core recommendations are deterministic; AI-enhanced mode adds explanation. **Follow-up:** How do Smart/Manual paths handle AI failure?
9. **How does activation survive retries?** User locking, activation ID and request hash protect repeated approval. **Follow-up:** What if the same ID carries changed preferences?
10. **How is the coach personalized?** Authenticated overview and allowlisted tools retrieve saved goals, meals, measurements and performance. **Follow-up:** How are missing logs represented?
11. **How is model behavior constrained?** Bound history, tool names/arguments, rounds, calls, request sizes and budgets. **Follow-up:** Why are prompt instructions insufficient?
12. **How are concurrent AI calls budgeted?** Reserve under a database user lock, then settle usage in separate transactions. **Follow-up:** What if the process dies between steps?
13. **What does unlimited access bypass?** Daily eligibility for verified configured accounts; tracking and action safeguards remain. **Follow-up:** How are multiple tool rounds charged?
14. **How does progressive overload work?** Match a completed numbered set; meeting weight/reps proposes +2.5 kg. **Follow-up:** When can that set precede the latest session?
15. **What if no previous set exists?** Use a compatible historical best, or return no suggestion. **Follow-up:** Why must this not become a fabricated previous session?
16. **How are PRs calculated?** Brzycki estimated 1RM with decimal arithmetic and guarded denominators; responses preserve source. **Follow-up:** How does this differ from a measured maximum?
17. **Why store weight conventions?** Per-hand, stack and bar-excluded loads are not directly comparable. **Follow-up:** Should an omitted bar weight be guessed?
18. **How are imports deduplicated?** Unique per-user source keys preserve repeatability and genuine repeated observations. **Follow-up:** How do undated records affect charts/streaks?
19. **How do workout writes stay consistent?** Session locks coordinate logging/corrections/completion; volume derives from completed sets. **Follow-up:** Which start-session race remains?
20. **How does the timer survive phone lock?** Advance server elapsed duration with wall time; resync on resume. **Follow-up:** What if the server already completed the session?
21. **How does app authentication work?** BCrypt plus email verification, server-verified Google ID tokens, then app JWTs. **Follow-up:** What are localStorage and OTP trade-offs?
22. **Why separate MCP OAuth from app JWT?** ChatGPT needs consent, scopes, short tokens and revocation. **Follow-up:** Why use opaque access tokens?
23. **What does PKCE protect?** Exchange requires the original verifier; S256, exact callbacks and state constrain the flow. **Follow-up:** What distinct roles do state, CSRF and audience serve?
24. **How is cross-account access prevented?** Resolve UUID only from validated tokens, enforce scopes and use owned queries/services. **Follow-up:** Why do annotations not replace these checks?
25. **How are duplicate meal writes prevented?** User lock plus request-key/payload hash and atomic receipt/mutation. **Follow-up:** What if a retry uses a new ID?
26. **How do revocation and refresh interact?** Tokens rotate; inactive grants fail introspection; disconnect coordinates owned grant/consent deletion. **Follow-up:** What contention can client-row locking introduce?
27. **How is nutrition tracked honestly?** Store amount/unit/source; distinguish estimates, looked-up products, unknown and zero. **Follow-up:** Why average only days with recorded nutrient data?
28. **What caused date/decimal bugs?** Host/account dates differed; fractional schema checks rejected valid decimals. **Follow-up:** Which live response and midnight fixtures demonstrate the fixes?
29. **What do tests establish?** Rule, persistence, MCP/OAuth, isolation, retry and boundary behavior in fixtures. **Follow-up:** Which browser/production guarantees need separate testing?
30. **What would you improve first?** Migration discipline, observed date/auth limitations and specific database invariants. **Follow-up:** How would you prioritize without speculative scaling claims?

## 6. Resume bullets and two-minute explanation

Use only work you can personally demonstrate; add numbers only after measurement.

- Built a React/Java fitness application combining workout/nutrition logging, personalized plans and historical performance over MySQL.
- Implemented deterministic recommendations with safety screening, explicit approval and retry-safe transactional activation.
- Integrated Azure tool calling with scoped fitness retrieval and database-backed token reservation/settlement.
- Developed read/write MCP integration with OAuth PKCE, granular consent, revocation and idempotency receipts.
- Implemented convention-aware historical progression/PRs, nutrient provenance and account-local date regression coverage.

### Two-minute explanation

> WellFitness is a full-stack fitness application for planning training, logging workouts and food, and reviewing progress. It uses React and a Spring Boot backend with MySQL, organized around features to keep development and deployment straightforward.
>
> One important feature is personalized planning. The backend screens inputs, calculates energy and macro estimates, and selects compatible training. Users review the result before activation. Activation is transactional and uses an identifier and request hash so retries do not recreate the plan. AI can explain it while calculations stay deterministic.
>
> During workouts, the system logs sets, suggests progressive overload and detects estimated personal records. Historical imports preserve unknown dates and weight conventions so incompatible loads are not mixed and sessions are not invented.
>
> The in-app coach retrieves actual fitness data through allowlisted functions. Database-backed reservations control AI usage across concurrent requests. A separate MCP integration lets ChatGPT read data and perform selected writes through OAuth consent. Validated tokens determine identity; transactional receipts prevent duplicate effects when the same intent is retried.
>
> Practical challenges included browser OAuth policies, decimal validation, phone suspension and timezone boundaries. I address these with targeted tests and explicit failure handling. I would demonstrate the flows and their limitations instead of claiming unmeasured scale, clinical accuracy or universal production coverage.

**Preparation drill:** trace one plan activation, set log, coach tool round and MCP meal retry to the database. Explain success, rejected input, transaction boundaries and corresponding tests.

## 7. Evidence and verification limits

Reviewed routing/state, dependencies, entities/repositories, core services, auth/OAuth/MCP, container/CI configuration and implementation notes. Test sources include `OAuthIntegrationTest`, `UserDatesTest`, `McpDateBoundaryTest`, `McpWriteInputTest`, `ProfileControllerTest`, diet/plan/quota tests and frontend utility tests. Existing notes record a 71-test MCP pass; this documentation task did **not** rerun application tests/builds, inspect production or establish coverage/performance percentages.
