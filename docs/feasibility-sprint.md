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

| Case ID | Claim | Mode | Analysis ID | Raw proposals | Accepted quotes | Quote existence (manual) | Relation accuracy (manual) | Misses / failures | Sealed label check |
|---|---|---|---|---:|---:|---|---|---|---|
| `averitec-sean-connery-apple` | In a letter to Steve Jobs, Sean Connery refused to appear in an apple commercial. | blind | — | — | — | — | — | not run | sealed |
| `averitec-trump-taxes-2017` | Donald Trump paid $750 in federal income taxes in 2017. | blind | — | — | — | — | — | not run | sealed |
| `averitec-mail-ballots-weeks` | Mail-in ballot counting would continue for weeks after November 3, 2020. | blind | — | — | — | — | — | not run | sealed |
| `averitec-nz-food-bill` | New Zealand's new Food Bill bans gardening. | blind | — | — | — | — | — | not run | sealed |
| `averitec-border-barriers` | Illegal border crossings decreased in the parts of the US-Mexico border where barriers were deployed. | blind | — | — | — | — | — | not run | sealed |

## External IR / knowledge-graph review packet

Send a reviewer the public project page, this protocol, the instructional what-if demo (`demo:bridge-opening-what-if`), one live successful analysis, one live partial/excluded analysis, and `docs/technical-paper.md`. Ask four bounded questions:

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
