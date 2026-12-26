# Contributing to Claim Trail

Contributions, bug reports, and security reviews are welcome.

## Development Setup

Requirements: Bun `1.2+` and Docker (optional when running tests or `PUBLIC_DEMO_MODE=true`).

```sh
bun install
cp .env.example .env.local
bun run dev
```

Run the full verification and evaluation suite before opening a PR:

```sh
bun run check
bun run evaluate
```

To test the read-only demo without starting PostgreSQL or SearXNG:

```sh
PUBLIC_DEMO_MODE=true bun --cwd apps/web dev
```

## Non-Negotiable Invariants

Before opening a pull request, make sure your changes preserve these guarantees:

1. **Verbatim UTF-16 quote gate:** Every `SUPPORTS` or `REFUTES` edge must validate against `readableText` and canonicalize to `readableText.slice(start, end)`.
2. **No synthetic confidence percentages:** Never render hardcoded or model-generated `%` confidence scores in the UI or exports; surface verifiable provenance signals instead.
3. **Gap fabrication guard:** Never allow fragment-less `MISSING_EVIDENCE` gaps to be promoted into `SUPPORTS` or `REFUTES` via UI or API.
4. **Pure counterfactuals:** "What changes without this source?" recalculations must stay pure client-side functions—no model calls, no database mutations, and no altered baseline exports.
5. **Pure core boundary:** Keep `packages/core` free of network, filesystem, and React/Next.js dependencies.
6. **Fetcher & demo-mode isolation:** Never weaken SSRF, private-IP, redirect, or byte-cap checks in `apps/web/src/server/fetcher.ts`, and keep `PUBLIC_DEMO_MODE=true` strictly read-only.
7. **Bilingual parity & honest evaluation:** Keep EN/RU copy synchronized without SSR hydration mismatches, never mutate confirmed claims or exact quotes on language switch, and keep offline contract fixtures strictly separate from live benchmarks.

## Pull Request Checklist

- `bun run check` passes (typecheck, core/web/evaluation tests, fixture & PROV-LD validation, Next.js build)
- `bun run evaluate` runs cleanly
- New behavior and bug fixes include focused unit or route tests
