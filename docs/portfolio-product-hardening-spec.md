# Claim Trail — portfolio-grade single-user hardening

## Purpose

Turn the existing Claim Trail MVP into a dependable, publicly presentable single-user product: a reviewer can understand the evidence model, run reproducible demos, attempt a live analysis, see the exact stage of any failure, recover without losing work, and inspect or export the saved result.

## Users and problem

- Primary user: the owner using Claim Trail as a personal research tool and portfolio activity.
- Secondary user: a reviewer opening the public product without setup knowledge.
- Problem: the MVP already produces an auditable evidence graph, but some validation, readiness, loading, and failure states are generic or visually ambiguous. This can make a truthful partial result look like a broken request, or a configuration gap look like a quote-validation problem.

## Scope

### Included

- The existing routes `/`, `/analyze`, `/analyses`, `/analyses/:id`, and `/graphs/:id`.
- Claim and optional public-URL validation before provider work.
- An explicit confirmation step that preserves the original wording.
- Read-only capability status for offline demos, local storage, search, and structured-model providers without exposing secrets.
- Stage-specific, localized error responses and recovery guidance.
- Safe submission behavior: no duplicate requests, stale responses, or lost input.
- Truthful partial results and saved run reports.
- Reproducible offline demos, local history, graph/table inspection, retry, correction, deletion, and exports.
- Russian and English UI, keyboard/focus behavior, reduced motion, desktop, and mobile.
- Evidence Desk visual polish with restrained editorial typography and compact hierarchy.

### Excluded

- Accounts, multi-user workspaces, roles, billing, comments, or collaboration.
- Background jobs, queues, realtime streaming, notifications, analytics, or telemetry.
- Silent replacement of a failed live analysis with fixture data.
- Bypassing logins, paywalls, CAPTCHA, robots restrictions, private networks, or other fetch safeguards.
- Claims that the model establishes truth or that live providers work when they are not configured and verified.
- Deployment, domain, hosting, or third-party credential setup.

## User flows and behavior

1. A reviewer lands on `/`, understands the evidence-address thesis, and can start a claim or open a reproducible example.
2. On `/analyze`, the product shows what is ready now: offline demos and local storage, plus whether live search/model capability is available.
3. The user enters one factual claim and optionally one public HTTP(S) article URL.
4. Invalid input is marked next to the exact field in the selected language; focus moves to the first invalid field and the entered values remain unchanged.
5. Valid input advances to confirmation. The original input remains preserved while the confirmed atomic claim may be edited.
6. Starting an analysis disables conflicting controls, prevents duplicate submissions, and presents an honest non-streaming execution ledger without fabricated percentages or stage completion.
7. A completed or partial analysis opens at a stable saved route. Exact fragments and provenance remain the only basis for SUPPORTS or REFUTES.
8. A configuration gap, provider failure, source fetch failure, exact-match rejection, persistence failure, or not-found record identifies its real stage, retryability, and next action.
9. Failed or partial runs remain historical records when persisted. Retry creates a new analysis instead of rewriting the previous result.
10. A user can inspect graph/table views, copy a graph link, export supported formats, correct a relation with an audit note, revert it, or deliberately delete a local record.

## Functional requirements

- API errors use one safe envelope containing `code`, `message`, `stage`, `retryable`, optional `field`, and optional non-secret details.
- Validation errors return HTTP 422 and name the invalid field.
- Invalid JSON returns a request-stage error instead of an internal exception.
- Unexpected route failures are converted to a non-secret 500/503 response with an actionable recovery path.
- `/api/readiness` returns booleans and provider identifiers only; it never returns credential values.
- Live analysis availability is true only when the required model is configured and either a search provider is configured or the user supplies a safe public URL.
- The client distinguishes field validation, readiness, provider, fetch, classification, evidence-validation, persistence, and unknown failures.
- Form controls remain disabled only while their request is active. A failed request restores the relevant editable state.
- Repeated submits while a request is active produce one network request.
- Starting a newer request aborts or ignores any stale prior response.
- Fixture selection remains available independently of live-provider readiness.
- A live run with zero retrieved sources reports retrieval/search failure; it does not call the outcome quote-validation failure.
- A run with retrieved sources but no exact fragment reports exact-match insufficiency and never creates SUPPORTS/REFUTES edges.
- Partial results preserve valid evidence from successful sources even when other sources fail.
- The saved workspace displays final analysis status separately from the selected atomic claim; completed fixture claims must not be labeled as still running.

