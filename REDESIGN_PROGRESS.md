# WellFitness 2.0 redesign progress

**Latest (2027-01-01): Phase 13 nutrition intelligence is implemented and approved for promotion to main, with the limitations below.** The Phase 12 visual extension is on main at `8ace195`. Production migration and deployment remain unverified; no production SQL has been executed by this task. Historical phase entries retain their original status.

## Phase 13 — Advanced Nutrition Intelligence

| Subphase | Status / evidence |
| --- | --- |
| 13.1 Model | Ten allowlisted nutrients, canonical g/mg/mcg, decimal serving totals, nullable unknowns, confirmed zeros and per-nutrient provenance. Additive nullable meal JSON column and user reference-settings table; no backfill. Model/persistence tests passed. |
| 13.2 References / APIs | Explicit India/US reference selection, onboarding age/sex/safety prefill, adult age bands, RDA/AI/minimum/limit distinctions, separately sourced ULs, guarded manual overrides. Owner-scoped 1–31-day daily history/averages, coverage and contributors. Sodium remains a limit. |
| 13.3 Logging | Existing text AI estimates add optional nullable nutrients in the same metered request; barcode/product lookup, optional free USDA search, manual corrections, saved-food reuse and ingredient composition save the same nutrient map. Quantity drafts can be cleared/edited, scale without AI and retain precision/provenance. Recipe nutrients stay unknown if any ingredient lacks them. |
| 13.4 Dashboard | Existing `/diet` overview/diary preserved. Nutrient Insights categories, day/7/30 ranges, exact-value reveals, animated progress, coverage, estimates, source-aware fields and reference settings. Focus-trapped details show real intake, history bars/date selector/table, contributors, references and missing-data caveats. |
| 13.5 Coach / food ideas | Bounded actual nutrient context, recorded-day averages, end-day intake, current references and contributor retrieval. No deficiency diagnosis or automatic supplements. Optional saved-food portions respect recorded calorie budget, gaps and known limits; uncertain restrictions/allergens suppress suggestions. No extra LLM request or quota/exemption changes. |
| 13.6 MCP | Existing meal tools accept optional nutrients and enrich the same entry. Server-verified products extract available nutrients; model values cannot claim database verification. Existing diet-history tool offers `include_nutrients:true` for 1–31 days. Nutrition scopes, ownership, receipts and all existing tools preserved. Nested key order is canonical for retry hashes. |
| 13.7 Verification | See actual results below. Only synthetic browser fixtures/H2 test accounts were mutated. Production, live providers and physical cameras remain unverified. |

### Files and deployment

- Model/API/source logic: `backend/src/main/java/com/wellfitness/features/diet/nutrients/`; existing `diet/{DietService,AzureNutritionEstimateClient}.java`, `diet/entity/MealEntry.java`, `diet/dto/{MealEntryRequest,MealEntryResponse,NutritionValues}.java`.
- Integration: `ai/{CoachDataTools,CoachService}.java`, `mcp/{McpFitnessReadService,McpFitnessWriteService,McpWriteContracts,McpFitnessTools,McpProductNutrition}.java`; `profile/AccountDeletionService.java` includes the new settings in existing cleanup. Account deletion stays disabled by default; OAuth configuration, auth/token logic, quotas and SQL history imports are untouched.
- Frontend: `features/diet/components/{NutrientInsights,NutrientFields,RecipeComposer,DietDialogs}.jsx`, `pages/{DietScreen,AddFoodScreen}.jsx`, `styles/nutrients.css`, `utils/nutrients{,.test}.js`, `services/apiClient.js`. Existing nutrition preview and browser regression fixture were updated for the additive API; `scripts/verify_nutrients.py` supplies isolated Phase 13 fixtures.
- Tests: new nutrient model/reference/aggregation/recommendation/USDA tests, extended diet persistence/Azure/Coach tests and MCP product/OAuth integration tests. This document and `DESIGN_SYSTEM.md` describe the UI/data conventions.
- Apply `backend/sql/2026_12_31_nutrient_insights.sql` **once on staging first, then manually in production before backend deployment**. No SQL was executed against production. See `backend/sql/NUTRIENT_INSIGHTS.md` for sources, contracts, environment/deployment and non-destructive rollback instructions. Optional server-only `USDA_FDC_API_KEY`; do not expose it through Vite. No new dependency, paid provider or hosting service.

### Actual validation

- Full existing/new backend suite: **223 tests passed** on H2. Final targeted nutrient/Coach/REST+MCP regression after compacting Coach context: **10 passed**. REST and MCP read the same updated nutrient row; caller-supplied setting identity cannot affect another account. Tested malformed inputs, unsupported nutrients/source claims, read-only write rejection and cross-account writes.
- Frontend lint and production build passed. Node tests: **62 passed**. `git diff --check` passed; unrelated pending files' preservation hashes remained unchanged.
- Cross-feature browser regression: **544 passed**, 19 routes, dark/light and 320/360/390/430/768/1024/1440/1920px plus existing landscape checks; no page exceptions, unexpected API requests or horizontal overflow.
- Focused nutrient UI suite: **53 passed**. Covers unknown versus zero, range/category filters, 7/30-day chart selection and missing days, reference saving, focus trap/Escape, editable quantity drafts, scaled saved-food corrections, barcode manual-entry fallback, recipe composition, empty/error states and reduced-motion styles. Overview widths match the full matrix; detail sheets additionally checked at 320/390/768/1440px in both themes.
- Captures/results outside Git: `%TEMP%/wellfitness-phase13/screens-release/` (`nutrients-{width}-{theme}.png`, `magnesium-detail-{theme}.png`, `sodium-detail-{width}-{theme}.png`, `results.json`); full regression in `regression/`. Baseline pre-Phase-13 Nutrition captures remain in `%TEMP%/wellfitness-premium-motion/screens-refined/`. Mobile dark/light details and overview captures were visually inspected; dense monthly tick labels were reduced while retaining all selectable days and the table.
- Corrections found during validation: canonical micronutrient normalization now ignores harmless trailing decimal zeros; the existing AI response-size bound was preserved; history/source inputs received explicit accessible names; quantity fields no longer overwrite a temporarily empty draft. One existing OAuth test transiently reported an issued token before its validity window; isolated retry and the full 223-test run passed without modifying token validation. A new context-budget check keeps Coach's overview free of repeated contributor/metadata payloads.

### Limits / approval

Historical meals remain valid but have no invented nutrient backfill. Data completeness is entry coverage, not proof of complete intake; averages exclude unknown days. References are current tracking comparisons, not medical prescriptions or historical targets. Indian automatic references currently cover adults 19–59; other unsupported/specialist contexts retain logging without targets. IFCT food tables are not copied without established reuse permission. No food-photo logger existed, so none was invented. USDA requires an optional free key; Open Food Facts/USDA availability and food preparation/serving accuracy still require user review.

Numeric food ideas use saved values and require explicit no-allergy/exclusion confirmation. Nontrivial planning restrictions suppress them because saved food names do not establish ingredient/allergen safety; reliable restricted-diet recipe metadata remains a future requirement. Suggestions use the server's current day and are alternatives, not a combined meal prescription. Nutrient source attribution is not laboratory verification. Existing AI calls may use more input/output tokens within unchanged quotas; no additional paid call is made. Live Azure/USDA/OFF, production MySQL, a live ChatGPT connection, physical Android/iOS cameras and screen readers were not tested. Existing legacy JSX smoke dependencies remain absent; none were installed.

The user approved committing and pushing Phase 13 to main. Preserve `backup/pre-apple-fitness-ui` and unrelated SQL/publication/cleanup changes. Apply the additive migration before backend rollout; production SQL execution and deployment are not part of this task.

## Phase 0 — repository audit

Complete. React/Vite/Tailwind frontend and Spring Boot API were mapped. The existing routes, design tokens, shared components, feature flows and baseline tests were inventoried. No Phase 0 code changes were made.

## Phase 1 — design system

Implemented on `redesign/apple-fitness-ui`, without a commit. The approved dark/light palette, opt-in type scale, spacing and geometry, CSS-first Tailwind aliases, motion tokens, pre-paint theme selection and shared button/card/input/select/badge/skeleton/section-label foundations are in place. Existing theme toggle and storage values remain supported. Navigation, routes, backend and feature layouts were not redesigned.

