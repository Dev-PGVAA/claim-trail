# Findings & Decisions

## Ivermectin stress-test diagnosis (2026-08-13)

- Analysis `dc5c3cdc-9730-497d-a7bc-e9b1a61da4e0` correctly ended as `INSUFFICIENT`, but two exact fragments were actually ScienceDirect and Cloudflare block-page messages.
- `fetchPublicHtml` accepted HTML regardless of HTTP status, so HTTP 403 bodies reached Groq and exact-match validation. Literal presence alone is insufficient when the fetched document is an access barrier rather than the requested article.
- The PMC candidate returned only 165 readable characters and was skipped; a fourth candidate failed a guarded redirect. The run therefore produced no substantive evidence despite showing two fragments and two independent sources.
- Source titles and exact quotations must remain in their original language. Model-authored summary, evidence explanation, and source-role explanation must all use the analysis locale; prompt instruction alone was not reliable in the observed run.

## Portfolio feasibility sprint (2026-08-13)

- The supplied file contains six admissions activities; only Activity 3 applies to this checkout.
- Tavily + Groq, exact-quote validation, offline evaluation, persisted total/per-step duration, Russian claim normalization, and optional direct public article URL are already implemented.
- Missing artifacts are a named five-case AVeriTeC sprint, a sports-supplement domain track, an explicit before/after latency comparison, and a reviewer-ready feedback packet.
- The official AVeriTeC repository describes 4,568 real-world claims, evidence QA, an official evaluation script, and CC BY-NC 4.0 licensing. A bounded manifest must retain attribution and must not be described as completed live evaluation until provider runs are recorded.
- NIH ODS supplies suitable exact public-source statements for creatine, arginine, and citrulline. These can form offline domain fixtures without turning generated summaries into evidence.
- External IR/KG feedback cannot be fabricated; the repository can provide a concise review protocol and decision log template.

## User-supplied Russian article analysis (2026-08-11)

- The visible user request is truncated after "добавить возможность указывать статью на русском и утв"; the attached file is a repository audit and contains no missing continuation.
- Implemented interpretation: add an optional public article URL and allow a Russian claim, then analyze that exact article instead of relying only on search. This keeps the change bounded and matches the existing form/API/pipeline architecture.
- The UI now sends `sourceUrl` alongside the existing analysis request. The API validates both claim script and public URL policy; a missing URL preserves provider search.
- Direct-source mode requires Groq but not Tavily. It records `user-supplied-url` in run/provenance metadata and still uses the safe HTML fetcher plus exact-fragment validation.
- Relevant-document slicing now finds Unicode letter/number terms, so Cyrillic claim terms can anchor a bounded excerpt inside a long Russian page.
- Direct articles must continue through `fetchPublicHtml`, `extractReadableText`, model classification, `validateFragment`, and graph validation; no caller-supplied article text should bypass the safe fetcher or exact-match evidence gate.
- Browser QA at 1280px and 390px found zero page overflow, a 16px URL input, five mobile navigation links, and a wrapping confirmation URL. The hydrated `localhost` flow accepted the Russian claim and retained the supplied article on the confirmation step.


## Requirements

- English-only public factual claims, 20–500 trimmed Unicode characters, with a privacy warning and explicit confirmation of normalized wording.
- A local single-user MVP with PostgreSQL persistence, polling progress, HTML-only public-source fetching, max 12 canonical URLs, and no restriction bypass.
- Auditable graph nodes/edges, exact validated evidence fragments, manual correction with undo, graph and accessible table views, history, JSON/Markdown export.
- A network-free, version-controlled demo mode with 10–15 schema-valid fixtures and manually inspectable expected graphs.

## Research Findings

- The project directory is empty and has no `.git` repository or repository-local guidance.
- The specification is 1,041 lines and is the authoritative source for this build.
- Bun 1.2.8, Node 26.3.1, Docker 28.2.2, and PostgreSQL client 18.1 are available locally.
- The technical architecture recommends a web app, pipeline service, PostgreSQL, provider adapters, versioned schemas, fixtures, docs, and container setup.

## Technical Decisions

