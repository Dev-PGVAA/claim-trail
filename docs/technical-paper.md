# Claim Trail: Verifiable quotation trails, copy grouping, and source-group sensitivity

## Abstract

Large language models can classify a claim and produce plausible quotations without preserving enough provenance to audit whether a quote exists verbatim in a saved source or whether repeated articles trace back to one publication group. Claim Trail tests a narrower provenance-first pipeline (`pipelineVersion: 3.1.0`): the server segments saved page snapshots into numbered contiguous passages, a structured classifier selects a passage ID and relation (or explicitly reports no relevant passage), and every accepted fragment is re-validated to an exact half-open UTF-16 substring `readableText.slice(start, end)`. Publication copies and reprints are grouped before counting argument-bearing groups, and readers can inspect sensitivity through a pure client-side “What changes without this source?” recalculation.

This note documents the architecture, the **15 offline contract fixtures + 1 standalone instructional counterfactual demo** (`contract-suite-3.1.0`), and the results of a five-claim blinded retrieval and citation-feasibility sprint. Offline contract checks verify implementation invariants only; they are **not** presented as a live-LLM accuracy benchmark.

## 1. Research question

> **How many erroneous citations does the verbatim-quotation requirement filter out, and how many useful arguments does it lose?**

Secondary operational question: when repeated web coverage is grouped by canonical URL, SHA-256 content hash, and Unicode token Jaccard similarity, how often does removing a single publication group change the evidence state?

## 2. System design

1. **Claim normalization & decomposition:** English or Russian claims (20–500 characters) are normalized and decomposed into up to four selectable atomic statements without calling any external provider.
2. **Candidate retrieval & diversified queue:** Local SearXNG (default, querying external public search engines without paid search keys) or opt-in Tavily (`SEARCH_PROVIDER=tavily` required) returns candidate URLs. Candidates are deduplicated, scored against claim keywords, and round-robin diversified across domains. Fetching (`MAX_LIVE_FETCH_ATTEMPTS=8`) and classification (`MAX_LIVE_SOURCES=4`) have separate budgets; failed fetches, access barriers, duplicate final URLs, and short pages advance the queue without consuming classification slots. If primary search yields zero usable articles, open public-knowledge search (Wikipedia EN/RU + Europe PMC Open Access) runs transparently. Direct-URL mode inspects strictly one supplied page without search.
3. **Indexed passage selection & verbatim gate:** The server locates the highest-density window within `MODEL_INPUT_CHARACTERS` directly inside `readableText` (preserving UTF-16 offsets) and numbers contiguous passages `[P1]`, `[P2]`, …. Groq returns strict Structured Outputs naming one `passageId` (or `noRelevantPassage: true`) and a relation. The server resolves the ID locally, rejects unknown IDs, and re-validates the fragment via `locateFragment` / `validateFragment`. Literal matches are tried first; whitespace/case/NFC normalization is allowed only to recover coordinates, and canonical `exactText` is always rewritten to `readableText.slice(start, end)`.
4. **Unified evidence summary & counterfactual recalculation:** `calculateEvidenceSummary` counts only valid `SUPPORTS`/`REFUTES` edges targeting the checked `CLAIM` with a consistent `fragment → source` chain and an available source. Loaded pages, validated fragments, all loaded groups, and argument-bearing groups are tracked separately (returning `0` argument groups when no grounded `SUPPORTS`/`REFUTES` edges exist). `simulateWithoutSourceGroup` runs the same pure function with one publication cluster excluded without mutating stored data or calling providers.
5. **Auditability & exports:** Every analysis exports product JSON, structured Markdown (separating arguments from structural links and preserving manual audit notes), reproducible snapshots, and W3C PROV JSON-LD verified by `validateProvJsonLd` so every internal `urn:claim-trail:*` reference resolves to a declared entity.

## 3. Contract verification vs. empirical evaluation

We strictly separate three layers in `packages/evaluation` and `/evaluation`:

