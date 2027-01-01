-- Apply once BEFORE deploying the timezone-aware backend. Not executed automatically.
-- MySQL DDL commits implicitly; take the normal backup first.
-- If Hibernate ddl-auto=update already created time_zone, skip ALTER and run only
-- the UPDATE below. Check first: SHOW COLUMNS FROM users LIKE 'time_zone';
ALTER TABLE users ADD COLUMN time_zone VARCHAR(64) NULL;

-- Explicitly confirmed account preference; never infer other users' zones from location/name.
UPDATE users SET time_zone = 'Asia/Kolkata'
WHERE LOWER(email) = 'prashantpal200013@gmail.com' AND time_zone IS NULL;

-- Existing authenticated PUT /api/profile accepts {"timeZone":"Asia/Kolkata"}.
-- Unset accounts retain UTC; all existing dated meals and measurements remain untouched.
-- Rollback: redeploy previous backend and retain this additive column and preference.