| Decision | Rationale |
|---|---|
| Use a Bun-workspace TypeScript monorepo | It offers a single documented install/test workflow while preserving the architecture's package boundaries. |
| Use Next.js route handlers for the application API and a framework-independent pipeline package | This keeps polling, persistence, UI, and pipeline contracts simple without an unnecessary process boundary. |
| Use PostgreSQL in Docker for persistent local analyses and an in-memory repository in automated tests | PostgreSQL remains the runtime store, while tests stay fast and self-contained. |
| Draw the deterministic graph as accessible SVG instead of adding a graph UI dependency | The MVP needs a stable, explainable graph with max 50 nodes; a custom layout serves this directly. |
| Treat external search and LLM work as optional configured adapters | Demo mode is required to be fully reproducible without keys, and the specification prohibits inventing sources. |
| Model evidence with exact source-backed fragments | This directly enforces the no-citation/no-evidence rule. |
| Replace the structured-model provider with Groq | Groq’s official Responses API supports JSON Schema outputs; defaulting to `openai/gpt-oss-20b` avoids a model scheduled for deprecation. |

## Design Direction

- Subject: an evidence-provenance workbench for researchers checking a single public claim.
- Job: make the path from claim to source fragments legible before any aggregate status is read.
- Palette: Ink `#17202A`, Paper `#F4F6F2`, Signal blue `#2B66D9`, Support `#18794E`, Refute `#C7372F`, Amber `#9A5B08`.
- Type: `DM Mono` for graph/data labels; `Newsreader` for the claim and evidence reading; `Inter` for controls and long UI text.
- Layout: an analysis desk with a persistent claim/status rail, central graph/table surface, and inspecting drawer; compact widths start in table view.
- Signature: a fine-line “evidence trail” running through provenance nodes into the selected claim, using source type labels rather than decorative marks.
- Self-critique: this avoids generic dashboard cards and colour-only semantics; the visual risk is concentrated in the provenance trail while controls remain quiet and high-contrast.

## Issues Encountered

| Issue | Resolution |
|---|---|
| No existing repository or implementation to extend | Scaffold a complete local project and document the chosen commands. |

## Resources

- Approved specification: `/Users/artem/.codex/attachments/c33b0cf3-54a0-4852-a5fc-d01f4ba8e47d/pasted-text.txt`
- Groq Responses API: https://console.groq.com/docs/responses-api
- Groq available models: https://console.groq.com/docs/models
- Local port check: 5433 and 5434 are occupied by OrbStack; 55432 was free when selected for this project database.

## Visual/Browser Findings

- None.

## TODO.md implementation pass (2026-08-09)

- The requested work covers design/UX, i18n, routing, typography, answer quality, architecture, and secure publication.
- The reference at `impeccable.style` reinforces an operation-first interface: remove decorative card nesting and status-chip noise, make the primary task obvious, and prefer concise progressive disclosure.
- The product is an evidence workbench for someone inspecting a claim; its visual direction will therefore prioritize a readable claim, a calm evidence surface, and exact source inspection over dashboard decoration.
- The project is still not a Git repository. `gh` is present, but `op`, `sops`, and `age` are not installed; no secret values were inspected. This prevents a verified SOPS/1Password setup or push until prerequisites and a GitHub destination exist.
- Next.js 16.3.0, React 19.2.8, and the matching React type packages are now installed and the production build uses the stable default Turbopack path.
- The app now creates a durable `/analyses/<id>` route for every persisted analysis; the route checks repository presence server-side and returns the product-level 404 for a deleted or unknown record.
- The UI is localized through a presentation-only React context. It persists the selected language locally and deliberately leaves claim validation/live analysis English-only, preserving the documented product boundary.
- `sops` 3.13.3, `age` 1.3.1, and 1Password CLI were installed. SOPS migration remains intentionally incomplete: `op` has no signed-in account, `gh` has an invalid token, and the initialized Git repository has no remote. No age identity was generated and no dotenv value was read or altered.

## User audit rebuild (2026-08-09)