1. **Structural contract checks (`contract-suite-3.1.0`):** 15 version-controlled offline fixtures with explicit `(fragment, relation, explanation)` specifications, verifying exact node counts, primary-source states, valid relation sets, zero contradictory reuse of identical text, and 100% resolved PROV JSON-LD links.
2. **Controlled mechanism illustrations:** Real code paths executed on stored inputs—testing the verbatim gate against deliberate paraphrases/number mutations, running `calculateEvidenceSummary` with and without cluster deduplication on copy/derived scenarios, verifying pure counterfactual transitions on the fictional instructional demo (`demo:bridge-opening-what-if`), and confirming that `applyCorrection` blocks turning a fragment-less gap into `SUPPORTS`/`REFUTES`.
3. **Blinded live feasibility sprint:** Each of the five AVeriTeC claims was run without a supplied source URL. Local SearXNG was unavailable. The production fetcher attempted 39 candidate URLs after a Tavily error triggered Wikipedia/Europe PMC search and retrieved zero usable sources. A repeated diagnostic pass observed Tavily recovery and retrieved one snapshot in 40 fetch attempts with a fixed Wikipedia API fallback. The five primary and five diagnostic indexed analyses all finished partial with insufficient evidence. [Protocol and run records](feasibility-sprint.md)

### 3.1 Observed coverage loss

On the one paired snapshot, which concerned New Zealand's Food Bill, indexed passage selection correctly abstained given the displayed passages. The 40-passage cap omitted the section discussing the bill. The verbatim baseline saw that section, proposed a quotation, and the gate accepted the literal UTF-16 range `[2190, 2402)`. A blind manual review judged the quotation genuine and its `REFUTES` relation appropriate for the secondary article's account of the bill. This demonstrates that the two input formats can have different evidentiary coverage even on the same saved page.

The sprint decision is **narrow**. Use these results to test retrieval readiness and indexed passage coverage before expanding the sample. With one paired citation and zero rejected quotes, the sprint cannot estimate fabricated-quote filtering or argument-loss rates. Gold labels remain sealed, and no dataset score was calculated.

## 4. Threats to validity & boundaries

- Contract fixtures are authored with knowledge of the implementation; passing 15/15 verifies code invariants, not real-world precision or recall.
- Publication grouping (`canonicalUrl`, SHA-256, Jaccard `>= 0.72` reprint / `>= 0.90` duplicate) catches copies and close syndication, but two independently written articles can still paraphrase the same underlying primary study.
- Text matching establishes quote existence. Semantic relation judgments require a separate check against the passage and its source context.
- The diagnostic search and fetching conditions differed from the primary pass. Both passes were dominated by transport failures, and the single paired call compared different model-visible spans. Timing and coverage from this run cannot establish a provider-latency baseline or isolate the effect of validation. Manual judgments came from one reviewer.
- Public internet demos must run with `PUBLIC_DEMO_MODE=true` so personal history, external fetches, writes, and local VPN Fake-IP DNS support remain disabled.

## 5. Public-corpus benchmark

A versioned corpus contains 45 AVeriTeC development claims and 15 Russian-language claims from UN and WHO publications. The five blinded sprint claims were excluded by claim text before sampling. The December 26, 2026 run recovered 37 of 79 distinct supplied URLs, with at least one readable page for 33 of 60 claims. Retrieval and extraction took a median of 274 ms across all URL attempts. A same-page URL pair formed one cluster. Two editions of the Universal Declaration of Human Rights remained separate at Jaccard 0.665, below the 0.72 threshold.

The first pass reached three claims before HTTP 429. Resuming only unfinished pairs on the same snapshots yielded 37 responses covering 33 claims. The other 27 claims had no readable source. Across 25 proposed quotations, the gate rejected 5. The baseline matched 17 of 33 labels and the gated pipeline matched 14. Across all 60 claims, with missing predictions counted as abstentions, micro and macro F1 were 0.366 and 0.218 for the baseline, and 0.301 and 0.163 for Claim Trail. Median model time was 686 ms per covered claim, excluding earlier failed attempts and inter-request pacing.

Four predictions changed to Not Enough Evidence. Three lost a match with the reference label (AVeriTeC 341 and 121, and the Russian UN admission case). Both predictions missed the reference on AVeriTeC 60. A matching label alone cannot validate a quotation.

Both methods reuse the same verbatim proposals. Supplied URLs, retrieval losses and a Russian subset drawn entirely from the supported class limit generalization. [Benchmark protocol and results](benchmark.md)

A follow-up removed the fixed 40-passage cutoff while retaining the 4,800-character budget. On 37 frozen pairs this exposed 779 additional passages across 28 pairs. In a separate matched-input repeat on the New Zealand snapshot, the model selected an exact quotation reporting an allegation as a refutation. The rebuttal was outside the selected span. The next evaluation should score whether each selected passage independently supports its assigned relation. [Follow-up protocol](feasibility-sprint.md)
