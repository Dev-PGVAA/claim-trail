# Claim Trail hardening tickets

Dependency order: `T1 → T2 → T3 → T4 → T5 → T6`

Smallest usable milestone: T1–T3. At that point the product exposes truthful readiness, validates exact fields, prevents duplicate/stale submissions, and maps failures to recoverable stages.

Blocking risks or decisions: none. Provider readiness can verify configuration only, not external provider health; deployment remains out of scope.

## T1 Establish the error and readiness contract
**Goal:** Add one typed, non-secret API error envelope and one read-only capability endpoint.
**Why now / dependency:** Every client recovery state depends on stable error and readiness semantics.
**Scope:** API helper types, field/stage/retryability metadata, safe unexpected-error mapping, provider/storage capability reporting, focused tests.
**Implementation notes:** Reuse existing provider configuration and repository factory; report booleans/identifiers only; keep no-store headers; do not probe billable providers.
**Acceptance criteria:** All touched error responses match the envelope; validation names its field; readiness exposes fixtures/storage/search/model without secrets; unknown failures do not leak stack/internal details.
**Verification:** Unit tests for envelope serialization and readiness derivation; typecheck.
**Out of scope:** Provider health calls, telemetry, deployment checks.
**Estimated session:** one focused session

## T2 Harden claim entry and confirmation
**Goal:** Make the analysis form precise, localized, accessible, and resistant to duplicate or stale requests.
**Why now / dependency:** Uses T1 error metadata and is the highest-frequency failure surface.
**Scope:** Field errors, focus management, input preservation, readiness ledger, submit guards, abort/ignore stale response behavior, confirmation validation.
**Implementation notes:** Keep the existing three-stage flow; do not add a wizard route; use native labels and `aria-describedby`; fixture actions remain available when live providers are unavailable.
**Acceptance criteria:** Invalid claim and URL errors appear at the correct field in RU/EN; focus moves correctly; inputs persist; double submit makes one request; controls recover after failure.
**Verification:** Focused client/helper tests where feasible plus browser checks for invalid, valid, and unavailable-provider states.
**Out of scope:** Realtime provider progress, autosave drafts.
**Estimated session:** one focused session

## T3 Make analysis failures and partial results truthful
**Goal:** Preserve exact stage semantics from provider configuration through persistence and retry.
**Why now / dependency:** Completes the vertical reliability slice started by T1 and T2.
**Scope:** Analysis route exception mapping, pipeline step stages, zero-source vs zero-fragment distinction, persistence failure handling, immutable retry behavior, tests.
**Implementation notes:** Preserve existing fetch protections and evidence validation; valid sources survive sibling failures; retry continues to create a new analysis ID.
**Acceptance criteria:** Configuration, search, fetch, classification, exact-match, and persistence failures are distinguishable; no evidence relation exists without a validated exact fragment; retry leaves the original record intact.
**Verification:** Pipeline and route-helper tests; fixture regression checks; manual retry inspection.
**Out of scope:** Queueing, provider substitution, automatic demo fallback.
**Estimated session:** one focused session

## T4 Polish Evidence Desk system states
**Goal:** Give readiness, validation, running, warning, partial, empty, and failure states a unique, coherent visual language.
**Why now / dependency:** Requires final behavior from T2–T3 so visual states are not decorative placeholders.
**Scope:** Editorial scale reduction on utility pages, error ledger component/styles, non-fabricated running copy, responsive spacing, reduced motion, compact typography.
**Implementation notes:** Keep Source Serif 4 + IBM Plex Sans and the paper/acid/blue/oxblood system; prefer ledger rows and margin notes over rounded generic alert cards.
**Acceptance criteria:** Every major state is visually distinct but consistent; utility headings fit without crowding; desktop/mobile have no clipped actions or overflow; reduced motion is respected.
**Verification:** Saved desktop/mobile screenshots for entry, invalid, confirmation, result, and partial states; accessibility inspection.
**Out of scope:** New brand direction, illustration campaign, navigation expansion.
**Estimated session:** one focused session

## T5 Harden saved-workspace actions
**Goal:** Make the result page, corrections, copy, retry, delete, and export surfaces communicate completion and failure accurately.
**Why now / dependency:** Builds on the typed error and final run semantics.
**Scope:** Final status label in audit, action-specific errors, button pending states, copy fallback result, delete confirmation recovery, export link clarity.
**Implementation notes:** A selected atomic claim is not a running status; preserve local history on action failure; use existing routes and formats.
**Acceptance criteria:** Completed fixtures show completed; action failures name the action; buttons do not remain stuck; retry creates a new route; delete requires deliberate confirmation; exports remain reachable.
**Verification:** Browser action checks and API export smoke checks.
**Out of scope:** Bulk deletion, cloud sharing permissions, export redesign.
**Estimated session:** one focused session

## T6 Verify and document the finished product
**Goal:** Produce reviewable evidence that the hardened MVP works within its stated boundary.
**Why now / dependency:** Final integration gate after all functional and visual work.
**Scope:** Update DESIGN/README notes, full automated check, RU/EN desktop/mobile browser pass, console/overflow check, audit artifacts, diff review.
**Implementation notes:** Distinguish local preview/build proof from deployment; do not commit or deploy without authorization.
**Acceptance criteria:** Full check passes; saved screenshots cover required states; no unexpected console errors or horizontal overflow; documentation matches actual behavior.
**Verification:** `bun run check` plus browser QA against `http://localhost:3000/`.
**Out of scope:** Commit, push, hosting, provider credentials.
**Estimated session:** one focused session

Status: T1–T6 implemented locally; see `artifacts/product-audit/phase25/` and `README.md` for verification scope and remaining external evaluation gates.