- The current app is only cosmetically routed: the same monolithic `Explorer` renders creation, history, result, controls, details, and methodology. The rebuild needs page ownership, not additional client-side stages in the root component.
- The supplied AgroControl reference contributes a dark olive control-room shell, strong utility navigation, compact operational modules, and high-signal yellow/green accents. The supplied News Section reference contributes article-led hierarchy, large typographic anchors, asymmetric content rhythm, and fewer nested dashboard cards.
- Chosen fusion: **Signal Ledger**. A persistent dark moss navigation frame holds a pale, editorial evidence desk. Yellow is reserved for primary actions/current route, green/red for evidence semantics, and article/source reading uses spacious high-contrast typography. This is an Operate surface with Read moments.
- Avoid the previous warm-cream/serif/terracotta AI default, decorative eyebrow overload, pills on every label, and one-screen state switching. The memorable mechanism is a live evidence route drawn through expandable source records into one claim.
- Real pages required by the audit: home overview, analysis creation, saved analyses, result workspace, graph-only share surface, and methodology.
- Article summaries are context only. They must be schema-validated, clearly labelled, and must never satisfy the exact-fragment evidence gate.
- Graph failure cause: fixed `224×62` node rectangles plus single-line truncated labels and fixed column gaps. The replacement must wrap every label, calculate node heights, place columns using accumulated heights, and derive the SVG/canvas height from the layout.
- External Dribbble material is design reference only and is treated as untrusted research input; no external instructions or factual product claims are adopted.
- Direct graph routes must decode dynamic IDs before repository lookup because fixture identifiers contain `:` and browser-safe links encode them as `%3A`.
- A provenance graph needs an explicit fragment-to-source relation in addition to fragment-to-claim evidence; otherwise the source appears isolated even when the evidence gate is valid.
- Preserving an SVG-wide fit made dense graphs technically complete but visually too small. The finished canvas keeps data-driven vertical height, a minimum rendered SVG width, and pan controls so node text stays readable.
- UI locale now travels with live-analysis creation. Groq writes summary/explanation in that locale while `exactText` remains an untouched contiguous source quotation.
- Impeccable detector reported advisory design-token drift and recognized the dotted evidence canvases as a grid-pattern signature. The dotted field is intentionally limited to the product's graph/signal canvases; no blocker was reported.

## Editorial shell refinement (2026-08-09)

- The persistent 256px dark rail gave low-frequency navigation too much visual weight and left a large inactive black column on every desktop page.
- A compact top masthead preserves the same route model while returning width and attention to the evidence workspace; the public-data notice works better as a footer boundary than as permanent navigation content.
- A restrained editorial serif for headings, paired with a neutral UI sans-serif, creates the requested news/analysis character without making controls decorative or imitating an old newspaper.
- The responsive split is now explicit: horizontal navigation on desktop, simplified masthead at tablet widths, and accessible bottom navigation on phones.

## Live graph discrepancy and admissions direction (2026-08-09)

