# WellFitness ChatGPT connection — privacy notice (DRAFT)

Not published or approved. Before use, insert the legal operator, contact, effective
date, applicable rights/jurisdictions, hosting recipients/locations and the concrete
retention periods below. Do not publish unresolved placeholders.

## What is shared and why

When you connect WellFitness, selected read permissions allow ChatGPT to request
your saved fitness profile/goals, plans, completed workouts/sets, personal records,
compatible imported performances, nutrition logs/targets and body weight history.
These records may be sensitive. Sharing supports the fitness questions you ask in
ChatGPT. This connection is for general wellness, not clinical care; do not use it
for medical records or protected health information.

WellFitness sends requested structured records to OpenAI through MCP after you
authorize access. No separate LLM API is called by these tools. OpenAI's handling
of received records and conversations is governed by its own applicable terms,
privacy policy and your ChatGPT settings. Connecting does not change those settings.

Tools exclude email, name, phone, credentials, profile photos, raw plan preferences,
physical-limitation notes, meal remarks and full conversations. Dates are needed for
history; exercise/session/record identifiers support follow-up reads and pagination.
Nutrition/exercise labels may contain text you entered; avoid sensitive information
in those labels. Tools do not accept a user ID or expose another account's records.

## Permissions and controls

Choose profile, workouts, nutrition and/or weight read scopes during consent. The
combined summary requires all four. Tools cannot create, edit or delete your data.
Disconnect in WellFitness Profile → Connected Apps to remove the stored grant and
consent and stop future access/refresh. Disconnecting does not erase fitness records
in WellFitness or copies already shared with ChatGPT. Use the relevant service's
deletion controls or contact its operator for those requests.

## Storage and retention — operator must complete

Fitness data remains in the existing WellFitness MySQL database until deletion
under the application's policy: **PENDING approved period/process**. OAuth grant
rows contain credentials used for access; access tokens last 5 minutes and rotating
refresh tokens 7 days. Expiration blocks access but does not itself delete database
rows. Disconnect deletes the corresponding authorization/consent. Other expired
rows, security/access logs and backups: **PENDING retention and purge schedule**.
No new permanent MCP response cache or raw chat archive is implemented. Existing
hosting/proxy logging must be checked before launch; disclose actual retained IP,
timestamp or security-event data and available controls here.

## Operator and assistance — operator must complete

Legal operator/address: **PENDING**. Monitored privacy/support contact: **PENDING**.
Hosting/database/backup service recipients and countries: **PENDING**.
Provide the applicable access/correction/deletion/withdrawal/complaint process and
response times. Account self-deletion is feature-flagged; do not promise it is
available unless enabled and verified. Approve an operational support path first.
