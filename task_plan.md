# Task Plan: Claim Trail v2.0

## Goal

Build a local, single-user MVP that analyzes one English factual claim, models auditable provenance and evidence, provides graph and table workspaces, supports corrections and reproducible exports, and includes network-free demo fixtures.

## Current Phase

Phase 19 — Source quality and locale hardening (complete)
Phase 20 — Scientific-source retrieval recovery (complete)
Phase 21 — End-to-end reliability and UX hardening (complete)
Phase 22 — Evidence-complete provenance and ablation benchmark (complete)
Phase 24 — Evidence Desk visual redesign (complete)
Phase 25 — Portfolio-grade MVP hardening (complete)

## Phases

### Phase 1: Requirements and architecture

- [x] Read the approved implementation specification.
- [x] Inspect the existing workspace and repository guidance.
- [x] Complete the requirement inventory and select the smallest viable stack.
- [x] Define data contracts, pipeline boundaries, and verification criteria.
- **Status:** complete

### Phase 2: Foundation and data model

- [x] Scaffold the application, database schema, validation contracts, and local configuration.
- [x] Implement persistent analysis data, fixtures, and fixture validation.
- [x] Add focused unit tests for the core contracts.
- **Status:** complete

### Phase 3: Analysis pipeline

- [ ] Implement claim validation and confirmation flow.
- [ ] Implement demo processing and guarded live provider adapters/fetching.
- [ ] Implement evidence validation, graph linking, status aggregation, and audit events.
- **Status:** complete

### Phase 4: Result workspace and exports

- [ ] Build accessible English UI for progress, graph, table, filters, details, corrections, and history.
- [ ] Implement JSON and Markdown exports.
- [ ] Add the required demo cases and source-unavailability states.
- **Status:** complete

### Phase 5: Verification and handoff

- [x] Run type, unit, fixture, build, and local smoke checks.
- [x] Review the implementation against the v1.0 acceptance criteria; record release-gate exceptions.
- [x] Document setup, architecture, known live-provider limitations, and completion evidence.
- **Status:** complete

### Phase 6: Groq provider migration

- [x] Verify current Groq Responses API and model support from official documentation.
- [x] Replace the legacy structured-model adapter and environment contract with Groq.
- [x] Add adapter tests, run checks, and update the release notes.
- **Status:** complete

### Phase 7: Local PostgreSQL port isolation

- [x] Identify a host port that does not conflict with local PostgreSQL or existing containers.
- [x] Update Docker, the connection URL, and setup documentation as one change.
- [x] Validate the rendered Docker configuration, host binding, migration, and demo seed.
- **Status:** complete

### Phase 8: Unified local development launcher

- [x] Define the required startup order: database → readiness → migration → seed → web application.
- [x] Make `bun run dev` execute that order with clear failures.
- [x] Validate the complete command against the isolated PostgreSQL container.
- **Status:** complete

### Phase 9: Product polish, localization, and delivery readiness

- [x] Audit the current UI, workflow, provider path, and architecture against `TODO.md`.
- [x] Rebuild the visual system and graph workspace for clearer, calmer evidence work.
- [x] Add a Russian/English interface with persistent language selection and localize all user-facing states.
- [x] Improve navigation and durable analysis routes without weakening offline mode.
- [x] Improve live-answer quality gates and document the architecture boundaries.
- [x] Upgrade the maintained framework baseline and verify the whole product.
- [ ] Prepare Git-safe SOPS/age configuration using a 1Password-portable identity, then publish only if a GitHub destination and authenticated tooling exist.
- **Status:** in_progress

### Phase 10: Multi-page UX rebuild and graph reliability

- [x] Convert the user audit into route, i18n, graph, design, and summary acceptance criteria.
- [x] Split the monolithic root flow into `/`, `/analyze`, `/analyses`, `/analyses/[id]`, `/graphs/[id]`, and `/methodology` surfaces.
- [x] Add a durable graph URL and an explicit copy-link action.
- [x] Replace partial RU copy with complete UI/domain/status translations while preserving exact source content.
- [x] Rebuild the visual system from the supplied AgroControl and News Section references using Impeccable.
- [x] Make graph node and canvas height data-driven; prevent labels and controls from escaping their bounds.
- [x] Add source article summaries to the Groq contract, persisted schema, fixtures, exports, and detail UI.
- [x] Run focused tests, full checks, Impeccable detector, independent finish review, and bounded desktop/mobile verification.
- **Status:** complete