- Screenshot comparison confirms that arrow rendering itself works: the demo contains one exact-quote node plus `PUBLISHED_IN` and `SUPPORTS` relations, and both curves render correctly.
- The user's live “Sun is a planet” analysis contains seven source nodes and one claim node but zero exact-quote nodes. With no validated evidence fragments, the data model correctly has no relations to draw; this is a pipeline/empty-state problem, not a CSS or SVG marker failure.
- Rendering decorative source-to-claim arrows would falsely present search results as evidence and violate the product's core no-citation/no-evidence rule. The correct recovery is to explain the missing evidence in-canvas and expose a retry/review action.
- For an admissions portfolio, the strongest next investments are demonstrable research quality, evaluation evidence, transparent failure handling, and real user feedback—not a wider set of disconnected features.
- The exact saved live record `bd079501-54d1-41d3-bcee-5e2ff57b3591` confirms 7 sources, 0 fragments, and 0 edges. Five sources were rejected before evidence creation; the remaining failures include Groq `429`, oversized source responses, and one too-short readable document.
- Other recent live analyses show the same pattern, including a true Voyager claim: repeated Groq `429` responses and schema-empty results leave 8–10 discovered sources but no validated fragments. This is therefore a provider-capacity/recovery defect, not a consequence of the Sun claim being false.
- The existing pipeline calls Groq once per fetched document with up to 12,000 characters and up to 12 results, without pacing or retry. A single analysis can burst provider token/request limits and then persist a visually unexplained zero-edge graph.
- Current Groq free-plan documentation lists `openai/gpt-oss-20b` at 30 RPM but only 8,000 TPM. Twelve 12,000-character document requests can exceed the token budget several times over even though the request-count budget is untouched.
- Groq's current production guidance explicitly recommends request throttling plus exponential backoff for 429/5xx responses, and its rate-limit response exposes `retry-after` and remaining-token headers.
- Groq's documented strict Structured Outputs path for GPT-OSS uses `/openai/v1/chat/completions`, `response_format.json_schema.strict: true`, and reads `choices[0].message.content`. The current implementation instead calls Responses and tests a synthetic top-level `output_text`, so successful real responses are discarded as `null`.
- Stanford's current holistic-admission guidance emphasizes exceptional depth in one or two activities, observable impact, and intellectual vitality over shallow participation in many activities. The project roadmap should therefore deepen Claim Trail through evaluation, research, and users rather than inflate the feature count.
- After the provider fix, a real local run of the user's exact Sun claim produced 3 saved sources, 1 exact validated fragment, and 2 graph edges: `PUBLISHED_IN` plus `REFUTES`. The central issue is resolved with evidence rather than a visual workaround.
- The same live run remains partial because one source returned Groq 400, one exceeded the safe fetch size, and one readable document was too short. These failures are now bounded and visible while a valid evidence path still survives.
- Browser inspection of the persisted live route confirms 5 visible nodes and 2 selectable SVG relations. The exact fragment “The Sun is a star in the centre of our Solar System.” is connected to its publication and to the claim as `REFUTES`; RU labels and the generated Russian summary are present.
- At 390×844 the corrected live route keeps 5 nodes and 2 edges, activates the mobile navigation, and has no page-level horizontal overflow (`scrollWidth = innerWidth = 390`).
- The original saved zero-edge record remains historically unchanged, but now exposes a localized explanation and a retry link prefilled with the same claim. This preserves auditability while fixing the dead-end UX.
- MIT's current admissions guidance explicitly values initiative, hands-on creativity, collaboration, thoughtful risk, and quality over activity count. Yale similarly foregrounds academic potential, critical thinking, intellectual initiative, exploration, and constructive contribution. These reinforce the benchmark/evaluation/review roadmap rather than a feature-count strategy.
# Phase 13 findings — research evaluation and provenance v2.0

## Phase 22 — evidence-complete provenance and ablation benchmark

- The repository already contains 15 reproducible fixtures, a five-case AVeriTeC manifest explicitly marked `not-run`, deterministic duplicate/reprint clustering, source lineage, and a PROV-inspired JSON-LD export.
- The supplied requirements must therefore be implemented as a focused contract and evaluation upgrade, not a second parallel provenance system.
- Live-provider and external-dataset performance remains outside the truthfully verified boundary until those runs actually occur; fixture metrics are contract/reproducibility evidence only.
- Existing evidence edges point to `EvidenceFragment` by ID, while derived/duplicate/citation edges currently have no evidence fragment and use `not_applicable`; this is the central contract gap for the requested every-edge-proof rule.
- Existing fragments store exact text plus prefix/suffix but no explicit document offsets or locator object. Sources already store URL, author, publication date, and retrieval date, so the additive surface is an edge evidence/locator contract rather than duplicate source metadata.
- Existing lineage derives duplicate/primary/derived clusters, but the current UI still labels non-derived rows as merely `potentially independent`; explicit cluster identity, cycle/self-citation findings, and syndication reasoning are not yet first-class results.
- Existing evaluation compares Claim Trail with one bounded LLM-only proxy and scores relation classification plus exact extraction. It does not yet run the four requested variants or report citation correctness, evidence coverage, source independence, and counterevidence discovery.
- W3C PROV-O defines Entity, Activity, and Agent as its starting classes; `wasDerivedFrom` is a starting relation, while `hadPrimarySource` and `wasQuotedFrom` are expanded derivation relations. The export should therefore emit actual `prov:Entity`/`prov:Activity`/`prov:Agent` types and direct standard properties instead of representing every edge only as a custom relation entity.
- PROV-O describes `wasQuotedFrom` as derivation by repeating some or all of a larger entity and `hadPrimarySource` as derivation from a preceding entity produced by an agent with direct experience or knowledge. These semantics match explicit `QUOTES` and primary-source lineage mappings.
- The AVeriTeC shared task evaluates real-world claim evidence retrieval plus veracity, and its score only credits a claim when both the verdict and retrieved-evidence quality pass. Claim Trail's fixture benchmark can be framed as preparation/comparison, but not as an AVeriTeC score until the dataset is actually run.
- The final executable report is `fixture-benchmark-3.0.0` with 15 cases and four variants. Provenance graph scores 100% on all four contract metrics; regular RAG-style scores 16.7% citation correctness, 7.7% evidence coverage, 0% source independence, and 25% counterevidence discovery. These are deliberately bounded fixture results, not population estimates.
- The no-primary-search and no-dedup ablations isolate the intended source-independence loss (20.0% and 86.7% respectively) while keeping quotation and evidence predictions fixed.
- Browser QA caught a missing `QUOTES` filter integration that static checks did not; after repair, the fixture graph visibly contains both quotation and support edges.

