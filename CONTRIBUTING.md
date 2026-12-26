# Contributing to Claim Trail (`source-graph`)

Thanks for your interest in contributing to **Claim Trail**. Because this project is a provenance-first research tool, changes are reviewed not only for code quality but also for adherence to our evidence-integrity invariants.

## Local Development Setup

Requirements: **Bun `1.2+`** and **Docker** (optional if you only run tests or `PUBLIC_DEMO_MODE=true`).

```bash
bun install
cp .env.example .env.local
bun run dev
```

To run the read-only demo without PostgreSQL or SearXNG:

```bash
PUBLIC_DEMO_MODE=true bun --cwd apps/web dev
```

## Workspace Boundaries

- `packages/core` — **pure TypeScript only** (no network, no filesystem, no React/Next.js imports). Houses domain types, URL validation, the verbatim UTF-16 quote gate, lineage clustering, counterfactual simulation, sensitivity diagnosis, and exports.
- `packages/fixtures` — version-controlled offline contract fixtures (`cases.json`) and strict schema/invariant validation.
- `packages/evaluation` — executable contract suite, controlled mechanism checks, and blinded sprint manifest.
- `apps/web` — Next.js 16 App Router UI, SSR-safe RU/EN i18n, SSE & REST API routes, SSRF-hardened fetcher, provider adapters, and PostgreSQL repository.

## Non-Negotiable Provenance Invariants

Before opening a pull request, make sure your change preserves all of the following:

1. **Verbatim UTF-16 quote gate:** Every `SUPPORTS` or `REFUTES` edge must validate against `readableText` and canonicalize to `readableText.slice(start, end)`. Never allow ungrounded or paraphrased model quotes to enter the evidence graph.
2. **No synthetic confidence percentages:** Do not render model-generated confidence percentages in the UI or exports; surface verifiable provenance signals instead.
3. **Gap fabrication guard:** Fragment-less `MISSING_EVIDENCE` gaps must never be converted into `SUPPORTS` or `REFUTES` via UI or API.
4. **Pure counterfactuals:** "What changes without this source?" simulations must remain pure client-side recalculations—never calling models, mutating database rows, or altering exported baseline records.
5. **Fetcher & demo-mode safety:** Never weaken SSRF / private-IP / redirect / size-limit checks in `apps/web/src/server/fetcher.ts`, never expose server secrets to client bundles, and keep `PUBLIC_DEMO_MODE=true` strictly read-only.
6. **Bilingual parity (EN / RU):** Keep user-facing strings localized in both English and Russian without SSR hydration mismatches, and never translate or mutate a confirmed user claim or exact source quotation.
7. **Honest evaluation:** Keep offline contract checks strictly separated from empirical open-web benchmarks; do not frame fixture pass rates as live LLM accuracy.

## Verification Checklist

Run the full check suite before submitting a PR:

```bash
bun run check
bun run evaluate
```

All TypeScript checks, unit/integration tests (`packages/core`, `apps/web`, `packages/evaluation`), fixture & PROV-LD validations, and the Next.js production build must pass.

## Submitting Pull Requests

- Keep PRs focused on a single feature, bug fix, or documentation update.
- Use clear commit messages (e.g., `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`).
- Add regression tests in `packages/core/test/core.test.ts` or `apps/web/src/**/*.test.ts` for any bug fix or new pipeline behavior.
- Fill out the [Pull Request template](.github/PULL_REQUEST_TEMPLATE.md).
