<div align="center">

# Claim Trail (`source-graph`)

**Auditable claim-to-source provenance explorer — trace public factual claims to primary sources, exact verbatim quotations, copy clusters, and counterfactual sensitivity.**

[![CI](https://github.com/Dev-PGVAA/source-graph/actions/workflows/ci.yml/badge.svg)](https://github.com/Dev-PGVAA/source-graph/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0e75b6.svg?style=flat)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-111111?style=flat&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Bun](https://img.shields.io/badge/Bun-1.2+-f9f1e1?style=flat&logo=bun&logoColor=14151a)](https://bun.sh/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![W3C PROV-LD](https://img.shields.io/badge/Export-W3C%20PROV%20JSON--LD-2e7d32?style=flat)](https://www.w3.org/TR/prov-overview/)

[Why Claim Trail](#why-claim-trail) · [Key Features](#key-features) · [Architecture](#architecture) · [Quick Start](#quick-start) · [Live Pipeline](#live-mode--search-policy) · [API & Exports](#api--exports) · [Evaluation](#verification--honest-evaluation) · [Docs](#documentation)

</div>

---

## Why Claim Trail?

Most AI verification tools return a black-box verdict, a synthetic confidence percentage, and a paraphrased citation that may not exist in the underlying page—or count five syndicated rewrites of one press release as "five independent sources."

**Claim Trail creates an inspectable evidence record, not a truth verdict.**

- `SUPPORTED`, `REFUTED`, `MIXED`, and `INSUFFICIENT` summarize **only** the verbatim-verified quotations present in the loaded sample.
- **No fabricated `%` model confidence scores** appear in the UI or exports; every claim edge exposes verifiable provenance signals instead.
- Every `SUPPORTS` / `REFUTES` link must pass a strict **UTF-16 verbatim substring gate** against the archived plain-text snapshot.
- Duplicates and reprints are collapsed into **source groups** before counting independent arguments—and any combination of groups can be temporarily excluded in the browser to see whether the conclusion holds up.

---

## Key Features

### 1. Interactive "What Changes Without This Source?" + Fragility Diagnosis
- Temporarily exclude one or multiple source clusters in the browser via pure client-side recalculation (`simulateWithoutSourceGroups`) without calling a model, mutating PostgreSQL, or altering exports.
- Excluding a group removes all detected duplicates and reprints belonging to that cluster at once, displaying live `Baseline → Simulated` deltas across the verdict card, support/refute bar, and KPI counters.
- **Automatic sensitivity diagnosis** (`analyzeSensitivity`) proactively surfaces fragile findings—such as a single cluster flipping `MIXED → SUPPORTED`, or `0` primary sources supporting a claim—with one-click stress-test actions.
- Ships with a standalone interactive demo right out of the box: `/analyses/demo:bridge-opening-what-if`.

### 2. Follow the Trail to Primary Sources (Citation Hop + Europe PMC + Anti-SEO)
- **Anti-SEO ranking:** demotes e-commerce storefronts and thin SEO pages below substantive reporting and institutional records.
- **Citation Hop (up to 2 hops):** extracts outbound scientific and primary-source links (`PMC`, `PubMed`, `NIH`, `WHO`, `NASA`, `USGS`, `doi.org`, and `PMC`/`PMID` references) from secondary articles, fetches the underlying primary source automatically, and creates explicit `CITES` edges in the provenance graph.
- **Cross-lingual Europe PMC discovery:** for Russian scientific claims, discovers relevant open-access peer-reviewed literature via **Europe PMC** without translating or mutating the confirmed Russian claim text.

### 3. Indexed Passage Selection, Verbatim UTF-16 Gate & Snapshot Reader
- The server segments each captured snapshot into numbered contiguous passages (`[P1]`, `[P2]`, …). The classifier selects a passage ID and relation—or explicitly reports `no_relevant_quote`—without retyping text or inventing character offsets.
- Every accepted fragment is re-validated against `readableText` and canonicalized to exact half-open UTF-16 offsets `readableText.slice(start, end)`.
- **Snapshot Reader modal:** opens the archived plain-text snapshot offline and scrolls directly to the highlighted verbatim quotation.

### 4. Real-Time SSE Investigation Stream & Paragraph / AI-Answer Audit
- **Live Server-Sent Events (`POST /api/analyses/stream`):** streams candidate discovery, fetches, citation hops, classification steps, and `EXACT MATCH` quote locks in real time with cancellation support.
- **Multi-claim decomposition & paragraph audit:** paste a multi-sentence claim or AI-generated answer, confirm the decomposed atomic claims, and either check claims one by one ("Check next claim →") or audit the entire paragraph into a unified claim-by-claim dossier.

### 5. Evidence Desk Workspace & SSR-Safe Bilingual UI (EN / RU)
- **Readable Evidence Route (`Publication | Fragment | Claim`)** with isolated 3-node / 2-edge trail highlighting, plus a **full interactive graph** (`/graphs/[id]`) and **keyboard-first table view**.
- Cookie-backed **SSR-safe English / Russian switching** (`claim-trail-language`) with zero hydration flash, original-language (`EN`) quotation badges under Russian claims, and numeric-precision callouts when quotes contain specific percentages/ranges absent from the broader claim.

### 6. Audit-Safe Manual Corrections & Standards-Based Exports
- Human reviewers can override a relation with a note while preserving the original author (`fixture` or model) and original explanation separately, with clean one-click revert.
- Hard invariant guard (`422` on API + disabled in UI): a fragment-less `MISSING_EVIDENCE` gap can never be promoted into `SUPPORTS` or `REFUTES`.
- **Four export formats:** Product JSON, structured Markdown report, validated **W3C PROV JSON-LD** (`prov:Entity`, `prov:Activity`, `prov:Agent`, `prov:wasDerivedFrom`, `prov:wasQuotedFrom`, `prov:hadPrimarySource` with zero unresolved internal links), and self-contained Replay Snapshots.

### 7. Defense-in-Depth Safe Fetcher & `PUBLIC_DEMO_MODE`
- HTTP(S)-only safe fetcher with DNS/IP validation blocking `localhost`, private/reserved IP ranges, unsafe redirects, oversized payloads, raw HTML rendering, and recognizable anti-bot/paywall placeholders.
- Official API fallbacks for **NCBI BioC (PMC)**, **NCBI E-utilities (PubMed)**, and **Wikipedia EN/RU** under identical timeout and byte limits.
- **`PUBLIC_DEMO_MODE=true`:** locks all routes to built-in read-only demo records and disables live provider calls, edits, deletions, personal history, and Fake-IP DNS support for safe public hosting.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["Next.js 16 Evidence Desk (SSR-safe EN/RU)"]
    UI["Route Map · Table · Graph · Snapshot Reader"]
    WhatIf["Pure Client What-If & Fragility Engine"]
    SSE["Live SSE Stream & Paragraph Audit"]
  end

  subgraph Server["Next.js App & Route Handlers"]
    API["REST + SSE API & Export Routes"]
    Pipeline["Live Pipeline (Search · Anti-SEO · Citation Hop)"]
    Fetcher["SSRF-Safe Fetcher (HTML · BioC · PubMed · Wiki)"]
  end

  subgraph Core["@claim/core (Pure Domain Engine)"]
    Gate["Indexed Passage & Verbatim UTF-16 Gate"]
    Graph["Lineage Clustering · Summary · Counterfactuals"]
    Exports["W3C PROV JSON-LD · Markdown · Snapshot"]
  end

  subgraph Infra["Storage, Providers & Verification"]
    PG["PostgreSQL 16 (JSONB + Source Versions)"]
    Providers["Local SearXNG · Europe PMC · Groq · opt-in Tavily"]
    Eval["@claim/fixtures (15+1) & @claim/evaluation"]
  end

  UI --> API
  WhatIf -. "pure functions" .-> Graph
  SSE -->|"POST /api/analyses/stream"| Pipeline
  API --> Pipeline
  API --> Exports
  API --> PG
  Pipeline --> Fetcher
  Pipeline --> Providers
  Pipeline --> Gate
  Gate --> Graph
  Eval --> Core
```

---

## Quick Start

### Prerequisites
- **[Bun](https://bun.sh/) `1.2+`**
- **Docker** (Docker Desktop / OrbStack / Colima) for local PostgreSQL + SearXNG

### 1. Run locally (with PostgreSQL + local SearXNG)

```bash
git clone git@github.com:Dev-PGVAA/source-graph.git
cd source-graph
bun install
cp .env.example .env.local
bun run dev
```

`bun run dev` automatically:
1. Starts loopback-only **PostgreSQL 16** (`127.0.0.1:55432`) and local **SearXNG** (`127.0.0.1:8888`).
2. Applies SQL migrations and seeds missing demo analyses non-destructively (`saveIfAbsent`).
3. Launches the web app on **`http://localhost:3000`**.

Shut down local containers when finished:

```bash
bun run db:down
```

### 2. Zero-DB read-only public demo mode

Want to inspect the UI, counterfactual What-If engine, exports, and evaluation dashboard without Docker or API keys?

```bash
PUBLIC_DEMO_MODE=true bun --cwd apps/web dev
```

### 3. Built-in demos worth opening first

| Route | What it demonstrates |
|---|---|
| `/analyses/demo:bridge-opening-what-if` | Flagship counterfactual demo: 2 clustered reprints (`SUPPORTED`) vs. 1 conflicting official notice (`REFUTED`) → live `MIXED → REFUTED` / `SUPPORTED` recalculation |
| `/analyses/demo:pluto-planets` | Multi-stance evidence (`SUPPORTS`, `REFUTES`, `CONTEXT`) with distinct verbatim quotes and manual override audit trail |
| `/analyses/demo:everest-height` | Primary-source filtering, Snapshot Reader quote highlighting, and W3C PROV JSON-LD export |
| `/analyses/demo:unknown-radio` | Explicit evidence gap (`0` argument groups, `MISSING_EVIDENCE` fabrication guard) |
| `/evaluation` | 3-tier verification dashboard: contract fixtures, controlled mechanism checks, and sealed AVeriTeC sprint protocol |

---

## Live Mode & Search Policy

Provider secrets belong **only** in `.env.local` (auto-loaded from the repository root) and never enter the client bundle or exports.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://claim:claim@127.0.0.1:55432/claim_provenance` | Local PostgreSQL instance |
| `SEARCH_PROVIDER` | `searxng` | `searxng` (local Docker, no paid key) or explicit `tavily` |
| `SEARXNG_URL` | `http://127.0.0.1:8888` | Local loopback SearXNG endpoint |
| `GROQ_API_KEY` | *(empty)* | Enables live indexed-passage classification & claim assistance |
| `GROQ_MODEL` | `openai/gpt-oss-20b` | Structured classifier model |
| `TAVILY_API_KEY` | *(empty)* | Ignored unless `SEARCH_PROVIDER=tavily` is explicitly set |
| `MAX_LIVE_FETCH_ATTEMPTS` | `8` | Max candidate URLs fetched per run |
| `MAX_LIVE_SOURCES` | `4` | Max fetched pages sent for classification |
| `PUBLIC_DEMO_MODE` | `false` | Locks the deployment to built-in read-only demo fixtures |

**Pipeline guarantees in live mode:**
- **Transparent fallback:** if local SearXNG is unavailable or returns no usable candidates, discovery falls back transparently to open public-knowledge search (Wikipedia EN/RU + Europe PMC Open Access).
- **Optional query refinement:** on step 2 of `/analyze`, you can attach extra search terms (e.g., English scientific keywords for a Russian claim) without modifying the confirmed claim wording.
- **Direct article mode:** providing a single public HTTP(S) URL skips search and fallback entirely and audits only that document.

---

## API & Exports

| Endpoint | Method | Description |
|---|---|---|
| `/api/claims/normalize` | `POST` | Normalize & decompose a statement into confirmable atomic claims |
| `/api/analyses` | `GET` / `POST` | Paginated analysis summaries / synchronous live analysis run |
| `/api/analyses/stream` | `POST` | Real-time SSE pipeline stream (search, fetch, citation hop, quote match) |
| `/api/analyses/[id]/edges/[edgeId]` | `PATCH` | Record an audit-logged manual relation override (blocks gap fabrication) |
| `/api/analyses/[id]/corrections/[edgeId]/revert` | `POST` | Revert a manual override and restore original attribution/explanation |
| `/api/analyses/[id]/export.json` | `GET` | Product JSON export (omits raw full-page snapshots) |
| `/api/analyses/[id]/report.md` | `GET` | Structured Markdown report separating arguments, structural links, and notes |
| `/api/analyses/[id]/prov.json` | `GET` | Validated W3C PROV JSON-LD provenance graph |
| `/api/analyses/[id]/snapshot.json` | `GET` | Self-contained replay snapshot including archived readable text |
| `/api/evaluation` | `GET` | Live contract, mechanism, and blinded-sprint evaluation summary |
| `/api/readiness` | `GET` | Runtime mode, database, search, and model readiness diagnostics |

---

## Verification & Honest Evaluation

Run the full verification and evaluation suite locally:

```bash
bun run check
bun run evaluate
```

`bun run check` executes TypeScript strict type-checking across workspaces, **80 automated tests** (`@claim/core`, `@claim/web`, `@claim/evaluation`), strict fixture & PROV-LD link validation, and the Next.js production build.

### Three-layer evaluation discipline
1. **Offline contract suite (`15` fixtures + `1` instructional demo):** verifies schema invariants, edge rules, and zero-dangling-reference PROV JSON-LD export (`15/15` passing).
2. **Controlled mechanism checks (real code paths on stored snapshots):**
   - Verbatim paraphrase gate: **`16 / 16`** paraphrased/mutated quotes rejected (`100%` rejection vs. admitted without gate).
   - Lineage deduplication: duplicate/reprint chains collapse accurately into single argument-bearing source groups.
   - Counterfactual purity: `demo:bridge-opening-what-if` transitions deterministically (`MIXED → REFUTED` without copy cluster, `MIXED → SUPPORTED` without conflicting notice) with zero state mutation.
   - Gap fabrication guard: blocks promoting `MISSING_EVIDENCE` into `SUPPORTS`/`REFUTES`.
3. **Blinded external protocol:** a 5-case AVeriTeC feasibility sprint manifest with a sealed gold key (`docs/feasibility-sprint.md`), kept strictly separate from offline contract checks.

> [!NOTE]
> **Honest Scope & Limitations**
> The 15 version-controlled fixtures test **implementation invariants**, not open-web generalization, and are never framed as a live benchmark against frontier LLMs. Claim Trail deliberately excludes PDF parsing, social-media monitoring, user accounts, universal domain trust scores, and paywall/CAPTCHA/login bypasses.

---

## Repository Structure

```text
source-graph/
├── apps/web/               # Next.js 16 App Router UI, Evidence Desk, SSE & REST APIs, safe fetcher, PostgreSQL repo
├── packages/core/          # Pure TypeScript domain model, verbatim UTF-16 gate, clustering, counterfactuals, PROV-LD/MD exports
├── packages/fixtures/      # 15 contract fixtures + 1 counterfactual instructional demo + strict validator
├── packages/evaluation/    # Contract runner, controlled mechanism suite, sealed AVeriTeC sprint manifest
├── infra/                  # Loopback Docker Compose (PostgreSQL 16 + SearXNG) & SQL migrations
├── scripts/                # Local dev orchestrator (DB + SearXNG + migrations + seed + Next.js)
└── docs/                   # Architecture, methodology, technical note, feasibility sprint, negative results
```

## Documentation

- [Architecture](docs/architecture.md) — system boundaries, fetcher security model, and PROV-LD mapping
- [Methodology & Limitations](docs/methodology.md) — source roles, duplicate/reprint clustering rules, and non-goals
- [Technical Note](docs/technical-paper.md) — pipeline `3.1.0` design, formal invariants, and threats to validity
- [Evaluation](docs/evaluation.md) — contract suite vs. mechanism checks vs. external benchmarks
- [Feasibility Sprint (Blinded AVeriTeC Protocol)](docs/feasibility-sprint.md) — protocol for measuring quote-gate precision/recall tradeoffs
- [Case Studies](docs/case-studies.md) & [Negative Results Register](docs/negative-results.md)

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for workspace conventions and non-negotiable provenance invariants.
- For security issues (SSRF, secret handling, `PUBLIC_DEMO_MODE` isolation), please see [SECURITY.md](SECURITY.md) rather than opening a public issue.

## License

Released under the [MIT License](LICENSE) © 2026 [Artem Volkov](https://github.com/Dev-PGVAA).
