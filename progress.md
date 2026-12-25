# Progress Log

## 2026-08-15 — Phase 22 evidence-complete provenance and ablation benchmark

- Treated the supplied provenance, independence, temporal-correctness, benchmark, ablation, and negative-result requirements as the approved Phase 22 scope.
- Restored prior project context and confirmed the existing 15-fixture/evaluation foundation and live-provider honesty boundary before changing code.
- Began an affected-surface audit; no implementation claims have been made yet.
- Added the schema-level proof snapshot, exact document positions, temporal status, `QUOTES`, deterministic independence findings, and standard PROV-O export mappings.
- The first focused core run reached one stale schema-version assertion; logged and corrected it before continuing.
- Completed schema 3.0 evidence proofs for `SUPPORTS`, `REFUTES`, `QUOTES`, and `DERIVED_FROM`, including literal text, URL, author/organization, publication/retrieval timestamps, character/line position, explanation, and temporal status.
- Added HTML and PMC BioC publication metadata extraction so live evidence can be marked post-event instead of remaining permanently unknown when pages expose metadata.
- Added deterministic copy/syndication/shared-primary/citation-cycle/indirect-self-citation findings and preserved independence counts by lineage cluster.
- Upgraded JSON-LD to emit PROV-O Entity, Activity, Agent, attribution, quotation, derivation, and primary-source terms.
- Added four benchmark variants and the requested citation correctness, evidence coverage, source independence, and counterevidence metrics; published negative results and the 40-50 case expansion target while keeping AVeriTeC/Groq/Tavily unrun states explicit.
- Final `bun run check` passed 13 core tests, 17 web tests, 3 evaluation tests, all 15 fixture validations, TypeScript, and the Next.js 16.3.0 production build.
- Browser QA verified `/evaluation` renders four ablation rows and eight negative-result categories, the Voyager fixture renders both `QUOTES` and `SUPPORTS` edges, desktop width is 1280/1280 with no page overflow, and console warnings/errors are empty.
- The browser surface did not hydrate the relation-selection click, so inspector interaction remains code/test/build verified rather than click verified; no claim of successful inspector click is made.

## 2026-08-13 — Phase 19 source quality and locale hardening

- Inspected the user-provided analysis in the rendered interface and through the persisted JSON API.
- Confirmed the root cause: HTTP 403 block pages were treated as available HTML documents and sent to Groq; their error text passed the literal exact-fragment gate.
- Scoped the fix to fetch/extraction validation, source counting, localized runtime copy, and strict RU/EN model-output handling. Existing records remain immutable; new runs receive the hardened behavior.
- Added pre-model rejection for non-2xx HTML, ScienceDirect error bodies, Cloudflare blocks, browser checks, cookie barriers, and human-verification pages.
- Added focused response/barrier tests using the exact failure text observed in the user analysis.
- Strengthened Groq output instructions and added a script-aware locale gate plus one language-correction retry for summary, evidence explanation, and source-role explanation. Exact quotations remain unchanged.
- Localized new-run warnings, errors, audit steps, missing-evidence explanations, and automatic lineage explanations at persistence time.
- Hid the empty article-summary section when no usable source survived validation.
- Full `bun run check` passed: 10 core tests, 11 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and Next.js 16.3.0 production build. Impeccable detector reported no blocking output.
- Live ivermectin rerun `b2cca122-6761-4ecd-bdf3-38db6993ec71` produced 0 sources, 0 fragments, 0 independent clusters, and one truthful localized `INSUFFICIENT` edge; all four blocked/failing candidates were explained in Russian.
- Live NASA RU smoke run `e575b07a-93fd-4464-bf55-e7fd6f7f48a3` returned Russian summary and source-role explanation; its non-exact quote was rejected, confirming that locale enforcement does not weaken the evidence gate.
- Browser QA confirmed the corrected ivermectin workspace renders two nodes and one edge, no false source summaries, and no console errors or warnings.
- Phase 19 is complete. The original faulty analysis remains unchanged as historical evidence; rerun analyses use the hardened pipeline.

## 2026-08-13 — Phase 20 scientific-source retrieval recovery

- Inspected the user's persisted failure and found zero fetched sources; the UI's exact-quotation message was therefore misleading.
- Reproduced PMC's User-Agent-dependent response and switched the safe fetcher to browser-compatible navigation headers without weakening network or payload restrictions.
- Added distinct missing-source messaging and a retry button to saved live-analysis pages.
- Live rerun `5b1878dd-f9fe-46e9-8546-6eb3f24efaa2` retrieved PMC, produced one primary source and one validated exact quotation, and rendered a supported evidence state in Russian.
- Verified literal quote containment, 12 web tests, TypeScript, and a successful Next.js production build.

