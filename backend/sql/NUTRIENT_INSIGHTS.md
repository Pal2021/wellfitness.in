# Nutrient insights (Phase 13)

## Deployment

1. Back up through the existing MySQL process. Test `2026_12_31_nutrient_insights.sql` on staging.
2. Apply its additive DDL once, before deploying the backend. MySQL DDL commits implicitly; the script has not been executed against production.
3. Deploy backend, then frontend. Optional server-only `USDA_FDC_API_KEY` enables free FoodData Central search. Without a key, saved foods, Open Food Facts, manual entry and configured AI estimates remain available. Never put the key in a `VITE_*` variable.
4. Verify macro-only meal creation, nutrient save/edit/delete, OAuth meal replay and a second account's isolation using test accounts.
5. Roll back application artifacts if needed; leave additive columns/table intact. Do not delete recorded nutrient data.

## Storage and contracts

`meal_entries.nutrients_json` is a nullable map of the ten allowlisted nutrient definitions in `Nutrient.java`. Amounts are consumed-serving totals, normalized to g/mg/mcg, with up to six decimal places, source enum and optional reference. Null/omitted amounts are unknown; explicit zero is measured/reported zero. Existing macros and rows are unchanged. Existing requests without the new map still work; changing food identity or serving without supplying nutrients clears stale micronutrients. An explicit empty map clears them. Other omitted-field edits preserve them.

`nutrient_preferences` stores user-owned reference selection, current stated age, reference sex, life stage, overrides and reference version. Country/reference is explicitly selected, never inferred from domain, units or IP. Existing planning age/sex/safety context prefill settings; review them if out of date. Specialist planning flags cannot be overridden by setting a normal life stage here.

Entry coverage means known nutrient entries / logged meals. It cannot establish that every food was logged. Averages divide recorded totals by days having that nutrient; unlogged days are never zero-filled. Historical target comparisons use **current** references, not reconstructed historical prescriptions. Below-reference counts describe covered logged days only, not clinical inadequacy. Sodium is always a limit. No combined health score, diagnosis or automatic supplement recommendation.

## Sources and target boundaries

- [ICMR-NIN 2020 brief note](https://nin.res.in/rdabook/brief_note.pdf), tables 3–4: adult RDA tracking reference for explicitly selected Indian adults 19–59. Vitamin D 600 IU = 15 mcg. RDA is not used to diagnose inadequacy or prescribe an individual menu; NIN discusses EAR use for planning. Older Indian cohorts, children, unspecified sex/life stage and specialist contexts receive no automatic target.
- [NASEM DRI tables](https://www.ncbi.nlm.nih.gov/books/NBK545442/), [NIH ODS](https://ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx): explicitly selected US adult RDA/AI references, age bands and food-inclusive ULs. Supplemental-only magnesium UL is deliberately not applied to food. ULs have separate source labels; they are never intake goals. B12, food magnesium, potassium and fiber have no invented UL.
- [WHO sodium/potassium guidance](https://www.who.int/news/item/31-01-2013-who-issues-new-guidance-on-dietary-salt-and-potassium): sodium less than 2000 mg/day, Indian fallback potassium minimum 3510 mg/day. [WHO 2023 carbohydrate guideline](https://www.who.int/publications/i/item/9789240073593): food fiber minimum 25 g/day for adults.
- [USDA API](https://fdc.nal.usda.gov/api-guide/): optional free key, public-domain composition data. Explicit food/preparation selection and gram scaling; no automatic fuzzy-name matching. Quotas and provider availability apply.
- [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/): existing product search/barcodes, attributed DATABASE values, not laboratory verification or a claim that every value appears on the label. `_100g` masses are normalized grams; do not multiply using original label `*_unit`. Missing sodium is not filled from salt. Preserve existing provider licensing/attribution.
- IFCT is evaluated but **not copied or bundled**: reuse permission for the protected tables has not been established. Indian mixed dishes use user-selected ingredients/cooked-food matches or explicitly labeled existing AI estimates, not fabricated canonical recipes.
- PRODUCT_LABEL and USER_PROVIDED values are user assertions unless obtained through an actual trusted server lookup. Source attribution does not certify nutritional accuracy. AI estimates use the existing metered request, not an extra paid call; review before saving. Recipe totals omit a nutrient if any ingredient lacks it.

No historical backfill. No new photo-recognition endpoint is invented: the existing module supports text, barcode, saved foods and manual entry, not food-photo uploads.

## REST, Coach and MCP

- Existing `/api/diet/entries` POST/PUT accept optional `nutrients`; day/recent-entry responses return the same saved map. Macro-only clients retain their fields and calculations.
- `GET /api/diet/nutrients?start=YYYY-MM-DD&end=YYYY-MM-DD` accepts 1–31 inclusive days; returns definitions, normalized units, recorded totals/averages, coverage, current references, nullable daily history and top eight contributors per nutrient.
- `GET/PUT /api/diet/nutrients/settings` is scoped exclusively to the authenticated account. Request-supplied user IDs are ignored. Overrides cannot raise sodium above the WHO ceiling or exceed a known food-inclusive UL. Account deletion removes these settings through the existing deletion service; its disabled-by-default switch remains unchanged.
- `GET /api/diet/foods?query=...` uses optional USDA lookup, fixed HTTPS host, bounded results/body/timeouts and server-only credentials. No AI call.
- Existing Coach diet tools receive compact actual nutrient context, reference types, recorded-day averages, completeness and contributors. Existing quotas/account exemption and provider calls are preserved; larger context/output can increase token use within existing quotas.
- Existing MCP `get_diet_history` accepts optional `include_nutrients:true` for 1–31 days. Macro-only longer ranges still work. It returns compact summaries and current references, not personal settings or account IDs. Existing meal add/update tools accept optional nutrient objects. Unknown is omitted or `amount:null`; numeric amount + g/mg/mcg unit are required. Unverified writes can only attribute AI_ESTIMATED, USER_PROVIDED or UNKNOWN. VERIFIED_PRODUCT fetches available micronutrients server-side and rejects overrides. Nutrition read/write scopes, account resolution and transactional receipts remain in force. Nested argument keys are canonicalized for idempotency.
- Enrich an existing meal through `update_meal_entry` and its entry ID, not a second add. Micros are stored on that same row; calories are never incremented separately.
- Saved-food portion suggestions require explicit confirmation of no allergies/exclusions, supported adult references, a current-day calorie budget and an actual recorded nutrient gap. Existing nontrivial planning dietary restrictions/specialist context suppress suggestions because saved food names do not establish ingredients. Portions are alternatives, capped at one saved serving, the gap, calorie budget and known nutrient limits. Numeric suggestions for restricted diets need reliable ingredient/allergen metadata; this is a documented limitation, not an inferred safe ingredient list.
