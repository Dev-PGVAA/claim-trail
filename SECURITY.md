# Security Policy

## Supported Versions

Security fixes are applied to the `main` branch.

| Branch / Version | Supported |
|---|---|
| `main` | Yes |

## Security Boundaries & Design Guarantees

Claim Trail fetches external public web pages and executes structured model requests. Its security boundary relies on:

- **SSRF-hardened fetcher (`apps/web/src/server/fetcher.ts`):** only `http:` and `https:` URLs are allowed; `localhost`, loopback, link-local, private, and reserved IP ranges are blocked across DNS resolution and redirects; responses are byte-capped and time-bounded; HTML is converted to plain text and never injected raw into the DOM.
- **Strict secret isolation:** provider credentials (`GROQ_API_KEY`, `TAVILY_API_KEY`, `DATABASE_URL`) are loaded server-side only and are excluded from client bundles, snapshots, and exports.
- **Public read-only hosting guard (`PUBLIC_DEMO_MODE=true`):** disables live network fetches, provider calls, mutations, deletions, personal history, and Fake-IP TUN DNS compatibility.
- **Loopback-only local infrastructure:** Docker Compose binds PostgreSQL (`127.0.0.1:55432`) and local SearXNG (`127.0.0.1:8888`) to loopback only. If you ever expose SearXNG beyond loopback, replace the development `secret_key` in `infra/searxng/settings.yml`.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them privately via either:
- **GitHub Private Vulnerability Reporting:** `https://github.com/Dev-PGVAA/source-graph/security/advisories/new`
- **Email:** [artem2501190@gmail.com](mailto:artem2501190@gmail.com) with `[SECURITY] source-graph` in the subject line

Include reproduction steps, affected files or endpoints, and potential impact. You can expect an acknowledgment within 72 hours.

## Out of Scope

- Paywall, login, or CAPTCHA bypasses (Claim Trail intentionally refuses to authenticate, solve CAPTCHAs, or circumvent access controls).
- Local-only development credentials in `infra/docker-compose.yml` or `infra/searxng/settings.yml` when bound exclusively to `127.0.0.1`.