## 2026-08-15 — Phase 21 end-to-end reliability and UX hardening

- Started a full production-readiness pass covering the live evidence pipeline, exact quotations, persistence, retry recovery, RU/EN behavior, frontend edge states, accessibility, responsive layout, and the complete build.
- Restored the existing file-based project plan and loaded the current Signal Ledger product/design contracts before auditing.
- Baseline `bun run check` passed completely before new edits: 10 core tests, 12 web tests, 3 evaluation tests, 15 fixtures, TypeScript, and production build.
- Identified concrete hardening gaps in direct-source retry persistence, selected-language retry behavior, API error recovery, destructive deletion, Tavily timeout handling, and HTML entity decoding.
- Implemented the first hardening batch: persisted direct-source input, current-UI-language retry, visible action errors, inline two-step deletion, Tavily timeout/URL filtering, and complete common/numeric HTML entity decoding.
- Focused checks pass after the first batch: 14 web tests, 10 core tests, and TypeScript.
- Centralized non-public IP detection across input and DNS validation, including IPv4-mapped IPv6, carrier-grade NAT, documentation, benchmark, multicast, and private ranges; added XHTML and declared-charset support.
- Added a recognized-PMC fallback to NCBI's official BioC full-text endpoint, with the same DNS, timeout, status, content-type, and response-size boundaries. Unit parsing and URL-recognition tests pass.
- Added one retry for Groq `output_parse_failed` responses with a stricter JSON-only instruction; the live run then completed successfully with a literal validated quote and no limitations.
- Browser QA verified working RU → EN switching, current-language retry to a new persisted analysis, full source title extraction, correct singular count copy, zero desktop/mobile overflow, and no console errors.
- Verified the new inline delete confirmation and cancel path in the saved-analysis library without performing a destructive deletion.
- Final `bun run check` passed: 11 core tests, 16 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and the Next.js 16.3 production build.
- The completed RU direct-source run is `b9bfbf0d-bb63-4572-8749-df81fafad955`; switching the site to English and retrying created `6c729ac7-c01f-41e4-9aff-7ae8824272b2` with the same persisted PMC URL and English AI-authored fields.
- Impeccable's one-time detector completed with advisory findings about the existing global CSS token/grid style; the focused desktop/mobile visual pass found no overflow or console error.
- Phase 21 is complete. Historical failed analyses remain unchanged for auditability; retries create new records.

## 2026-08-13 — Phase 18 portfolio feasibility sprint

- Read the supplied strategy and scoped implementation to Claim Provenance Explorer only.
- Confirmed that Russian claims and optional public article URLs already pass through confirmation, safe URL validation, fetching, structured classification, exact-fragment validation, and graph validation.
- Compared the remaining strategy bullets with the fixture/evaluation/runtime/reporting surfaces.
- Verified primary references for AVeriTeC and NIH ODS sports-supplement evidence; implementation is in progress.
- Added three NIH ODS sports-supplement fixtures: creatine support, arginine refutation, and citrulline insufficient evidence.
- Added a five-case attributed AVeriTeC sprint manifest with an explicit `not-run` boundary and reviewer protocol.
- Added same-provider latency aggregation that needs at least four real live records before showing a before/after median; mixed provider configurations are not compared.
- Added the evaluation dashboard sections, reviewer packet, feedback decision log, and synchronized benchmark documentation.
- Focused checks passed: 15 fixture validations, 3 evaluation tests, and TypeScript.
- Full `bun run check` passed: 10 core tests, 8 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and Next.js 16.3.0 production build.
- The first seed attempt was blocked from loopback PostgreSQL by the sandbox; the approved local-service retry succeeded and seeded all 15 demo analyses.
- Phase 18 is complete. Live AVeriTeC results, latency conclusions, and external expert feedback remain intentionally unclaimed until real runs/review occur.

## 2026-08-11 — Phase 17 Russian direct-source analysis

