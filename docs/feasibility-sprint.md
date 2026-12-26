# Claim Trail feasibility sprint (blinded protocol)

## Research question

**How many erroneous citations does the verbatim-quotation requirement filter out, and how many useful arguments does it lose?**

This sprint tests two complementary aspects on five unseen AVeriTeC claims before scaling to a larger 40–50 claim evaluation:

1. **In `indexed_passage` mode (A3):** how often does the model pick an irrelevant or nonexistent passage ID, or miss a relevant passage that was present in the fetched window?
2. **In a separate `verbatim` free-quote baseline mode:** how many fabricated, paraphrased, or number-altered model quotes are caught and rejected by the verbatim UTF-16 gate, and how many genuinely useful arguments are lost?

## Blinded run protocol

> **Blinding rule:** Gold labels and dataset evidence URLs are **sealed** in `packages/evaluation/src/averitec-gold-sealed.ts` and omitted from the runner table below. Do **not** inspect the sealed file until all five runs, raw model proposals, and independent manual judgments are saved and frozen.

1. Open `/analyze` (with local SearXNG + Groq configured) and run the five claims below in order **without** supplying any article URL.
2. For each run, save the analysis ID, provider identifiers, search queries, total duration, per-stage timings (`fetch` / `classify` / `evidence`), and all `outcomeCode` values.
3. Log the **model's raw proposals before validation** alongside the **accepted fragments after validation** for both `indexed_passage` mode and (optionally in a paired run) `verbatim` free-quote mode.
4. Manually and independently score **two separate dimensions** for every candidate citation:
   - **Quote existence:** does the proposed quote/passage accurately match the saved snapshot?
   - **Relation accuracy:** does the assigned relation (`SUPPORTS` / `REFUTES` / `ADDS_CONTEXT` / `INSUFFICIENT`) follow from that passage?
5. Log all retrieval blocks, timeouts, `no_relevant_quote` outcomes, and missed primary sources without discarding failed runs.
6. Only after all five rows below are frozen, unseal `packages/evaluation/src/averitec-gold-sealed.ts` and compare against dataset labels. Do not count unavailable or partial runs as correct.
7. Five runs validate the methodology and error taxonomy (`go` / `narrow` / `stop`) before scaling the sample size.

## Live results recorded 2026-12-26

**Decision: narrow.** Keep the five cases as a retrieval and passage-coverage exercise. The live record provides one reproducible indexing miss and no estimate of how often the verbatim gate filters errors. Repeat the five cases with working article retrieval and a controlled paired comparison before scaling the quotation study.

The runner called the same `runLiveAnalysis` server pipeline as `/analyze` directly under Bun. It supplied the five claims in their listed order, with no article URL, extra query or analysis history. Local SearXNG refused the preflight connection. The primary pass used the project's Tavily opt-in with its standard fetcher and Wikipedia/Europe PMC fallback. Tavily returned HTTP 403 on both of its configured attempts for each claim. The fallback found candidates for all five. All 39 fetch attempts failed, with 23 Wikipedia DNS errors and 16 PMC HTML/full-text failures. No source was classified.

A second pass kept the original results and tested a fixed-host English Wikipedia API fallback after the stock fetcher's local DNS failure. It used the environment's HTTPS proxy for that API with a fixed origin, no HTTP redirects and bounded responses. The stock fetcher remained in use for all other requests. Tavily was reachable on this pass and returned HTTP 200 on all five queries. Of 40 fetch attempts, 38 failed with DNS errors, one failed on PMC HTML/full text, and one saved a Wikipedia snapshot through the diagnostic fallback. Groq `openai/gpt-oss-20b` ran both quote modes on that snapshot. All ten indexed analyses were partial with insufficient evidence.

| Case ID | Claim | Primary analysis ID | Diagnostic analysis ID | Primary / diagnostic time | Usable snapshots |
|---|---|---|---|---:|---:|
| `averitec-sean-connery-apple` | In a letter to Steve Jobs, Sean Connery refused to appear in an apple commercial. | `d5f18ea9-8667-491a-9884-1fa6183788c4` | `b9167411-5e78-4282-9860-7faf6f5688ee` | 1,232 / 1,610 ms | 0 / 0 |
| `averitec-trump-taxes-2017` | Donald Trump paid $750 in federal income taxes in 2017. | `22c58fa9-eb11-40f1-91a9-751c9a60f85a` | `2cfcac84-4bf2-492c-9a53-bc52853c6297` | 770 / 932 ms | 0 / 0 |
| `averitec-mail-ballots-weeks` | Mail-in ballot counting would continue for weeks after November 3, 2020. | `5acacd3d-8690-4c45-b91f-320010dddba1` | `42b4164b-a1c8-4616-9ada-ade026ab97eb` | 713 / 992 ms | 0 / 0 |
| `averitec-nz-food-bill` | New Zealand's new Food Bill bans gardening. | `a2006498-4c8c-4617-93d9-f7d3dbf340f4` | `ebc64c04-0893-4a52-a131-8a812adb0e63` | 938 / 2,165 ms | 0 / 1 |
| `averitec-border-barriers` | Illegal border crossings decreased in the parts of the US-Mexico border where barriers were deployed. | `cfed420d-5521-4ec7-873f-1ca6c9055e1a` | `2475089d-8f67-406e-8db0-ed65b1481388` | 660 / 1,405 ms | 0 / 0 |

