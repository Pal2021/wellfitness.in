-- Phase 13. Apply once before deploying the backend. No historical backfill or DML.
-- MySQL DDL commits implicitly: test on a staging copy and take a normal backup first.
ALTER TABLE meal_entries ADD COLUMN nutrients_json LONGTEXT NULL;
CREATE TABLE nutrient_preferences (
    user_id VARCHAR(36) NOT NULL PRIMARY KEY,
    age INT NULL,
    reference_sex VARCHAR(16) NOT NULL,
    reference_standard VARCHAR(24) NOT NULL,
    life_stage VARCHAR(40) NOT NULL,
    food_suggestions_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    overrides_json LONGTEXT NULL,
    reference_version VARCHAR(64) NOT NULL
);
-- Non-destructive rollback: redeploy the previous backend; retain these unused fields/table.
-- Do not drop columns/tables containing user data as part of rollback.