- Restored the existing project plan and inspected the analyze route, client flow, create-analysis API, and live pipeline.
- Confirmed that the attachment is an audit only and that the request text itself is truncated.
- Scoped the implementation to an optional user-supplied public article URL plus Russian claim support, with the current provider-search path preserved when no URL is supplied.
- Loaded the project design/product context; the form should remain an Operate-mode Signal Ledger refinement rather than a visual redesign.
- Added English/Russian claim validation and decomposition coverage, including rejection when unsupported scripts are mixed with a supported letter.
- Added the optional article URL field, localized guidance, visible confirmation state, server validation, direct-source candidate selection, and `user-supplied-url` run metadata.
- Kept search as the fallback when the URL is empty and kept safe fetching plus exact-quote validation mandatory in both modes.
- Made the model's bounded document slice Unicode-aware and added a long Russian article test that would fail with the previous Latin-only term matcher.
- Impeccable detector completed with advisory findings from the existing global stylesheet; no new blocking issue was found. New inputs use the incumbent field tokens and a 16px mobile-safe font size.
- Final `bun run check` passed: 10 core tests, 8 web tests, 1 evaluation test, 12 fixture validations, TypeScript, and Next.js 16.3.0 production build.
- Browser QA passed at 1280×720 and 390×844 with zero page overflow, no console warnings/errors on the hydrated run, and a working Russian claim → direct article → confirmation flow. The first `127.0.0.1` attempt stayed SSR-only because Next dev blocked that origin; the documented `localhost` route resolved it.
- Stopped the temporary Next dev process after verification; the PostgreSQL container remains in the same healthy state expected by the project launcher.
- Phase 17 is complete. No commit, push, deployment, or remote mutation was performed.


## Session: 2026-08-08

### Phase 1: Requirements and architecture

- **Status:** in_progress
- **Started:** 2026-08-08
- Actions taken:
  - Read the approved feasibility/MVP specification and relevant execution skills.
  - Inspected the workspace: it is an empty directory without Git metadata or project guidance.
  - Created persistent planning files for the multi-phase build.
  - Completed the full requirement pass, selected the web/pipeline/data boundaries, and defined the interface direction.
  - Scaffolded the Bun workspace, domain contracts, PostgreSQL migration, provider adapters, API routes, fixture system, and the result workspace.
  - Installed pinned project dependencies with Bun and validated the 12 offline fixtures.
  - Verified claim confirmation, demo load, graph/table switching, correction/revert, and corrected independent-source counting in the local browser.
  - Added documented setup, limits, evaluation gate, architecture, and a 90-second demo script.
  - Ran the complete automated check; added the specified small-viewport table default.
  - Tested PostgreSQL container setup and documented the unverified host-side authentication exception rather than claiming persistence was verified.
  - Began the Groq migration: verified its official Responses/Structured Outputs contract and replaced the old adapter/configuration surface.
  - Verified the Groq migration with two adapter tests and a complete production check.
  - Moved the Docker PostgreSQL host binding and application URL from port 5432 to the isolated, checked-free port 55432.
  - Started the isolated container successfully, applied the database migration, and seeded all 12 demo analyses.
  - Added a one-command development launcher that starts PostgreSQL, waits for readiness, migrates, seeds, and runs Next.js.
- Files created/modified:
  - `task_plan.md`
  - `findings.md`
  - `progress.md`
  - `apps/web/**`, `packages/core/**`, `packages/fixtures/**`, `infra/**`, `docs/**`, and root project configuration
  - `docs/verification.md`

## Test Results

| Test | Input | Expected | Actual | Status |
|---|---|---|---|---|
| Workspace inventory | `ls`, `rg --files`, Git status | Identify existing project state | Empty directory; Git unavailable | pass |
| Fixture schema and coverage | `bun run validate` | All prepared cases validate offline | 12 fixtures validated | pass |
| Production build | `bun run build` | Next.js compiles routes and UI | Completed successfully; tracing-root warning then fixed | pass |
| Full project check | `bun run check` | Type, core tests, fixtures, production build all pass | Completed successfully | pass |
| Compact offline demo | Browser at 600px | Table is default and fixture loads without network | Passed | pass |
| PostgreSQL migration and seed | `bun run db:migrate && bun run db:seed` on 55432 | Apply schema and seed fixtures | Migration completed; 12 demo analyses seeded | pass |
| Isolated Docker binding | Compose config and `docker compose ps` | Loopback-only 55432 mapping | Healthy at `127.0.0.1:55432 → 5432` | pass |
| Groq adapter | `bun run check` | Endpoint, JSON Schema contract, malformed output gate, full build | Passed | pass |
| Unified local start | `bun run dev` | Start PostgreSQL, wait, migrate, seed, then launch Next.js | Reached `Ready` at `http://localhost:3000` | pass |

## Error Log

