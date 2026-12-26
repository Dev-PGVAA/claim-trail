<p align="center">
  <img src="assets/banner.jpg" alt="Claim Trail — Verifiable Claim Provenance, Copy Clustering &amp; Counterfactual Sensitivity" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/Dev-PGVAA/claim-trail/actions/workflows/ci.yml"><img src="https://github.com/Dev-PGVAA/claim-trail/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/stack-Next.js%2016%20%7C%20TypeScript%20%7C%20Bun%20%7C%20PostgreSQL-lightgrey.svg" alt="Next.js 16 | TypeScript | Bun | PostgreSQL" />
  <img src="https://img.shields.io/badge/export-W3C%20PROV%20JSON--LD-22c55e.svg" alt="W3C PROV JSON-LD" />
</p>

---

Claim Trail (`claim-trail`) is a bilingual (English/Russian), local-first research workspace for tracing public factual claims back to primary sources, exact verbatim quotations, duplicate/reprint clusters, and counterfactual sensitivity. It creates an inspectable evidence record—not an AI truth verdict—running a pure TypeScript provenance core (`@claim/core`) behind a Next.js 16 Evidence Desk, PostgreSQL storage, loopback SearXNG + Europe PMC discovery, and validated W3C PROV JSON-LD exports.

## Interface Tour
[Watch the two-minute demo](assets/claim-trail-demo.mp4) · [60-case benchmark](docs/benchmark.md)

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/route-map.jpg" alt="Claim Trail Evidence Route — Publication, Verbatim Fragment, and Claim map" width="100%" />
      <p align="center"><strong>Evidence Route &amp; Trail Highlighting</strong><br /><sub>Natural reading order (Publication | Fragment | Claim), isolated 3-node trail focus, automatic fragility diagnosis, and honest argument-group counters.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/what-if.jpg" alt="Claim Trail What-If — Counterfactual source-group exclusion" width="100%" />
      <p align="center"><strong>What Changes Without This Source?</strong><br /><sub>Pure client-side counterfactual recalculation removing copy clusters at once with live Baseline → Simulated verdict deltas.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/screenshots/snapshot-reader.jpg" alt="Claim Trail Snapshot Reader — Offline verbatim UTF-16 quote highlight" width="100%" />
      <p align="center"><strong>Offline Snapshot Reader</strong><br /><sub>Opens archived plain-text snapshots directly at the exact UTF-16 matched quotation and SHA-256 digest without touching the live web.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/screenshots/evaluation.jpg" alt="Claim Trail Evaluation — Contract fixtures, mechanism checks, and blinded AVeriTeC sprint" width="100%" />
      <p align="center"><strong>Three-Layer Evaluation Suite</strong><br /><sub>Separates 15 offline contract fixtures, controlled mechanism checks (16/16 paraphrase rejection), and the blinded AVeriTeC sprint results.</sub></p>
    </td>
  </tr>
</table>

<details>
  <summary><strong>English &amp; Russian SSR-safe interface side-by-side</strong></summary>
  <br />
  <table>
    <tr>
      <td width="50%"><img src="assets/screenshots/overview-en.jpg" alt="Claim Trail English interface" width="100%" /></td>
      <td width="50%"><img src="assets/screenshots/overview-ru.jpg" alt="Claim Trail Russian interface" width="100%" /></td>
    </tr>
  </table>
</details>

## Features

### Counterfactual Sensitivity & Fragility Diagnosis
- **Multi-group "What changes without this source?":** Temporarily exclude one or multiple source clusters in the browser via pure client-side recalculation (`simulateWithoutSourceGroups`), removing all detected duplicates and reprints in a cluster at once without calling a model, mutating PostgreSQL, or altering exports.
- **Automatic fragility diagnosis:** Runs sensitivity sweeps (`analyzeSensitivity`) automatically and flags single-cluster tipping points (e.g., `MIXED -> SUPPORTED`) or zero-primary-source reliance directly inside the verdict card with one-click stress-test actions.
- **Standalone interactive demo:** Ships with `demo:bridge-opening-what-if`, contrasting two clustered reprints (`SUPPORTS`) against one conflicting official notice (`REFUTES`).

