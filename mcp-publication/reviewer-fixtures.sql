-- SYNTHETIC ONLY. Review PRODUCTION.md. MySQL, stop on first error; never --force.
-- Replace hashes in a PRIVATE copy using the existing BCrypt encoder.
-- Missing hashes cause zero inserts. Never use real user data or public passwords.
SET @wf_hash_a = 'BCRYPT_HASH_A_PENDING';
SET @wf_hash_b = 'BCRYPT_HASH_B_PENDING';
SET @wf_seed_ok = (LENGTH(@wf_hash_a)=60 AND LEFT(@wf_hash_a,3)='$2a'
  AND LENGTH(@wf_hash_b)=60 AND LEFT(@wf_hash_b,3)='$2a' AND @wf_hash_a<>@wf_hash_b);
SET @wf_day = TIMESTAMPADD(DAY,-2,CURRENT_DATE);
START TRANSACTION;
INSERT INTO users (id,name,email,password_hash,auth_provider,email_verified,goal,experience,
 bodyweight_kg,height_cm,days_per_week,onboarding_complete,units_weight,units_height,created_at,updated_at)
SELECT 'a4000000-0000-4000-8000-000000000001','Synthetic Reviewer A','wf-review-a@example.test',
 @wf_hash_a,'LOCAL',TRUE,'BUILD_MUSCLE','BEGINNER',78,175,3,TRUE,'KG','CM',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE @wf_seed_ok
UNION ALL SELECT 'a4000000-0000-4000-8000-000000000002','Synthetic Reviewer B','wf-review-b@example.test',
 @wf_hash_b,'LOCAL',TRUE,'LOSE_FAT','BEGINNER',90,180,2,TRUE,'LB','CM',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO exercises (id,user_id,name,muscle_group,equipment,difficulty,is_compound,created_at)
SELECT 'a4100000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 'Synthetic dumbbell press A','CHEST','DUMBBELL','BEGINNER',TRUE,CURRENT_TIMESTAMP WHERE @wf_seed_ok
UNION ALL SELECT 'a4100000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000002',
 'Synthetic dumbbell press B','CHEST','DUMBBELL','BEGINNER',TRUE,CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO user_splits (id,user_id,name,is_active,created_at)
SELECT 'a4200000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 'Synthetic plan A',TRUE,CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO split_days (id,split_id,day_of_week,label,is_rest_day,display_order)
SELECT 'a4300000-0000-4000-8000-000000000001','a4200000-0000-4000-8000-000000000001',
 'MON','Custom Push',FALSE,1 WHERE @wf_seed_ok;
INSERT INTO split_day_exercises (id,split_day_id,exercise_id,exercise_name,display_order,default_sets,default_reps)
SELECT 'a4400000-0000-4000-8000-000000000001','a4300000-0000-4000-8000-000000000001',
 'a4100000-0000-4000-8000-000000000001','Synthetic dumbbell press A',1,3,10 WHERE @wf_seed_ok;
INSERT INTO workout_sessions (id,user_id,split_day_label,start_time,end_time,total_volume_kg,status,created_at)
SELECT 'a4500000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 'Custom Push',TIMESTAMPADD(HOUR,10,@wf_day),TIMESTAMPADD(HOUR,11,@wf_day),200,'COMPLETED',CURRENT_TIMESTAMP WHERE @wf_seed_ok
UNION ALL SELECT 'a4500000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000002',
 'Private B',TIMESTAMPADD(HOUR,10,@wf_day),TIMESTAMPADD(HOUR,11,@wf_day),150,'COMPLETED',CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO workout_sets (id,session_id,exercise_id,exercise_name,set_number,weight_kg,reps,completed,is_pr,logged_at)
SELECT 'a4600000-0000-4000-8000-000000000001','a4500000-0000-4000-8000-000000000001',
 'a4100000-0000-4000-8000-000000000001','Synthetic dumbbell press A',1,20,10,TRUE,FALSE,TIMESTAMPADD(HOUR,10,@wf_day) WHERE @wf_seed_ok
UNION ALL SELECT 'a4600000-0000-4000-8000-000000000002','a4500000-0000-4000-8000-000000000002',
 'a4100000-0000-4000-8000-000000000002','Synthetic dumbbell press B',1,15,10,TRUE,FALSE,TIMESTAMPADD(HOUR,10,@wf_day) WHERE @wf_seed_ok;
INSERT INTO historical_exercise_performances
 (id,user_id,exercise_id,original_exercise_name,weight_kg,reps,bodyweight,weight_convention,performed_at,source_key,imported_at)
SELECT 'a4700000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 'a4100000-0000-4000-8000-000000000001','Synthetic dumbbell press A',20,12,FALSE,'DUMBBELL_PER_HAND',NULL,'review:a:1',CURRENT_TIMESTAMP WHERE @wf_seed_ok
UNION ALL SELECT 'a4700000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000001',
 'a4100000-0000-4000-8000-000000000001','Synthetic dumbbell press A',20,12,FALSE,'DUMBBELL_PER_HAND',NULL,'review:a:2',CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO personal_records (id,user_id,exercise_id,exercise_name,weight_kg,reps,estimated_1rm,achieved_at,session_id)
SELECT 'a4800000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 'a4100000-0000-4000-8000-000000000001','Synthetic dumbbell press A',20,10,26.67,TIMESTAMPADD(HOUR,10,@wf_day),
 'a4500000-0000-4000-8000-000000000001' WHERE @wf_seed_ok;
INSERT INTO meal_entries (id,user_id,logged_date,meal_type,food_name,serving,calories,protein_grams,carbs_grams,fat_grams,created_at)
SELECT 'a4900000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',
 @wf_day,'BREAKFAST','Synthetic saved meal A','1 serving',300,20,40,10,CURRENT_TIMESTAMP WHERE @wf_seed_ok
UNION ALL SELECT 'a4900000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000002',
 @wf_day,'LUNCH','Synthetic private meal B','1 serving',500,30,60,15,CURRENT_TIMESTAMP WHERE @wf_seed_ok;
INSERT INTO nutrition_targets (user_id,calories,protein_grams,carbs_grams,fat_grams)
SELECT 'a4000000-0000-4000-8000-000000000001',2000,100,250,60 WHERE @wf_seed_ok;
INSERT INTO body_measurements (id,user_id,logged_date,weight_kg)
SELECT 'a4a00000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001',TIMESTAMPADD(DAY,-8,@wf_day),80 WHERE @wf_seed_ok
UNION ALL SELECT 'a4a00000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000001',@wf_day,78 WHERE @wf_seed_ok
UNION ALL SELECT 'a4a00000-0000-4000-8000-000000000003','a4000000-0000-4000-8000-000000000002',@wf_day,90 WHERE @wf_seed_ok;
SELECT @wf_seed_ok AS hashes_configured,
 (SELECT COUNT(*) FROM users WHERE email IN ('wf-review-a@example.test','wf-review-b@example.test')) AS reviewer_accounts;
-- Expected: hashes_configured=1, reviewer_accounts=2. No target weight invented.
ROLLBACK;
