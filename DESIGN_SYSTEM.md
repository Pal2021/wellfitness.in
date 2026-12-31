# WellFitness 2.0 design system

## Nutrient Insights (Phase 13)

Nutrition keeps calories/macros first and the existing diary intact. `features/diet/styles/nutrients.css` adds compact semantic-surface nutrient cards: two columns on phones, three at 768px and five at 1200px. Vitamin symbols/progress use protein cyan; minerals use warning amber; fiber uses training; sodium exceeding its limit uses error. These are categories, not a health score. Labels and numbers retain primary/secondary text contrast. Use existing Lucide vectors and local meal photography; no new image/font/animation dependency.

Cards show the selected day's recorded intake or the average **only over days with that nutrient**. Unknown is `—`, not 0. Always show entry coverage and estimates. Sodium is a limit to stay below, never a fill-to-win goal. RDA, AI, minimum, manual tracking override and food-inclusive UL are distinct labels; a reached reference is not a clinical achievement. No combined health score or deficiency badge.

Nutrient details reuse the existing focus-trapped nutrition sheet, focus return, scroll lock, Escape and reduced-motion dismissal. History has selectable bars, a labeled date selector and a table alternative; missing days remain gaps. Current references are identified as current, not historical targets. Nutrient amount/source controls have explicit accessible names and blank values mean unknown. Quantity controls retain temporary editing drafts instead of replacing a cleared field with 1.

Reuse `MetricValue` for exact-value reveals, not invented intermediate readings. Progress enters in 800ms, card entrance in 350ms with a 60ms stagger; reduced motion removes both. No continuous animation. Diet restrictions/allergies cannot be inferred from a food name: saved-food suggestions are optional and withheld when ingredients/restrictions cannot be assessed. Source attribution is not a certification of nutritional accuracy.

Phases 1–2 establish shared tokens, primitives and the application shell. Feature screen layouts remain for later phases. The values below are WellFitness specifications inspired by Apple Fitness and Health, not Apple internal tokens.

## Semantic colors

| Role | Dark | Light |
| --- | --- | --- |
| Background | `#000000` | `#F2F2F7` |
| Surface | `#1C1C1E` | `#FFFFFF` |
| Elevated / selected | `#2C2C2E` / `#414143` | `#E5E5EA` / `#E5E5EA` |
| Primary / on-primary | `#A8FF04` / `#000000` | `#487800` / `#FFFFFF` |
| Primary / secondary text | `#FFFFFF` / `#98989D` | `#000000` / `#636366` |
| Separator | `#38383A` | `#C6C6C8` |
| Energy / training / protein | `#FA2D55` / `#A8FF04` / `#00D8E8` | `#C92349` / `#487800` / `#007D89` |
| Warning / error | `#FF9F0A` / `#FF453A` | `#A85B00` / `#C62828` |

Use semantic variables from [theme.css](frontend/src/assets/styles/theme.css). Legacy names such as `--color-primary`, `--color-bg-card`, and Tailwind's `bg-brand` remain aliases for existing screens. Tailwind 4 mappings use `@theme inline`. Do not add literal accent colors to shared components. The existing two-state appearance control persists `dark` or `light` in `wellfitness-theme`; dark is the default. A small script in `frontend/index.html` applies the saved theme before React paints.

## Typography

Font stack: `-apple-system, BlinkMacSystemFont, Inter, "Segoe UI", sans-serif`. Use the opt-in `type-*` classes in `frontend/src/assets/styles/utilities.css` as screens are redesigned. Legacy heading and body sizes remain in place.

| Style | Size / weight / line height |
| --- | --- |
| Large title | 34px / 700 / 41px; 40px on desktop |
| Section title | 28px / 700 / 34px |
| Card title | 22px / 600 / 28px |
| Headline | 17px / 600 / 22px |
| Body | 17px / 400 / 22px |
| Subheadline | 15px / 400 / 20px |
| Footnote | 13px / 400 / 18px |
| Caption | 11px / 500 / 14px |
| Large metric | 40px / 600 / 46px |

