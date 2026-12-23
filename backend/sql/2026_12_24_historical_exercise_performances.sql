-- SCHEMA MIGRATION ONLY. MySQL DDL auto-commits and is NOT a rollback dry run.
-- Review/apply separately on a backed-up database before running the DML import.
-- No sessions, set history, dated PRs or metrics are backfilled by this schema.
CREATE TABLE IF NOT EXISTS historical_exercise_performances (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    exercise_id VARCHAR(36) NULL,
    original_exercise_name VARCHAR(100) NOT NULL,
    weight_kg DECIMAL(6,2) NOT NULL,
    reps INT NOT NULL,
    bodyweight BOOLEAN NOT NULL,
    weight_convention VARCHAR(32) NOT NULL,
    performed_at DATETIME(6) NULL,
    source_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    imported_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT uq_historical_user_source UNIQUE (user_id, source_key),
    INDEX idx_historical_user_exercise (user_id, exercise_id),
    CONSTRAINT fk_historical_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_historical_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE SET NULL,
    CONSTRAINT chk_historical_reps CHECK (reps > 0),
    CONSTRAINT chk_historical_convention CHECK (weight_convention IN
        ('TOTAL_LOAD', 'DUMBBELL_PER_HAND', 'BARBELL_PLATES_ONLY', 'MACHINE_STACK', 'BODYWEIGHT', 'UNKNOWN')),
    CONSTRAINT chk_historical_weight CHECK (
        (bodyweight = TRUE AND weight_kg = 0 AND weight_convention = 'BODYWEIGHT') OR
        (bodyweight = FALSE AND weight_kg > 0 AND weight_convention <> 'BODYWEIGHT'))
) ENGINE=InnoDB;