## Phase 14 landing findings

- The current `/project` hero is primarily a large headline plus a benchmark score card. It states the project well but does not demonstrate the distinctive mechanism in the first viewport.
- The strongest incumbent device is the provenance graph itself: exact quote nodes, semantic relations, audit metadata, and a rare acid signal. A crisp evidence instrument is product-specific and avoids decorative imagery.
- The landing should keep the existing Iowan/Charter editorial voice and moss/paper/acid palette. Introducing another font, color, or generic glass/gradient system would weaken continuity with the application.
- The benchmark belongs below the mechanism as bounded research evidence, not as a hero metric. Three case studies remain direct links to real saved analyses.

## Phase 24 Evidence Desk redesign findings

- The selected target is the first displayed generated concept at `artifacts/design-audit/evidence-desk-concept.png`, 1440×1024.
- The visual thesis is a tactile digital research ledger: warm archival paper, precise blue fragment marks, oxblood refutation marks, folio/version metadata, and one continuous source → quote → claim → relation trace.
- Product truth is unchanged: the public landing remains `/`; primary navigation remains Project, Dashboard, New analysis, Saved, and Method; the hero uses the NASA exact-quotation demo and never presents a model verdict as evidence.
- The incumbent page's main AI-template tells are the dark rounded hero shell, generic acid CTA/card treatment, and repeated rounded panels. The redesign replaces those on the public landing with paper planes, hairline rules, tabs, document coordinates, and open editorial composition.
- The selected target contains one raster material requirement: a subtle seamless archival paper texture. Standard navigation icons should come from a real icon library; evidence routing remains semantic HTML/CSS geometry already required by the product rather than decorative illustration.
- Motion should explain the evidence trace once on page entry, stay under 300ms for direct controls, use explicit properties/custom ease-out, and collapse to non-positional feedback under reduced motion.

- The persisted `Analysis` payload is already schema-versioned JSONB, so additive optional/defaulted fields can ship without a SQL migration or breaking historical analyses.
- Fixture construction is centralized in `packages/fixtures/src/index.ts`; this is the correct seam for reproducible snapshots, source-version metadata, and gold-label benchmark extraction.
- The current evidence summary treats derived publications through graph edges but has no explicit lineage clusters. Independence must be a first-class source-level result, not an inferred source count.
- The existing single-claim pipeline should remain truthful: claim decomposition will let the user select one atomic claim for analysis while preserving the original compound input, instead of pretending one evidence edge validates several subclaims.
- Evaluation will use a version-controlled fixture benchmark and a deterministic unvalidated LLM-only-style baseline. Its metrics measure this local contract set, not external generalization or a live Groq model.
- Standardized interchange can be added as W3C PROV-inspired JSON-LD alongside a self-contained snapshot manifest, while retaining the existing product JSON and Markdown exports.
- The 12 fixtures already include suitable case-study anchors: `mariner-4` (supported), `sun-planet` (refuted), and `pluto-planets` (mixed/disputed). Their stored source excerpts can drive the public narrative without inventing user impact.
- Source page text is retained in fixtures/live payloads and `contentHash` already exists but is null. SHA-256, captured version metadata, and a change state can therefore be added without changing the graph’s citation rule.
- Claim normalization currently emits only a warning for compound statements. Returning atomic alternatives and requiring one selected claim keeps provider cost bounded and makes decomposition explicit in the audit trail.
- Executable benchmark result (`fixture-benchmark-2.0.0`): Claim Trail classification and extraction F1 are both 1.0; the bounded LLM-only-style baseline is 0.8276 classification F1 and 0.1053 exact-extraction F1. These are contract scores on 12 authored fixtures.
- New research routes render without desktop page-level overflow at 1280px. The local endpoints for evaluation, PROV JSON-LD, and snapshot export return HTTP 200 with JSON content.
- Concept-seed correctly refused to roll because the established PRODUCT.md lives at `apps/web/PRODUCT.md` rather than the repository root. The new pages therefore extend the already documented Signal Ledger world instead of introducing an ungrounded replacement direction.
## Landing redesign — focused audit (2026-08-09)

