# Wellfitness

Wellfitness is a mobile-first fitness tracker for planning workouts, logging meals, and following progress over time. The React app talks to a Spring Boot API backed by MySQL. Email/password and Google sign-in use JWT authentication.

## AI features

| Feature | What it does | Where to find it |
| --- | --- | --- |
| **Personal AI Coach** | Answers questions using the user's fitness goal, current body metrics, recent meals, and completed workouts. It can request older diet, workout, exercise-set, and body-measurement records through bounded, read-only database tools. | **AI Coach** tab; [`features/ai`](backend/src/main/java/com/wellfitness/features/ai/) |
| **AI meal ideas** | Suggests meals using the selected day's diary, nutrition targets, fitness goal, and preferences entered for that request. Suggestions are not automatically saved as food logs. | **Diet** tab; [`features/diet`](backend/src/main/java/com/wellfitness/features/diet/) |
| **AI nutrition estimates** | Estimates calories and macros from a food name, serving, and optional ingredient notes. Users can edit the estimate before explicitly saving a meal. | **Diet -> Log food** |

The AI features use an Azure OpenAI deployment in Azure AI Foundry through the Responses API. The coach combines a small profile and recent-activity summary with on-demand database tools instead of sending months of raw logs in every prompt. Tool queries are scoped to the authenticated user and limited by date range and result size. AI requests use `store: false`; the coach's conversation remains in the current browser page session. Estimates and suggestions are approximate. If Azure is unavailable, manual meal logging still works.

**Azure setup:** copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and set `AZURE_OPENAI_ENDPOINT` to your Azure OpenAI **resource** URL, `AZURE_OPENAI_DEPLOYMENT` to the deployment name, and `AZURE_OPENAI_API_KEY` to its key. Start the backend from `backend/` or the repository root so it can load this file. Restart after changing it. Keep keys out of Git and the frontend. See [`backend/DIET_AI_SETUP.md`](backend/DIET_AI_SETUP.md) for endpoint details and the AI API contracts.

## Other features

- Workout sessions with exercises, sets, reps, weights, history, and progress views.
- Workout splits and an exercise library.
- Daily diet diary with calorie and macro totals and editable nutrition targets.
- Onboarding and profile settings for goals, weight, and height. New or updated measurements are dated so the coach can discuss trends; older measurements cannot be reconstructed.
- Responsive desktop navigation and mobile bottom navigation.

## Project layout

```text
frontend/     React 19, Vite, React Router, Tailwind CSS 4
  src/App.jsx                 Routes and app layout
  src/features/               Screens grouped by feature
  src/services/apiClient.js   API calls through the shared Axios client
backend/      Java 17, Spring Boot 3, Gradle
  src/main/java/com/wellfitness/features/  Controllers, services, repositories, entities
  src/main/java/com/wellfitness/common/    Shared responses and security
  sql/                        Production schema migrations
.github/workflows/deploy.yml  Build and validation workflow
```

The frontend sends a JWT to `/api` endpoints. Check the controller response shape before changing an API call.

## Run locally on Windows

Install Java 17, Node.js, and MySQL. Use a local MySQL database on port 3306 and provide the backend's ignored `src/main/resources/application-dev.properties` with your local database and authentication settings. The default Spring profile is `dev`; local Hibernate schema updates are enabled through that profile. The [frontend setup guide](frontend/README.md) has more detail.

In one PowerShell terminal:

```powershell
cd backend
.\gradlew.bat bootRun
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The local frontend defaults to `http://localhost:8080/api`; set `VITE_API_URL` if your API is elsewhere. To run the three services with Docker instead, see [`docker-compose.yml`](docker-compose.yml) and the [frontend setup guide](frontend/README.md). Docker Compose receives Azure variables from its launching environment or a root `.env`; `backend/.env` is for the local Spring Boot run.

## Intelligent onboarding and personalized planning

`/onboarding` has seven steps: personal information, goals, training preferences,
schedule/equipment, lifestyle preferences, planning method, and editable plan review.
The method screen always shows AI-powered Plan, Smart Plan (recommended), and Manual
Setup. Backend `/api/features` controls AI availability; disabled AI remains visible
as unavailable, and Manual Setup is always accessible. Smart Plan uses the existing
deterministic engine. AI-powered Plan uses the same validated recommendations plus
personalized guidance from the existing Coach integration (`AI_ENHANCED` in the API).
AI never supplies primary calculations, exercise IDs or approved numbers.

Onboarding uses a shared keyboard-accessible dropdown with app-styled options.
Training customization is in Schedule and Equipment; the compact review shows
assessment, goal and nutrition. Eligible Smart/AI plans populate nutrition from
the deterministic preview without an AI dependency. Explicit nutrition edits
survive recalculation; replacing them with calculated targets is a separate action.
Skipped equation/safety inputs and estimates outside supported ranges show a
recovery message rather than made-up targets. Manual Setup keeps suggestions optional.