| Timestamp | Error | Attempt | Resolution |
|---|---|---|---|
| 2026-08-08 | `git status` reports no repository | 1 | Logged; no Git operations will be claimed. |
| 2026-08-08 | Initial fixture validator exposed missing declared relation types | 1 | Added the missing fixture graph edges; validator now passes. |
| 2026-08-08 | Root build command printed Bun usage instead of running | 1 | Corrected the root workspace scripts before retrying the build. |
| 2026-08-08 | Browser smoke test exposed an incorrect independent-source count | 1 | Resolved fragments to their source IDs instead of parsing compound fragment IDs. |
| 2026-08-08 | Database migration could not read root `.env.local` from the web workspace | 2 | Adjusted the env-file path to be relative to `apps/web`, where Bun applies `--cwd`. |
| 2026-08-08 | PostgreSQL authentication failed although the local role/database exist | 3 | Explicitly set the parsed connection password on `pg` pools; next failure requires user/environment direction. |
| 2026-08-08 | Browser reload surfaced a misleading `Demo case not found` after database initialization | 1 | Endpoint now differentiates fixture lookup (404) from local-store failure (503); default hostname now uses IPv4 loopback. |
| 2026-08-08 | Web TypeScript check attempted to resolve Bun test globals | 1 | Excluded `*.test.ts` from production TypeScript compilation; Bun runs those tests separately. |

## 5-Question Reboot Check

| Question | Answer |
|---|---|
| Where am I? | All planned implementation phases are complete. |
| Where am I going? | Live-provider validation after Tavily and Groq keys are configured. |
| What's the goal? | Deliver the specified local Claim Provenance Explorer v1.0. |
| What have I learned? | See findings.md. |
| What have I done? | Delivered and verified the v1.0 application, including the one-command local launcher. |

## Session: 2026-08-09

### Phase 14: Admissions-grade public landing amplification

- **Status:** in_progress
- Scoped the request to `/project`; the evaluation dashboard, paper, analysis workspace, providers, schema, and database behavior remain unchanged.
- Selected a bolder Signal Ledger expression rather than a new brand: a dark evidence theatre with real provenance geometry, followed by paper-led research evidence and inspectable case studies.
- Rejected the generic hero-metric/card template. The landing's signature will be the actual source → exact quote → claim validation chain, using only incumbent colors, fonts, shapes, and semantics.

### Phase 9: Product polish, localization, and delivery readiness

- **Status:** in_progress
- Read `TODO.md`, restored the existing project plan, and audited the current implementation surface.
- Inspected the requested design reference and selected an operation-first direction for the evidence workspace.
- Started the SOPS/age migration audit with the `1password-portable` profile. The workspace has no Git metadata; `op`, `sops`, and `age` are not installed, and no secret values were read.
- Rebuilt the visual system around an evidence workbench: calmer hierarchy, fewer decorative containers, responsive source/claim/evidence graph lanes, and keyboard-safe table fallback.
- Added persisted EN/RU interface language selection and translated the interactive UI without translating or changing the English-only claim-analysis contract.
- Added `/analyses/<id>` routes with server-side missing-record handling and a purpose-built 404 page.
- Hardened the live pipeline so short source text and a model quote that fails exact-source validation cannot create a graph evidence relation; added a unit test for the latter.
- Upgraded Next.js to 16.3.0 and React to 19.2.8. The first Next 16 build exposed a missing explicit 404 module; adding it made the full check pass.
- Installed `sops`, `age`, and 1Password CLI and initialized a local Git repository. The Git-safe encrypted-env migration and publication are waiting for the user-controlled 1Password login, valid GitHub authentication, and a remote repository destination.

### Phase 10: Multi-page UX rebuild and graph reliability