Changed files: `frontend/index.html`; `frontend/src/assets/styles/{theme,base,utilities,animations,application}.css`; `frontend/src/common/context/ThemeContext.jsx`; `frontend/src/common/components/{AppCard,AppInput,AccessibleSelect,OTPInput,SectionLabel}.jsx`; `DESIGN_SYSTEM.md`; this file. `AppButton.jsx`, `Badge.jsx` and `Skeleton.jsx` retain their contracts and receive shared CSS styling.

Validation: frontend lint passed; Vite production build passed; the seven existing Node test files passed 21/21 tests. The built CSS contains the new semantic and primitive classes. The pre-paint initializer selected dark for unset/dark storage and light for saved light storage in a DOM-mock check. Calculated text/status contrast was at least 4.89:1 and control-border contrast at least 3.13:1 for checked pairs. The Git tree was clean before branch creation. Generated `dist` output is ignored and uncommitted.

Known limits: the browser access host was unavailable, so screenshots, viewport overflow, rendered focus/disabled states, theme persistence in a browser and console checks are pending. The legacy smoke test imports Vitest and Testing Library packages absent from the manifest and was not run. System-following appearance was not added because the current appearance controls and context API expose only explicit dark/light choices. Several feature-specific inline styles and dialogs remain for their later screen phases.

## Phase 2 — navigation and application shell

Implemented on `redesign/apple-fitness-ui`, uncommitted. The four primary destinations now share one configuration, with Summary replacing the Home label. Feature routes share a persistent shell. Mobile and tablet use a floating four-tab capsule; desktop uses a persistent collapsible sidebar at 1024px. The shell adds route-aware large/compact/nested headers, a 44px avatar, mobile profile sheet and desktop account dialog, route transitions, in-memory scroll restoration, and a focused workout layout without primary navigation. Guest previews and the existing account actions remain in place.

Phase 2 files: `frontend/src/App.jsx`; `frontend/src/common/navigation.js`; `frontend/src/common/components/{AppHeader,BottomNav,SideNav}.jsx`; `frontend/src/common/utils/navigation.test.js`; `frontend/src/features/workout/pages/WorkoutLogScreen.jsx` (back navigation only); `frontend/src/assets/styles/{theme,application}.css`; `DESIGN_SYSTEM.md`; this file. Phase 1 changes remain in the same working tree.

Validation: frontend lint passed; Vite production build passed; 21/21 existing Node tests passed; `git diff --check` passed. No dependencies were installed. Browser integration was unavailable and local headless Chrome/Edge did not produce screenshots, so viewport, keyboard, screen reader and authenticated flow checks remain unverified. Existing feature pages retain their own headings, which may visually repeat the new shell title until their redesign phases. Feature-local state, such as an unsent AI Coach draft, still unmounts when changing routes. When AI is disabled, its fixed primary tab opens the existing disabled-state screen with a Progress link. The legacy smoke test still lacks its dependencies.

## Phase 3 — Summary dashboard

Implemented on the same uncommitted branch. `/dashboard` now uses the shell title, local date, WellFitness goal rings, training action, nutrition overview, current-week training chart, records and volume metrics, recent sessions, and an optional AI Coach shortcut. The existing dashboard, workout, diet and personal-record endpoints provide every metric. Energy is consumed calories; training is completion of today’s scheduled workout when a plan provides one. There is no invented duration, calorie-burn, step or heart-rate goal. An existing solid-surface workout treatment was used because no suitable workout-specific image was needed.

Optional nutrition, weekly, progress, recent and coach cards can be hidden or reordered with keyboard controls and reset to default. Preferences are stored locally per user or guest. Daily Goals and Today’s Workout remain visible. The existing guest preview is unchanged. Nutrition and record request errors are distinct from real zero values.

Phase 3 files: `frontend/src/features/dashboard/pages/{DashboardScreen.jsx,DashboardScreen.css}`; `frontend/src/features/dashboard/components/{ActivityRings.jsx,CustomizeSummary.jsx}`; `frontend/src/features/dashboard/utils/{dashboardMetrics.js,dashboardMetrics.test.js}`; `DESIGN_SYSTEM.md`; this file. No backend, API contract or other feature screen changed.

Validation: frontend lint, production build, 25/25 Node tests and `git diff --check` passed. The four new tests cover missing goals, visual clamping and over-target values, planned training completion, and customization layout behavior. Browser access remains unavailable, so screenshots and dark/light viewport, keyboard and authenticated visual checks are pending. Recent activity uses the current-week history already fetched by `useTrainingOverview`; older sessions remain in `/workout/history`.

## Phase 3.1 — visual correction (in progress, not visually approved)

Inspected Apple’s actual iOS 26 Summary screenshot from the supplied Fitness guide and the signed-in local dashboard. Captured the original dashboard at desktop and 390px in dark mode. The initial correction adds a ring-led hero, compact paired metrics, an existing local gym photograph for featured training, separate record/volume cards, neutral chevrons and a minimal Edit Summary action. Shared navigation borders/selection were softened; header insets were aligned; duplicate Workout/Nutrition headings were removed. Calendar presentation now sorts Monday–Sunday without mutating saved plans.

The signed-in Push A plan has an empty exercise list. The UI now offers Add exercises and retains Start an empty session. No production data was changed; the historical cause of the empty saved plan is not established. Backend template copying can skip unmatched catalog exercises, but this is only a possible cause and was not modified.

Phase 3.1 changes: dashboard `SummaryContent.jsx`, `DashboardScreen.jsx`, `DashboardScreen.css`, ring zero-progress rendering, dashboard metric utilities/tests, `frontend/dev/summary-preview.{html,jsx}`, shared `weekdayOrder.js`, Workout/Split schedule presentation, duplicate Nutrition title, shell CSS, navigation theme tokens, and these documentation files.

Code validation: production build, 27/27 Node tests, and diff check passed. Lint passed after exporting the development preview component. Browser interaction was stopped by the user with physical Escape before the first after screenshot; the required refinement iteration and 360/390/430/768/1440px dark/light matrix are incomplete. Before screenshots and reference image are in the temporary `wellfitness-phase31` folder. Do not treat Phase 3.1 visual fidelity as approved. This status was reported before the subsequently requested Phase 4 work; its separate Summary review remains pending.

## Phase 4 — Workout and exercise library (implemented; awaiting visual approval)

Continued on `redesign/apple-fitness-ui` after the user resumed computer access. The outstanding Phase 3.1 visual-approval status was reported before Phase 4 work; Summary approval remains separate. Earlier uncommitted work was preserved.

Implemented `/workout`, `/splits`, `/exercises`, exercise search results and `/exercises/:id`, plus the existing template chooser, exercise picker and custom exercise sheet. The workout overview has a photographic training hero, chronological week, four real category previews and grouped tools. Training plans retain day selection, rest days, active-session priority, empty-session access, exercise controls, rest timer and template preview/application. The library retains its collection/search/muscle filters and custom creation flow. Details retain workout/progress links, share and the existing session-local favorite toggle.

Phase 4 changed files under `frontend/src/features/`:

- `workout/pages/WorkoutScreen.jsx`, new `workout/components/TrainingHero.jsx` and `workout/styles/training.css`.
- `exercise/pages/{ExercisesScreen,ExerciseDetailScreen}.jsx`; `exercise/components/{ExerciseCard,AddCustomExerciseModal}.jsx`; new `exercise/components/ExerciseCategories.jsx` and `exercise/utils/{exerciseCategories.js,exerciseCategories.test.js}`.
- `split/pages/SplitScreen.jsx`; `split/components/{SplitExerciseCard,ChangeSplitModal,SelectExerciseModal}.jsx`.
- Root `DESIGN_SYSTEM.md` and this progress file.

No Phase 4 backend, API, database, authentication, route, generation, active-logging, history, progress or nutrition code changes. Existing services and training state logic remain in use. No dependencies installed, account workout/plan data changed, commit, push or deployment performed. The saved Push A exercise list is genuinely empty; its historical cause remains undetermined.

### Validation and visual refinement