Use `tabular-numerals` for changing fitness values. Do not import proprietary Apple fonts.

## Spacing and geometry

Spacing tokens: 4, 8, 12, 16, 20, 24, 32, 40, 48px. Page padding tokens: 16px below 768px, 24px from 768–1023px, and 32px from 1024px. Card padding is 16px; card gap is 12px; section gap is 28px. Default card radius is 20px, featured card 24px, input/select 12px, bottom sheet 32px, and pill 9999px. Primary button height is 50px; minimum touch target is 44px. Navigation uses the floating bar below 1024px and the sidebar from 1024px.

## Components

- `AppButton`: primary, secondary, text/ghost, outline, AI and destructive variants; native disabled and loading behavior; pill shape and visible focus.
- `AppCard`: solid default/elevated/featured surfaces; the legacy `glass` variant now renders a solid card. Press feedback applies only when `onClick` is supplied.
- `AppInput` and `AccessibleSelect`: semantic background, 12px corners, visible focus, invalid and disabled states. Keep native form validation and existing handlers.
- `Badge`, `Skeleton`, `SectionLabel` and `app-dialog-surface` use shared tokens. Existing feature dialogs retain their layouts and focus-trap behavior until their feature phase.

## Motion and accessibility

Durations: fast 150ms, card press 180ms, standard 250ms, screen 300ms, sheet 400ms, ring 1200ms, skeleton 1500ms. Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)`. Button press is 0.96 scale; actionable card press is 0.98. The existing `prefers-reduced-motion` rule removes nonessential transitions and animations. Keep keyboard focus visible and controls at least 44px tall. New typography and motion classes are opt-in.

Contrast calculations for approved text and status pairings were at least 4.89:1; control borders against their surfaces were at least 3.13:1. Visual and assistive-technology checks still require a browser session.

Official reference: [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/), especially accessibility, color, layout and typography.

## Navigation and shell

`frontend/src/common/navigation.js` defines the four primary destinations: Summary, Workout, Nutrition and AI Coach. Training tools remain secondary sidebar links and highlight Workout. Feature routes retain their URLs and guest previews. The shell persists across feature route changes, stores scroll positions in memory, and hides primary navigation during active workout logging. Authentication and onboarding stay outside the shell.

Below 1024px, navigation floats 16px from the viewport edges (up to 480px wide) and 12px above the safe area. It is 64px high, has 44px targets, an animated selected capsule, a semantic opaque fallback, and blurred translucent material when supported. From 1024px, a 240px surface sidebar replaces it; the sidebar collapses to 72px and persists its preference in local storage. Content has a 1440px maximum width. Primary headers use 34px/40px titles and a 44px avatar; nested headers expose a back control. The avatar opens a focus-trapped profile sheet on mobile or a centered dialog on desktop.

Layer tokens are content 0, header 30, navigation 40, workout resume 50, modal 60, toast 80 and critical 100. Shell transitions use the existing motion tokens and stop under reduced motion. Feature-specific dialogs and screen headings still need their later phase updates.

Official navigation references: [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Materials](https://developer.apple.com/design/human-interface-guidelines/materials), [Navigation and search](https://developer.apple.com/design/human-interface-guidelines/navigation-and-search).

## Summary dashboard

`ActivityRings` in `frontend/src/features/dashboard/components/` is a WellFitness goal visualization, not Apple’s HealthKit Activity ring. Its SVG uses a 150×150 viewBox with radii 60/43/26 for energy intake, planned training completion and protein intake. Each ring has adjacent text and an accessible SVG description. Missing goals have no progress arc; values above a goal retain their actual number while the arc stops at 100%. Energy intake over target receives a warning label. The 1200ms initial ring animation stops under reduced motion.

Dashboard cards use solid semantic surfaces, 20px radius (24px for featured training), 16px padding and 12px gaps. The full-width goal hero has 164px rings at 390px and vertically grouped metrics beside it. Workouts and nutrition use compact paired cards, followed by image-led training, separate records and volume cards, and recent sessions. Below 340px, compact cards fall back to one column. Explanatory ring copy lives in an accessible information disclosure. Use chevrons and neutral links; lime is reserved for training values, active navigation and contextual workout controls.

Only optional cards can be hidden or reordered. The customization sheet uses the shared focus trap, checkbox visibility controls and keyboard-operable move buttons. Preferences remain stored as `wellfitness-summary-layout:<user id>` or `:guest`; goals and workout access stay visible. Empty planned workouts offer exercise setup while preserving the empty-session link.

Phase 3.1 uses the actual [iOS 26 Summary screenshot](https://help.apple.com/assets/69F8EBBDF3B89A4F6E0C704C/69F8EBC43862495245036393/en_US/163bc86fc45b8cfd53358d76e294be11.png) from [Apple’s Fitness guide](https://support.apple.com/en-gb/guide/iphone/ipha5dddb411/26/ios/26). It informed the full-width ring hero, paired metrics, concise titles and photographic training card. This direction is awaiting rendered visual review and user approval.

Isolated dev fixtures: `/dev/summary-preview.html?state=empty&theme=dark`. State options are `empty`, `populated`, `loading`, `error`, `rest`, and `no-plan`; theme is `dark` or `light`. These fixtures call no APIs and write no account data or theme preferences. They are not an application route or production build entry.

## Workout and exercise browsing (Phase 4)

Feature styles live in `frontend/src/features/workout/styles/training.css`. `TrainingHero` is a presentation component shared by Workout and training plans: a local gym photograph, 24px corners, readable scrim and 48px contextual start/resume/edit action. Empty plans offer setup and retain the existing empty-session route. The overview calendar is chronological Monday–Sunday, uses actual dates and completed sessions, and never changes the stored program.

Exercise categories come only from actual catalog muscle groups and use existing exercise images. The overview previews four categories; the library shows every available category, two columns on mobile, three on tablet and four on large desktop. Search results use compact grouped rows. Detail images preserve their aspect ratio; absent images use the existing fallback and missing instructions are stated explicitly. No Apple photography is distributed.

Plan days use selected circular indicators and grouped exercises. Tablet and desktop pair the training hero with supporting content. Search, filters, contextual actions and selectors retain keyboard focus indicators and 44px targets. Content uses semantic dark/light surfaces, restrained lime and existing motion/reduced-motion tokens. Feature sheets use React portals to render above the shell navigation, with the existing focus trap, scroll lock and pending-action behavior. Custom exercise fields use associated labels and native controls.

Visual references inspected: [Apple iOS 26 Workout screenshot](https://help.apple.com/assets/69F8EBBDF3B89A4F6E0C704C/69F8EBC43862495245036393/en_US/71e6469ad109509943527ae1a72c411e.png), [Fitness+ exercise detail screenshot](https://www.apple.com/v/apple-fitness-plus/ae/images/overview/workout_iphone__dmpgfcag8n8m_large.png), [Fitness+](https://www.apple.com/apple-fitness-plus/), [iPhone guide](https://support.apple.com/guide/iphone/welcome/ios) and [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/). The composition follows these references using WellFitness data and existing assets; it is not a pixel-identical Apple UI.
## Active workout (Phase 5)

`/workout/log` uses the existing focused shell. Feature styles are scoped in `frontend/src/features/workout/styles/session.css`: 52px elapsed time, tabular metrics, 24px photographic exercise cards, 20px solid set/rest surfaces, 12px numeric inputs and 44px controls. Single-column mobile becomes two columns at 768px. Below 360px the previous-performance column is hidden; its explicit action remains available. Missing imagery uses a compact fallback. Rest stays in document flow, clear of inputs.

`SessionExerciseHero`, `SessionSetEditor`, `SessionRestTimer`, `SessionDialog` and `WorkoutSummary` separate presentation from the logger's existing API orchestration. Saved sets have semantic checkmarks; pending controls prevent duplicate submission. Failed saves retain drafts. Optional RPE retains its validation. kg remains canonical; existing measurement preferences handle lb. Saved-set edit/delete and exercise replacement are not offered without supporting APIs.

Elapsed and rest time use timestamps and refresh on visibility/focus. Rest preferences are device-local (105 seconds by default); the existing deadline/draft keys remain compatible. Exercise editors stay mounted while switching. Completion appears only after server confirmation or a confirming readback; it shows actual duration, completed exercises/sets, volume and server-marked records. Done opens existing History. There are no sensor metrics, offline guarantees or background notifications.

Dialogs use the existing focus trap, scroll lock and focus return. Inputs have associated labels, native numeric constraints and visible focus. Save status is announced; the countdown is not announced each second. Set feedback is 200ms and summary entry 300ms, disabled under reduced motion.

References actually viewed: [Fitness+ live workout](https://www.apple.com/v/apple-fitness-plus/ae/images/overview/super_charge_watch__f76ztbcco2a2_large.jpg), [Watch metrics and completion](https://www.apple.com/v/apple-fitness-plus/ae/images/overview/boc_super_charge_watch__by204hco6yqa_large.jpg), [watchOS 26 workout guide](https://support.apple.com/en-my/guide/watch/apdd16e8761a/26/watchos/26) and [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/). These inform typography, countdown and summary composition; WellFitness uses its existing exercise assets and its own strength logger.

Isolated development entry: `/dev/workout-preview.html?state=active&theme=dark` (`start`, `active`, `rest`, `complete`; `dark`/`light`). Use a separate local origin, e.g. `127.0.0.1:5174`, to isolate account storage. Its Axios adapter intercepts every API call and simulates one-shot failure/lost responses; synthetic records never reach the backend. This is not a production route/build entry.

## Nutrition (Phase 6)

`frontend/src/features/diet/styles/nutrition.css` owns the `/diet` presentation. Keep the shell's single Nutrition heading. The compact date control precedes a dietary-energy surface with consumed, target and remaining/above-target values, followed by separate macro cards. Energy uses the energy token, protein the protein token, carbohydrates the warning token and fat secondary text. Lime is reserved for existing primary actions/navigation. Missing targets show Not set, never an invented goal.

The food diary groups Breakfast, Lunch, Dinner and Snacks in solid 20px surfaces. Each header has one contextual 44px add control; food rows open the existing editor. NutritionChart presents the selected day's actual values by meal with a nutrient selector, precise labels and a hidden data table. Missing macro values are disclosed rather than inferred. There is no history endpoint aggregation, fabricated trend, food search or calorie-to-macro conversion. Desktop pairs diary and chart; mobile stacks them.

Food/target sheets render through a body portal above navigation: 32px top corners on mobile, 24px centered desktop, focus trap/return, scroll lock, native form constraints, numeric inputs and semantic errors. Existing calorie limits, optional macros, target clearing, plan-provided targets, AI estimate validation/revision guard, suggestions and manual fallback remain. AI options use concise disclosures; editing values must not collapse the estimate panel. Respect existing reduced-motion tokens. Checked card text/accent contrast is at least 4.51:1 dark and 4.89:1 light.

References inspected: [Apple's iOS 26 Health data guide](https://support.apple.com/en-gb/guide/iphone/iphe3d379c32/26/ios/26), an actual [Dietary Energy weekly chart screenshot](https://miro.medium.com/v2/resize:fit:1400/1*q6bGlAh3h2a2Pi-epkrnPw.png) published with [this article](https://medium.com/tech-and-me/a-calorie-tracking-app-and-apple-watch-can-help-with-losing-weight-bb5dad8aa45f), and an actual [dark Nutrition category screenshot](https://canada1.discourse-cdn.com/flex011/uploads/wboston/original/2X/0/08be431c4463cee058e6ce761821aa74c561eb66.jpeg) from [a user report](https://www.community.whoop.com/t/apple-health-issues/5503). The latter is a visual reference, not an assertion about the exact iOS version. Adapt large values, muted units, compact category labels, bars and grouped rows to WellFitness data; use the approved solid backgrounds instead of the screenshot's gradient.

Development fixture: `http://127.0.0.1:5174/dev/nutrition-preview.html?state=populated&theme=dark`. Also supports `empty`, `manual` and `error`, and light theme. It restricts its origin, intercepts every Axios call, uses synthetic account/session storage and supports one-shot write failure. Never use it for real account data. It is not a production route/build entry.