### Phase 11: Editorial navigation and typography refinement

- [x] Remove the visually dominant persistent desktop sidebar.
- [x] Replace it with a compact editorial masthead while preserving all route access.
- [x] Move the public-data boundary into a restrained footer and retain mobile bottom navigation.
- [x] Introduce moderately strict news-editorial serif headlines with neutral sans-serif controls.
- [x] Verify desktop and mobile typography, clipping, navigation, and horizontal overflow.
- [x] Run the complete project check after the refinement.
- **Status:** complete

### Phase 12: Live evidence graph diagnosis and admissions roadmap

- [x] Reproduce the missing-edge state from the user's live analysis and trace it through provider output, validation, persistence, and SVG rendering.
- [x] Make the graph explain why no edges exist and provide a useful recovery path without fabricating evidence.
- [x] Add focused automated coverage for the missing-evidence state.
- [x] Verify the live-like graph on desktop and mobile, then run the complete project check.
- [x] Produce a prioritized, evidence-oriented roadmap for turning the MVP into a strong U.S. university portfolio project.
- **Status:** complete

### Phase 13: Research evaluation and provenance v2.0

- [x] Extend the domain contract with atomic claims, source lineage, page versions, reproducibility manifests, and structured run reports.
- [x] Implement deterministic source independence, duplicate/reprint clustering, SHA-256 page fingerprints, and change detection against prior analyses.
- [x] Create a version-controlled benchmark and calculate relation-classification plus evidence-extraction precision, recall, F1, and confusion counts.
- [x] Add three auditable case studies (true, false, disputed) and compare Claim Trail with an explicitly bounded LLM-only-style baseline.
- [x] Build the evaluation dashboard, public project page, claim-decomposition flow, analysis report, and source-version UI.
- [x] Add W3C PROV-inspired JSON-LD and reproducible snapshot exports while preserving existing JSON and Markdown exports.
- [x] Write a concise technical paper from the executable benchmark output, with limitations and reproducibility instructions.
- [x] Run focused tests, full checks, bounded browser QA, and update durable design/architecture documentation.
- **Status:** complete

### Phase 14: Admissions-grade public landing amplification

- [x] Preserve the Signal Ledger palette, typography, claims, routes, and app surfaces outside `/project`.
- [x] Replace the generic hero-metric composition with a product-specific evidence instrument that visibly demonstrates source → exact quote → claim provenance.
- [x] Recompose the landing narrative around mechanism, bounded benchmark evidence, reproducibility artifacts, and three inspectable case studies.
- [x] Add one purposeful line-draw/reveal motion sequence with complete reduced-motion behavior and keyboard-visible actions.
- [x] Verify bilingual content branches, desktop geometry, responsive collapse rules, page overflow, links, and the complete project check.
- [x] Run an Impeccable finish review and update the durable design record only for shipped landing conventions.
- **Status:** complete

### Phase 15: Smooth provenance graph pan interaction

- [x] Measure the current drag path and confirm the dominant render/compositing bottleneck.
- [x] Move high-frequency pointer updates off the React render path while preserving controlled zoom/reset behavior.
- [x] Remove transform easing during active drag and promote only the moving SVG layer.
- [x] Review drag-state calculations and use existing type/build coverage; a new unit test would only assert trivial coordinate arithmetic rather than interaction behavior.
- [x] Verify the rendered graph, preserved relations, reset-state output, page overflow, and the complete project check; real pointer synthesis is unavailable in the current browser sandbox.
- **Status:** complete

### Phase 16: Public landing and application route architecture

- [x] Make `/` the canonical public landing route.
- [x] Move the operational overview and recent analyses to `/dashboard`.
- [x] Keep `/project` as a permanent compatibility redirect to `/`.
- [x] Rebuild desktop and mobile primary navigation around five clear destinations: Project, Dashboard, Analyze, Saved, Method.
- [x] Update internal links, active-route rules, route documentation, and durable design guidance.
- [x] Verify redirects, route rendering, navigation semantics, responsive overflow, and the complete project check.
- **Status:** complete