- `npm run lint`: passed. `npm run build`: passed (Vite 8.0.8, 1,869 modules). Existing Node suites plus catalog-category test: **28/28 passed**. `git diff --check`: passed; Git only reports existing LF/CRLF conversion notices.
- Node command (from `frontend`): `node --test src/common/utils/aiError.test.js src/common/utils/aiUsage.test.js src/common/utils/navigation.test.js src/common/utils/measurements.test.js src/features/workout/utils/workoutProgress.test.js src/features/onboarding/planningForm.test.js src/features/progress/utils/progressMetrics.test.js src/features/dashboard/utils/dashboardMetrics.test.js src/features/exercise/utils/exerciseCategories.test.js`.
- Used the actual Apple screenshots linked in `DESIGN_SYSTEM.md`. Native Chrome computer access became available; rendered Workout, split, library, search and detail screenshots were inspected in **both themes at 360, 390, 430, 768 and 1440px** (50 viewport captures, 800px height). No obvious horizontal overflow was observed. This was manual visual inspection, not automated DOM overflow measurement.
- Refinements after rendered inspection: shortened overview categories to four previews, paired tablet hero/supporting content, made tablet details adaptive, improved result metadata and calendar target spacing, and portaled feature sheets after finding floating-navigation overlap. Verified the sheet layering fix visually.
- Checked real search results (`press`, eight matches), detail navigation, split day/rest-day switching, picker/template loading, custom form required-name validation and visible keyboard focus. Theme changes and dark-mode persistence after route reload were observed. The inspected Workout console showed no visible errors (debug messages hidden; two browser improvement issues). Temporary Vite errors during edits were corrected; final build passed.
- Screenshots: `C:/Users/PrashantPal/AppData/Local/Temp/wellfitness-phase4/`. Matrix names are `{workout,splits,library,search,detail}-{width}-{dark,light}.png`. Apple reference captures and sheet/form captures are alongside them. `workout-390-dark-initial.png` is the **before-refinement** image; `workout-full-390-dark-after.png` is the final full-page comparison. A valid pre-Phase-4 baseline was not saved: `before-workout-390-dark.png` captured loading and must not be presented as a baseline. Full-page captures place fixed navigation at its original viewport position.

Known limits: no production mutations were used to exercise create/apply/remove/session completion, and active/completed/no-plan/error states were not all rendered with seeded account data. Existing Node tests cover the shared training-state priority and weekday mapping. Favorites remain local component state. Imagery is the existing gym/catalog asset set, rather than Apple's curated workout photography. Screen-reader and operating-system reduced-motion behavior were not exhaustively tested. The legacy smoke suite still requires absent Vitest/Testing Library dependencies and was not run. Phase 3.1 Summary visual approval remains outstanding. No blocking Phase 4 build issue remains; user visual approval is pending.

## Phase 5 - active workout and set logging

Implemented on `redesign/apple-fitness-ui`, uncommitted; awaiting user visual approval. Phase 4 had no known blocking build regression before starting. Its visual approval and the separate Phase 3.1 Summary review remain outstanding. No Phase 6 work was started.

Delivered: focused session header, timestamp elapsed time and actual saved-set/volume metrics, image-led current exercise, previous/next and exercise selector, add exercise, compact weight/reps/optional-RPE logging, server-confirmed checkmarks and PR feedback, circular rest countdown with +/-15s/skip/duration preference, accessible finish confirmation, and actual completion summary with Done to History. Existing API endpoints, kg/lb conversion and workout target/volume rules remain in use. Existing duplicate SetRow/RestTimer/PRBanner components were inspected and left intact because the active logger did not use them.

Phase 5 changed files (2 existing, 10 new, plus these 2 project documents):

- Updated `frontend/src/features/workout/pages/WorkoutLogScreen.jsx` and `components/WorkoutProgressBar.jsx`.
- Added `frontend/src/features/workout/components/{SessionExerciseHero,SessionSetEditor,SessionRestTimer,SessionDialog,WorkoutSummary}.jsx`.
- Added `frontend/src/features/workout/styles/session.css` and `utils/{sessionMetrics.js,sessionMetrics.test.js}`.
- Added `frontend/dev/workout-preview.{html,jsx}`. Earlier phases' unrelated uncommitted changes are preserved; backend working tree is unchanged.

Validation (2026-12-23): `npm run lint` passed; `npm run build` passed (Vite 8.0.8, 1876 modules); 34/34 Node tests across 10 files passed; `git diff --check` passed. Six new tests cover elapsed/frozen time, absolute rest deadlines, canonical completed-set volume, zero-weight/reps/RPE validation, completion guards and exact-payload save recovery. The existing Vitest/Testing Library smoke suite still lacks dependencies and was not run; nothing was installed.

Browser flow checks used the actual logger behind an isolated Axios development adapter, not real account mutations: start; draft retention across exercises; save/add set; duplicate-tap prevention; failed-save retry; lost-save-response readback; rest start, +/-15s, skip, expiry and preference; refresh with saved sets/draft/deadline; minimize/resume; Browser Back; add exercise/missing image; incomplete-session confirmation; failed completion retaining session; lost-completion-response recovery; completed summary and Done navigation. A mutable-reference bug in the fixture adapter was corrected by cloning responses to match a JSON network boundary, then save/resume counts were rechecked.

Screenshots are outside the repository at `C:\Users\PrashantPal\AppData\Local\Temp\wellfitness-phase5`. `session-full-{360,390,430,768,1440}-{dark,light}.png` provides 10 full-page captures combining active metrics, logging, saved rows and running rest; `summary-{width}-{theme}.png` provides 10 completion captures. These are combined states, not 50 separate screenshots. Extra checks cover 320px controls, a reduced-height 320x390 viewport and 844x390 landscape; viewport/content widths matched in checked layouts. Numeric draft 32.5 survived resizing and Browser Back. Current fixture console showed 0 messages. Hardware virtual keyboard behavior was not tested.

Before/after: `before-logger-390-dark.png` and `before-logger-desktop-dark.png` show the old logger in the isolated fixture. `initial-session-full-390-dark.png` is the first Phase 5 render; `session-full-390-dark.png` is the refined result (compact live metrics, aligned labels/units, improved idle rest and saved-set feedback). Apple reference screenshots are `apple-watch-metrics-summary.jpg` and `apple-fitness-live.jpg`; exact official links are in DESIGN_SYSTEM.md. Final photography is the existing exercise catalog, not Apple's curated photography; this is an adaptation, not an exact replica.

Persistence: server remains authoritative for active-session identity and saved sets. Existing per-session local keys retain drafts/selected exercises/rest deadline; current exercise and rest duration are device-local. Failed writes are not automatically repeated. Only an exact matching readback acknowledges a lost set response; conflicting values retain the draft. Completion clears local session data only after server confirmation. The summary is transient after refresh; completed server data remains available in History.

Known limits/blockers: existing APIs have no saved-set edit/delete or replacement endpoints, so these operations were not invented. Removing an unsaved draft is supported. Device storage is best-effort and is not offline support. Real expired-auth/relogin, actual Spring Boot mutations, hardware keyboards, full screen-reader and OS reduced-motion checks were not exercised. Existing auth interceptor behavior is preserved. Backend timestamps still lack explicit timezone information. Previous-phase visual approvals remain pending. No commit, push, deployment, dependency or backend changes were made.

## Remaining work

- Phase 7 implementation is complete; await user visual review and instructions for the next phase. Later phases include supporting screens and broader regression checks.
- Complete the separate Summary visual approval; expand cross-feature checks at 320px, 1024px and 1920px as those phases require.

## Promotion and old-UI backup

At the user's explicit request to move to the redesigned UI, the original `main` commit `e5cd01cbac0d161d03fea159369937013a053f37` was preserved as `backup/pre-apple-fitness-ui`. A clean worktree at `C:\Users\PrashantPal\OneDrive\Desktop\gymAgents-old` contains that original version; its frontend is in `frontend/`. Keep this backup branch and folder when promoting `redesign/apple-fitness-ui` to `main`. No dependencies were installed in the old worktree. Existing phases' statements about being uncommitted describe their initial implementation status, before this promotion request.

Promotion validation: frontend lint and production build passed; all 40 Node tests passed; no backend files changed. Production deployment is handled by the repository's existing Vercel integration from main; a merged main and a verified live deployment are separate outcomes. Record actual GitHub/hosting results in the completion report. Do not force-push main or remove the backup.

## Phase 6 - Nutrition

Implemented on `redesign/apple-fitness-ui`, uncommitted, awaiting visual approval. Phase 5 status was checked before editing: implementation and 34 Node tests had passed; previous visual approvals remained outstanding. Earlier uncommitted changes were preserved. No Phase 7, backend, API, database, authentication, route, dependency, commit, push or deployment changes.

Changed files: `frontend/src/features/diet/pages/DietScreen.jsx`; `components/{DietOverview,DietDialogs,MealGroup,MealIdeas}.jsx`; new `components/NutritionChart.jsx`, `styles/nutrition.css`, `utils/{nutritionPresentation.js,nutritionPresentation.test.js}`; new `frontend/dev/nutrition-preview.{html,jsx}`; DESIGN_SYSTEM.md and this file. The directory-relative component/style/utility paths are under `frontend/src/features/diet/`.