AI guidance must complete successfully before AI-powered review opens. A disabled
feature, failed request, empty response, quota failure, or 60-second client timeout
offers explicit Smart/Manual recovery while retaining onboarding answers. There is
no silent mode change. The enhancement API retains its existing `enhanced: false`
fallback contract; onboarding treats that result as unavailable AI and asks the user
to choose a method or retry. Manual Setup opens editable; optional calculated
suggestions use the existing preview endpoint and are applied only on request.
Suggestions never change the selected mode or overwrite targets marked to keep.

The planning package separates fitness assessment, nutrition, training, validation
and transactional activation. Existing profile fields, split persistence,
measurements, nutrition targets and streak initialization are reused. The old
`/api/onboarding/complete` API remains available with its existing contract.

| Authenticated API | Behavior |
| --- | --- |
| `POST /api/planning/preview` | Validate preferences and return recommendations without saving |
| `POST /api/planning/recalculate` | Same read-only calculation for changed measurements/preferences |
| `POST /api/planning/activate` | Apply the explicitly approved plan in one transaction |
| `GET /api/planning/current` | Current account's saved preferences, approved snapshot, live targets and active split |
| `POST /api/planning/enhance` | Optional AI explanation; deterministic explanation if unavailable |

Preview input includes `age`, `heightCm`, `weightKg`, optional `metabolicSex`
(`MALE`, `FEMALE`, `UNSPECIFIED`), existing goal/experience values, optional target
weight/timeframe, training weekdays, session minutes, equipment, activity level,
optional food/physical preferences, safety screening and mode. Activation adds a
client-generated UUID `activationId`, `approved: true`, reviewed seven-day
`schedule`, optional `nutrition`, and explicit `keepCurrentTargets` /
`keepCurrentTraining` choices. Exercise IDs, ownership, equipment, experience,
duplicate weekdays/exercises, macros and calorie consistency are revalidated.

Activation locks the user row, fingerprints the approved request and stores an
activation record. Repeating the same ID/payload returns the current result;
reusing an ID with a different payload or user is rejected. Concurrent duplicate
requests create one plan. All writes participate in the same transaction. Old
splits are deactivated rather than deleted; workouts and meal records remain
unchanged. Existing nutrition targets are kept by default in the review UI.
Profile goal/measurement edits offer recalculation or keeping current targets;
recalculation does not save anything until approval.

Before production deployment, apply the additive migration
[`2026_12_09_personalized_plans.sql`](backend/sql/2026_12_09_personalized_plans.sql).
It creates one new table for user-scoped preferences and activation snapshots.
It does not change the existing user, workout, measurement or nutrition tables.
Local `ddl-auto=update` also creates the new table. Preference snapshots can contain
sensitive optional answers; skip those fields if you do not want to store them.

### Calculation rules and boundaries