## Progress and History (Phase 7)

`frontend/src/features/progress/styles/progress.css` scopes both `/progress` and `/workout/history`. Keep the shell's single route heading. Progress uses a training-activity surface with a 40px volume value, workout frequency, narrow bars and neutral segmented controls. This week/4 weeks filters only the existing four-calendar-week activity buckets; all-time workouts, backend current/best streaks and exercise history retain their own explicit scope. Existing volume, duration, estimated-1RM and measurement conversions remain unchanged. Do not add unsupported long-term trend arrows, sensor metrics or award levels.

Strength progression keeps the existing exerciseId query, exercise selector, latest-eight-session best-weight bars and all-session/set data (in an expandable group). Summary and exercise requests retain independent errors/retries. Personal record cards use an amber Lucide award, the server record, achieved date and an explicit Estimated 1RM label. No generated achievements are presented as earned records.

History groups loaded records by month, newest first, without mutating the paginated data. Counts say loaded sessions, not all-time totals. Expanding a row lazy-loads the existing set endpoint and retains retry/caching behavior. The detail summary groups actual rounded workout minutes and server volume. HistorySetTable is shared with exercise history and preserves exercise identities, set numbers, units, reps, optional RPE, saved/incomplete status and server PR indicators. Missing duration/volume stays unavailable. Cards use 20px corners, 16px padding and 12px gaps; desktop history uses two columns. Controls retain visible focus, 44px targets and reduced-motion support; charts have descriptions containing actual values.