Delivered a compact date control, prominent intake/target/remaining metrics, separate macro progress cards, real selected-day meal-distribution charts, grouped diary rows with contextual adds, native-style food/target sheets, concise empty/error states and optional AI disclosures. Removed the duplicate Nutrition eyebrow and two redundant generic Log food buttons. Existing CRUD handlers, API contracts, backend totals, kg-independent nutrition units, target updates/clearing, plan-provided automatic targets, guest route gating, AI estimate validation/revision guard and suggestions/manual fallback remain. Target source metadata is not exposed by the API, so no automatic/manual source label or invented recalculation switch was added.

Validation (2026-12-23): frontend lint passed, Vite production build passed (1879 modules), all 37 Node tests across 11 files passed, `git diff --check` passed. Three new tests cover visual progress clamping, real meal grouping after removal, and missing-versus-zero macros. Card text/accent contrast calculations: minimum 4.51:1 dark, 4.89:1 light.

22 headless Chrome checks passed against the actual DietScreen using the isolated Axios fixture: one heading; previous/next date and future-day guard; focus trap; food create/edit/confirmed delete; failed-save draft retention/retry; target updates and clearing; failed AI estimate/manual fallback; editable successful estimate; suggestion-to-log without invented values; empty/manual/error states; dark/light layout screenshots at 320, 390, 768 and 1440px with no horizontal overflow. Zero browser page errors were recorded. No real account records were mutated. Existing Node suites include the previous-phase 34 tests.

Visual review used actual Health Nutrition and Dietary Energy screenshots (links in DESIGN_SYSTEM.md). Refined unit spacing, disclosure persistence and sheet styling; corrected 320px overflow from the hidden chart table by clipping its wrapper. Screenshots: `C:\Users\PrashantPal\AppData\Local\Temp\wellfitness-phase6\nutrition-{320,390,768,1440}-{dark,light}.png`, `food-sheet-390-{dark,light}.png`, `targets-390-{dark,light}.png`, `empty-390-dark.png` and `failed-food-save-390-dark.png`. Final captures disable animation to avoid transient sidebar/sheet capture artifacts. `nutrition-initial-390-dark.png` records the first iteration. Full-page fixed navigation appears at its original viewport position.

Tool limitation resolved for this task: native/browser tool entry points rejected installed Node 22.12 (require >=22.22). No runtime was installed or settings changed. The existing Python Playwright installation and headless Chrome provided browser validation instead.

Remaining limits: live Spring Boot mutations and live AI-provider responses were not exercised; fixture checks validate frontend behavior rather than server persistence. Onboarding's automatic target-generation flow was outside scope and unchanged. Real phone keyboards, hardware assistive technology and full screen-reader behavior were not tested. The legacy smoke suite still requires missing Vitest/Testing Library dependencies. Charts intentionally cover only the selected day's available data. Previous visual approvals remain outstanding.

## Onboarding nutrition autofill correction — 2026-12-23

Fix prepared on `main` after the redesign merge. AI-powered and Smart previews now request skipped equation/screening answers on the planning-method step before presenting unset nutrition targets. Completing the answers uses the existing server preview to fill calories, protein, carbs and fat. Explicit preview without calculated targets, Manual Setup, saved targets, manual overrides and specialist-guidance withholding remain supported. No calculation, API or dependency changes.

Changed: `frontend/src/features/onboarding/pages/IntelligentOnboarding.jsx`, `planningForm.js`, `planningForm.test.js`, `frontend/scripts/verify_planning.py`, this document.

Validation: lint, production build, 41 Node tests, 19 backend planning tests (offline Gradle; isolated H2), and `git diff --check` passed. Focused browser checks: 33 passed, zero page errors; Smart/dark and AI/light, 320/390/768/1440px, all four calculated fields, missing-answer recovery, explicit skipping, manual setup, edited-target activation, saved-target retention and specialist-guidance behavior. Browser API requests were fixtures; live account data and AI providers were not exercised. The broader legacy browser script stops at its outdated Progress-tab assertion; its old Nutrition progressbar selector is also obsolete. Product navigation was not changed to satisfy these old assertions.

Repeat focused browser validation from `frontend`: `python scripts/verify_planning.py --nutrition-only --base http://127.0.0.1:5174 --output "$env:TEMP\wellfitness-nutrition-autofill"` with Vite running on that origin. Artifacts are outside tracked files; preview and populated-review captures cover both themes.

AI enablement follow-up: all five switches now default to enabled consistently across Spring configuration, Compose and the environment example; README updated. Explicit opt-outs and provider readiness checks remain supported. Six AI configuration/behavior tests passed, including actual application defaults, feature opt-out and missing-key availability. The local backend lacks its Azure API key; the user will supply it later. Production `/api/features` returned all five flags enabled before this rollout, so no production secret changes are needed. The user explicitly authorized publishing these fixes to `main` for production testing. Existing old-UI backup remains untouched.

## Phase 7 - Progress and History

Implemented on `redesign/apple-fitness-ui`, uncommitted, awaiting visual review. Phase 6 status and both project documents were read before editing. Earlier uncommitted work and outstanding visual approvals were preserved. No backend, API, authentication, guest preview, route, dependency, commit, push or deployment changes.

Changed files: `frontend/src/features/progress/pages/ProgressScreen.jsx`, `components/{ExerciseProgress,WeeklyProgressChart}.jsx`; new `styles/progress.css`; updated `frontend/src/features/workout/pages/HistoryScreen.jsx`; new `components/HistorySetTable.jsx`, `utils/{historyPresentation.js,historyPresentation.test.js}` under workout; new `frontend/dev/progress-preview.{html,jsx}`; DESIGN_SYSTEM.md and this file. Four existing frontend files updated, six frontend files added, two project documents updated.

Delivered training volume/frequency charts and a scoped This week/4 weeks selector, all-time count and current/best streak cards, strength progression with existing selector/deep link/all sessions, server-backed personal record cards, monthly history groups, lazy-loaded workout detail summaries and exercise/set tables, and explicit loading/empty/error/retry states. Removed duplicate feature headings. Kept `progressService.js`, `progressMetrics.js`, all API contracts, four-week data fetch, unit conversions, estimated-1RM records and rounded-minute duration rule. No unsupported history date filter was added over partially loaded pages. Record cards represent real records, not invented achievement tiers.

Validation: frontend lint, production build and `git diff --check` passed; all 40 Node tests across 12 files passed. Three new tests cover chronological/nonmutating monthly groups, missing dates, exercise identity/set preservation and existing duration rounding/unavailable timestamps. The previous 37 Node tests remain passing. The legacy JSX smoke suite still lacks Vitest/Testing Library dependencies and was not run.

28 headless Chrome checks passed using the real screens and isolated read-only Axios adapter: original weekly totals; scope of range/metric controls versus all-time statistics; exercise selection and every session/set; exerciseId deep link and lb conversion; pagination with duplicate-record removal and older months; detail failure/retry/cache and actual summary values; independent summary/exercise errors; empty/error states; 320/390/768/1440px dark/light screenshot matrix with no horizontal overflow. Both loading skeletons were verified/captured separately. Zero page errors. Browser checks caught and corrected an ambiguous exercise-select label. Native browser tools retain the previously documented Node runtime limitation; preinstalled Python Playwright/headless Chrome was used without installations.

Rendered dark/light mobile, desktop and expanded details were compared with actual Fitness trends/history/strength summary references (DESIGN_SYSTEM.md). WellFitness uses its existing shell and strength data; no calories, heart-rate graph, maps, 90/365-day comparisons or fabricated badges were added. Captures: `C:\Users\PrashantPal\AppData\Local\Temp\wellfitness-phase7\{progress,history}-{320,390,768,1440}-{dark,light}.png`, `history-detail-390-{dark,light}.png`, loading and empty/error screenshots. `initial-{progress,history}-390-dark.png` records the first render. Fixed navigation remains at its original viewport position in full-page captures.

Remaining limits: live authenticated Spring Boot results were not exercised; fixture validation confirms frontend behavior, not production data correctness. All requests in that fixture are read-only and no account data changed. History is paginated and month counts describe loaded sessions. No backend achievement API or supported long-range progress window exists; cards use existing records/streaks and charts retain available scopes. Hardware keyboards, phone screen readers and full assistive-technology checks remain unverified. Existing server timestamps have no explicit timezone information. No blocking build issue remains.

