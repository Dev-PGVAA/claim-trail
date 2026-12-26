# Security Policy

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for SSRF bypasses, secret-exposure findings, XSS/HTML injection, or `PUBLIC_DEMO_MODE` boundary issues.

Use GitHub's **Private Vulnerability Reporting** ("Report a vulnerability" under the **Security** tab of this repository).

When reporting, include:
- Claim Trail commit SHA, OS, and Bun version
- Steps to reproduce (redacting any real API keys or database credentials)
- Affected component (`fetcher`, `pipeline`, `providers`, `api`, `core`, `repository`, etc.)
- Observed impact and any suggested fix

## Security Scope

Issues in the following areas are treated as high priority:

- **SSRF & redirect bypass:** Fetching `localhost`, loopback, link-local, RFC1918, or non-HTTP(S) targets through `apps/web/src/server/fetcher.ts`, including across redirects or DNS rebinding.
- **Secret exposure:** `GROQ_API_KEY`, `TAVILY_API_KEY`, or `DATABASE_URL` leaking into client bundles, API responses, snapshots, or exports.
- **HTML / script injection:** Raw untrusted HTML from fetched articles executing or rendering unsanitized inside the browser or Snapshot Reader.
- **Public demo bypass:** Mutations, deletions, live network fetches, personal history reads, or Fake-IP DNS access succeeding when `PUBLIC_DEMO_MODE=true`.
- **Provenance integrity bypass:** Ungrounded quotes or fragment-less `MISSING_EVIDENCE` gaps bypassing API validation (`422`) to become `SUPPORTS` or `REFUTES`.

## Local Hygiene Reminder

Provider credentials belong only in `.env.local` (gitignored). Local PostgreSQL (`127.0.0.1:55432`) and SearXNG (`127.0.0.1:8888`) bind strictly to loopback by default. If you ever expose SearXNG beyond loopback, replace the development `secret_key` in `infra/searxng/settings.yml`.