Actual visual references inspected: [Fitness Trends screenshot](https://help.apple.com/assets/634D939C5E97521C571D4A74/634D93BB5E97521C571D4AAB/en_US/6c5da5d5467fe0c4b5263f6e902f4188.png), [Fitness monthly History screenshot](https://global.discourse-cdn.com/gozwift/original/4X/d/5/c/d5ce39e86186f3ec15aee15b8a9641f5b9af70a3.jpeg) from [this user report](https://forums.zwift.com/t/watch-os10-cycling-power/611452), and [strength workout summary screenshot](https://dslntlv9vhjr4.cloudfront.net/posts_images/ihuWMfzhOZiGH.png). These supplement [Apple's iOS 26 activity guide](https://support.apple.com/en-gb/guide/iphone/iph4c34a8a95/26/ios/26) and the existing Health reference. They establish card composition and metric hierarchy; they are not all iOS 26 captures. WellFitness displays its available strength data instead of Apple's calories, heart rate, maps or trend classifications.

Isolated read-only fixture: `http://127.0.0.1:5174/dev/progress-preview.html?screen=progress&theme=dark`. Use `screen=history`, `units=lb`, `exerciseId=fixture-row`, and `state=empty|error|summary-error|exercise-error|loading` as needed. Every Axios request is intercepted; writes are blocked. It is not a production build entry.

## Profile, settings and supporting UI (Phase 9)

`frontend/src/features/profile/styles/profile.css` scopes the existing `/profile` experience. The shell owns its single Profile heading. A neutral initials/photo identity surface uses the existing 24px featured radius. Settings use 20px solid groups, 64px rows, inset separators, restrained Lucide icons and neutral chevrons only for actionable rows. Values wrap rather than hiding long account details. At 1024px the content becomes two columns, capped at 1120px; smaller screens retain one reading column with existing page-padding tokens.

`SettingsGroup` and `SettingsItem` share group headings, footers, read-only rows and actions. Health details, training, saved personal-plan preferences, current nutrition targets, appearance/units, account and help remain in the existing route. Empty and failed values are distinct. The Nutrition section reuses `TargetEditor`; it does not recalculate targets on profile edits. No medical fields, notification permission switch, password-reset control, subscription or version number is fabricated.

`ProfileDialog` uses a body portal at the existing modal layer, 32px mobile sheet corners, 24px desktop dialog corners, shared focus trapping/return and scroll locking. Initial editable fields receive focus, pending requests prevent cancellation/double submission, and errors retain drafts. Profile forms reuse AppInput/AppButton and native selects/validation. The same foundation serves sign-out, account deletion and ChatGPT disconnect confirmations. Destructive actions still call only their existing APIs and feature guards.

Appearance uses a labeled native-semantic switch and the existing ThemeContext/local-storage key. Measurement preferences remain account-backed; edits submit canonical metric values. Minimum interactive targets are 44px. Sheet entry uses the existing 250ms motion token and becomes motionless under reduced-motion preferences. Text/accent pairings checked in both themes are at least 4.75:1; the Connected label uses the solid surface rather than the elevated light surface (which provided only 4.22:1).

Connected applications show only server-reported status, separate load failures from disconnection, and explain available read/optional-write capabilities without claiming individual granted scopes. Reconnection guidance and disconnect do not alter MCP tools, OAuth permissions, tokens, consent or backend behavior.

Actual visual references inspected: [Apple iOS 26 Health Details](https://cdsassets.apple.com/live/7WUAS350/images/health/ios-26-iphone-16-pro-health-profile-edit-health-details.png), [Health Details guide](https://support.apple.com/en-mt/guide/iphone/iph08022b194/26/ios/26), [iOS 26 appearance guide](https://support.apple.com/guide/iphone/adjust-screen-brightness-color-balance-iph60ba71065/26/ios/26) and the existing Fitness references above. Apple imagery remains outside application assets.

Repeat isolated checks: start Vite at `127.0.0.1:5174`, then run `python scripts/verify_profile.py` from `frontend`. All API traffic is intercepted and external requests blocked. No production account or AI provider is used. Captures default to `%TEMP%\wellfitness-phase9`; main pages are full-page captures and dialogs are viewport captures.


## Authentication and onboarding (Phase 10)

Authentication uses the same semantic themes: 24px grouped surfaces, 52px/12px inputs, 50px pill actions and a 34px heading. At 1024px a licensed local equipment photo accompanies the form; phone layouts prioritize inputs. OTP boxes support paste and platform code autofill, retain keyboard focus and have numeric labels. External Google UI keeps provider-owned appearance.

Onboarding retains seven steps and existing validations. Photo-backed radio cards use 64px local thumbnails, 20px surfaces and a 2px selected/focus boundary. Selection is indicated by a check and radio state as well as color. Method selection explains AI, deterministic Smart and Manual modes without changing logic. Progress and action positions survive short viewports; form content scrolls independently. Review uses real server values, optional manual fields and explicit withholding notices. Reference: [Apple onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding).

## Visual assets and final polish (Phase 11)

- `NavSymbol.jsx` owns the four original primary symbols: 24px viewBox, 1.75px round strokes, 24px mobile/22px sidebar render size. Keep text labels and `aria-current`; selected backgrounds and semantic accent icons communicate state. Selected labels use primary text for contrast. Functional Lucide controls use the same stroke, usually 16-24px inside at least 44px targets. Do not use emoji for status or navigation.
- Use the existing local, licensed WebP photo library and its source manifest. Activity/equipment photography describes the feature, not an assumed user body or meal. 64-80px thumbnails are square; exercise content retains 4:3 geometry; training banners use a 16:9 crop. Thumbnails use 12px corners and content surfaces 20/24px. Preserve the neutral unavailable-image fallback; never substitute a guessed food image.
- `public/assets/brand/image-unavailable.svg` is an original camera-off symbol with a neutral light/dark palette selected through the embedding color scheme. It replaces the legacy blue landscape graphic and retains meaningful adjacent alt text.
- Use explicit width/height, async decoding, existing small thumbnails and lazy loading for offscreen content. Dark/light content photos share their real colors. White overlaid text needs a legible scrim, not theme-dependent low-opacity text. Auth photography is a desktop accompaniment; phone forms stay compact. No extra image provider, custom font or animation dependency.
- The shell owns route headings unless the detail/guest screen has its own heading. Food details use the shared floating-navigation clearance for the sticky action and matching trailing space so it cannot hide nutrient rows. Desktop uses 24px clearance. Do not add duplicate headings to nested screens.
- Preserve existing motion/reduced-motion behavior and solid content surfaces. Summary retains meaningful goal rings, neutral non-goal metrics and limited energy/training/protein colors. Keep accessible textual chart values; do not invent unavailable measurements.

References actually inspected: [Apple HIG onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding), [iOS 26 Fitness Summary guide](https://support.apple.com/en-gb/guide/iphone/ipha5dddb411/26/ios/26) and its actual Summary screenshot, alongside the previously documented Health references. Apple screenshots are review references only and are not bundled application assets. Existing photo licenses/credits are recorded in `frontend/public/assets/SOURCES.md` and `sources.json`.

## Premium surfaces and motion (Phase 12 enhancement)

`frontend/src/assets/styles/premium.css` extends the existing system; it does not replace its tokens. Keep the canvas pure black/neutral light and content surfaces solid. Reserve low-opacity energy/protein lighting for the goal and nutrition heroes, photographic depth for training, and an abstract sphere for Coach. Supporting cards use a quiet inset edge. Glass is confined to existing navigation and modal backdrops. Accent text on lit surfaces mixes 15% primary text into the semantic accent for contrast; ring/graph colors retain their approved values.

| Interaction | Timing / treatment |
| --- | --- |
| Press / selection | Existing 150-180ms; 200ms selection feedback |
| Card / route | 350ms / 300ms; 10px entry travel, at most 90ms stagger |
| Data progress | 800ms; actual target offsets, widths and heights |
| Metric readout | 650ms keyed digit reveal, displaying the exact value throughout |
| Sheet | Existing entry; 180ms header/backdrop/Escape dismissal |
| Saved set / achievement | 800ms surface acknowledgement / 1000-1200ms check and single echo |

`MetricValue` reveals real formatted values instead of interpolating fictitious intermediate fitness readings. Missing data remains unavailable; timers and editable inputs never use this presentation. `DataArc` transitions real ring progress and preserves the owning graphic's accessible text. No animation updates account data, targets, durations or PR calculations.

Use the shared spring-like easing only for small check/selection feedback. Card hover is limited to precise pointing devices, at most 3px lift or 1.025 photo scale. Do not animate every surface continuously. Coach idle breathing ends after two cycles; orbit motion runs only while the existing request is pending. Rest pulse is limited to the final ten actual seconds. Celebrations require server-confirmed sets/records/completion; excess calorie intake is never celebrated.

Meal disclosure uses an animated grid with closed content inert and hidden from assistive technology. Native details gain intrinsic-size transitions where supported and retain normal behavior elsewhere. `useMotionClose` preserves the existing dialog focus trap/return, pending guard and scroll lock during brief dismissal; explicit save/cancel handlers retain their existing behavior.

Reduced motion removes nonessential animation, renders arcs at their actual target and dismisses sheets immediately. State labels, numeric text, focus indicators and all actions remain available. No streaming UI is simulated: Coach's current API delivers a complete answer. Summary has no supported date picker; existing Nutrition date controls get the date-change transition.

Photography remains the existing licensed local WebP library, including its small thumbnails. Meal-header photographs illustrate categories, not the user's logged food. The new Coach sphere is original SVG, with unique gradient IDs and no image/network dependency. No animation package, font, external stock request or generated raster asset was added.

References: [Apple Fitness+ imagery/composition](https://www.apple.com/apple-fitness-plus/), [Apple HIG motion](https://developer.apple.com/design/human-interface-guidelines/motion), and [WHOOP Strength Trainer](https://www.whoop.com/au/en/thelocker/introducing-strength-trainer-a-new-way-to-quantify-the-impact-of-your-strength-training/). These inform hierarchy and feedback; their assets and unsupported sensor metrics are not included in WellFitness.