## Phase 8 - AI Coach

Implemented on `redesign/apple-fitness-ui`; previous phase work was preserved. The Coach screen now uses the shell-owned title, a compact empty state with horizontally browsable prompts on phones, distinct user and coach bubbles, a live response indicator, retryable inline errors, and a rounded expanding composer. The sticky composer respects the bottom navigation and safe-area inset; short viewports compact its controls and suggestion layout. Initial empty screens no longer auto-scroll under the sticky header. Dark/light styling uses existing semantic tokens and reduced-motion preferences.

Changed files: `frontend/src/features/ai/pages/AiCoachScreen.jsx`, new `AiCoachScreen.css`; new isolated `frontend/dev/ai-coach-preview.{html,jsx}`; this file. No backend, API contract, authentication, guest restriction, feature flag, usage limit, dependency, commit, push or deployment changes. Request history bounds, guest-question handoff, empty-response fallback and draft restoration on failure remain intact. The Coach API returns a plain answer string, so no structured workout/nutrition recommendation cards are supported or fabricated.

Validation: frontend lint passed; production build passed (1883 modules); all 40 Node-compatible frontend tests passed; `git diff --check` passed. The existing JSX smoke suite still requires absent Vitest/Testing Library dependencies and was not run. Browser checks used the actual Coach screen with mocked profile/quota/answer API responses on an isolated local origin: empty state, loading, retry after failure, unavailable feature, repeated Enter-to-send conversation, dark and light themes, 390x390 and 390x844 mobile, and 1440x900 desktop. No real account data or AI provider was used. Checked mobile/desktop document widths showed no horizontal overflow. A short-height composer overlap and initial empty-state auto-scroll were found and corrected during visual review.

Remaining limits: real authenticated backend/provider behavior, physical mobile keyboards, screen readers and exhaustive viewport coverage remain unverified. Existing guest preview behavior was preserved and the authenticated Coach path was exercised only through the isolated fixture.

## Phase 9 — Profile, Settings & Supporting Screens (2026-12-30)

Implemented on `redesign/apple-fitness-ui`, awaiting user visual approval. Phase 8 code/status was reviewed; no blocking lint/build issue was found. Four isolated Coach conversation checks cover dark/light mobile/desktop. Existing uncommitted publication, historical SQL, cleanup and interview documentation remain preserved. `backup/pre-apple-fitness-ui` remains at `e5cd01c`. No backend, database, API contract, authentication, MCP tools/scopes/OAuth, dependency, commit, push, merge or deployment changes were made in Phase 9.

### Delivered

- Removed the duplicate Profile heading and excessive lime styling. Added a compact identity surface and grouped Health details, Training, Personal plan, Nutrition, Appearance & units, Connected applications, Account and Help sections in the existing `/profile` route.
- Preserved name/photo URL, goal, experience/training days, height, current weight, preferred time and unit editing. Activity level and saved dietary preferences remain plan-backed, editable through the existing onboarding/plan flow. Weight history uses the existing route. Supported daily nutrition targets reuse the existing target sheet, including target removal and failed-save recovery.
- Added shared profile sheets and grouped rows, keyboard focus/return, pending-action guards, retained drafts, precise validation, skeletons, independent errors/retries and success feedback. Replaced browser confirm boxes in this feature with styled confirmations. Logout, feature-gated deletion and account cleanup keep existing behavior.
- Connected Apps uses actual enabled/connected/error states, permissions/privacy disclosure, cancellation and retryable disconnect. It does not invent exact grant scopes or a public plugin listing URL. Added links to existing help/privacy/terms pages without rewriting their pending publication content.
- Reviewed before/after renders and corrected light-mode Connected text contrast (4.22:1 on elevated gray → 5.30:1 on white). Profile text/accent pairings checked in both themes meet 4.75:1 or better. Eight-width checks include 44px targets, one page heading, sheet overflow and reduced-motion behavior.

### Changed files

Under `frontend/src/features/profile/`:

- Updated `pages/ProfileScreen.jsx` and `components/{ProfileEditor,SettingsItem,PersonalPlanSummary,ConnectedApps,DeleteAccountDialog}.jsx`.
- Added `components/{ProfileDialog,SettingsGroup,NutritionSettings}.jsx`, `styles/profile.css`, and `utils/{profileForm.js,profileForm.test.js}`.
- Added `frontend/scripts/verify_profile.py`; updated `DESIGN_SYSTEM.md` and this document. Existing unused profile helpers were retained.

### Validation and screenshots

- Frontend lint: passed with no warnings. Production build: passed, Vite 8.0.8, 2125 modules. Node tests: **55 passed**, including five new metric-conversion, payload-isolation, validation and missing-data tests. `git diff --check`: passed.
- Backend `gradlew.bat test --console=plain`: successful, **UP-TO-DATE**; existing cached reports contain 214 passing tests, zero failures/errors/skips. No backend sources changed. This is not a fresh backend test execution.
- **60 isolated Chromium checks** passed with zero page exceptions/unexpected API requests: dark/light at 320, 360, 390, 430, 768, 1024, 1440 and 1920px; profile/target edits and units, refresh persistence, goal recalculation guard, time clearing, focus/keyboard/visible indicators, reduced motion, pending-request loading, empty states, independent failures/retries, Browser Back, support navigation, disconnect, feature-gated deletion and sign-out. The four Phase 8 checks are included in 60. Existing account-deletion browser suite: **9 passed** separately. All mutations use synthetic browser fixtures, not a real account.
- Artifacts: `%TEMP%\wellfitness-phase9\index.html`; `before-{390,1440}-{dark,light}.png`, `profile-{320,360,390,430,768,1024,1440,1920}-{dark,light}.png`, and edit/loading/empty/error captures. Main captures are full-page: fixed navigation appears at its original viewport position. Modal captures use viewport dimensions for accurate overlay review. Official Health reference is stored beside them, outside the repository.

### Limits and next approval

- No APIs support additional body circumferences, email/password changes, device notification scheduling, system-theme sync or exact connected-app grant display in this screen. No nonfunctional controls were added. Profile photos use existing links; there is no upload API. Updating profile fields does not automatically rebuild an approved plan.
- Browser checks prove frontend orchestration with fixtures, not live MySQL/provider persistence or a real OAuth reconnection/revocation flow. Hardware phone keyboards, VoiceOver/TalkBack and a full assistive-technology audit remain unverified. The legacy JSX smoke suite still lacks Vitest/Testing Library dependencies; none were installed.
- Pending: user visual approval of mobile/desktop in both themes and previous outstanding visual approvals. Phase 10 recommendation only: cross-feature polish, accessibility/device checks and production integration validation after approval. Phase 10 has not started.


## Phase 10 - Authentication & onboarding (2026-12-30)

Implemented after reviewing Phases 0-9 on `redesign/apple-fitness-ui` at `804a8e3`. Earlier pending SQL, publication, cleanup and interview files are preserved; the old UI backup is unchanged. No backend, auth/session, API, AI-prompt, calculation or MCP changes.

- Login, registration and email verification share 24px surfaces, 52px inputs, pill actions, native typography and licensed local gym photography on desktop. Added semantic page headings, visible focus, first-invalid-field focus, recoverable errors and full-code OTP autofill. Existing credential, Google, verification, cooldown, redirect and MCP resume flows remain.
- Seven existing onboarding steps now have concise introductions, photo-backed goal/experience/location/preference radio cards, progress and sticky actions, neutral planning-method cards and grouped editable plan review. Existing screening, nutrition autofill, manual overrides, saved targets, AI fallback, schedule editing and specialist restrictions remain unchanged.
- Password reset/recovery has no existing route/API. No unsupported controls were added. Google provider UI is external and blocked in isolated fixtures; live Google sign-in is not certified.
- Phase 10 gate: lint/build pass; **57 Node tests**, **109 auth/UI checks**, **87 broader planning checks**, **33 focused nutrition-autofill checks**, **240 seven-step layout checks** pass. Old planning-script selectors were aligned with the already shipped navigation, Nutrition, Profile and set logger; behavior assertions are retained. Zero page exceptions in passing browser suites. The legacy JSX smoke suite lacks Vitest/Testing Library dependencies and is not executable without installation.
- Before/after captures: `%TEMP%/wellfitness-phase10/`; all five auth/initial-onboarding screens at eight widths in both themes, seven-step captures under `matrix/`, nutrition review under `before-planning/` and `after-planning/`. Visual review inspected desktop dark login, mobile light personal details, dark goal cards and review, and light desktop methods. Fixtures validate UI orchestration, not live backend or real account changes.

