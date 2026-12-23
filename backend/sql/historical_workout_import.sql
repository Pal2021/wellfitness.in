-- Historical workout import: exercise mappings plus undated performance observations.
-- Prerequisite: separately reviewed 2026_12_24_historical_exercise_performances.sql.
-- MySQL schema DDL auto-commits; it is deliberately excluded from this dry-run import.
--
-- Source: ../../historical_workout_source.txt. Regenerate/check the data block with
-- python backend/sql/generate_historical_workout_import.py [--write].
-- Inventory: 177 valid observations minus 11 confirmed overlaps = 166 observations.
-- Both hammer-curl variations and all genuine repetitions within sequences remain.
-- Parsed weights as kg; dumbbells are per hand and barbell values exclude the bar.
-- Machine/cable values are retained as recorded; BW means bodyweight.
-- Five f25/f20 observations and three weights without repetitions are skipped.
-- Unknown-repetition/no-performance entries are
-- retained in the exercise specs where their identity is not ambiguous.
--
-- Run in a dedicated MySQL session. Review every pre/post query. The script ends
-- with ROLLBACK by default. Replace that final statement with COMMIT only after
-- confirming the verified target account and accepted exercise additions.

START TRANSACTION;

SET @target_email = 'prashantpal200013@gmail.com';
SET @target_user_id = NULL;

SELECT COUNT(*) AS verified_target_matches
FROM users
WHERE LOWER(email) = LOWER(@target_email)
  AND email_verified = 1;

SET @target_user_id = (
    SELECT CASE WHEN COUNT(*) = 1 THEN MAX(id) ELSE NULL END
    FROM users WHERE LOWER(email) = LOWER(@target_email) AND email_verified = 1
);
-- Serialize concurrent imports for this account. Missing/ambiguous identity prevents writes.
SELECT id FROM users WHERE id = @target_user_id FOR UPDATE;

SELECT @target_email AS target_email, @target_user_id AS verified_target_user_id;

DROP TEMPORARY TABLE IF EXISTS wf_historical_exercise_specs;
CREATE TEMPORARY TABLE wf_historical_exercise_specs (
    requested_name VARCHAR(100) NOT NULL,
    existing_match_name VARCHAR(100) NOT NULL,
    muscle_group VARCHAR(50) NOT NULL,
    equipment VARCHAR(50) NOT NULL,
    pending_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
    confirmation_note VARCHAR(255),
    PRIMARY KEY (requested_name)
) ENGINE=InnoDB;

INSERT INTO wf_historical_exercise_specs
    (requested_name, existing_match_name, muscle_group, equipment, pending_confirmation, confirmation_note)