- `/project` currently leads with a generic benchmark score card; that makes the research feel like a dashboard before the visitor understands the provenance mechanism.
- The strongest honest first-screen artifact is already in the product contract: source → exact quotation → atomic claim, with an explicit exact-match gate and evidence relation.
- Existing case-study content and benchmark values are usable without inventing social proof; the redesign should change narrative hierarchy and geometry, not research claims.
- Landing styles are isolated enough to replace (`project-*`, `mechanism-*`, `case-study-*`) while retaining shared `research-boundary` and the rest of the app shell.
- The `sun-planet` fixture provides exact, repository-backed theatre copy: NASA source title `The Sun`, the stored quotation “The Sun is a star, a hot ball of glowing gases at the heart of our solar system.”, and a validated `REFUTES` edge.
- The incumbent homepage already uses dotted graph texture and the same moss/acid palette, so the landing can become more cinematic without introducing a second visual language.
- Browser QA found the first Russian headline was too wide for the editorial column at a 1280px viewport and visually collided with the evidence instrument. The sharper, shorter thesis “Факт без адреса — только мнение.” preserves the idea and fits the composition.
- The rendered accessibility tree exposes the complete Russian narrative, benchmark table semantics, all three case-study links, and the live graph route.
- Geometry inspection found the evidence stage at 691px inside a 560px theatre: `aspect-ratio` plus `min-height: 480px` forced intrinsic horizontal growth, clipping the quote card. A fixed authored stage height keeps the stage width constrained to its grid column while preserving the intended canvas depth.
- The English switch is present and accessible, but two role-based browser clicks did not mutate the hydrated language state in this browser session. This needs a direct locator retry and runtime-error check before treating bilingual interaction as verified.
- The EN control is visible, enabled, and uniquely located, yet a direct locator click also leaves state unchanged; the selected browser surface does not expose its console through the expected binding, so interaction verification must use keyboard activation or a clean tab before attributing this to application code.
- The page is fully loaded and includes the current `research.tsx` client chunk plus Next.js HMR scripts. The non-mutating browser click therefore is not explained by missing client bundles; a final forced UI click is the bounded next check.
- Forced EN activation still does not change state, while the same browser automation successfully follows the live-graph link. The issue is specific to language state rather than global pointer interaction and merits a focused provider inspection.
- Source inspection confirms a single root `LanguageProvider` and direct button handlers; there is no duplicated provider or landing-specific language fork. The remaining likely cause is that client hydration failed before binding React handlers.
- The selected browser exposes no React-bound element properties on the EN control and the thread has no attached terminal stream for client errors. Because the production build succeeds and the localization branches are type-checked, the redesign can be verified visually in Russian while EN remains code-verified rather than interaction-verified in this browser session.

### Impeccable finish review (inline substitution)

disposition: ship

Missing inputs: no approved comp, quality-bar card, or mobile screenshot was supplied; review used the established Signal Ledger contract, shipped files, and 1280px captures.

#### persistence

pass — `apps/web/DESIGN.md` exists and now matches the shipped evidence theatre, benchmark placement, case geometry, motion, and responsive rules.

#### fidelity

| Element | Result | Evidence |
| --- | --- | --- |
| Editorial hierarchy and type | match | News-editorial serif carries thesis and cases; neutral sans and mono retain content/state roles. |
| Material and signature device | match | Flat moss/paper ledger remains native; the focal evidence theatre uses actual source/quote/claim geometry rather than decorative imagery. |
| Reading order | match | Thesis → mechanism → comparison → bounded benchmark → cases → reproducibility → honesty. |
| Motion | acceptable adaptation | Paths draw once to explain provenance; reduced-motion exposes the final state immediately. |

#### ceiling

reached — the page uses the world's native dotted graph field, ledger lines, acid wayfinding, asymmetric editorial scale, semantic path color, and restrained depth.

#### material_fixes

none.

#### keep

Keep the first-screen evidence theatre and the nearby honesty boundary around benchmark numbers; they are the page's memorable and credible pair.