Phase 10 has no identified blocking regression; proceeding to Phase 11 under the user's explicit sequential authorization. Visual approval remains pending. Hardware keyboards, VoiceOver/TalkBack, live Google/email delivery and production OAuth remain outside isolated browser certification.

Phase 10 files: new `frontend/src/features/auth/components/AuthStory.jsx`, `frontend/src/common/utils/{otpDigits.js,otpDigits.test.js}`, `frontend/scripts/verify_auth_ui.py`; modified auth `pages/{LoginPage,RegisterPage,VerifyOTPPage,ConnectChatGptPage}.jsx`, `pages/LoginPage.css`, common `components/OTPInput.jsx`, onboarding `pages/IntelligentOnboarding.jsx`, `onboarding.css`, and `frontend/scripts/verify_planning.py`. Both project design documents are updated. Follow-up checks found and fixed an OTP feedback race: an unstable callback could immediately clear a failed-verification message. Final auth suite: **113 passing checks**, including trusted/untrusted OAuth linking destinations with synthetic credentials.

## Phase 11 - Application-wide polish and visual assets (2026-12-30 to 2026-12-31)

Completed after the Phase 10 validation gate. No commits, branch switches, pushes, merges, deployments or production SQL. Before/after SHA checks confirm all 223 snapshotted pre-existing/backend files are unchanged, including pending historical SQL, publication work and cleanup. `backup/pre-apple-fitness-ui` is still `e5cd01c`.

### Delivered and asset audit

- Reviewed all 19 routed application/support screens with synthetic authenticated data in both themes. Existing unexposed Community/Rewards/phase placeholders remain unrouted; they were inspected in source, not promoted into features.
- Added four original `NavSymbol` SVGs on a 24px grid with 1.75px strokes: concentric activity arcs, a horizontal dumbbell, a food bowl/leaf, and a minimal Coach symbol. Shared mobile/sidebar usage preserves labels, selected capsules, keyboard navigation and `aria-current`. Selected labels use primary text; accent icons retain at least 3:1 control contrast.
- Replaced remaining emoji/status artwork in common `PRBanner`, common `SetRow`, workout `PRBanner` and workout `SetRow`, retaining these legacy helpers. The old complete-set div is now a labelled 44px keyboard-operable button. No pictographic emoji remain in frontend JS/JSX/CSS source. Existing appropriate Lucide controls, licensed photographs, brand mark are retained. The legacy blue unavailable-image illustration is replaced with an original neutral camera-off SVG that supports both color schemes. Unused starter assets were not deleted.
- Reviewed a contact sheet of all **63** existing photographic assets (55 exercise demonstrations, eight category/equipment photos). All **126** full/thumbnail WebPs decode. Existing local photography and license/source records remain in `frontend/public/assets/{SOURCES.md,sources.json}` and `public/exercise-images/SOURCES.md`; no new photography or generated images were necessary. Combined full/thumbnail size remains **2,207,158 bytes**. No new remote stock URLs or font files.
- Finished the Phase 3.1 Summary review against the actual iOS 26 reference: ring-led hierarchy, larger supporting labels, neutral weight metric, quieter recent-session icons and reliable photographic contrast. Current values/calculations are untouched; no sensor metrics were added. User visual approval remains outstanding.
- Removed duplicate Exercise Library/body-weight headings, clarified the food screen's parent header and heading semantics, standardized thumbnail corners/strokes, and improved Coach/footer touch targets. Existing cards, badges, sheets, charts and loading states that already meet the system were retained.
- Browser testing found the food-details Add Food action could overlap the mobile tab bar. It now uses navigation clearance and reserves space so the final nutrient rows remain reachable above the action. Checked at 320x844, 390x844, 844x390 and 1440x900 in both themes.

### Files

New: `frontend/src/common/components/NavSymbol.jsx`, `frontend/scripts/verify_polish.py`. Updated asset: `frontend/public/assets/brand/image-unavailable.svg`.

Modified (in addition to Phase 10 files):

- `frontend/src/App.jsx`; `src/assets/styles/application.css`.
- Common `components/{AppHeader,AssetImage,BottomNav,SideNav,PRBanner,SetRow}.jsx`.
- AI `pages/{AiCoachScreen.jsx,AiCoachScreen.css}`.
- Dashboard `components/SummaryContent.jsx`, `pages/DashboardScreen.css`.
- Diet `styles/nutrition.css`; exercise `components/ExercisePhoto.jsx`, `pages/ExercisesScreen.jsx`.
- Landing `pages/LandingPage.css` (the pre-existing JSX footer changes remain untouched).
- Progress `components/BodyWeightSection.jsx`; workout `components/{PRBanner,SetRow,SessionExerciseHero}.jsx`, `styles/training.css`.
- `DESIGN_SYSTEM.md` and this document. No service, API client, AuthContext, ThemeContext, backend, database or MCP implementation files changed.

### Validation and responsive matrix

| Coverage | Dark/light widths | Result |
| --- | --- | --- |
| 19 application/support screens | 320, 360, 390, 430, 768, 1024, 1440, 1920 | 544 cross-feature checks passed; no overflow, page exceptions or unexpected API calls |
| Login, register, OTP, linking, initial onboarding | same eight widths | 113 auth checks passed, including errors, redirects, OTP autofill and linking-origin protection |
| All seven onboarding steps | same eight widths | 240 checks passed; content clear of footer actions |
| Landscape/reduced height | 844x390 and 390x390 | Included in application/auth matrix; seven onboarding actions also checked in landscape |
| Food details and diary mutation | mobile, landscape, desktop; both themes | 54 focused checks passed: reuse, quantity scaling, edit, cancelled/confirmed deletion and sticky action clearance; no AI estimate call |

- Frontend lint and production build pass. All **57 Node tests** pass (two new OTP-normalization tests). Broader planning regression: **87 passed**. Focused nutrition autofill: **33 passed**, including AI/Smart/Manual, explicit skipping, existing/manual targets and specialist withholding. Step transitions in the fixture now wait for the new heading rather than racing the next click.
- Existing Profile suite: **60 passed**, including connection status, disconnect cancel/failure/retry and Coach conversation; existing deletion suite: **9 passed**. Destructive/account writes are intercepted synthetic fixtures. No real OAuth grants or user records were changed.
- Keyboard focus and return, first invalid field, radio controls, labelled OTP inputs, one visible page heading, 44px practical controls and reduced-motion ring behavior were checked. Selected-label contrast was corrected independently of icon color. Calculated text/button pairs: **4.77:1 or better**; selected icons are **4.22:1 or better**. Photographic text scrims were strengthened. This is not a complete assistive-technology certification.
- Browser console capture shows only deliberately simulated 503 failures from existing service error logging; no unexpected console error or JavaScript page exception. The legacy JSX smoke suite still lacks Vitest/Testing Library and was not run or installed.
- Final camera-off fallback refinement: **79 additional asset-focused checks passed** on exercise browsing/detail and active workout at all eight widths, both themes and reduced heights. Rendered dark/light detail screenshots confirm the fallback now uses semantic neutral colors instead of the old ice-blue illustration. This is an unavailable-photo state, not a fabricated exercise photograph.
- Fresh backend run: `gradlew.bat test --offline --tests "com.wellfitness.features.mcp.*" --tests "com.wellfitness.features.planning.*" --console=plain`: **75 passed, one failed**. `OAuthIntegrationTest.discoversAndExecutesAllNineReadToolsWithAccurateStructuredData` failed its existing `FitnessRpc` token-before-use assertion at line 754 before executing tools. An isolated rerun of that exact test then **passed**, including discovery/execution and current write-tool annotations. This exposes intermittent validity-window timing in an unchanged backend test; its cause was not established or repaired in this UI scope. Do not describe the original 76-test run as wholly passing. Tests use isolated H2 databases and synthetic accounts; no production SQL ran. Backend source hashes are unchanged.

### Performance and review artifacts

