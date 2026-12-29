-- Read-only checks after manually applying mcp_oauth_schema.sql to the selected DB.
-- Contains no tokens, grants, client secrets or user data. Never SELECT * from OAuth tables.
SELECT DATABASE() AS selected_database;
SELECT table_name, engine
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('oauth2_registered_client','oauth2_authorization','oauth2_authorization_consent')
ORDER BY table_name;
-- Expect all three InnoDB tables. Compare columns to mcp_oauth_schema.sql.
SELECT table_name, column_name, column_type, is_nullable
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('oauth2_registered_client','oauth2_authorization','oauth2_authorization_consent')
ORDER BY table_name, ordinal_position;
SELECT table_name, index_name, non_unique, column_name, seq_in_index
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name IN ('oauth2_registered_client','oauth2_authorization','oauth2_authorization_consent')
ORDER BY table_name, index_name, seq_in_index;
