# WellFitness publication readiness — DRAFT

Prepared 2026-12-30. No submission, deployment or production SQL performed.

- `package/`: supported Codex compatibility package; `.codex-plugin/plugin.json`,
  `.mcp.json`, existing WellFitness mark enlarged as SVG without changing its design.
- `wellfitness-draft.zip`: generated upload draft, **not ready to submit**.
- `build_package.py`: dependency-free allowlist builder and validation.
- `review-cases.json`: nine realistic positive queries and negative review cases.
- `reviewer-fixtures.sql`: synthetic MySQL fixtures; **ROLLBACK**, never real users.
- `PRODUCTION.md`: provisioning, configuration, callbacks, connection and review gates.
- `legal/`: privacy, terms and support drafts, requiring publisher approval and hosting.

Rebuild/check from the repository root:

```powershell
python mcp-publication/build_package.py
python mcp-publication/test_package.py
```

The builder checks structure and listing constraints, not OpenAI acceptance or live
URLs. It deliberately excludes SQL, credentials, configuration and legal drafts from
the ZIP. No `ai-plugin.json`, app references, skills, hooks, or remote execution scripts.
The compatibility format is currently supported. The portable MCP schema presently
rejects server `extensions`, despite OpenAI's OAuth example requiring them; this
package avoids that inconsistency. Portal validation remains mandatory.

## Release gates (all OPEN)

1. Confirm legal publisher, monitored support/privacy contact, available countries,
   retention/deletion and backup schedules; approve and publish legal pages.
2. Assess sensitive fitness data under applicable law. OpenAI prohibits PHI;
   non-PHI sensitive data requires necessity, adequate consent and prominent disclosure.
   The consent screen explains transfer to OpenAI and revocation limits; it is not
   legal certification. Do not connect clinical records. Obtain privacy review before release.
3. Confirm production backend HTTPS origin (draft assumes `https://api.wellfitness.in`),
   exact callback, registered client ID and secret; provision MySQL; deploy manually.
4. Provision synthetic reviewer accounts with private passwords; verify regular login,
   linking and all review cases on desktop/mobile ChatGPT. Record actual results/video.
5. Verify publisher/domain in OpenAI dashboard; choose its actual category and countries;
   replace `PUBLISHER_PENDING` and `CLIENT_ID_PENDING`; rebuild; clear automated findings.

Local tests cannot establish live HTTPS, production MySQL, legal compliance or ChatGPT
tool selection. Reviewer credentials belong only in private dashboard Review details.

## Official references (verified 2026-12-30)

- [Package formats](https://developers.openai.com/plugins/build/plugins)
- [Submission fields and process](https://developers.openai.com/plugins/deploy/submission)
- [Privacy and health-data restrictions](https://developers.openai.com/plugins/plugin-guidelines)
- [OAuth](https://developers.openai.com/plugins/build/auth)
- [Connection testing](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- [Current developer-mode guidance](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Security and privacy](https://developers.openai.com/plugins/guides/security-privacy)
