# WellFitness initial release

Phase 12 is prepared locally. Do not commit, push or deploy until the owner approves.
Existing architecture remains Vercel (`frontend`), Northflank (Java 17 backend)
and MySQL. No Phase 12 backend, schema, dependency or OAuth configuration changes.

## Before release

- Review `REDESIGN_PROGRESS.md` Phase 12 evidence and dark/light screenshots.
- Resolve the existing full-suite OAuth refresh-token validation failure. Its isolated
  retry passed; the original 214-test run was **not** wholly passing.
- Record the current Vercel deployment ID and backend image/deployment ID for rollback.
- Stage only approved Phase 12 files; preserve unrelated SQL, publication, cleanup
  and documentation work. Preserve `backup/pre-apple-fitness-ui` (`e5cd01c`).
- Repeat frontend lint, Node tests, build and `git diff --check` after any code changes.
- Confirm Vercel root `frontend`, existing Node runtime/lockfile, `npm run build`,
  output `dist`, and `vercel.json` SPA rewrites. Use the existing install command.
- Keep the existing HTTPS `VITE_API_URL` including `/api`; never deploy its localhost
  fallback. Retain the public `VITE_GOOGLE_CLIENT_ID` and
  `VITE_MCP_OAUTH_ORIGIN=https://mcp.wellfitness.in`. These are build-time settings.
- Keep API keys, DB credentials, JWT/OAuth secrets and provider keys exclusively in
  the existing backend secret store; never in `VITE_*` values.
- Preserve the working backend MCP flags, issuer, exact OAuth callbacks, trusted
  frontend origins and proxy HTTPS handling. Do not replace working configuration
  with the disabled defaults/example values in older runbooks.

## Deploy after explicit approval

1. Commit/push only the reviewed changes, then use the existing Vercel workflow.
   No backend deployment, MySQL migration or production SQL is needed for Phase 12.
2. On `https://www.wellfitness.in`, check login, registration/OTP, onboarding,
   Summary, Workout, Nutrition, Progress, Coach, Profile and direct-link reloads.
   Check mobile/desktop, both themes and appearance persistence.
3. Confirm Account shows Sign out and no Delete Account action. Hiding the UI does
   not disable the existing backend deletion API; support/privacy guidance remains.
4. Use a dedicated test account for a small workout (cancel/start, set, rest,
   refresh, finish), food create/edit/delete, target edits and unit preferences.
   Do not mutate existing production users' records.
5. With the same test account, start a fresh ChatGPT connection, check consent,
   scoped reads and an explicitly permitted meal write. Reuse its request ID to
   verify one entry; confirm its totals in WellFitness, then edit and reread.
   Test disconnect/revocation and denied cross-account access without changing
   another user's data. Keep tokens/state/CSRF values out of screenshots and logs.
6. Check console/network failures and missing local images. Record results;
   local synthetic fixtures do not certify production providers, cameras or OAuth.

## Rollback

- Redeploy the recorded previous Vercel deployment if frontend regressions occur.
  `e6ea6a6` is the pre-Phase-12 source baseline; use the actual recorded deployment
  rather than assuming Git and hosting versions match.
- Backend and database are unchanged: leave them running and retain all user data
  and MCP grants. If a separate backend release is made, use its recorded previous
  image; do not drop tables, clear authorizations or reset the original UI backup.
- Recheck login, navigation, nutrition reads and existing ChatGPT connections.
  Report the failed release and rollback result before attempting another rollout.
