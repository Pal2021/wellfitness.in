# Historical workout import

## Inventory and conventions

Original source: `../../historical_workout_source.txt`. Parser: `generate_historical_workout_import.py`.
177 valid observations minus 11 confirmed overlaps = **166 retained**. The exclusions are the earlier Biceps Barbell Curl sequence (7), overlapping rope/rod pushdowns (2), and repeated cross-section overhead cable records (2). Genuine repeated reps within each sequence remain independent source keys. Separately excluded: five f25/f20 reps, three weights without reps; three empty exercises still receive library entries. Body measurements are not parsed.

All 166 performances have `performed_at = NULL`; six are bodyweight reps with zero external load. Thirteen unresolved exercise links remain NULL (overhead cable/rope and equipment-unspecified preacher variations). Original labels remain in each row. Confirmed aliases map to Pec Deck and Incline Barbell Press; hammer-curl and leg-curl variations stay distinct.

The user confirmed current dumbbell logging means per hand, and machine/cable logging means displayed stack weight. These can share PR/progression baselines with compatible imports. Barbell/Smith historical values exclude the bar and remain separate from total-load live records; no guessed bar mass or dumbbell multiplication is applied. Unknown conventions stay stored but do not enter automatic PR/progression comparisons. Historical bodyweight bests use reps, never a fabricated body mass or estimated 1RM.

`GET /api/prs` retains existing fields and adds `source`, `weightConvention`, `bodyweight`; historical `achievedAt` is the real `performed_at` (NULL here), not `imported_at`. `personal_records.achieved_at` stays mandatory. Compatible historical bests participate in PR display/detection; a new logged best below history does not trigger a PR banner. Historical progression is a best baseline, not a claimed previous session. Real dated sets keep precedence. Workout sessions, chronological charts, streaks, frequency and dated volume are not backfilled. Account deletion removes the new owned rows. Existing unlimited AI exemption/usage changes were preserved.

## SQL execution

1. Back up the database and test on an isolated/staging copy first. Use an explicit database connection; do not run against production as part of this task.
2. Review/apply `2026_12_24_historical_exercise_performances.sql` separately before using the new code/import. **MySQL DDL auto-commits; this schema migration is not rollback-safe.** No DDL for permanent tables is included in the transactional import.
3. From an interactive MySQL client in this directory: `SOURCE historical_workout_import.sql;`. The import uses one verified target account, user-scoped exercise visibility, deterministic catalog selection, per-user source keys and conflict checks. Keep the final **ROLLBACK** unchanged.
4. Check: verified target matches = 1, source observations = 166, matching observations = 166, undated observations = 166, unresolved links = 13, missing approved mappings = 0, source conflicts = 0. The first dry run stages 166 inserts then rolls them back. A replay after a separately authorized committed import inserts zero. Conflicting source keys block performance inserts.

No production SQL, commits, pushes or deployments were performed. Permanent import requires a later explicit decision; this task leaves the import in dry-run mode.

## Changed files

- `historical_workout_source.txt`
- `backend/sql/{2026_12_24_historical_exercise_performances.sql,historical_workout_import.sql,generate_historical_workout_import.py,test_historical_workout_import.py,verify_historical_import_mysql.py,HISTORICAL_IMPORT.md}`
- `backend/src/main/java/com/wellfitness/features/pr/{PRController.java,PRDetectionService.java,PersonalRecordQueryService.java,PersonalRecordView.java}`
- `backend/src/main/java/com/wellfitness/features/workout/ProgressiveOverloadService.java`
- `backend/src/main/java/com/wellfitness/features/workout/history/{WeightConvention.java,HistoricalExercisePerformance.java,HistoricalExercisePerformanceRepository.java,HistoricalPerformanceService.java}`
- `backend/src/main/java/com/wellfitness/features/profile/AccountDeletionService.java`
- `backend/src/test/java/com/wellfitness/features/workout/ProgressiveOverloadServiceTest.java`
- `backend/src/test/java/com/wellfitness/features/workout/history/HistoricalPerformanceIntegrationTest.java`
- `backend/src/test/java/com/wellfitness/features/profile/AccountDeletionIntegrationTest.java`
- `frontend/src/features/progress/{pages/ProgressScreen.jsx,components/PersonalRecordCard.jsx,utils/personalRecords.js,utils/personalRecords.test.js}`
- `frontend/scripts/verify_historical_prs.py`

The nine pre-existing AI exemption/usage changes remain unmodified by this task.

## Validation

- 46 relevant backend tests passed: history repository/read model, PR detection, progression precedence/fallback, account deletion, existing AI quota exemption/usage, smoke tests. Isolated H2 only.
- 42 existing/new Node tests, frontend lint/build, and `git diff --check` passed.
- Six Python parser checks and eight real MySQL checks passed. The MySQL verifier initializes a separate temporary server, tests rollback, replay, conflicts, mappings, repeats and unverified targeting, then stops it. It never connects to an existing database; committed copies are test-only and do not modify the checked-in ROLLBACK script.
- 24 headless Chrome checks passed: dark/light, 360/390/768/1440px, historical source/convention labels, nullable dates, bodyweight reps, zero page errors or account writes. Screenshots: `%TEMP%/wellfitness-historical-prs/fixture-prs-{dark,light}-390.png`.

Repeat from repository root:

```text
python -B backend/sql/generate_historical_workout_import.py
python -B -m unittest discover -s backend/sql -p "test_historical*.py"
python -B backend/sql/verify_historical_import_mysql.py
```

The MySQL verifier requires the already-installed mysql/mysqld binaries; it installs nothing. For UI verification, run Vite on `127.0.0.1:5174`, then run `python -B frontend/scripts/verify_historical_prs.py` (preinstalled Python Playwright/Chrome). No live provider responses or authenticated production data were tested. Unresolved identities and unknown load conventions require confirmation before canonical matching/comparison.