Rules are versioned (`smart-plan-1.0`) and configurable under `app.planning.*`
through `PlanningRules`. For eligible adults, resting energy uses the
[Mifflin–St Jeor equation](https://pubmed.ncbi.nlm.nih.gov/2305711/):
`10 × kg + 6.25 × cm − 5 × age + 5` (male equation), or `−161` (female equation).
Skipping this optional equation input leaves energy targets unset, with manual
targets available. BMI is a screening value; the user's goal is retained.

Activity multipliers (1.2 / 1.375 / 1.55 / 1.725), a 15% loss adjustment, an 8%
gain adjustment, protein at up to 1.6g/kg (capped at 30% of calories), and 30% fat
are configurable product heuristics rather than individualized medical advice.
Carbohydrate fills the remaining energy. Rounding keeps calories consistent with
`4 × protein + 4 × carbohydrate + 9 × fat`; activation tolerance defaults to 10 kcal.
Automatic targets outside 1600–5000 kcal are withheld, not clamped into a
fabricated recommendation. This planner rejects manual targets below 1000 kcal.

Generic recommendations are withheld for minors, ages above the configured
supported range, skipped/relevant safety screening, reported physical limitations,
or measurements outside the planner's supported BMI range. Adult BMI screening
is not applied to minors. Pregnancy/breastfeeding and specialized-care cases need
individualized assessment; see the [NIDDK planner's intended population](https://www.niddk.nih.gov/bwp).
Manual tracking and reviewed manual plans remain available.

Weight-change timelines are conservative planning ranges, not predictions: loss
uses at most 0.75kg/week and 0.5% of current weight/week; gain uses a 0.1–0.25kg/week
heuristic. A faster requested deadline produces a warning without increasing the
calorie deficit. These are deliberately approximate; [CDC guidance](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
also emphasizes gradual weight change. Muscle/strength outcomes are not converted
into promised scale-weight timelines.

Training starts from existing templates, maps sessions to selected weekdays,
filters incompatible equipment/experience, substitutes compatible catalog
movements and limits exercise count for the selected session duration. Missing
movements produce review notes instead of invented exercises. Bodyweight entries
that need a bar, dip station or ab wheel require that equipment explicitly.
Physical limitations trigger reviewed/manual planning instead of automated injury
interpretation. The strength catalog does not provide cardio prescriptions;
mixed sessions reserve time for user-chosen movement.

### Optional AI availability

AI planning is enabled when provider configuration is usable. The existing global
and plan flags default to `true`; the other AI tools remain opt-in. Configure the
backend environment or copy `backend/.env.example` to the ignored `backend/.env`:

```env
AZURE_OPENAI_ENDPOINT=https://YOUR-RESOURCE.openai.azure.com
AZURE_OPENAI_DEPLOYMENT=YOUR-DEPLOYMENT
AZURE_OPENAI_API_KEY=YOUR-API-KEY
AI_ENABLED=true
AI_COACH_ENABLED=false
AI_NUTRITION_ESTIMATION_ENABLED=false
AI_MEAL_SUGGESTIONS_ENABLED=false
AI_PLAN_ENHANCEMENT_ENABLED=true
```

`AZURE_OPENAI_DEPLOYMENT_NAME` is supported if `AZURE_OPENAI_DEPLOYMENT` is not set.
The endpoint must be HTTPS, and the deployment/key must be nonempty values rather
than the example placeholders. Configuration readiness is checked locally; provider
network/key validity is confirmed by the request and existing error recovery.
Restart the backend after changing settings, then reload the frontend. Check the
public `GET /api/features`: `planEnhancement: true` enables the onboarding AI option.
To disable planning only, set `AI_PLAN_ENHANCEMENT_ENABLED=false`; to disable all AI,
set `AI_ENABLED=false`. No frontend change is needed. Set `AI_COACH_ENABLED=true`
separately for the Coach tab; nutrition estimation and meal suggestions have their
own switches shown above. Docker Compose reads these settings from the launching
environment/root `.env`; local Spring Boot reads `backend/.env`. Credentials never
belong in a `VITE_` variable. Production no longer requires AI credentials when AI
is disabled.

Onboarding stores metric measurements internally and accepts Metric or US inputs.
Unit switching only changes display, avoiding repeated conversion drift. API writes
round weight to two decimals and height to the existing whole-centimeter contract.
Approval saves the preference using existing profile `unitsWeight`/`unitsHeight`
fields; Profile, workout entry/history, Home and Progress use it. Training location
is an additive planning preference stored in the existing JSON snapshot; equipment
is filtered in the UI and checked by the backend. No new database migration is needed
for units or location. Older planning requests retain existing profile units.

`GET /api/features` is public and exposes only availability booleans. Disabled AI
features are also blocked on the backend before provider/quota access. When AI is
globally disabled, Progress replaces the fourth navigation tab. Temporary outages
retain the AI destination and display an unavailable state. Manual meal entry,
Smart/Manual planning, workouts and progress do not require Azure credentials.
Optional plan explanations fall back on rules when AI fails or quota is exhausted.
Docker Compose passes all five flags through to the backend.

Planning verification: run `cd backend` and `./gradlew test` (Windows:
`.\gradlew.bat test`); frontend helpers are covered by
`node --test src/features/onboarding/planningForm.test.js`. With Vite running,
`python scripts/verify_planning.py --base http://127.0.0.1:5173` checks the UI with
isolated API fixtures. Backend integration tests use H2; browser screenshots are
labeled fixtures. Live MySQL deployment and Azure explanations need a staging
verification pass. Formula applicability, medical screening, catalog coverage
and estimated session lengths remain practical limits of this general planner.

## Daily AI usage limits

AI Coach, nutrition estimation, and meal suggestions share **10 actions and 25,000
input + output tokens per authenticated user per day** by default. A coach question
is one action, but every model/tool round contributes token usage. Reasoning
tokens are included in the provider's output count, so they are not added twice.
Manual meal logging and other non-AI features remain available after exhaustion.

The reset is midnight **UTC**, the same instant worldwide. Limit errors include an
ISO `resetAt`; the frontend displays it in the viewer's local timezone, including
US daylight-saving changes. This is a shared reset, not midnight for each user.
No scheduled reset job is needed: new actions use a new date-keyed counter.

Coach, meal ideas and the nutrition-estimate dialog display remaining calls
and a live `HH:MM:SS` reset countdown in a compact text row next to the AI action:
above the Coach input and below each nutrition AI button. Token accounting stays
on the backend; token balances are not shown in this minimal display. The authenticated
`GET /api/ai/usage` endpoint returns only the current account's allowance and
disables HTTP caching. Reading usage does not create a counter or consume calls.
In-flight reservations and unknown usage are included in the token balance.
The UI refreshes after AI requests, on page focus, every 30 seconds while visible,
and at reset. Countdown calculations use the backend's `serverNow` so a different
device clock does not make the reset occur early. Failed usage reads show an
unavailable state with Retry instead of a fabricated allowance. The existing
daily-usage table is reused; this display requires no additional SQL migration.

To verify the display using isolated browser fixtures with Vite running:
`cd frontend` then `python scripts/verify_ai_usage.py` (Python Playwright and
Chromium required). The fixture test covers successful/failed AI calls, shared
counts, refresh, second-by-second countdown, reset rollover and narrow layouts.

Configure these in backend environment variables (or equivalent Spring properties):

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_DAILY_ACTIONS` | `10` | Shared actions per user/day |
| `AI_DAILY_TOKENS` | `25000` | Shared input + output token allowance |
| `AI_QUOTA_TIMEZONE` | `UTC` | Server-controlled reset timezone; accepts IANA zones |
| `AI_COACH_OUTPUT_TOKENS` | `2400` | Maximum generated tokens per coach model call |
| `AI_DIET_OUTPUT_TOKENS` | `1800` | Maximum generated tokens per diet model call |
| `AI_ACTION_TOKENS` | `16000` | Input + output allowance across one action's model calls |
| `AI_MAX_REQUEST_BYTES` | `24000` | Maximum serialized model request size |
| `AI_INPUT_OVERHEAD_TOKENS` | `1024` | Extra input reservation for model framing |

`AiQuotaService` reserves serialized UTF-8 request bytes plus framing overhead as
a conservative input estimate, along with output allowance. This is not an exact
model tokenizer. The output cap is reduced when necessary to fit the available
allowance. `AiQuotaLedger` uses short independent transactions and a database user
row lock to serialize reservations, including initial counter creation, across
backend instances. No database lock is held during the AI network request.

Every returned provider usage object replaces its reservation with actual input
and output counts, including incomplete responses. Unknown usage (timeouts,
missing usage, provider errors) retains the full reservation as estimated usage;
the action also remains counted. No automatic AI retries are added. A process
crash leaves its reservation held for that counter's day. Existing actions spanning
midnight stay attributed to their starting day.

Daily exhaustion returns HTTP `429` / `AI_DAILY_LIMIT`, reset metadata and
`Retry-After`. Oversized context or per-action exhaustion returns `422` /
`AI_QUESTION_LIMIT`. A provider output cap returns `422` / `AI_OUTPUT_LIMIT` after
recording usage; incomplete structured nutrition is never saved as valid data.
Quota-storage failure prevents the model request. Available allowance includes
in-flight reservations, so a request can be rejected before actual usage reaches
the daily total. Unexpected actual usage above an estimate is still recorded and
blocks later calls; this is not an absolute monetary spending cap. Validate the
reservation settings against your deployed model's usage before production use.

With local `ddl-auto=update`, Hibernate creates `ai_daily_usage` on startup. For
production schema management, apply
[`2026_12_08_ai_daily_usage.sql`](backend/sql/2026_12_08_ai_daily_usage.sql) before
deploying the backend. Existing user, workout and meal data is unchanged. Quota
tests use isolated H2 databases and mocked AI responses, not live accounts or AI.

## Checks and deployment

```powershell
cd frontend
npm run build
npm run lint
```

```powershell
cd backend
.\gradlew.bat test
```

The [GitHub Actions workflow](.github/workflows/deploy.yml) validates both apps and builds the backend image on pushes to `main` or `dev`. The frontend is connected to Vercel for production deployments from `main`. The repository workflow does **not** publish or deploy the backend image; backend hosting needs a separate deployment process.

For production MySQL, apply the relevant scripts in [`backend/sql`](backend/sql/) before deploying schema-dependent features. In particular, diet logging and dated body measurements have migrations described in [`backend/DIET_AI_SETUP.md`](backend/DIET_AI_SETUP.md).

## Optional account deletion

Profile → Account → Delete account removes only the signed-in account and its plans,
workouts/sets, personal records, custom exercises, meals, nutrition targets,
measurements, streaks and AI usage. Shared exercises/templates and other accounts
are preserved. The user must type `DELETE`; deletion is transactional and signs
them out after success. Register again to start onboarding from scratch.

Disabled by default in common configuration. The ignored local
`application-dev.properties` enables it with
`app.profile.deletion-enabled=${ACCOUNT_DELETION_ENABLED:true}` for testing. On Render, set
`ACCOUNT_DELETION_ENABLED=true` and redeploy/restart the backend. Set it to `false`
to hide the action and reject deletion requests. Keep the common placeholder in
`application.properties`; commenting out a local override restores the common
default (or the environment value, if set). No frontend flag is needed. Refresh
the app after changing configuration. Existing backups and external identity
provider accounts are not deleted.