Times are indexed pipeline wall times. The separate verbatim call and gate took 663 ms and 1 ms respectively. The [sanitized run records](../artifacts/feasibility-sprint/results.json) contain the full case and provider queries, status codes, outcome codes, per-attempt and per-stage durations, raw structured model responses, and the accepted fragment's exact text, position and snapshot digest. Public URL query strings are omitted from the sanitized fetch log. Full snapshots and runner files are stored locally under ignored `data/feasibility-sprint-2026-12-26/`. The logs distinguish retrieval failures and absences throughout, and the ten indexed graphs passed the internal PROV-LD reference check.

### Blind citation review

One reviewer assessed quote existence and relation accuracy separately against the saved snapshot and model inputs. The reviewer used the claim and source text without opening the sealed dataset file. No second-annotator agreement was measured.

| Mode | Structured response | Accepted | Quote existence | Relation accuracy |
|---|---|---:|---|---|
| `indexed_passage` | `passageId: null`, `noRelevantPassage: true`, `INSUFFICIENT` | 0 | No candidate | Abstention was appropriate for the 40 displayed passages. The full snapshot contained useful evidence beyond the displayed range. |
| `verbatim` | Proposed one quotation from the section discussing the Food Bill, with `REFUTES` | 1 | Literal match at UTF-16 `[2190, 2402)` | The secondary article identifies the bill and describes its exemption for planting material. In the surrounding discussion, this directly addresses the claimed gardening ban. |

The indexed input stopped after P40 at offset 1,416 of the 3,134-unit snapshot. The useful passage at offset 2,190 was present in the verbatim input. This is a snapshot-level omission caused by the indexed passage cap. The model's indexed abstention provides no instance of an invalid ID, an irrelevant passage selection, or a missed relevant passage within the displayed list. The one free quotation passed the gate. There was no rejected quote in this run.

The paired test used the two shipped input formats, which exposed different parts of the same snapshot. A follow-up should hold the source material shown to the model constant when isolating the effect of the quotation gate. It should also log which claim-relevant passages survive the indexed passage budget and test selection beyond the first 40 segments.

### Retrieval gaps

| Case | Source coverage gap |
|---|---|
| Connery letter | Search surfaced reports about the alleged letter. None loaded, and the original publication was never inspected. |
| Trump taxes | Search surfaced a New York Times archive link and other reporting. The archive link failed DNS resolution and no underlying tax record was inspected. |
| Mail ballots | Tavily returned a Maryland elections report and court material. They failed DNS resolution before the fetcher could evaluate the files. |
| New Zealand Food Bill | A fact-check and contemporary reporting failed DNS resolution. The legislative text was never retrieved, so the accepted baseline fragment remains secondary evidence. |
| Border barriers | Reporting and encounter-statistics summaries failed DNS resolution. No official series with the necessary sector-level comparison was retrieved. |

Dataset labels and evidence URLs are still sealed. Every indexed analysis is excluded from a gold comparison. The observations support a targeted follow-up on retrieval and passage coverage, with wider sampling conditional on resolving those issues.

## External IR / knowledge-graph review packet

Use the [review draft](feasibility-sprint-review.md) to share the project page when available, this protocol, the instructional what-if demo (`demo:bridge-opening-what-if`), the diagnostic pair, a partial analysis and the technical paper. A successful end-to-end live analysis is still needed for the eventual review packet. Ask four bounded questions:

1. Does each evidence edge carry enough provenance (verbatim UTF-16 range, snapshot text, match method, PROV-LD) to be audited independently?
2. Are publication-group deduplication (`canonicalUrl`, SHA-256, Jaccard 0.72/0.90) and “What changes without this source?” technically defensible?
3. Which retrieval or extraction failure would most damage real-world usefulness?
4. What is the smallest empirical design change needed before scaling from 5 feasibility claims to 40–50 independently annotated claims?

Log real feedback below without rewriting disagreement into endorsement:

| Date | Reviewer role | Observation | Severity | Decision | Change / reason not changed |
|---|---|---|---|---|---|
| — | — | Awaiting external review | — | pending | — |

## Attribution and boundary

The five sprint claims are selected from AVeriTeC by Schlichtkrull, Guo, and Vlachos (2023), licensed CC BY-NC 4.0. Stored contract fixtures verify implementation invariants only; empirical performance claims require recorded live runs under this blinded protocol.

## Follow-up on the frozen New Zealand snapshot

Removing the 40-passage cap exposed all 72 passages through UTF-16 offset 3,134. The formatted input used 3,542 of 4,800 characters. After removing passage labels and collapsing whitespace, the visible text matched the verbatim input. No gold labels were opened.

In one fresh paired run on groq:openai/gpt-oss-20b, verbatim returned INSUFFICIENT. Indexed selected P48 [1904, 2189) as REFUTES. The stored text matches exactly, but the passage reports an allegation. The rebuttal appears in the following passage. Manual review therefore rejects the relation as unsupported by P48 alone. An exploratory prompt emphasizing local support repeated the same error and was reverted. This single repeat does not establish a model quality gain. The decision remains narrow.