### Phase 17: User-supplied Russian article analysis

- [x] Confirm the smallest compatible request contract for a Russian claim plus one user-supplied public article URL.
- [x] Extend claim validation, the analyze form, API, and pipeline without weakening safe fetching or the exact-quotation gate.
- [x] Add focused automated coverage for Russian input, direct-source analysis, and the unchanged search fallback.
- [x] Run type, test, build, UI detector, and bounded desktop/mobile verification.
- **Status:** complete

### Phase 18: Portfolio feasibility sprint

- [x] Extract the Claim Provenance Explorer requirements from the supplied portfolio strategy.
- [x] Audit existing Russian claim/direct-article support, evaluation, provenance, and runtime metrics.
- [x] Add a five-case attributed AVeriTeC sprint manifest and a sports-supplement fixture track.
- [x] Add reproducible latency comparison output and an external IR/KG reviewer packet.
- [x] Add focused tests and run the full project verification suite.
- **Status:** complete

### Phase 19: Source quality and locale hardening

- [x] Diagnose the failed ivermectin stress test from the rendered UI and persisted JSON.
- [x] Reject non-success HTTP responses and access/anti-bot pages before model classification.
- [x] Prevent blocked pages from creating fragments, provenance edges, or independent-source counts.
- [x] Enforce the selected RU/EN language for every model-generated natural-language field while preserving exact source quotations.
- [x] Add regression coverage and verify the complete build plus a bounded live rerun.
- **Status:** complete

### Phase 20: Scientific-source retrieval recovery

- [x] Diagnose the persisted failed analysis and distinguish retrieval failure from quote-validation failure.
- [x] Make public-article requests compatible with PMC while preserving redirect, SSRF, timeout, content-type, and size checks.
- [x] Report a truthful missing-source state when zero articles were retrieved.
- [x] Add an in-place retry action for saved live analyses.
- [x] Verify a real rerun, literal quotation containment, Russian model output, UI rendering, tests, typecheck, and production build.
- **Status:** complete

### Phase 21: End-to-end reliability and UX hardening

- [x] Establish a clean automated baseline and inventory current runtime/configuration risks.
- [x] Audit source retrieval, exact-quotation validation, provider retries, persistence, and rerun behavior against real failure modes.
- [x] Audit RU/EN output, loading/error/empty states, double submission, accessibility, and responsive overflow.
- [x] Implement only evidence-backed fixes with focused regression tests.
- [x] Run the complete project check and one bounded desktop/mobile browser verification of the real workflow.
- **Status:** complete

### Phase 22: Evidence-complete provenance and ablation benchmark

- [x] Audit graph contracts, persistence, exports, independence logic, temporal metadata, and evaluation against the supplied requirements.
- [x] Require an auditable evidence record for supports, refutes, quotes, and derived-from relations, including exact fragment, URL, attribution, retrieval date, document position, and relation explanation.
- [x] Detect copies, syndicated articles, shared primary sources, citation cycles, and indirect self-citation; expose independent-cluster results without inflating support counts.
- [x] Mark evidence published after the claim event explicitly and map the graph to W3C PROV-O terms.
- [x] Implement a 15-case reproducible benchmark contract that can expand to 40-50 cases, plus RAG/provenance/no-lineage/no-dedup ablations and the requested metrics.
- [x] Publish negative-result categories and machine-readable benchmark output without claiming unrun live AVeriTeC/provider results.
- [x] Add focused tests, run the full check/build, and review the diff against every acceptance criterion.
- **Status:** complete

### Phase 23: Complete RU/EN interface hardening

- [x] Audit the supplied analysis, confirmation screenshot, both language modes, loading states, saved runtime messages, provenance enums, and research surfaces.
- [x] Preserve claims, source titles, and exact quotations in their recorded language while localizing all interface and system-authored metadata.
- [x] Make persisted warnings, source errors, execution steps, lineage/version states, navigation, loading, exports, and accessibility labels switch bidirectionally.
- [x] Remove mixed-language copy from the evaluation dashboard, public project page, and technical paper.
- [x] Run focused tests, typecheck, full project verification, and one bounded RU/EN browser confirmation.
- **Status:** complete