- **Status:** complete
- Parsed the user's audit into explicit acceptance criteria and inspected the existing monolithic route/component structure.
- Loaded Impeccable 4.0.4 context, created the required durable `apps/web/PRODUCT.md`, and selected the Operate-mode Signal Ledger direction from the two supplied visual references.
- Confirmed the graph overflow root cause: fixed-height SVG nodes and fixed column spacing cannot contain real source titles and fragments.
- Replaced the monolithic root explorer with a persistent application shell and six real product routes, including `/graphs/[id]` direct links and encoded fixture IDs.
- Added working copy-link fallback behavior and verified the clipboard value in the local browser.
- Rebuilt graph layout around wrapped text, calculated node heights, accumulated column positions, source-to-fragment provenance edges, data-driven canvas height, pan/zoom, and a readable mobile initial position.
- Expanded RU/EN localization for routes, controls, domain types, evidence relations, states, warnings, errors, demo metadata, and Groq-generated explanations/summaries by analysis locale. Exact source text remains unchanged.
- Added source summaries to the schema, Groq JSON contract, fixtures, PostgreSQL payloads, JSON/Markdown exports, inspector, and article-led summary feed with an explicit context-only boundary.
- Completed Impeccable independent finish review and addressed graph readability, locale-aware Groq output, and 48px mobile navigation targets; `apps/web/DESIGN.md` now records the durable Signal Ledger system.
- Verified desktop and 390px mobile routes, no page-level horizontal overflow, 12 demo cards, saved-analysis links, direct graph loading, dynamic node bounds, source inspector summary, and the localized copy-link state.
- Final `bun run check` passed: TypeScript, 8 tests, 12 fixture validations, and Next.js 16.3.0 production build with database-backed pages marked dynamic.

### Phase 11: Editorial navigation and typography refinement

- **Status:** complete
- Removed the oversized permanent desktop sidebar and replaced it with a compact sticky masthead, horizontal route navigation, and a restrained product footer.
- Preserved phone usability with the existing bottom navigation while increasing the main content width on desktop.
- Assigned Iowan Old Style / Charter / Georgia to editorial headings and Helvetica Neue to interface controls and body copy for a moderately strict news-publication tone.
- Verified at 1440×1000 and 390×844: no page-level horizontal overflow, no clipped headings or controls, desktop navigation remains complete, and mobile navigation remains available.
- Confirmed the removed rail is absent from the rendered document and the computed headline/body font stacks match the design contract.

### Phase 12: Live evidence graph diagnosis and admissions roadmap

- **Status:** in_progress
- Started from the user's two screenshots: the demo graph contains source → exact quote → claim relations, while the live analysis contains source cards and the claim but no exact-quote nodes or edges.
- Scope is intentionally bounded to truthful missing-evidence recovery and a prioritized admissions roadmap; the graph must not invent links merely to look complete.
- Initial database inspection used the wrong implicit Compose location and failed with `no configuration file provided`; the project launcher confirms the required explicit `infra/docker-compose.yml` path.
- Read the actual PostgreSQL payload for the user's claim: 7 sources were saved, but every candidate failed before exact-fragment validation; Groq 429s are present and the final graph contains 0 fragments/0 edges.
- Verified the provider contract against current official Groq documentation: the implementation used the wrong raw-response extraction shape and omitted strict mode; its per-analysis token burst also exceeds the documented free-plan TPM budget.
- Focused web tests now pass (5/5) and TypeScript succeeds. The first live smoke request found that the previous dev server was no longer running, so live verification moved to a fresh `bun run dev` session.
- The fresh launcher confirmed PostgreSQL migration/seed, then detected an existing Next server on port 3000 (PID 16162) and exited rather than starting a duplicate. The existing project server will be reused without terminating the user's process.
- A real POST for the user's Sun claim succeeded after the fix: analysis `2e20a1c5-beb5-4226-9eea-6d24c5552bc0` persisted 3 sources, 1 validated fragment, and both provenance/evidence edges, with a `REFUTES` relation.
- Opened the durable graph route in the local browser and confirmed that both arrow-bearing relations are rendered and keyboard-selectable with the expected Russian labels.
- The first mobile viewport attempt referenced an unavailable browser-level helper; no page state changed, and the next check will use the tab-level capability.
- Browser capability inspection found the retained viewport handle's supported `set`/`reset` methods, allowing the bounded mobile check without reconnecting or opening another browser.
- Mobile QA passed at 390×844 with both live relations still present and no horizontal overflow. The original empty record now renders the RU recovery state and a prefilled `/analyze?claim=...` link.
- Full `bun run check` passed after the fix: TypeScript, 11 automated tests, 12 fixture validations, and the Next.js 16.3.0 production build.
- Added `docs/admissions-roadmap.md` with P0/P1/P2 sequencing, measurable success criteria, a cut list, and an admissions narrative grounded in current official MIT, Stanford, and Yale guidance.
- **Status:** complete

### Phase 13: Research evaluation and provenance v2.0

