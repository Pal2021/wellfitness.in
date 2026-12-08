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