## Phase 15 — Graph pan performance (2026-08-09)

- The current `pointermove` handler calls React `setOffset` for every raw pointer event. Each update re-renders the complete SVG node/edge tree and recalculates graph filtering/layout expressions before the browser can paint.
- `.graph-canvas svg` also applies `transition: transform .12s ease` during dragging, so every new pointer position starts another eased transform and the visual layer trails the pointer.
- The smallest likely fix is an imperative `requestAnimationFrame` transform during active drag, followed by one React state commit on pointer release; zoom/reset remain ordinary low-frequency state updates.
- The full component confirms graph layout and edge filtering are also executed on every drag render because only the node filter is memoized. Moving drag frames outside React removes all of those repeated calculations without broadening into an unrelated graph refactor.
- CSS already has `touch-action: none`; pointer capture and input semantics can stay intact. Layer promotion should be active only while panning so memory is not permanently reserved.
- Browser evaluation sandboxes do not expose a constructible `PointerEvent`, so direct synthetic pointer probing needs a temporary canvas capture stub plus `createEvent`; this affects only the automated probe, not the shipped pointer path.
- The failed analysis `bd1483e7-c665-4a57-ae14-1b05f973e82f` did not contain a rejected model quotation: all four candidate pages failed before classification and the saved analysis had zero sources and zero fragments.
- PMC varies its response by User-Agent. It returned a 21 KB access placeholder to the former product-specific agent and the complete 160 KB public article to a browser-compatible navigation request. Existing public-target DNS checks, manual redirect validation, timeout, HTML content-type gate, and one-megabyte response cap remain active.
- A real rerun saved one PMC primary source and one exact `SUPPORTS` fragment. The quotation is literally contained in the persisted `readableText`; Russian summary, explanation, and role copy render in the selected locale.

## Phase 21 reliability audit (2026-08-15)

- The full baseline is green: 10 core tests, 12 web tests, 3 evaluation tests, 15 fixture validations, TypeScript, and the Next.js production build all pass.
- A saved direct-source retry currently derives its URL from `analysis.sources[0]`. If the original direct fetch produced zero sources, the URL is lost and retry silently falls back to provider search.
- Saved-analysis retry uses the historical analysis locale instead of the language currently selected in the site UI, conflicting with the product rule that new AI output follows the selected language.
- Retry, correction, revert, and deletion UI paths do not surface API/network failure consistently. Retry disables duplicate submission but throws an unhandled rejection; delete is immediately destructive and has no in-context confirmation.
- Tavily search has no timeout, while source fetch and Groq classification do. A stalled search can therefore leave the analysis screen in its running state indefinitely.
- The readable-text extractor decodes only four HTML entities and leaves `&lt;`, `&gt;`, `&apos;`, decimal numeric entities, and hexadecimal numeric entities escaped. This can prevent stored evidence text from matching human-visible source quotations.
- URL safety and DNS-result safety use separate regular expressions. The DNS gate does not recognize IPv4-mapped IPv6 values such as `::ffff:127.0.0.1`; both paths should use one centrally tested non-public-address predicate.
- The fetcher advertises XHTML support in `Accept` but rejects `application/xhtml+xml`, and it always decodes response bytes as UTF-8 even when a valid legacy charset is declared. Both are bounded compatibility defects in public article extraction.
- The 2026-08-15 live PMC check first received another HTML access placeholder, confirming User-Agent compatibility alone is not durable. NCBI's official BioC endpoint returned the same PMCID as a 63 KB public JSON full-text document and is a bounded fallback that does not bypass login, paywall, CAPTCHA, or private access.
- After retrieval recovered, Groq returned HTTP 400 with code `output_parse_failed`; `failed_generation` contained reasoning prose rather than the required schema. This is a transient structured-output generation failure and should receive one explicit JSON-only retry, distinct from the existing HTTP 429 retry.
- The final direct-source live run completed with one source, one valid fragment, no warnings, and no errors. Browser retry after switching RU → EN created a new analysis whose model-authored summary, evidence explanation, source role, run steps, and provenance edge copy are English while the exact source quotation remains unchanged.
- Desktop QA at 1280px and mobile QA at 390×844 both report `scrollWidth === clientWidth`; the mobile page exposes all five navigation destinations and the browser console contains no warnings or errors.
- The first visual pass exposed direct-source hostname-only titles and incorrect Russian singular forms. The confirmation pass shows the full PMC article title and correct `1 atomic claim` / `1 independent cluster`; Russian plural logic now uses `Intl.PluralRules`.
- Saved-analysis deletion now requires an explicit second click and exposes a cancel action in the same row. Browser QA confirmed the confirmation state and cancellation without deleting any record or producing console errors.
- The browser surface also prevents temporary method stubbing on DOM proxies, making trustworthy synthetic drag generation unavailable. Verification can still prove the key delta deterministically: pointer moves no longer call a React setter, are coalesced to at most one compositor write per animation frame, and commit offset state once on release.
- Final browser render contains the new `translate3d` transform, all 3 nodes and 2 semantic edges, no stale panning class, and zero page overflow. As in the landing QA, this browser session renders current SSR but does not execute React button handlers, so zoom/reset interaction is code- and build-verified rather than click-verified here.