- **Status:** complete
- Converted the requested research features into one executable v2.0 phase with measurable outputs and no publication or Git push.
- The benchmark will distinguish contract/fixture performance from real-world generalization and will not present a deterministic stored baseline as a live model study.
- Backward compatibility is required: previously saved analyses must continue to parse and render when new provenance and report fields are absent.
- Added schema v2.0 fields for claim decomposition, SHA-256 source versions, source lineage, reproducibility manifests, and structured run reports without a SQL migration.
- Live source-role classification now distinguishes primary, secondary, and unknown with an explicit explanation; lineage uses canonical URL, identical hash, and bounded text similarity to identify duplicates and reprints.
- Added the executable 12-case benchmark. Claim Trail contract score: classification P/R/F1 100/100/100 and extraction 100/100/100. Bounded baseline: classification 100/70.6/82.8 and extraction 11.1/10.0/10.5.
- Added `/project`, `/evaluation`, `/paper`, `/api/evaluation`, PROV JSON-LD export, snapshot export, three public case studies, and the in-analysis audit ledger.
- Browser QA confirmed 5 navigation routes, 3 case studies, 2 metric panels, 12 benchmark rows, 3 audit columns, 1 source version, working export endpoints, and no desktop page-level overflow at 1280px.
- The browser driver's form click submitted natively before the React handler, so interactive claim-decomposition rendering was not claimed from that click; decomposition is covered by passing core tests and the production build.
- Impeccable degraded inline finish review disposition: `ship`; DESIGN.md was updated from the shipped research/evaluation surfaces.
- Final `bun run check` passed: TypeScript, 14 automated tests, 12 fixture validations, and Next.js 16.3.0 production build.
- Re-seeded PostgreSQL successfully so all 12 current demo analyses now carry the v2.0 provenance, version, reproducibility, and run-report payloads.
- No commit, push, remote publication, or public deployment was performed, per the user's hold instruction.
## 2026-08-09 — Phase 14 landing redesign

- Audited the current `/project` composition and its scoped CSS.
- Locked the new first-screen direction: editorial thesis plus a live-looking evidence instrument, with benchmark evidence moved into context below the mechanism.
- Rebuilt `/project` into an admissions-grade research narrative: evidence theatre, four-stage mechanism, LLM-only comparison, bounded benchmark ledger, heterogeneous case studies, reproducible snapshot, and an explicit honesty boundary.
- Added responsive geometry and one purposeful evidence-path motion sequence with a reduced-motion fallback.
- TypeScript validation passes after the structural rewrite.
- Full `bun run check` passes: 14 tests, 12 fixture validation, and the Next.js 16.3 production build.
- Connected the rendered `/project` route in the app browser for visual and interaction QA.
- First visual pass exposed a Russian headline collision at 1280px; shortened the thesis without weakening the research position. The browser tab requires a hard navigation rather than relying on hot reload for the follow-up capture.
- Corrected the evidence canvas intrinsic-width bug: the theatre and stage now share the same constrained width, the quote card is fully visible, and measured document overflow is `0px` at 1280px.
- Confirmed the rendered Russian landing and fixed its only observed geometry defect. Continuing a bounded interaction check because browser-level click/keyboard activation has not changed the language state despite an enabled control.
- Began lower-page visual QA; the first capture landed mid smooth-scroll, so the final case-study and artifact captures use a longer settling interval.
- Visually verified the asymmetric three-case composition and the reproducible-snapshot section at 1280px. Both the document and code artifact report `0px` horizontal overflow.
- Updated `apps/web/DESIGN.md` with only the shipped landing conventions: evidence theatre, contextual benchmark, asymmetric cases, snapshot artifact, motion boundary, and mobile collapse rules.
- Ran the required Impeccable finish review inline because no reviewer subagent was authorized for this turn; disposition: `ship`, with no material fixes.
- Final `bun run check` passes after all visual fixes: 14 tests, 12 fixture validation, TypeScript, and the Next.js 16.3 production build. Phase 14 is complete; no commit, push, or deployment was performed.

## 2026-08-09 — Phase 15 graph performance