VALUES
    ('Incline Dumbbell Press', 'Incline DB Press', 'CHEST', 'DUMBBELL', FALSE, NULL),
    ('Flat Dumbbell Press', 'Flat Dumbbell Press', 'CHEST', 'DUMBBELL', FALSE, NULL),
    ('Incline Barbell Press', 'Incline Barbell Press', 'CHEST', 'BARBELL', FALSE, NULL),
    ('Machine Chest Fly', 'Pec Deck', 'CHEST', 'MACHINE', FALSE, 'Confirmed alias of Pec Deck.'),
    ('Machine Chest Press', 'Machine Chest Press', 'CHEST', 'MACHINE', FALSE, NULL),
    ('Incline Barbell Bench Press', 'Incline Barbell Press', 'CHEST', 'BARBELL', FALSE, 'Confirmed alias of Incline Barbell Press.'),
    ('Flat Barbell Bench Press', 'Barbell Bench Press', 'CHEST', 'BARBELL', FALSE, NULL),
    ('EZ Barbell Skull Crusher', 'EZ Barbell Skull Crusher', 'TRICEPS', 'BARBELL', FALSE, NULL),
    ('Triceps Rope Pushdown', 'Triceps Rope Pushdown', 'TRICEPS', 'CABLE', FALSE, NULL),
    ('Triceps Straight Bar Pushdown', 'Triceps Straight Bar Pushdown', 'TRICEPS', 'CABLE', FALSE, NULL),
    ('Overhead Cable Extension', 'Overhead Cable Extension', 'TRICEPS', 'CABLE', TRUE, 'Confirm identity relative to Overhead Rope Extension.'),
    ('Overhead Cable Upper Bar Extension', 'Overhead Cable Upper Bar Extension', 'TRICEPS', 'CABLE', FALSE, NULL),
    ('Overhead Rope Extension', 'Overhead Rope Extension', 'TRICEPS', 'CABLE', TRUE, 'Confirm identity relative to Overhead Cable Extension.'),
    ('Pull-ups', 'Pull-up', 'BACK', 'BODYWEIGHT', FALSE, NULL),
    ('Lat Pulldown', 'Lat Pulldown', 'BACK', 'CABLE', FALSE, NULL),
    ('Chest-Supported Machine Cable Row', 'Chest-Supported Machine Cable Row', 'BACK', 'CABLE', FALSE, NULL),
    ('Lat Pullover', 'Lat Pullover', 'BACK', '', FALSE, NULL),
    ('Wide Grip Row', 'Wide Grip Row', 'BACK', '', FALSE, NULL),
    ('Chest-Supported Single Cable Row', 'Chest-Supported Single Cable Row', 'BACK', 'CABLE', FALSE, NULL),
    ('Barbell Curl', 'Barbell Curl', 'BICEPS', 'BARBELL', FALSE, NULL),
    ('Incline Dumbbell Curl', 'Incline DB Curl', 'BICEPS', 'DUMBBELL', FALSE, NULL),
    ('Barbell Preacher Curl', 'Preacher Curl', 'BICEPS', 'BARBELL', FALSE, 'Explicit barbell variation; seeded Preacher Curl uses BARBELL equipment.'),
    ('Bayesian Cable Curl', 'Bayesian Cable Curl', 'BICEPS', 'CABLE', FALSE, NULL),
    ('Rope Hammer Curl', 'Rope Hammer Curl', 'BICEPS', 'CABLE', FALSE, 'Confirmed distinct from Machine Hammer Curl.'),
    ('Dumbbell Curl', 'Dumbbell Curl', 'BICEPS', 'DUMBBELL', FALSE, NULL),
    ('Machine Hammer Curl', 'Machine Hammer Curl', 'BICEPS', 'MACHINE', FALSE, 'Confirmed distinct from Rope Hammer Curl.'),
    ('Dumbbell Hammer Curl', 'Dumbbell Hammer Curl', 'BICEPS', 'DUMBBELL', FALSE, NULL),
    ('Preacher Curl (Equipment Unspecified)', 'Preacher Curl (Equipment Unspecified)', 'BICEPS', '', TRUE, 'Confirm mapping relative to Barbell Preacher Curl.'),
    ('Preacher Hammer Curl', 'Preacher Hammer Curl', 'BICEPS', '', TRUE, 'Equipment unspecified; retain original source identity.'),
    ('Dumbbell Preacher Curl', 'Dumbbell Preacher Curl', 'BICEPS', 'DUMBBELL', FALSE, NULL),
    ('Smith Machine Squat', 'Smith Machine Squat', 'LEGS', 'SMITH MACHINE', FALSE, NULL),
    ('Seated Leg Curl Machine', 'Seated Leg Curl Machine', 'LEGS', 'MACHINE', FALSE, 'Confirmed distinct from Hamstring Machine.'),
    ('Hamstring Machine', 'Hamstring Machine', 'LEGS', 'MACHINE', FALSE, 'Confirmed distinct from Seated Leg Curl Machine.'),
    ('Overhead Dumbbell Press', 'Overhead Dumbbell Press', 'SHOULDERS', 'DUMBBELL', FALSE, NULL),
    ('Overhead Machine Press', 'Overhead Machine Press', 'SHOULDERS', 'MACHINE', FALSE, NULL),
    ('Dumbbell Lateral Raise', 'Lateral Raise', 'SHOULDERS', 'DUMBBELL', FALSE, NULL),
    ('Reverse Pec Deck Machine', 'Reverse Pec Deck Machine', 'SHOULDERS', 'MACHINE', FALSE, NULL),
    ('Face Pull', 'Face Pull', 'SHOULDERS', 'CABLE', FALSE, NULL),
    ('Shrugs', 'Shrugs', 'SHOULDERS', 'DUMBBELL', FALSE, NULL);