## Non-functional requirements

- Accessibility: labels, descriptions, `aria-invalid`, `aria-describedby`, status/alert semantics, visible focus, keyboard operation, and focus recovery are required.
- Localization: every new user-facing status, error, and recovery action is available in RU and EN.
- Security/privacy: only public URLs are accepted; existing SSRF, redirect, timeout, size, status, content-type, and anti-bot checks remain intact; no secrets are logged or returned.
- Performance: capability status is cache-disabled and lightweight; no new client dependency or polling loop is required.
- Reliability: all finite async actions use `try/catch/finally` and restore UI state.
- Visual quality: body copy stays within readable widths, large editorial headings are reduced on utility screens, errors use the Evidence Desk ledger language rather than generic alert boxes, and motion respects reduced-motion preferences.

## Data, integrations, and permissions

- Existing PostgreSQL-backed analysis repository remains the source of saved history.
- Existing search and structured-model provider adapters remain opt-in through server environment variables.
- Offline fixtures remain bundled, versioned data and require no network access.
- Existing public-article fetcher permissions and validation boundaries remain unchanged.
- No account data, identity data, analytics events, or additional persistent user profile is introduced.

## UX/content requirements

- Use Source Serif 4 for editorial headings and IBM Plex Sans for controls and explanatory copy; utility page headings should not exceed the space needed to understand the task.
- Show capability status as an inspectable desk ledger: `ready`, `optional`, or `not configured`, with a short consequence and next action.
- Inline errors must state what happened, where it happened, whether retry can help, and what the user can do next.
- Do not use “Something went wrong” when the failing stage is known.
- Do not imply active per-stage progress when the server returns only one final response.
- Do not imply a verdict; use evidence-state language and preserve uncertainty.
- Keep primary navigation to three destinations: Project, New analysis, Saved.

## Acceptance criteria

- Pass if a 7-character claim produces a localized inline claim error, `aria-invalid=true`, preserved text, and focus on the claim field; fail otherwise.
- Pass if an unsafe or malformed URL produces a localized inline URL error before live analysis; fail otherwise.
- Pass if readiness reports fixtures/storage/search/model without credential values and the UI explains whether live search is available; fail otherwise.
- Pass if two rapid submit attempts create at most one analysis request; fail otherwise.
- Pass if every API error response uses the documented safe envelope; fail if a known failure returns only a generic string or leaks internals.
- Pass if a provider/configuration gap is identified as configuration/provider work and not as exact-quote validation; fail otherwise.
- Pass if a retrieved source without a valid exact fragment creates no SUPPORTS/REFUTES edge and displays an insufficiency explanation; fail otherwise.
- Pass if retrying a live analysis creates a new saved ID and leaves the original accessible; fail otherwise.
- Pass if a completed fixture run is labeled completed in the audit ledger and never “analyzing”; fail otherwise.
- Pass if RU and EN flows work at desktop and mobile widths with no horizontal overflow or clipped primary action; fail otherwise.
- Pass if typecheck, unit tests, fixture validation, evaluation tests, and production build succeed; fail otherwise.

## Risks, assumptions, and open questions

- Confirmed assumption: this remains a single-user product with no accounts.
- Confirmed assumption: the existing synchronous analysis endpoint remains proportionate for v1; the UI therefore describes stages without fabricated live progress.
- Risk: live provider availability cannot prove external provider health without making billable calls. Readiness reports configuration, not a successful provider transaction.
- Risk: the local database or preview process may be available while a public deployment is not; completion must distinguish code/build proof from deployment proof.
- Open question deferred beyond v1: whether future long-running analyses should use a durable background queue and event stream.

Readiness: ready for tickets — scope, observable behavior, boundaries, and pass/fail acceptance criteria are defined.

Готово к /to-tickets. Разбить спецификацию на тикеты?