- Scoped the lag to the provenance graph pan path.
- Identified two compounding costs before editing: full React re-render on every pointer move and a 120ms CSS transform transition that continuously chases the pointer.
- Prepared browser-level before/after verification; the previous tab was already cleaned up, so the measurement will use a fresh graph tab against the running local server.
- First combined patch attempt failed before touching files because an embedded template literal was parsed by the patch orchestrator; split the same change into smaller `apply_patch` edits and continued.
- Replaced per-pointer React state updates with a ref-backed, `requestAnimationFrame`-coalesced SVG transform and a single state commit on pan end.
- Disabled transform easing and enabled layer promotion only while `.is-panning`; zoom, reset, pointer capture, cancellation, and selection behavior remain in scope.
- TypeScript passes. The first browser drag probe failed because the browser evaluation sandbox does not expose unqualified `requestAnimationFrame`; the follow-up uses the document window timer instead of repeating the same call.
- The second probe reached the page window but its `PointerEvent` is not constructible. The final bounded probe uses DOM-created mouse events with pointer metadata and restores all temporary methods immediately afterward.
- The third synthetic probe was blocked because the browser sandbox exposes non-extensible DOM proxies, so no page methods can be temporarily stubbed. Stopped this verification path after three distinct attempts; will use source-level event-path accounting, rendered-state checks, controls, and the full automated suite instead.
- Full `bun run check` passes after the performance change: 14 tests, 12 fixture validation, TypeScript, and the Next.js 16.3 production build.
- Browser render confirms the current graph, `translate3d` output, semantic edges, and `0px` page overflow. The session remains SSR-only for React controls, so no click-based zoom or drag claim is made.
- Reviewed the final event path: raw pointer moves perform no React state updates; compositor writes are capped at one per animation frame; pointer up/cancel/lost-capture flush the final position and commit state once.
- Updated the durable graph interaction rule in `apps/web/DESIGN.md` and completed Phase 15. No commit, push, or deployment was performed.

## 2026-08-09 — Phase 16 route architecture

- Defined the new route hierarchy: public landing at `/`, operational overview at `/dashboard`, and compatibility redirect from `/project`.
- Kept evaluation and technical paper as contextual research routes instead of expanding primary navigation beyond five clear destinations.
- First route-inventory command failed before reading files because a backtick inside a shell regex created an unmatched quote. Retrying with a simpler single-quoted pattern.
- Route inventory succeeded. The expected Next documentation was not under `apps/web/node_modules`; Bun hoists it to the repository root, so the required framework guide will be read there before route edits.
- Moved the public project page to `/`, added the operational overview at `/dashboard`, and turned `/project` into a framework-level permanent redirect.
- Rebuilt the shared navigation around five destinations: Project, Dashboard, New analysis, Saved, and Method; evaluation and paper remain contextual links from the landing.
- Updated i18n labels, the missing-analysis return path, README, and the durable design-system route contract.
- Focused route/source inspection passed: the root, dashboard, redirect, and shared five-item navigation match the intended hierarchy; no functional link still points to `/project`.
- `bun run typecheck` passes after the route move.
- Full `bun run check` passes: TypeScript, 14 automated tests, 12 fixture validations, and the Next.js 16.3.0 production build; the route manifest includes `/`, `/dashboard`, and `/project` as distinct entries.
- Browser QA confirms the landing heading at `/`, the operational overview at `/dashboard`, and navigation from `/project` back to `/`.
- Desktop and mobile navigation each expose exactly five intended links; `/dashboard` has exactly one active item and desktop page overflow is `0px`.
- The existing local dev process ended before the raw HTTP header probe, so the project launcher will be restarted once to verify the redirect status code directly.
- The launcher found the user's existing healthy Next.js process on port 3000 and correctly refused to start a duplicate; it was left running and not terminated.
- Direct HTTP verification passed: `/project` responds with `308 Permanent Redirect` and `Location: /`.
- Phase 16 is complete. No commit, push, deployment, or remote mutation was performed.

## 2026-08-15 — Phase 23 multilingual hardening

- Audited the user-supplied confirmation and graph screenshots plus the saved analysis in both RU and EN.
- Confirmed mixed-language defects in the atomic-claim warning, route loading fallback, saved source error, execution step, lineage/version statuses, accessibility labels, and research pages.
- Kept source evidence immutable: original claims, source titles, and exact quotations are not translated; the workspace now identifies the saved content language when it differs from the interface language.
- Added bidirectional localization for persisted system messages and structured provenance states, plus focused regression tests.
- Localized loading routes, navigation and external-link labels, snapshot export copy, analysis audit metadata, evaluation tables, landing benchmark copy, and technical-paper section headings.
- The first final browser pass surfaced a dev-only Fast Refresh warning because localized fixture data was exported from a React component; moved the shared data into `demo-copy.ts` and repeated the complete check.
- Final `bun run check` passes: 13 core tests, 20 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and the Next.js 16.3 production build.
- Clean-browser verification passes on the supplied analysis in RU and EN: persisted errors and execution steps translate bidirectionally, lineage/version states are localized, saved Russian evidence is explicitly identified rather than translated, horizontal overflow is zero, and the console has no warnings or errors.
- Phase 23 is complete. No commit, push, deployment, or remote mutation was performed.