Active Workout and Add Food now load on demand behind accessible Suspense statuses; routes, guards and API orchestration are unchanged. Baseline main JS: **451.72 kB / 129.52 kB gzip**. Final main JS: approximately **402.75 kB / 115.83 kB gzip** (about 10.8% / 10.6% smaller). The two deferred screens are approximately 29.93 kB and 14.18 kB. Overall emitted JS is about 0.3% larger because of the new UI and split helpers; this is a loading-distribution improvement, not a claim of equal end-to-end speedup. Existing 435.98 kB barcode code remains a deferred camera import. Images gained explicit geometry/async decoding where missing. No data caches or dependencies were added. Real-device latency, React profiling, CLS and Web Vitals were not benchmarked.

Review galleries: `%TEMP%/wellfitness-phase10/index.html` and `%TEMP%/wellfitness-phase11/index.html`. They link before/after dark/light mobile/desktop, all onboarding steps, errors/empty states, and focused food details. These are ephemeral local artifacts; rerun the scripts to regenerate. Full-page captures include fixed navigation at its original viewport position; food-detail captures use the viewport. The actual Apple reference and photographic contact sheet are retained outside the repository.

Repeat from `frontend` with local Vite on 5177: `python scripts/verify_auth_ui.py --output <temp-directory>`; `python scripts/verify_planning.py --ui-matrix --base http://127.0.0.1:5177 --output <temp-directory>`; `python scripts/verify_polish.py --output <temp-directory>`. Planning also supports `--nutrition-only` and its full default suite. Profile's existing isolated fixture requires port 5174. New suites reject nonlocal origins and block outbound requests.

### Limits, approvals and Phase 12 recommendation

No supported forgot/reset-password APIs, live Google/email/AI provider verification, physical camera verification, hardware keyboard testing, VoiceOver/TalkBack audit or production integration certification. Browser fixtures prove frontend orchestration only; synthetic planning values are not production nutrition calculations. Backend calculation/security tests are separate. Permission consent and the MCP read/write server are unchanged.

Production-readiness follow-up: investigate/stabilize the existing intermittent OAuth token-validity assertion without weakening validation. The complete selected backend run was not rerun after its successful isolated retry. Final frontend build reports 402.75 kB main JS (115.83 kB Vite gzip), with no dependency change. `git diff --check` and whitespace checks on newly created task files pass; Git HEAD remains `804a8e3` and the index is empty.

All phase visual approvals, including the separate Summary review, remain with the user. Deployment remains unapproved. Recommended Phase 12 only: approved visual corrections, real iOS/Android and assistive-technology QA, controlled live integration verification and production performance budgets. **Stop here; Phase 12 is not started.**


## Phase 12 - Final verification & release preparation (2026-12-31)

**Status:** verification and preparation complete; frontend release candidate. Final visual approval, the backend full-suite gate and controlled live checks remain open. No release was performed.

| Phase | Current implementation status |
| --- | --- |
| 0 | Repository audit complete |
| 1-2 | Design system, themes and application shell implemented |
| 3 / 3.1 | Summary and visual corrections implemented; final owner review pending |
| 4-5 | Workout/library and active logging implemented |
| 6-7 | Nutrition, Progress and History implemented |
| 8-9 | Coach, Profile/settings and supporting pages implemented |
| 10-11 | Authentication/onboarding and application polish merged through `e6ea6a6` |
| 12 | Final local verification, small corrections and release/rollback checklist prepared |

### Changes and visual review

- Hid Delete Account from Profile > Account as requested, including its dialog entry and availability request. Sign-out, profile editing and Connected Apps remain. The existing deletion dialog component and backend deletion API are retained; this is a UI change, not a server-side access restriction. Published privacy guidance already provides support-assisted deletion.
- Corrected the workout/rest clock display from `0:00` to `00:00`; timestamps, elapsed calculations and persistence are unchanged. Existing unit tests now cover zero/short-minute formatting.
- Reviewed rendered Summary, Workout, Nutrition, Coach, exercise browsing/details, plans, History, Progress, weight, Profile, auth/onboarding and public/support screens in dark/light themes. No additional feature-screen redesign was warranted. Existing original vector navigation and licensed photography remain.
- Corrected a screenshot-fixture issue: desktop captures could occur during the 250ms workspace-inset transition after resizing, showing content beneath the sidebar. The matrix now waits for sidebar clearance before checking/capturing; a settled production-build check confirmed correct application geometry. Workout fixtures now use the actual server `ACTIVE` status.
- All **126** local WebP originals/thumbnails decode; all **63** photo entries retain source/license metadata; **4** public SVG files parse. No emoji pictographs remain in application JSX/JS. No images, providers, dependencies or architecture were added.

### Actual validation

| Check | Result |
| --- | --- |
| Final frontend lint / production build | Passed |
| All Node-compatible frontend tests | **57 passed**, zero failures |
| Cross-feature browser matrix | **544 passed on the final production build**; 19 application/support routes, both themes, widths 320/360/390/430/768/1024/1440/1920 plus 844x390 and 390x390; no horizontal overflow/page exceptions/unexpected API calls |
| Authentication/browser linking | **113 passed**; login/register/OTP feedback, redirects, autofill and trusted-origin protection |
| Planning / nutrition autofill | **87 / 33 passed**; AI/Smart/Manual, explicit overrides, skipped screening and specialist restrictions |
| Profile/settings / hidden deletion | **56 / 8 passed**; editing, units, targets, theme refresh persistence, disconnect cancel/failure/retry, sign-out; deletion hidden with no deletion request |
| Production-build workout workflow | **22 passed**, both themes; cancel/start at 00:00, elapsed/rest refresh, saved sets, exercise selection, rest adjustment/skip, cancel/confirm finish, correct volume and one write per action; 320/390/768/1440px |
| Backend complete offline suite | **213 passed, 1 failed** of 214; isolated H2/synthetic accounts |
| Isolated failed OAuth test retry | **1 passed**; original full-run failure remains recorded |
| Git whitespace / preservation | `git diff --check` passed; all 247 snapshotted pre-existing pending/backend files unchanged; backup ref remains `e5cd01c` |

The backend failure is `OAuthIntegrationTest.rotatingRefreshPreservesApprovedWritePermissionsAndCanNarrowToWriteOnly`, line 1054: `BadOpaqueTokenException` when immediately introspecting the narrowed token. Its exact isolated rerun passed. This resembles the previously recorded validity-window timing symptom, but a cause has not been established. No backend/security change or tolerance was introduced; do not describe the complete 214-test run as passing. MCP accounts for 57 tests in that run (56 passed, this one failed); planning 19/19, workout/history 20/20 and diet 70/70 passed.

Passing MCP tests cover initialization/discovery, real HTTP transport, account linking/consent, PKCE, issuer/audience/expiry/scope validation, revocation, cross-account isolation, read/write tools, idempotent writes and meal/volume readback. Connected Apps and frontend linking were also exercised with browser fixtures. This does **not** certify a live ChatGPT-to-production roundtrip or production data synchronization.

Browser traffic was intercepted and outbound requests blocked; all mutations used synthetic fixtures. Workout checks also exercised the built `dist` through local Vite preview. Nutrition matrix checks covered reuse/quantity scaling, edit, cancelled/confirmed deletion and sticky-action clearance without AI recalculation. Console capture contained only deliberately simulated 503 service failures, with no unexpected application exceptions. Existing JSX smoke tests still require missing Vitest/Testing Library dependencies; nothing was installed.

Basic credential-pattern checks covered 221 frontend source/build files: no high-confidence credential signatures and no tracked non-example `.env` files were found. This is a bounded check, not a security certification. Existing backend isolation/security tests remain the evidence for ownership enforcement; no production credentials or user records were accessed or modified.

### Screenshots, files and release gate

Review gallery: `%TEMP%/wellfitness-phase12/index.html`. Final route captures are in `screenshots-final/`; Profile in `profile/`, auth in `auth/`, food detail captures in the route folder, and built-workout rest/completion in `workout-production/`. `before/` contains the previous Profile captures. Dark/light mobile and desktop contact sheets support review. These artifacts are local/ephemeral and contain synthetic data only; full-page captures place fixed navigation at its original viewport position.

Modified: `frontend/src/features/profile/pages/ProfileScreen.jsx`; `frontend/src/features/workout/utils/{sessionMetrics.js,sessionMetrics.test.js}`; `frontend/scripts/{verify_profile.py,verify_account_deletion.py,verify_polish.py}`; this document. Created: `frontend/scripts/verify_release.py`, `RELEASE_CHECKLIST.md`.

`RELEASE_CHECKLIST.md` records the existing Vercel/Northflank/MySQL configuration, build-time public origins, a test-account smoke check and rollback to the prior recorded Vercel deployment. No Phase 12 SQL, backend rollout, secret rotation or OAuth configuration change is required. The repository's production configuration was reviewed; hosting dashboard values and a live release were not verified.

