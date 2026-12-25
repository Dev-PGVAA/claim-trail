# Claim Trail

A bilingual (English/Russian), local research prototype for tracing a public factual claim through source provenance, verbatim quotations, copy grouping, and counterfactual sensitivity (“What changes without this source?”).

It creates an inspectable evidence record, not a truth verdict. `SUPPORTED`, `REFUTED`, `MIXED`, and `INSUFFICIENT` describe only the validated quotations present in the loaded sample. Hardcoded model confidence percentages are omitted in favor of verifiable provenance signals.

## What is included

- **Explicit claim normalization, decomposition, and confirmation** before any provider is called, plus a one-click “Check next claim” transition preserving context and URL mode.
- **Indexed passage selection & verbatim UTF-16 gate:** the server numbers contiguous passages `[P1]`, `[P2]`, … in the saved page snapshot; Groq selects a passage ID and relation (or explicitly reports “no relevant passage”) without retyping text or supplying offsets. Every accepted fragment is re-validated against `readableText` and canonicalized to `readableText.slice(start, end)`.
- **“Test without this source” (counterfactual recalculation):** temporarily excludes an entire publication group (including detected duplicates and reprints) in the browser using the same pure summary function, showing `Baseline → Without group` and which quote(s) remain—without calling the model, mutating the database, or altering exports. Includes a standalone fictional instructional demo (`demo:bridge-opening-what-if`).
- **Readable Evidence Route + Snapshot Reader:** natural reading order (`Publication | Fragment | Claim`) with `>= 14px` HTML rows and SVG connectors for 1–6 sources, vertical mobile flow, isolated 3-node / 2-edge trail highlighting, an accessible modal that opens the saved snapshot directly at the highlighted quote without fetching the web, plus a full graph view at `/graphs/[id]` and keyboard-first table view.
- **Honest publication-group counting & audit trail:** separates loaded pages, validated fragments, all loaded groups, and publication groups with `SUPPORTS`/`REFUTES` arguments (`0` when none exist); records separate timings and machine outcome codes for `fetch`, `classify`, and `evidence`.
- **Manual corrections with audit integrity:** forbids converting a fragment-less gap into `SUPPORTS`/`REFUTES`, preserves original author (including `fixture`) and original explanation separately from manual notes, and restores cleanly on revert.
- **Exports:** product JSON, structured Markdown (separating arguments from structural links and preserving manual notes), fully validated W3C PROV JSON-LD (zero unresolved internal references), and reproducible snapshots.
- **15 version-controlled offline contract fixtures + 1 standalone instructional demo**, plus contract checks, controlled mechanism illustrations, and a blinded 5-case AVeriTeC sprint protocol (`docs/feasibility-sprint.md`).
- **PostgreSQL persistence** with paginated summary listing (`listSummaries`), targeted URL-version lookups (`latestSourceVersionsByUrls`), non-destructive seeding (`saveIfAbsent`), and an explicit read-only **`PUBLIC_DEMO_MODE=true`** guard for internet demos.

## Run locally

Requirements: Bun 1.2+, Docker Desktop, and a browser.

```bash
bun install
cp .env.example .env.local
bun run dev
```

`bun run dev` starts loopback-only PostgreSQL (`127.0.0.1:55432`) and local **SearXNG** (`127.0.0.1:8888`), runs migrations, seeds missing demo records without overwriting local edits, and starts the Next.js app on `http://localhost:3000`.

To shut down the local containers:

```bash
bun run db:down
```

## Optional live mode & search policy

Set provider variables only in `.env.local`; they never reach the client bundle or exports:

```bash
SEARCH_PROVIDER=searxng
SEARXNG_URL=http://127.0.0.1:8888
GROQ_API_KEY=...
GROQ_MODEL=openai/gpt-oss-20b
```

- **Local SearXNG** queries external public search engines without paid API keys. Candidate URLs are deduplicated, ranked by keyword relevance and domain diversity, and processed from a queue (`MAX_LIVE_FETCH_ATTEMPTS=8`, `MAX_LIVE_SOURCES=4` classifications by default). If SearXNG fails, returns nothing, or yields zero usable pages, the pipeline falls back transparently to open public-knowledge search (Wikipedia EN/RU + Europe PMC Open Access).
- **Optional query refinement:** on step 2, you may add search keywords (for example, English terms or `systematic review` for Russian scientific claims) without translating or altering the confirmed claim.
- **Strict Tavily opt-in:** a leftover `TAVILY_API_KEY` does **not** activate paid Tavily search unless `SEARCH_PROVIDER=tavily` is explicitly set.
- **Direct article mode:** supplying one public HTTP(S) URL skips search and fallback entirely and inspects only that page (using NCBI's official BioC full-text API for PMC when HTML is blocked, and Wikipedia's API for EN/RU Wikipedia).
- **Public demo hosting (`PUBLIC_DEMO_MODE=true`):** restricts all routes to read-only built-in demo records, disables live provider calls, edits, deletions, personal history, and Fake-IP TUN DNS compatibility.

## Verify

```bash
bun run check
bun run evaluate
```

`bun run check` runs TypeScript type-checking, core/web/evaluation tests, strict fixture & PROV-LD validation, and the Next.js production build.

## Project map

- `apps/web` — Next.js 16 UI, workspace projection, readable route map, snapshot reader, API routes, PostgreSQL repository, safe fetcher, and provider adapters.
- `packages/core` — versioned domain schema, verbatim UTF-16 quote gate, unified summary & counterfactual engine, corrections, PROV-LD validator, and exports.
- `packages/fixtures` — 15 JSON-backed contract fixtures, 1 standalone instructional counterfactual demo, and strict validator.
- `packages/evaluation` — executable contract suite, controlled mechanism checks, blinded AVeriTeC sprint manifest (with sealed gold key), latency summary, and negative-results register.
- `infra` — Docker Compose (PostgreSQL + SearXNG) and SQL migration.
- `docs` — architecture, methodology, feasibility sprint, technical note, and iteration plans.

## Honest limits

The 15 stored contract fixtures verify implementation invariants, not open-web generalization, and are never compared directly against live LLMs on the dashboard or landing page. Before making empirical quality claims, execute the blinded AVeriTeC feasibility sprint (`docs/feasibility-sprint.md`) and expand to an independently annotated live dataset. The prototype deliberately excludes PDFs, social monitoring, user accounts, paywall/CAPTCHA bypasses, and universal source trust scores.