## 2026-08-15 — Phase 24 Evidence Desk visual redesign

- Audited the live public landing at 1440×1024 and saved the accepted baseline screenshot to `artifacts/design-audit/01-current-home-desktop.png`.
- Generated three independent, content-grounded visual directions and mounted them on the Creative Production board.
- The user selected the first displayed direction, Evidence Desk; resolved it to `artifacts/design-audit/evidence-desk-concept.png`.
- Loaded Product Design image-to-code, Impeccable new-work/craft-floor, Emil design-engineering, implementation, and persistent planning constraints before code changes.
- Began the implementation phase; a dedicated asset worker is producing the single archival paper texture while the existing landing/shell surfaces are inventoried.
- The first bounded dependency install was blocked by Bun temp-directory permissions before changing the lockfile; the approved retry will install Newsreader, IBM Plex Sans, and Phosphor icons.
- TypeScript passes after the first Evidence Desk implementation batch. The first screenshot call referenced an expired browser binding from the prior user turn; no page action occurred, and verification will continue in a fresh in-app tab.
- Rebuilt the shared shell and public landing as Evidence Desk: archival paper, Newsreader/IBM Plex Sans, open ruled ledger, cobalt exact fragments, oxblood refutation, rare chartreuse action, Phosphor navigation, and a real generated paper texture.
- Verified desktop and 390x844 mobile renders with zero horizontal overflow, no console warnings/errors, working RU/EN switching, CTA navigation, and browser back.
- The independent finish reviewer requested one mobile material fix. Added a compact semantic chain above the ledger; the final `19-evidence-desk-mobile-chain-final.png` exposes source → exact quote → claim → refutes plus the real NASA source in the first viewport. Reviewer disposition: `ship`, material fix resolved.
- Final `bun run check` passes: 13 core tests, 20 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and the Next.js 16.3 production build.
- Phase 24 is complete. No commit, push, deployment, or remote mutation was performed.
- Follow-up typography pass replaced Newsreader with Source Serif 4, kept IBM Plex Sans for UI, and reduced the overheated display/section/case scales. The landing hero dropped from 83.52px to 67.68px on desktop and now renders at 42.12px on 390px mobile with zero horizontal overflow.
- Re-ran the full project check after the font and scale change; all tests, fixture validation, TypeScript, and the production build pass.
- Localized the hero measure after English copy rendered as an overly narrow five-line block: English now uses the full claim column and a 64px ceiling, producing four desktop lines and three mobile lines; Russian keeps its established narrower archival measure. Both viewports retain zero horizontal overflow.
- Distilled global navigation from five tabs to three routes: project, new analysis, and saved analyses. The user chose Project instead of Overview and requested removal of the redundant `/dashboard` page; its component, route, dedicated styles, documentation reference, and recovery link were removed. Methodology remains available contextually from research surfaces. Mobile navigation uses three equal columns, and each global route exposes the correct active state.

## 2026-08-15 — Phase 25 portfolio-grade MVP hardening

- Captured the complete landing → analyze → invalid → confirmation → demo workspace → run-report flow and saved the baseline plus final evidence under `artifacts/product-audit/phase25/`.
- Converted the approved single-user direction into `docs/portfolio-product-hardening-spec.md` and six dependency-ordered tickets, then implemented T1–T6 without pausing because the user pre-approved the full chain.
- Added a typed safe API error envelope with code, stage, retryability, and optional field; invalid JSON, claim, URL, persistence, analysis, and workspace-action failures now retain recoverable semantics.
- Added `/api/readiness`, reporting only fixture count, storage mode, and provider identifiers/booleans. It does not call billable providers and never exposes credential values.
- Rebuilt claim entry around localized inline field notes, `aria-invalid`, focus restoration, preserved input, abortable requests, stale-response guards, and duplicate-submit disabling.
- Reframed the running surface as a non-streaming protocol rather than simulated live progress. Search, fetch, classify, evidence, and configuration steps now retain their real stage in the saved run report.
- Split saved run errors from limitations and corrected the audit language: a completed fixture is `Завершён`, while its chosen atomic claim is `Выбран`, not `Анализируется`.
- Applied the Evidence Desk state system, reduced oversized utility headings, and verified desktop plus 390×844 mobile in RU/EN with zero horizontal overflow and no browser console warnings/errors.
- Final `bun run check` passes: 13 core tests, 26 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and the Next.js 16.3 production build including `/api/readiness`.
- No commit, push, provider call, or deployment was performed.
