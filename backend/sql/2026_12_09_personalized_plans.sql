-- Additive. Apply before deploying personalized planning with ddl-auto=validate/none.
-- Existing user preferences, meal entries, workouts and nutrition targets are untouched.
CREATE TABLE IF NOT EXISTS personalized_plans (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    rules_version VARCHAR(64) NOT NULL,
    preferences_json LONGTEXT NOT NULL,
    approved_json LONGTEXT NOT NULL,
    active BOOLEAN NOT NULL,
    activated_at DATETIME(6) NOT NULL,
    INDEX idx_personalized_plan_user_active (user_id, active)
) ENGINE=InnoDB;
