-- Apply before deploying AI quotas when Hibernate ddl-auto is validate/none.
-- No existing user, diet or workout data is changed.
CREATE TABLE IF NOT EXISTS ai_daily_usage (
    id VARCHAR(47) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    usage_date DATE NOT NULL,
    actions INT NOT NULL DEFAULT 0,
    input_tokens BIGINT NOT NULL DEFAULT 0,
    output_tokens BIGINT NOT NULL DEFAULT 0,
    estimated_tokens BIGINT NOT NULL DEFAULT 0,
    reserved_tokens BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_ai_daily_usage_user_date UNIQUE (user_id, usage_date)
) ENGINE=InnoDB;