### Phase 24: Evidence Desk visual redesign

- [x] Capture the current landing page and preserve the route, content, evidence, and localization contracts.
- [x] Generate three grounded visual directions and resolve the user's selection to the first displayed Evidence Desk concept.
- [x] Rebuild the shared shell and public landing in the selected archival-ledger world without changing product claims or workflows.
- [x] Apply purposeful, low-frequency motion plus reduced-motion and responsive behavior.
- [x] Run focused tests, typecheck/build, Impeccable detector, and blocking same-viewport desktop/mobile design QA.
- [x] Record the shipped visual system in DESIGN.md and complete the finish review.
- **Status:** complete

### Phase 25: Portfolio-grade MVP hardening

- [x] Capture and audit the current landing → analyze → confirm → result flow, including invalid input and recovery states.
- [x] Write an implementation-ready single-user product specification and dependency-ordered tickets.
- [x] Implement structured stage-specific errors, inline field guidance, submission safety, provider readiness, and truthful recovery paths.
- [x] Polish loading, failure, empty, and retry states inside the Evidence Desk visual system without changing evidence semantics.
- [x] Add focused regression tests and complete desktop/mobile, localization, accessibility, type, fixture, and production-build verification.
- **Status:** complete

## Key Questions

1. Which local web stack delivers the specified UI, PostgreSQL persistence, and reproducible demo mode with the fewest moving parts?
2. How can evidence validation enforce the no-citation/no-evidence rule across fixtures, automatic processing, manual corrections, and exports?
3. Which requirements depend on live external providers and must be implemented as configured adapters rather than claimed as working without credentials?

## Decisions Made

| Decision | Rationale |
|---|---|
| Treat the supplied specification as the approved scope | The document is explicitly marked ready for tickets and the user requested end-to-end v1.0 delivery. |
| Preserve scope boundaries | The MVP must not claim fact-checking, bypass access controls, persist full third-party articles, or introduce accounts/analytics. |
| Use a Bun-workspace TypeScript monorepo with Next.js, PostgreSQL, Zod, and a custom SVG graph | It directly meets the stated boundaries while keeping demo mode self-contained and avoiding an extra graph service/database. |
| Keep the graph domain and pipeline framework-independent | Validation, fixtures, exports, and UI need the same audited objects. |
| Make live search/model work opt-in through adapters | No credentials are present, and unconfigured providers must fail transparently instead of fabricating results. |
| Use Groq Responses API with JSON Schema on `openai/gpt-oss-20b` | Groq documents Responses compatibility and Structured Outputs; runtime schema validation keeps malformed provider output out of the pipeline. |
| Bind the Docker database to `127.0.0.1:55432` | 5433 and 5434 are already occupied; this preserves 5432 for the locally installed PostgreSQL and keeps the container loopback-only. |
| Make `bun run dev` own local startup orchestration | One documented command eliminates missed migrations and ensures demo fixtures exist before the UI starts. |

## Errors Encountered