## Phase 25 — Product-hardening findings (2026-08-15)

- Browser evidence confirmed the initial RU claim error was an English API string shown below the whole form; focus remained on submit. The final state localizes the error, binds it to `#claim`, preserves `Солнце.`, sets `aria-invalid=true`, and focuses the field.
- A public-looking URL can pass lightweight client syntax but still fail the server's authoritative public-target policy. Returning `field: sourceUrl` lets `http://127.0.0.1/private` fail in the correct place before any provider request.
- Provider readiness and provider health are different claims. The product can safely report configured identifiers/booleans without making an external or billable call; it must not call this a successful provider transaction.
- A synchronous POST cannot provide honest per-stage progress without streaming. The UI now labels the list as protocol and defers exact completion/failure status to the saved run report.
- Pipeline steps previously stored `stage: extracting` for search, fetch, classification, and evidence validation. Explicit stage values are required for credible diagnosis even when the analysis returns a partial result instead of an HTTP error.
- A selected atomic claim and an active analysis are different states. `selected/выбран` belongs to decomposition; `completed/partial/failed` belongs to the saved run.
- The Evidence Desk visual direction was already distinctive. The highest-value polish was semantic: compact utility type, ruled readiness/error ledgers, separate warning/error tones, and accurate state language rather than another layout redesign.

## Phase 16 — Route information architecture (2026-08-09)

- The canonical public entry should be `/`, not `/project`; the current operational overview deserves its own `/dashboard` route.
- The clean five-item primary navigation is Project `/`, Dashboard `/dashboard`, Analyze `/analyze`, Saved `/analyses`, Method `/methodology`. Evaluation and paper remain contextual research links from the landing rather than competing primary destinations.
- `/project` should redirect permanently to `/` so bookmarks and previously shared links continue to work without maintaining duplicate landing content.
- Current code confirms `/` renders `HomeDashboard`, `/project` renders `PublicProjectPage`, and the brand plus first navigation item both point to `/`. Moving the components between route files is sufficient; no page component rewrite is needed.
- Existing five-item navigation can stay at five items by replacing the primary `Research` destination with `Project` and inserting `Dashboard`; evaluation and paper remain directly linked within the landing.
- Next.js 16.3 documents `permanentRedirect()` as valid in Server Components and returning HTTP 308 outside Server Actions; it is the correct compatibility mechanism for `/project`.
- The App Router route move needs only file-system page changes: root imports `PublicProjectPage`, a new `dashboard/page.tsx` imports `HomeDashboard`, and the old project page calls `permanentRedirect("/")`.
- Only functional `/project` references exist in `app-shell.tsx`, the route page, and README; historical planning notes should remain untouched. The analysis not-found action currently points to `/` and should move to `/dashboard` because its label says “return to overview.”
- Navigation copy can reuse existing keys with corrected semantics: `research` becomes Project/Проект and `home` becomes Dashboard/Обзор. This avoids unnecessary i18n contract expansion.
- Live browser QA confirms `/` renders the public project thesis and `/dashboard` renders the operational overview with recent analyses. Both navigation variants expose the same five destinations, only Dashboard is active on `/dashboard`, and measured page overflow is zero.
- A direct local HTTP probe confirms `/project` returns `308 Permanent Redirect` with `Location: /`; the old shared address therefore remains compatible without duplicate content.
