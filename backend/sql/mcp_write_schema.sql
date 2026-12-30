-- Additive MCP write support. Apply once BEFORE deploying the write-enabled backend.
-- MySQL DDL auto-commits: back up first. This file is not run automatically.
-- Existing meal nutrition is UNKNOWN, never retroactively marked verified.
ALTER TABLE meal_entries
    ADD COLUMN nutrition_source VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE meal_entries ADD COLUMN nutrition_reference VARCHAR(200) NULL;

CREATE TABLE IF NOT EXISTS mcp_write_receipts (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    request_key VARCHAR(36) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    result_json TEXT NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT uq_mcp_write_user_request UNIQUE (user_id, request_key)
) ENGINE=InnoDB;
-- Rollback: roll back app artifacts first; retain these additive columns/table.
-- Do not purge receipts while clients may retry, or old requests could create duplicates.