### Primary-Source Tracing & Live Pipeline
- **Anti-SEO candidate ranking:** Deduplicates results, enforces domain diversity, and demotes e-commerce storefronts and thin SEO pages below reporting and institutional sources.
- **Outbound Citation Hop (up to 2 hops):** Extracts scientific and institutional links (`PMC`, `PubMed`, `NIH`, `WHO`, `NASA`, `USGS`, `doi.org`, plus `PMC`/`PMID` references) from secondary articles, fetches the primary record automatically, and records explicit `CITES` lineage edges.
- **Cross-lingual Europe PMC discovery:** For Russian scientific claims, expands discovery to peer-reviewed open-access papers via Europe PMC without translating or mutating the confirmed Russian claim.
- **Live SSE stream & paragraph audit:** `POST /api/analyses/stream` streams candidate discovery, fetches, citation hops, and `EXACT MATCH` locks in real time; multi-claim inputs can be confirmed individually or audited as an entire paragraph into a unified claim-by-claim dossier.

### Verbatim UTF-16 Gate & Snapshot Reader
- **Indexed passage selection:** The server segments each archived snapshot into numbered contiguous passages (`[P1]`, `[P2]`, …). Groq selects a passage ID and relation—or explicitly reports `no_relevant_quote`—without retyping text or inventing character offsets.
- **Canonical UTF-16 verification:** Every accepted fragment is re-validated against `readableText` and canonicalized to half-open UTF-16 offsets `readableText.slice(start, end)`. Hardcoded `%` model confidence scores are omitted in favor of verifiable provenance signals.
- **Offline Snapshot Reader:** Opens the saved plain-text snapshot in an accessible modal directly at the highlighted verbatim quote without touching the web.

### Evidence Desk Workspace & Bilingual UI
- **Multiple evidence views:** Natural reading-order route (`Publication | Fragment | Claim`) with isolated 3-node / 2-edge trail highlighting, full provenance graph (`/graphs/[id]`), and keyboard-first evidence table.
- **SSR-safe EN / RU switching:** Persists language in cookie `claim-trail-language` read during SSR (zero hydration flash), keeps confirmed claims and quotes untouched, marks original-language (`EN`) citations under Russian claims, and highlights numeric-precision callouts when quotes contain percentages or ranges absent from the claim.

### Audit-Safe Corrections & W3C PROV Exports
- **Audited manual overrides:** Reviewers can adjust a relation with a note while preserving original author (`fixture` or model) and original explanation separately, with one-click revert. Converting a fragment-less `MISSING_EVIDENCE` gap into `SUPPORTS` or `REFUTES` is blocked in UI and enforced with HTTP `422`.
- **Four reproducible export formats:** Product JSON (without full article bodies), structured Markdown report, validated W3C PROV JSON-LD (`prov:Entity`, `prov:Activity`, `prov:Agent`, `prov:wasDerivedFrom`, `prov:wasQuotedFrom`, `prov:hadPrimarySource` with zero unresolved internal links), and self-contained Replay Snapshots.

### Evaluation Suite & Honest Scope
- **Contract and mechanism checks** cover 15 offline fixtures, one instructional demo, 16 rejected paraphrase mutations, publication grouping, source removal, and evidence-gap safeguards.
- **Blinded AVeriTeC sprint.** Five primary analyses finished partial after 39 unsuccessful fetch attempts. A diagnostic repeat recovered one snapshot, where the 40-passage cap omitted a useful quote that passed the gate in free-quote mode. The decision was **narrow** and the gold labels remain sealed. [Protocol and findings](docs/feasibility-sprint.md) · [Run records](artifacts/feasibility-sprint/results.json)

## Requirements & Runtime Modes

