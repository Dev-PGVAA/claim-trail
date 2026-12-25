# Phase 25 product audit

## Evidence

- `01-landing.png` — Evidence Desk landing at desktop width.
- `02-analyze.png` — claim entry surface.
- `03-invalid-claim.png` — native/API validation feedback.
- `04-confirmation.png` — confirmation step.
- `05-demo-result.png` — reproducible evidence workspace.
- `06-demo-run-report.png` — run report and source summary.

## Findings before implementation

1. Claim validation returns English copy while RU is selected, keeps focus on the submit button, and does not visually bind the error to the claim field.
2. The confirmation heading consumes too much of the utility surface and makes the input feel compressed.
3. The form does not explain provider readiness before the user commits to a live run.
4. The running view lists a complete pipeline as if live progress were observable, but the request is synchronous.
5. API errors lose `code` at the client boundary and cannot distinguish field, stage, or retryability.
6. The workspace warning state uses the same generic amber block for limitations and hard errors.
7. A completed fixture audit labels the chosen atomic claim “анализируется”, which reads as an active run instead of “selected for analysis”.
8. The demo result is visually strong and should be preserved; changes should focus on state semantics, typographic compression, and recovery rather than a new layout.

## Planned correction

Use a typed error/readiness contract, inline field notes, request guards, truthful non-streaming running language, final-status ledger, and compact Evidence Desk state styling. Preserve the existing evidence graph, public-source security checks, local single-user history, and exact-fragment boundary.

## Follow-up: atomic picker AI-slop fix

- Reworked the decomposition rows so `01` / `02` read as compact ledger metadata instead of a detached number gutter.
- Removed the generic pill treatment and thick active inset strip; selected state now uses a restrained paper/acid tint with a single neutral border.
- Rechecked the same compound-claim flow at desktop and 390px mobile widths: two rows remain readable, selectable, and `scrollWidth - innerWidth = 0`.
- Evidence: `13-picker-fixed.png` and `14-picker-fixed-mobile.png`.
