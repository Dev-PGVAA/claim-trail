# Verification record — updated 2026-08-11

## Passed in this workspace

| Area | Evidence |
|---|---|
| Claim validation and normalization | Core tests cover English and Russian normalization, supported-script rejection, and compound-claim decomposition in both languages. |
| Direct article selection | Web tests prove that a supplied article URL bypasses search while an empty URL preserves provider search; the API still applies the public-URL policy. |
| No-citation/no-evidence invariant | Core unit test plus 15 fixture validations. |
| Evidence status, correction audit and export schema | Core tests; browser checked `SUPPORTS → REFUTES → revert`. |
| Offline fixtures | `bun run test:fixtures`: 15 fixtures validated without network or keys. |
| Graph/table UI and responsive alternative | Browser smoke test: demo load, graph/table switch, edge detail, correction/revert; 600px viewport opens table view by default. |
| Type and production compilation | `bun run check` passed: typecheck, tests, fixtures, and Next production build. |
| Groq adapter migration | Two Bun tests verify the Groq endpoint, JSON Schema request format, and rejection of malformed model output. |
| PostgreSQL persistence | Docker config renders `127.0.0.1:55432 → 5432`; the container was healthy and `bun run db:seed` saved all 15 demo analyses. |

## Documented release exceptions

1. **Live provider execution is partially verified.** On 2026-08-09 a configured local run of “The Sun is a planet in the Solar System.” persisted three public sources, one exact validated fragment, and `PUBLISHED_IN` plus `REFUTES` relations. Individual third-party pages can still fail safe fetching, and Groq/Tavily capacity remains account-dependent.
2. **External human evaluation is intentionally not claimed.** The 15 deterministic fixtures validate stored source snapshots and graph contracts. The five-case AVeriTeC run and reviewer log in `docs/feasibility-sprint.md` must be recorded before claiming the feasibility gate or external validation.

These are release-gate exceptions, not hidden failures. The offline demo path is fully checked; the unresolved items are explicitly surfaced in the product and documentation.