| Mode | Command / Config | Included | Notes |
|---|---|---|---|
| **Local Full Stack** | `bun run dev` | Next.js 16 Evidence Desk, PostgreSQL 16 (`127.0.0.1:55432`), local SearXNG (`127.0.0.1:8888`), migrations, non-destructive demo seed | Full offline & live workspace with persistent history, manual overrides, and source-version SHA-256 tracking |
| **Live AI + Search** | `GROQ_API_KEY=...` in `.env.local` | Local SearXNG -> Wikipedia EN/RU + Europe PMC fallback, Citation Hop, Groq indexed-passage classification, SSE stream, Direct URL mode | `TAVILY_API_KEY` stays inactive unless `SEARCH_PROVIDER=tavily` is explicitly set; Direct URL skips search entirely |
| **Public Read-Only Demo** | `PUBLIC_DEMO_MODE=true bun --cwd apps/web dev` | All 15 contract fixtures + `demo:bridge-opening-what-if`, What-If counterfactuals, Snapshot Reader, exports, `/evaluation` | Zero Docker / zero secrets required; blocks writes, deletions, live runs (`403`), personal history, and Fake-IP DNS |

- **Build & runtime tools:** [Bun](https://bun.sh/) `1.2+` and Docker (Docker Desktop / OrbStack / Colima) for local PostgreSQL + SearXNG
- **Optional live providers:** `GROQ_API_KEY` (default model `openai/gpt-oss-20b`), optional `SEARCH_PROVIDER=tavily` + `TAVILY_API_KEY`
- **Experimental passage review** is off by default. Set `REVIEW_PASSAGE_RELATIONS=true` in the server environment and restart to enable it. After exact validation, each proposed support, refutation or context link incurs one extra Groq request containing just the claim and stored quotation. The same model classifies that pair without seeing the initial label. Disagreement or a failed review yields `INSUFFICIENT` and a warning. The quote, coordinates, proposed label and original explanation remain available for audit in the analysis JSON. The public demo does not call Groq. [Pilot results and limitations](docs/passage-review.md)
- **Context comparison** requires both `REVIEW_PASSAGE_RELATIONS=true` and `REVIEW_PASSAGE_CONTEXT=true`. Each eligible fragment can trigger one more Groq request containing the claim, quote and up to 320 UTF-16 units on either side. Open the saved snapshot to compare the two assessments. The expanded result is advisory and does not change the evidence graph. Both switches default to off.

## Build & Run

```sh
# 1. Install workspace dependencies
bun install

# 2. Copy local environment template
cp .env.example .env.local

# 3. Start PostgreSQL + SearXNG, run migrations, seed demos, and launch http://localhost:3000
bun run dev
```

> Provider secrets are auto-loaded from the repository root `.env.local` on the server only and never enter the client bundle or exports. Stop local containers with `bun run db:down`.

### Verification & Public Demo Mode

```sh
# Run TypeScript checks, 80 unit/route/evaluation tests, strict fixture & PROV-LD validation, and production build
bun run check

# Print the structured contract & controlled-mechanism evaluation report
bun run evaluate

# Preview read-only public demo mode without Docker or API keys
PUBLIC_DEMO_MODE=true bun --cwd apps/web dev
```

### Built-in Demo Routes

- `/analyses/demo:bridge-opening-what-if` — Flagship counterfactual demo (2 clustered reprints vs. 1 conflicting official notice)
- `/analyses/demo:pluto-planets` — Multi-stance evidence (`SUPPORTS`, `REFUTES`, `CONTEXT`) with distinct verbatim quotes and override audit trail
- `/analyses/demo:everest-height` — Primary-source filtering, Snapshot Reader quote highlighting, and W3C PROV JSON-LD export
- `/analyses/demo:unknown-radio` — Explicit evidence gap (`0` argument groups, `MISSING_EVIDENCE` fabrication guard)
- `/evaluation` — Contract suite, controlled mechanism checks, latency summary, and blinded AVeriTeC sprint results

## API & Export Reference

```sh
POST   /api/claims/normalize                        # Normalize & decompose input into confirmable atomic claims
GET    /api/analyses                                # Paginated lightweight analysis summaries (omits readableText)
POST   /api/analyses                                # Run synchronous live analysis (search or single direct URL)
POST   /api/analyses/stream                         # Real-time SSE pipeline stream (search, fetch, hop, quote match)
PATCH  /api/analyses/:id/edges/:edgeId              # Audit-logged manual relation override (422 on gap fabrication)
POST   /api/analyses/:id/corrections/:edgeId/revert # Revert manual override and restore original attribution
GET    /api/analyses/:id/export.json                # Product JSON export (omits raw full-page snapshots)
GET    /api/analyses/:id/report.md                  # Structured Markdown report with manual notes & lineage
GET    /api/analyses/:id/prov.json                  # Validated W3C PROV JSON-LD provenance graph
GET    /api/analyses/:id/snapshot.json              # Self-contained replay snapshot including saved readableText
GET    /api/evaluation                              # Contract, mechanism, and blinded-sprint evaluation payload
GET    /api/readiness                               # Runtime mode, database, search, and model readiness check
```

## Local Data & Security Model

- **SSRF-hardened safe fetcher:** Accepts public `http:`/`https:` URLs only; rejects `localhost`, loopback, link-local, private/reserved IP ranges across DNS resolution and redirects, enforces byte and timeout caps, strips raw HTML to plain text, and uses official NCBI BioC / E-utilities and Wikipedia APIs when available.
- **Strict secret isolation:** `GROQ_API_KEY`, `TAVILY_API_KEY`, and `DATABASE_URL` stay server-side in `.env.local` and never appear in client bundles, snapshots, or exports.
- **Loopback-only local infrastructure:** Docker Compose binds PostgreSQL (`127.0.0.1:55432`) and local SearXNG (`127.0.0.1:8888`) strictly to loopback.
- **Read-only hosting guard:** Setting `PUBLIC_DEMO_MODE=true` restricts every route to built-in fixtures and disables live fetches, provider calls, edits, deletions, personal history, and Fake-IP TUN DNS support.
- **Never commit local state:** Keep `.env`, `.env.local`, `data/`, and local PostgreSQL dumps out of version control.

## Project Layout

```text
apps/web/                   Next.js 16 App Router UI, Evidence Desk, SSE/REST APIs, safe fetcher, PostgreSQL repo
  src/app/                  Pages (/, /analyze, /analyses/[id], /graphs/[id], /evaluation, /methodology) & API routes
  src/components/           Evidence Route map, Snapshot Reader modal, What-If explorer, graph, table, SSR-safe i18n
  src/server/               Pipeline, SSRF-safe fetcher, SearXNG/Europe PMC/Groq/Tavily adapters, repository & readiness
packages/core/              Pure TypeScript domain schema, verbatim UTF-16 gate, clustering, counterfactuals & exports
packages/fixtures/          15 contract fixtures + 1 counterfactual instructional demo + strict PROV-LD validator
packages/evaluation/        Contract runner, controlled mechanism checks, latency aggregator & blinded AVeriTeC results
infra/                      Loopback Docker Compose (PostgreSQL 16 + SearXNG) and SQL migrations
scripts/                    Local dev orchestrator (with-postgres.mjs) and screenshot capture helper
docs/                       Architecture, methodology, technical note, feasibility sprint, case studies & negative results
```

## Contributing & Security

- See [CONTRIBUTING.md](CONTRIBUTING.md) for local verification commands and non-negotiable provenance invariants.
- See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## Scope & Limitations

Claim Trail builds a human-verifiable evidence map from available public snapshots; it does not establish absolute truth or assign universal source trust scores. The 15 stored contract fixtures verify implementation invariants—not open-web accuracy—and are never compared directly against live LLMs. The prototype deliberately excludes PDF parsing, social-media monitoring, user accounts, and paywall, login, or CAPTCHA bypasses.

## License

Released under the [MIT License](LICENSE).