| Error | Attempt | Resolution |
|---|---|---|
| Workspace has no Git repository | 1 | Work directly in the empty project directory; do not claim commits or publication. |
| Root Bun scripts used an unsupported `--cwd ... run` order | 1 | Corrected the root scripts to use Bun 1.2's `bun --cwd <dir> <script>` syntax. |
| Database migration did not inherit the root `.env.local` after changing working directory | 2 | Bun resolves its env-file after applying `--cwd`; root runtime scripts now use the web-relative `../../.env.local` path. |
| PostgreSQL rejected the connection password during local migration | 3 | Root cause was the collision with the host PostgreSQL on port 5432; using the isolated 55432 binding restored migration and seed. |
| The demo endpoint initially mapped repository failures to `Demo case not found` | 1 | Separate fixture lookup from persistence and return a clear 503 for a unavailable local store. |
| Next.js 16 production build could not resolve its generated default 404 route | 1 | Added an explicit product-level `not-found.tsx`; the full production build then passed. |
| SOPS/age publication setup cannot complete | 1 | Installed `sops`, `age`, and `op`, then stopped safely: 1Password has no signed-in account, GitHub CLI token is invalid, and this new local repository has no remote destination. |
| Direct `docker compose ps` could not locate a root Compose file | 1 | Reused the project's explicit `-f infra/docker-compose.yml` path from the launcher instead of repeating the failing command. |
| Live verification could not reach `127.0.0.1:3000` | 1 | The earlier dev process had ended; start the documented one-command launcher before retrying the same claim. |
| A fresh launcher reported port 3000 already owned by Next PID 16162 | 2 | Do not kill the user's healthy project process; reuse the existing hot-reloading server with an escalated local request instead. |
| Mobile browser override used an unavailable `browser.viewport` helper | 1 | Keep the verified desktop browser result and switch to the tab-level viewport capability instead of repeating the missing helper. |
| A shell glob for `packages/core/src/*.test.ts` matched no files and stopped the inspection command. | 1 | Use the actual `packages/core/test/` location discovered by `rg --files`. |
| The first attempt to log that error targeted a progress-only row that is not present in `task_plan.md`. | 1 | Located the durable error table directly and appended the rows there. |
| A diagnostic `rg` expression tried to parse JavaScript's Unicode `\\p{L}` syntax and failed. | 1 | Replaced the broad expression with literal, file-specific inspections; no source file was changed by the failed command. |
| The first `bun run dev` could not access the Docker socket from the sandbox. | 1 | Re-ran the approved project launcher with the required local Docker permission. |
| The first Phase 18 `bun run db:seed` could not reach loopback PostgreSQL from the sandbox. | 1 | Re-ran the same idempotent project seed with local-service permission; all 15 demo analyses were seeded. |
| The first browser form submission stayed SSR-only because `127.0.0.1` was blocked as a dev-resource origin while Next advertised `localhost`. | 1 | Reopened the documented `http://localhost:3000` address; hydration loaded and the Russian claim plus article URL reached the confirmation step. |
| The browser driver does not support `networkidle` for `waitForLoadState`. | 1 | Used supported `domcontentloaded`, waited for the labeled field, and continued without repeating the unsupported state. |
| Phase 19 focused tests passed but TypeScript did not narrow a response variable across the retry loop. | 1 | Added the local non-null assertion at the guarded retry-after call; runtime behavior was already covered by the passing 429 test. |
| Phase 21 combined inspection stopped on an unquoted `[id]` shell path after earlier reads completed. | 1 | Treat bracketed App Router paths as literals by quoting them in follow-up commands; no file was changed by the shell expansion error. |
| The first PMC BioC patch failed because README wording differed from the assumed sentence. | 1 | Reapplied the code and product-contract changes separately, located the actual README line, and patched that exact text. |
| TypeScript rejected implicit callback parameters in guarded BioC traversal. | 1 | Marked external JSON elements as `unknown` and retained explicit runtime shape guards before reading passages. |
| The deletion QA first searched for English controls in a fresh tab that initialized in Russian. | 1 | Inspected the rendered accessibility tree, used the visible Russian labels, and verified confirm/cancel without deleting any record. |
| Phase 22 core tests expected schema `2.0.0` after the evidence-proof contract advanced it to `3.0.0`. | 1 | Updated the version assertion and added proof/temporal/independence regression coverage before rerunning. |
| Combined Phase 22 UI/paper patch assumed a sentence that differed from the current technical paper. | 1 | Split the UI and documentation updates and patched the exact current headings/paragraphs. |
| Full Phase 22 check found `label` missing from the `AnalysisAudit` i18n destructure. | 1 | Added the existing localized label helper to that component and repeated the full check. |
| Browser QA showed `QUOTES` proof edges were hidden by the legacy relation filter, leaving a 2-edge fixture rendered as 1 edge. | 1 | Added `QUOTES` to default filters, visible controls, and the graph legend; repeated browser inspection. |
| Phase 24 dependency install could not write Bun's sandbox temp directory. | 1 | Re-run the same bounded `bun add --cwd apps/web` command with package-install permission; do not change package choices or use an ad-hoc download path. |
| Phase 24 browser verification resumed after the persistent browser binding had expired between user turns. | 1 | Reinitialize the in-app browser runtime, obtain a fresh tab, and reuse the already-read browser documentation instead of addressing the stale binding. |