DROP TEMPORARY TABLE IF EXISTS wf_historical_observations;
CREATE TEMPORARY TABLE wf_historical_observations (
    source_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    requested_name VARCHAR(100) NOT NULL,
    original_exercise_name VARCHAR(100) NOT NULL,
    weight_kg DECIMAL(6,2) NOT NULL,
    reps INT NOT NULL,
    bodyweight BOOLEAN NOT NULL,
    weight_convention VARCHAR(32) NOT NULL
) ENGINE=InnoDB;

-- BEGIN GENERATED HISTORICAL OBSERVATIONS
-- {"exercises_without_performances": 3, "flagged_reps_skipped": 5, "overlaps_removed": 11, "raw_valid": 177, "retained": 166, "weights_without_reps_skipped": 3}
INSERT INTO wf_historical_observations
    (source_key, requested_name, original_exercise_name, weight_kg, reps, bodyweight, weight_convention)
VALUES
    ('wf-history-v1:chest:incline-dumbbell-press:1:1:1', 'Incline Dumbbell Press', 'Incline dumbbell press', 20, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:1:2', 'Incline Dumbbell Press', 'Incline dumbbell press', 20, 12, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:1:3', 'Incline Dumbbell Press', 'Incline dumbbell press', 20, 11, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:1:4', 'Incline Dumbbell Press', 'Incline dumbbell press', 20, 8, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:2:1', 'Incline Dumbbell Press', 'Incline dumbbell press', 22.5, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:2:2', 'Incline Dumbbell Press', 'Incline dumbbell press', 22.5, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-dumbbell-press:1:2:3', 'Incline Dumbbell Press', 'Incline dumbbell press', 22.5, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:1:1', 'Flat Dumbbell Press', 'Flat dumbbell press', 20, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:2:1', 'Flat Dumbbell Press', 'Flat dumbbell press', 22.5, 6, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:2:2', 'Flat Dumbbell Press', 'Flat dumbbell press', 22.5, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:2:3', 'Flat Dumbbell Press', 'Flat dumbbell press', 22.5, 8, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:2:4', 'Flat Dumbbell Press', 'Flat dumbbell press', 22.5, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:2:5', 'Flat Dumbbell Press', 'Flat dumbbell press', 22.5, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:3:1', 'Flat Dumbbell Press', 'Flat dumbbell press', 25, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:3:2', 'Flat Dumbbell Press', 'Flat dumbbell press', 25, 8, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:flat-dumbbell-press:1:3:3', 'Flat Dumbbell Press', 'Flat dumbbell press', 25, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:chest:incline-barbell-press:1:1:1', 'Incline Barbell Press', 'Incline barbell press', 30, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-press:1:2:1', 'Incline Barbell Press', 'Incline barbell press', 40, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:machine-chest-fly:1:1:1', 'Machine Chest Fly', 'Machine chest fly', 66, 7, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:1:1', 'Incline Barbell Bench Press', 'Incline barbell bench press', 25, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:1:2', 'Incline Barbell Bench Press', 'Incline barbell bench press', 25, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:1:3', 'Incline Barbell Bench Press', 'Incline barbell bench press', 25, 13, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:1:4', 'Incline Barbell Bench Press', 'Incline barbell bench press', 25, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:1', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:2', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:3', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:4', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:5', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:6', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:7', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:8', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:2:9', 'Incline Barbell Bench Press', 'Incline barbell bench press', 30, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:3:1', 'Incline Barbell Bench Press', 'Incline barbell bench press', 35, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:incline-barbell-bench-press:1:3:2', 'Incline Barbell Bench Press', 'Incline barbell bench press', 35, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:flat-barbell-bench-press:1:1:1', 'Flat Barbell Bench Press', 'Flat barbell bench press', 30, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:flat-barbell-bench-press:1:2:1', 'Flat Barbell Bench Press', 'Flat barbell bench press', 35, 9, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:chest:flat-barbell-bench-press:1:3:1', 'Flat Barbell Bench Press', 'Flat barbell bench press', 40, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:triceps:skull-crusher-ez-barbell:1:1:1', 'EZ Barbell Skull Crusher', 'Skull crusher EZ barbell', 3.75, 14, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:triceps:skull-crusher-ez-barbell:1:2:1', 'EZ Barbell Skull Crusher', 'Skull crusher EZ barbell', 5, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:triceps:skull-crusher-ez-barbell:1:2:2', 'EZ Barbell Skull Crusher', 'Skull crusher EZ barbell', 5, 13, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:triceps:overhead-cable:1:1:1', 'Overhead Cable Extension', 'Overhead cable', 20, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:triceps:overhead-cable:1:2:1', 'Overhead Cable Extension', 'Overhead cable', 25, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:pull-ups:1:1:1', 'Pull-ups', 'Pull-ups', 0, 9, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:pull-ups:1:1:2', 'Pull-ups', 'Pull-ups', 0, 10, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:pull-ups:1:1:3', 'Pull-ups', 'Pull-ups', 0, 10, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:pull-ups:1:1:4', 'Pull-ups', 'Pull-ups', 0, 12, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:pull-ups:1:1:5', 'Pull-ups', 'Pull-ups', 0, 13, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:pull-ups:1:1:6', 'Pull-ups', 'Pull-ups', 0, 9, TRUE, 'BODYWEIGHT'),
    ('wf-history-v1:back:lat-pulldown:1:1:1', 'Lat Pulldown', 'Lat pulldown', 55, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pulldown:1:1:2', 'Lat Pulldown', 'Lat pulldown', 55, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pulldown:1:1:3', 'Lat Pulldown', 'Lat pulldown', 55, 12, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pulldown:1:2:1', 'Lat Pulldown', 'Lat pulldown', 60, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pulldown:1:2:2', 'Lat Pulldown', 'Lat pulldown', 60, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pulldown:1:3:1', 'Lat Pulldown', 'Lat pulldown', 61, 8, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:chest-support-machine-cable-row:1:1:1', 'Chest-Supported Machine Cable Row', 'Chest support machine cable row', 36, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:chest-support-machine-cable-row:1:2:1', 'Chest-Supported Machine Cable Row', 'Chest support machine cable row', 43, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:lat-pullover:1:1:1', 'Lat Pullover', 'Lat pullover', 35, 11, FALSE, 'UNKNOWN'),
    ('wf-history-v1:back:lat-pullover:1:2:1', 'Lat Pullover', 'Lat pullover', 35, 13, FALSE, 'UNKNOWN'),
    ('wf-history-v1:back:lat-pullover:1:3:1', 'Lat Pullover', 'Lat pullover', 40, 10, FALSE, 'UNKNOWN'),
    ('wf-history-v1:back:wide-grip-row:1:1:1', 'Wide Grip Row', 'Wide grip row', 45, 9, FALSE, 'UNKNOWN'),
    ('wf-history-v1:back:chest-support-machine-single-cable:1:1:1', 'Chest-Supported Single Cable Row', 'Chest support machine single cable', 43, 12, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:chest-support-machine-single-cable:1:1:2', 'Chest-Supported Single Cable Row', 'Chest support machine single cable', 43, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:chest-support-machine-single-cable:1:2:1', 'Chest-Supported Single Cable Row', 'Chest support machine single cable', 50, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:back:chest-support-machine-single-cable:1:2:2', 'Chest-Supported Single Cable Row', 'Chest support machine single cable', 50, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:incline-dumbbell-curl:1:1:1', 'Incline Dumbbell Curl', 'Incline dumbbell curl', 7.5, 14, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:biceps:barbell-preacher-curl:1:1:1', 'Barbell Preacher Curl', 'Barbell preacher curl', 10, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:biceps:barbell-preacher-curl:1:1:2', 'Barbell Preacher Curl', 'Barbell preacher curl', 10, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:biceps:barbell-preacher-curl:1:2:1', 'Barbell Preacher Curl', 'Barbell preacher curl', 13.5, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:biceps:barbell-preacher-curl:1:2:2', 'Barbell Preacher Curl', 'Barbell preacher curl', 13.5, 14, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:biceps:barbell-preacher-curl:1:2:3', 'Barbell Preacher Curl', 'Barbell preacher curl', 13.5, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:biceps:bayesian-cable-curl:1:1:1', 'Bayesian Cable Curl', 'Bayesian cable curl', 15, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:rope-hammer-curl:1:1:1', 'Rope Hammer Curl', 'Rope hammer curl', 30, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:rope-hammer-curl:1:1:2', 'Rope Hammer Curl', 'Rope hammer curl', 30, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:rope-hammer-curl:1:1:3', 'Rope Hammer Curl', 'Rope hammer curl', 30, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:rope-hammer-curl:1:2:1', 'Rope Hammer Curl', 'Rope hammer curl', 35, 13, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:biceps:rope-hammer-curl:1:3:1', 'Rope Hammer Curl', 'Rope hammer curl', 40, 12, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:1:1', 'Smith Machine Squat', 'Smith squat (front thigh)', 50, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:1:2', 'Smith Machine Squat', 'Smith squat (front thigh)', 50, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:1', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 6, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:2', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:3', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:4', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:5', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 9, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:6', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:2:7', 'Smith Machine Squat', 'Smith squat (front thigh)', 60, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:3:1', 'Smith Machine Squat', 'Smith squat (front thigh)', 65, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:3:2', 'Smith Machine Squat', 'Smith squat (front thigh)', 65, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:3:3', 'Smith Machine Squat', 'Smith squat (front thigh)', 65, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:4:1', 'Smith Machine Squat', 'Smith squat (front thigh)', 70, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:4:2', 'Smith Machine Squat', 'Smith squat (front thigh)', 70, 9, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:4:3', 'Smith Machine Squat', 'Smith squat (front thigh)', 70, 10, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:smith-squat-front-thigh:1:5:1', 'Smith Machine Squat', 'Smith squat (front thigh)', 80, 6, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:legs:seated-leg-curl-machine:1:1:1', 'Seated Leg Curl Machine', 'Seated leg curl machine', 50, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:seated-leg-curl-machine:1:2:1', 'Seated Leg Curl Machine', 'Seated leg curl machine', 57, 12, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:seated-leg-curl-machine:1:2:2', 'Seated Leg Curl Machine', 'Seated leg curl machine', 57, 13, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:hamstring-machine:1:1:1', 'Hamstring Machine', 'Hamstring machine', 36, 8, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:hamstring-machine:1:1:2', 'Hamstring Machine', 'Hamstring machine', 36, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:hamstring-machine:1:1:3', 'Hamstring Machine', 'Hamstring machine', 36, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:legs:hamstring-machine:1:2:1', 'Hamstring Machine', 'Hamstring machine', 40, 7, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:1', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 13, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:2', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 14, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:3', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 13, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:4', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 11, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:5', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 13, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:6', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 14, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:7', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 13, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:1:8', 'Overhead Dumbbell Press', 'Overhead dumbbell', 17.5, 14, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:1', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 6, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:2', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:3', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 8, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:4', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:5', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:6', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:7', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:8', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 9, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:2:9', 'Overhead Dumbbell Press', 'Overhead dumbbell', 20, 12, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-dumbbell:1:3:1', 'Overhead Dumbbell Press', 'Overhead dumbbell', 22.5, 6, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:overhead-machine-press:1:1:1', 'Overhead Machine Press', 'Overhead machine press', 36, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:lateral-dumbbell-raise:1:1:1', 'Dumbbell Lateral Raise', 'Lateral dumbbell raise', 5, 15, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:shoulders:reverse-pec-deck-machine:1:1:1', 'Reverse Pec Deck Machine', 'Reverse pec deck machine', 35, 13, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:reverse-pec-deck-machine:1:1:2', 'Reverse Pec Deck Machine', 'Reverse pec deck machine', 35, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:reverse-pec-deck-machine:1:2:1', 'Reverse Pec Deck Machine', 'Reverse pec deck machine', 40, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:reverse-pec-deck-machine:1:3:1', 'Reverse Pec Deck Machine', 'Reverse pec deck machine', 45, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:shoulders:face-pull:1:1:1', 'Face Pull', 'Face pull', 25, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:barbell-preacher-curl:1:1:1', 'Barbell Preacher Curl', 'Barbell preacher curl', 13, 9, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:machine-ohp:1:1:1', 'Overhead Machine Press', 'Machine OHP', 50, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:dumbbell-curl:1:1:1', 'Dumbbell Curl', 'Dumbbell curl', 12.5, 12, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:arms:dumbbell-curl:1:2:1', 'Dumbbell Curl', 'Dumbbell curl', 15, 10, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:arms:barbell-curl:1:1:1', 'Barbell Curl', 'Barbell curl', 20, 13, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:1:2', 'Barbell Curl', 'Barbell curl', 20, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:1:3', 'Barbell Curl', 'Barbell curl', 20, 13, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:1:4', 'Barbell Curl', 'Barbell curl', 20, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:1:5', 'Barbell Curl', 'Barbell curl', 20, 14, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:1', 'Barbell Curl', 'Barbell curl', 25, 7, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:2', 'Barbell Curl', 'Barbell curl', 25, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:3', 'Barbell Curl', 'Barbell curl', 25, 12, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:4', 'Barbell Curl', 'Barbell curl', 25, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:5', 'Barbell Curl', 'Barbell curl', 25, 8, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:6', 'Barbell Curl', 'Barbell curl', 25, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:7', 'Barbell Curl', 'Barbell curl', 25, 9, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:barbell-curl:1:2:8', 'Barbell Curl', 'Barbell curl', 25, 11, FALSE, 'BARBELL_PLATES_ONLY'),
    ('wf-history-v1:arms:dumbbell-curl:2:1:1', 'Dumbbell Curl', 'Dumbbell curl', 12.5, 15, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:arms:dumbbell-curl:2:2:1', 'Dumbbell Curl', 'Dumbbell curl', 15, 6, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:arms:rope-pushdown:1:1:1', 'Triceps Rope Pushdown', 'Rope pushdown', 15.9, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:rope-pushdown:1:2:1', 'Triceps Rope Pushdown', 'Rope pushdown', 18.1, 14, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:triceps-rod-pushdown:1:1:1', 'Triceps Straight Bar Pushdown', 'Triceps rod pushdown', 15.9, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:triceps-rod-pushdown:1:2:1', 'Triceps Straight Bar Pushdown', 'Triceps rod pushdown', 19.4, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:overhead-rope:1:1:1', 'Overhead Rope Extension', 'Overhead rope', 30, 13, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:preacher-curl:1:1:1', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 15, 13, FALSE, 'UNKNOWN'),
    ('wf-history-v1:arms:preacher-curl:1:1:2', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 15, 14, FALSE, 'UNKNOWN'),
    ('wf-history-v1:arms:preacher-curl:1:4:1', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 20, 8, FALSE, 'UNKNOWN'),
    ('wf-history-v1:arms:preacher-curl:1:4:2', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 20, 8, FALSE, 'UNKNOWN'),
    ('wf-history-v1:arms:preacher-curl:1:4:3', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 20, 10, FALSE, 'UNKNOWN'),
    ('wf-history-v1:arms:machine-hammer-curl:1:1:1', 'Machine Hammer Curl', 'Machine hammer curl', 30, 9, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:machine-hammer-curl:1:1:2', 'Machine Hammer Curl', 'Machine hammer curl', 30, 10, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:machine-hammer-curl:1:1:3', 'Machine Hammer Curl', 'Machine hammer curl', 30, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:machine-hammer-curl:1:2:1', 'Machine Hammer Curl', 'Machine hammer curl', 35, 13, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:machine-hammer-curl:1:3:1', 'Machine Hammer Curl', 'Machine hammer curl', 40, 12, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:bayesian-curls:1:1:1', 'Bayesian Cable Curl', 'Bayesian curls', 15, 6, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:arms:bayesian-curls:1:1:2', 'Bayesian Cable Curl', 'Bayesian curls', 15, 11, FALSE, 'MACHINE_STACK'),
    ('wf-history-v1:additional-records:dumbbell-hammer-curl:1:1:1', 'Dumbbell Hammer Curl', 'Dumbbell hammer curl', 12.5, 7, FALSE, 'DUMBBELL_PER_HAND'),
    ('wf-history-v1:additional-records:preacher-curl:1:1:1', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 10, 14, FALSE, 'UNKNOWN'),
    ('wf-history-v1:additional-records:preacher-curl:1:2:1', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 15, 8, FALSE, 'UNKNOWN'),
    ('wf-history-v1:additional-records:preacher-curl:1:2:2', 'Preacher Curl (Equipment Unspecified)', 'Preacher curl', 15, 9, FALSE, 'UNKNOWN'),
    ('wf-history-v1:additional-records:preacher-hammer-curl:1:1:1', 'Preacher Hammer Curl', 'Preacher hammer curl', 10, 8, FALSE, 'UNKNOWN'),
    ('wf-history-v1:additional-records:preacher-hammer-curl:1:1:2', 'Preacher Hammer Curl', 'Preacher hammer curl', 10, 9, FALSE, 'UNKNOWN');
SET @expected_observations = 166;
-- END GENERATED HISTORICAL OBSERVATIONS
-- MySQL temporary tables cannot be read twice in the same query.
SET @staged_observations = (SELECT COUNT(*) FROM wf_historical_observations);

-- Review mappings against the live library. Alias matches below are only the
-- unambiguous canonical names already used by ExerciseDataSeeder.
SELECT s.requested_name,
       s.existing_match_name,
       COALESCE(exact_match.id, alias_match.id) AS existing_exercise_id,
       COALESCE(exact_match.name, alias_match.name) AS matched_exercise_name,
       s.pending_confirmation,
       s.confirmation_note
FROM wf_historical_exercise_specs s
LEFT JOIN exercises exact_match
       ON LOWER(exact_match.name) = LOWER(s.requested_name)
      AND (exact_match.user_id IS NULL OR exact_match.user_id = @target_user_id)
LEFT JOIN exercises alias_match
       ON LOWER(alias_match.name) = LOWER(s.existing_match_name)
      AND (alias_match.user_id IS NULL OR alias_match.user_id = @target_user_id)
ORDER BY s.muscle_group, s.requested_name;

-- Insert exact-name misses, including separately named unresolved variations.
-- Unresolved performance links remain NULL; they never map to an assumed variation.
-- User ownership follows the existing
-- custom-exercise visibility rule; other users' records are never modified.
-- Empty equipment/difficulty means not supplied, avoiding invented metadata.
-- Secondary muscles, compound status, images, videos and instructions stay NULL.
INSERT INTO exercises
    (id, name, muscle_group, secondary_muscles, equipment, difficulty, is_compound,
     image_url, video_url, instructions, user_id, created_at)
SELECT UUID(), s.existing_match_name, s.muscle_group, NULL, s.equipment, '', NULL,
       NULL, NULL, NULL, @target_user_id, CURRENT_TIMESTAMP
FROM (
    SELECT existing_match_name, muscle_group, equipment
    FROM wf_historical_exercise_specs
    GROUP BY existing_match_name, muscle_group, equipment
) s
WHERE @target_user_id IS NOT NULL
  AND @staged_observations = @expected_observations
  AND NOT EXISTS (
      SELECT 1 FROM exercises exact_name
      WHERE LOWER(exact_name.name) = LOWER(s.existing_match_name)
        AND (exact_name.user_id IS NULL OR exact_name.user_id = @target_user_id)
  );

-- Post-import: confirm every safe requested exercise is visible to this account.
DROP TEMPORARY TABLE IF EXISTS wf_historical_mapping;
CREATE TEMPORARY TABLE wf_historical_mapping (
    requested_name VARCHAR(100) NOT NULL PRIMARY KEY,
    exercise_id VARCHAR(36) NULL
) ENGINE=InnoDB;
-- Prefer the confirmed canonical name, then account-owned candidates, then UUID.
-- Duplicate catalog names cannot fan one observation out into multiple imports.
INSERT INTO wf_historical_mapping (requested_name, exercise_id)
SELECT s.requested_name,
       CASE WHEN s.pending_confirmation THEN NULL ELSE (
           SELECT e.id FROM exercises e
           WHERE (e.user_id IS NULL OR e.user_id = @target_user_id)
             AND (LOWER(e.name) = LOWER(s.existing_match_name) OR LOWER(e.name) = LOWER(s.requested_name))
             AND (s.equipment = '' OR UPPER(e.equipment) = UPPER(s.equipment))
           ORDER BY (LOWER(e.name) = LOWER(s.existing_match_name)) DESC,
                    (e.user_id = @target_user_id) DESC, e.id
           LIMIT 1
       ) END
FROM wf_historical_exercise_specs s;

SELECT s.requested_name, m.exercise_id, s.pending_confirmation, s.confirmation_note
FROM wf_historical_exercise_specs s JOIN wf_historical_mapping m USING (requested_name)
ORDER BY s.muscle_group, s.requested_name;

-- Existing duplicate names for review; this script does not delete or merge them.
SELECT LOWER(name) AS normalized_name, COUNT(*) AS duplicate_count
FROM exercises
GROUP BY LOWER(name)
HAVING COUNT(*) > 1;

-- Fail closed on missing approved mappings or a changed payload under an existing key.
SET @missing_approved_mappings = (
    SELECT COUNT(*) FROM wf_historical_mapping m
    JOIN wf_historical_exercise_specs s USING (requested_name)
    WHERE NOT s.pending_confirmation AND m.exercise_id IS NULL
);
SET @source_conflicts = (
    SELECT COUNT(*) FROM wf_historical_observations o
    JOIN wf_historical_mapping m USING (requested_name)
    JOIN historical_exercise_performances h ON h.user_id = @target_user_id AND h.source_key = o.source_key
    WHERE NOT (h.exercise_id <=> m.exercise_id)
       OR h.original_exercise_name <> o.original_exercise_name OR h.weight_kg <> o.weight_kg
       OR h.reps <> o.reps OR h.bodyweight <> o.bodyweight OR h.weight_convention <> o.weight_convention
       OR h.performed_at IS NOT NULL
);
SELECT @missing_approved_mappings AS missing_approved_mappings, @source_conflicts AS source_conflicts;

INSERT INTO historical_exercise_performances
    (id, user_id, exercise_id, original_exercise_name, weight_kg, reps, bodyweight,
     weight_convention, performed_at, source_key, imported_at)
SELECT UUID(), @target_user_id, m.exercise_id, o.original_exercise_name, o.weight_kg, o.reps, o.bodyweight,
       o.weight_convention, NULL, o.source_key, CURRENT_TIMESTAMP(6)
FROM wf_historical_observations o JOIN wf_historical_mapping m USING (requested_name)
WHERE @target_user_id IS NOT NULL
  AND @staged_observations = @expected_observations
  AND @missing_approved_mappings = 0 AND @source_conflicts = 0
  AND NOT EXISTS (
      SELECT 1 FROM historical_exercise_performances existing
      WHERE existing.user_id = @target_user_id AND existing.source_key = o.source_key
  );
SET @inserted_observations = ROW_COUNT();

SELECT @staged_observations AS source_observations,
       @inserted_observations AS inserted_observations,
       COUNT(*) AS total_matching_observations,
       SUM(h.performed_at IS NULL) AS undated_observations,
       SUM(h.exercise_id IS NULL) AS unresolved_identity_observations
FROM historical_exercise_performances h
JOIN wf_historical_observations o ON h.source_key = o.source_key
WHERE h.user_id = @target_user_id;
-- Expected: source=166, total_matching=166, undated=166, conflicts=0.
-- First run inserts 166; a committed replay inserts zero. Repeated reps have distinct source keys.
-- No writes to personal_records, workout_sessions, workout_sets, measurements or streaks.

-- Commit only after reviewing target identity, mappings, pending confirmations,
-- duplicate-name results and the post-import list. Otherwise use ROLLBACK.
ROLLBACK;