**Remaining gates:** owner visual/release approval; resolve the existing intermittent full-suite OAuth failure; controlled live Google/email/AI/ChatGPT checks with test accounts; physical iOS/Android camera/keyboard and VoiceOver/TalkBack validation. Unsupported forgot/reset-password flows were not invented. No load/stress/stability campaigns, optimization or new features were added. Phase 12 stops here; commit/push/merge/deploy require explicit approval.


### Follow-up: workout clock after phone lock (2026-12-31)

The timer already used wall time, but resume only refreshed its local tick; it did not resynchronize with the saved session or handle page-cache restores. Added read-only server elapsed-time synchronization on visible/focus/pageshow, coalescing concurrent resume events and ignoring responses after session changes. The wall-clock anchor still advances offline. Initial load now anchors at the active-response receipt, before slower catalog/set reads; null/missing durations no longer become an accidental zero. The existing three-hour cap, set logging and completion behavior remain.

Changed: `frontend/src/features/workout/pages/WorkoutLogScreen.jsx`, `utils/{sessionMetrics.js,sessionMetrics.test.js}`, `frontend/scripts/verify_release.py`, this document. Earlier Phase 12 and unrelated pending changes are preserved. No backend/API/authentication changes.

Validation: lint/build and **59 Node tests** pass. Production-build browser checks: **12 lock/resume cases** and **22 existing workout workflow checks** pass in both themes; simulated suspended interval callbacks, one-hour lock, authoritative two-hour correction, page-cache restore, refresh and offline fallback. `git diff --check` passes. Real locked iOS/Android hardware was not available; these are isolated browser simulations with synthetic API data. No commit, push or deployment.


## Phase 12 extension - Premium visual enhancement & motion (2026-12-31)

Implemented on `redesign/apple-fitness-ui` after `7617e12`, awaiting visual approval. The original Phase 12 verification is preserved; this is the separately requested visual extension, not a new business-feature phase. No commit, push, deployment, dependency, backend, database, API, authentication or MCP change.

### Delivered

- Central `premium.css` extends the existing semantic theme: quiet inset edges, selective energy/protein ambient lighting, a deeper featured goal surface, cinematic photo crops/hover, and solid supporting surfaces. Navigation retains its original SVG symbols and gains spring-like capsule feedback. All themes retain the approved palette; derived accent ink improves text contrast on lit panels.
- Real-data motion: shared `DataArc` transitions actual goal/nutrition rings; `MetricValue` reveals exact formatted readings without fictitious intermediate counts. Chart bars, macro widths, completion checks and current date labels transition using consistent tokens. The saved workout timer is excluded from metric animation.
- Nutrition gets a calorie ring, distinct macro treatments, existing licensed category thumbnails, and smooth meal expansion. Closed meal rows are inert and hidden from assistive technology. Existing auto-collapse after logging, search/reuse, quantity calculation, editing/deletion and target behavior remain.
- Coach uses an original abstract SVG sphere, clearer suggestion cards and message arrival motion. Orbit animation runs only during a real pending request; idle breathing ends after two cycles. Reduced motion keeps the status static. Complete responses arrive normally; streaming/extra processing stages are not simulated.
- Workout feedback acknowledges actual saved sets, server PRs and confirmed completion. The rest arc transitions smoothly; its subtle pulse is limited to the last ten real seconds. No animation changes elapsed time, rest deadlines, load conventions or the three-hour cap.
- Existing authentication photography gains a one-time cinematic settle. Onboarding selections/progress and plan review use the same motion language. Step content animates inside the fixed scroll area, keeping footer actions clear. Profile/support/history surfaces and native disclosures share the visual refinements.
- Shared sheet foundations retain their focus trap, scroll lock and busy guard, adding brief header/backdrop/Escape dismissal motion. Reduced motion closes immediately; existing explicit save/cancel handlers keep their behavior.

### Review corrections

Rendered checks caught and fixed a double-thumbnail suffix in the new meal images and a missing pending-state icon reference. Contrast modeling identified weak accent text on tinted panels; semantic accent ink now blends 15% primary text, with a conservative tested minimum **4.82:1** across the sampled pairings. This is a palette calculation, not a complete accessibility certification.

The onboarding matrix caught the plan-review fieldset briefly moving into its footer during entry. Motion now applies to its clipped content rather than translating the scroll container. Initial development-browser runs were interrupted by edits/live reload; final validation uses the built app, with the Profile fixture on its isolated local development origin.

### Files

Created:
- `frontend/src/assets/styles/premium.css`.
- `frontend/src/common/components/{MetricValue,DataArc}.jsx`.
- `frontend/src/common/hooks/useMotionClose.js`.
- `frontend/src/features/ai/components/CoachPresence.jsx` (original SVG, no raster/network asset).

Modified:
- `frontend/src/index.css`; AI `pages/AiCoachScreen.jsx`.
- Dashboard `components/{ActivityRings,SummaryContent}.jsx`.
- Diet `components/{DietOverview,MealGroup,NutritionChart,DietDialogs}.jsx`, `pages/DietScreen.jsx`.
- Onboarding `pages/IntelligentOnboarding.jsx`; Profile `components/ProfileDialog.jsx`.
- Workout `components/{SessionDialog,SessionRestTimer}.jsx`.
- `frontend/scripts/{verify_polish.py,verify_release.py}`; both project design documents.

`verify_polish.py --motion-only` adds repeatable pending/idle, exact metric, ring, disclosure, dismissal and reduced-motion checks with a local WebM recording. The workout script retains its assertions and gains a failure screenshot for exercise selection. All API traffic is intercepted; synthetic writes never reach a real account.

### Validation and artifacts

| Final check | Actual result |
| --- | --- |
| Frontend lint / production build / Node tests | Passed / passed / **59 passed** |
| Production application matrix | **544 passed**, 19 routes, dark/light at 320/360/390/430/768/1024/1440/1920px and reduced-height/landscape checks |
| Authentication / planning / seven-step layouts | **113 / 87 / 240 passed**; the refined step matrix keeps content clear of actions |
| Profile and Connected Apps | **56 passed**, including focus, theme persistence and disconnect cancel/error/retry; isolated dev origin |
| Built workout / phone-lock regression | **22 / 12 passed**; logging, rest, completion and authoritative resume remain intact |
| Motion and reduced-motion / compact Coach | **26 / 8 passed**; pending-only orb, real metrics, inert disclosures, sheet dismissal, primary action clearance |
| Assets / whitespace / preservation | **126 WebPs decoded** with credits retained; `git diff --check` passed; all **247** snapshotted pending/backend files unchanged |

Successful browser suites reported zero page exceptions and unexpected API calls. Negative-path fixtures deliberately return 503 responses; those existing service logs are not production failures. Backend, auth/AI/MCP services, API clients, contexts and the workout clock implementation have no changes in this extension. No dependency was installed.

Review assets live outside the repository at `%TEMP%/wellfitness-premium-motion/`: `before/`, `before-auth/`, `screens-refined/`, `auth-final/`, `onboarding-refined/`, `profile-final/`, `workout-final/`, and `motion-final/`. The gallery is `index.html`; the recording is `motion-final/motion-review.webm` (about 2.3 MB). Dark/light contact sheets were inspected along with individual new hero, meal, Coach and processing renders. Before/after main/auth captures and final captures of all seven onboarding steps are available. Full-page screenshots retain fixed navigation at its original viewport position; inspect viewport captures for actual action clearance.

Asset policy: all photography reuses the existing licensed local library and thumbnail selection; no external stock URLs, proprietary fonts or generated raster files. The original 63-photo/126-WebP library and source credits are retained. Meal photos illustrate categories rather than guessing an individual food's appearance. The Coach sphere is original code-native SVG. No new raster media files were added to the application; the review recording remains outside the repository.

Remaining limits: physical iOS/Android rendering, keyboard/screen-reader use and live provider/production OAuth were not verified. Native intrinsic disclosure animation falls back to normal disclosure behavior on unsupported browsers. Summary has no supported date picker; date-change motion applies to the existing Nutrition control. The legacy JSX smoke suite still lacks its existing Vitest/Testing Library dependencies. Backend tests were not rerun for this frontend-only extension; the earlier intermittent OAuth test gate remains recorded. No performance/scalability campaign was performed. Final user visual approval is required before any commit, push or release.
