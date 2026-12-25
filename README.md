# Claim Trail

A bilingual (English/Russian), local single-user research prototype for tracing a public factual claim through source provenance and exact evidence fragments.

It creates an evidence map, not a truth verdict. `SUPPORTED`, `REFUTED`, `MIXED`, and `INSUFFICIENT` describe the available validated fragments. Confidence is confidence in the classification, never a probability that the claim is true.

## What is included

- Explicit claim normalization, decomposition, and atomic-claim confirmation before an analysis starts.
- A calmer evidence-first graph plus keyboard-first table view, node/edge details, filters, accessible labels, zoom/pan/fit controls, durable analysis URLs, and reduced-motion support.
- English/Russian UI switcher that persists on the device, with English and Russian claim input.
- A no-secret readiness ledger for fixtures, storage, search, and model capabilities, plus a typed API error contract that names the failed stage, retryability, and exact invalid field.
- Accessible inline recovery: invalid values stay in place, focus returns to the affected field, duplicate/stale submissions are blocked, and a failed live run is never silently replaced with demo evidence.
- Optional direct-article mode: supply one public HTTP(S) article URL to skip Tavily search and run the same safe fetch, model classification, and exact-quotation validation against that page. When PMC serves an access placeholder, Claim Trail may use NCBI's official BioC full-text representation for that same public article.
- Evidence-complete edges: `SUPPORTS`, `REFUTES`, `QUOTES`, and `DERIVED_FROM` are invalid without a saved exact fragment and proof snapshot containing URL, attribution, publication/retrieval time, document position, relation explanation, and temporal status.
- Manual relation corrections, retained automatic values, and revert.
- Product JSON, Markdown, W3C PROV-inspired JSON-LD, and reproducible snapshot exports.
- SHA-256 page versions, change detection, primary/duplicate/reprint lineage, citation-cycle and indirect-self-citation findings, structured run reports, and independence by source cluster.
- Executable precision/recall/F1 benchmark, four RAG/provenance ablations, negative-results register, evaluation dashboard, technical paper, and three public case studies.
- 15 version-controlled offline fixtures, including a three-case sports-supplement track, which never call the network, search, or a model provider.
- PostgreSQL-backed history when `DATABASE_URL` is set; a process-local fallback keeps offline demos usable before PostgreSQL is started.
- Opt-in Tavily search and Groq strict Structured Outputs adapters for live analysis. With no server-side keys, live mode stops transparently with an `INSUFFICIENT` partial result and does not invent sources.

## Run locally

Requirements: Bun 1.2+, Docker Desktop, and a browser. The default binds the container only to `127.0.0.1:55432`, avoiding both local PostgreSQL on 5432 and IPv6 `localhost` ambiguity. If 55432 is occupied, adjust the host port and `DATABASE_URL` together before starting the stack.

```bash
bun install
cp .env.example .env.local
bun run dev
```

`bun run dev` starts the loopback-only PostgreSQL container on `55432`, waits until it is healthy, applies the migration, seeds the 15 demo fixtures, then starts the web app. Open `http://localhost:3000` for the public project landing or `/analyze` to choose an offline demo case. Every saved analysis also has a shareable local route at `/analyses/<id>`. Demo mode requires no API keys and makes no network calls.

The public research surfaces are `/`, `/evaluation`, and `/paper`; the legacy `/project` address permanently redirects to `/`. Recalculate the versioned benchmark with `bun run test:evaluation` and `bun run evaluate`.

To shut down the local database:

```bash
bun run db:down
```

## Optional live mode

Set these variables only in `.env.local`; they never reach the client bundle or exports:

```bash
SEARCH_PROVIDER=searxng
SEARXNG_URL=http://127.0.0.1:8888
GROQ_API_KEY=...
GROQ_MODEL=openai/gpt-oss-20b
```

By default, `bun run dev` starts a loopback-only local **SearXNG** container (`127.0.0.1:8888`) alongside PostgreSQL (`127.0.0.1:55432`) so web search requires zero paid search keys. If SearXNG is unavailable or returns no article URLs, the pipeline falls back transparently to open public-knowledge search (Wikipedia EN/RU + Europe PMC Open Access) and logs the fallback in the run report. Tavily (`SEARCH_PROVIDER=tavily` + `TAVILY_API_KEY`) remains supported as an optional provider.

Live mode classifies at most four canonical public HTTP(S) URLs by default so one analysis stays within the typical free-plan token budget; `MAX_LIVE_SOURCES` can raise the cap to six. If an article URL is supplied, search is skipped and only `GROQ_API_KEY` is required. The fetcher rejects non-HTTP(S), localhost, private/reserved addresses, unsafe redirects, non-success HTTP responses, access/anti-bot pages, non-HTML responses, and oversized responses before model classification (while permitting RFC 2544 Fake-IP TUN DNS resolution on desktop VPNs unless `BLOCK_FAKE_IP_DNS=true`). It does not log in, solve CAPTCHAs, bypass paywalls, or render raw third-party HTML. Groq receives only a bounded relevant excerpt from each current source; Cyrillic and Latin claim terms can both anchor that excerpt. Model-authored summaries, explanations, and source-role notes are validated against the selected RU/EN interface language; exact quotations and source titles remain unchanged. This app does not retain provider raw logs. The adapter uses Chat Completions with strict JSON Schema output, one bounded `429` retry, and one language-correction retry. See [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs) and [rate limits](https://console.groq.com/docs/rate-limits).

## Verify

```bash
bun run check
```

This runs TypeScript checks, core/web/evaluation tests, fixture validation, and the production build.

The product-hardening specification and dependency-ordered implementation tickets are saved in `docs/portfolio-product-hardening-spec.md` and `docs/portfolio-product-hardening-tickets.md`. Browser QA evidence is under `artifacts/product-audit/phase25/`.

## Project map

- `apps/web` — Next.js 16 UI, route handlers, PostgreSQL repository, safe fetcher, provider adapters, and the i18n presentation layer.
- `packages/core` — versioned domain schema, validation, graph status rules, corrections, and exports.
- `packages/fixtures` — 15 JSON-backed offline cases and fixture validator.
- `packages/evaluation` — executable benchmark, metrics, bounded baseline, and case-study selection.
- `infra` — Docker Compose and PostgreSQL migration.
- `docs` — architecture, methodology, evaluation, limits, and demo script.

## Honest limits

The included fixture sources are reproducible stored snapshots for contract testing. The 100% Claim Trail fixture score is not an estimate of open-web generalization, and the deterministic LLM-only-style comparison is not a live named-model benchmark. Before a public feasibility claim, run an independently annotated evaluation. The prototype deliberately excludes PDFs, social monitoring, accounts, medical/legal/financial guidance, universal source trust scores, and production hosting.
