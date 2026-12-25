# Claim Trail: Auditable evidence provenance versus an unvalidated LLM-only-style baseline

## Abstract

Large language models can classify a claim and produce a plausible quotation without preserving enough information to audit either result. Claim Trail tests a narrower design: every supporting or refuting relation must point to a contiguous quotation that is present in a saved page snapshot, while duplicate and reprint sources are grouped before independence is counted. We evaluate the implementation on 15 version-controlled offline scenarios containing 20 relation labels and 13 gold evidence fragments. Claim Trail obtains 100.0% micro precision, recall, and F1 for relation classification and exact-fragment extraction on this contract benchmark. A deterministic, unvalidated LLM-only-style baseline obtains 86.7% precision, 65.0% recall, and 74.3% F1 for relation classification; exact-fragment extraction obtains 8.3% precision, 7.7% recall, and 8.0% F1. These figures verify implementation contracts, not open-web generalization. The benchmark is intentionally small and the baseline is a reproducible behavioral proxy rather than a current measurement of a named commercial model.

## 1. Research question

Can a provenance-first pipeline make claim analysis more auditable than a workflow that accepts model classifications and generated quotations without checking them against the retrieved page?

The comparison isolates exact quote validation, source dependency clusters, and a reproducible manifest containing input, configuration, page versions, graph, and execution report. Claim Trail does not calculate the probability that a claim is true. Its output is an evidence state under the retrieved and validated evidence.

## 2. System

The pipeline normalizes a public English or Russian claim and decomposes compound wording into up to four atomic candidates. The user selects one candidate; the original input and every candidate remain in the audit record. Tavily provides candidate public URLs. Pages are fetched under a public-source safety policy and converted to readable text. Groq returns a structured relation, explanation, article summary, and candidate quotation. A relation is admitted to the graph only when the quotation occurs exactly in the saved readable text.

Each page receives a SHA-256 content hash. A page version records the canonical URL, capture time, text length, previous version ID, and whether the page is initial, unchanged, or changed. Sources are grouped by canonical URL, identical hash, or high text similarity. Within each group, the preferred canonical member is a declared primary source when available; identical pages become duplicates and substantial overlaps become reprints. Independent-source counts operate on lineage clusters, not raw result counts.

## 3. Evaluation design

`fixture-benchmark-3.0.0` contains 15 offline cases covering support, refutation, mixed evidence, missing evidence, unavailable primary sources, duplicates, derived publications, and a three-case NIH ODS sports-supplement track. It includes 20 gold evidence-relation labels and 13 unique gold fragments. Three public cases represent true (Mariner 4), false (the Sun is a planet), and disputed (Pluto is the ninth planet) claims.

**Claim Trail** uses the same graph construction and exact-fragment gate as the application. **LLM-only-style** is a deterministic, version-controlled behavioral proxy. It assigns one relation from surface cues and returns the claim wording as if it were a quotation, omitting provenance validation. This demonstrates the failure mode reproducibly, but is not a benchmark of Groq, OpenAI, Anthropic, or another named model.

Relation classification and evidence extraction use micro-averaged set precision, recall, and F1. Extraction counts a true positive only when normalized predicted text exactly matches a gold fragment. Paraphrases are false positives because the evidence contract requires an auditable quotation.

Four deterministic variants also report citation correctness, evidence coverage, source independence, and counterevidence discovery: regular RAG-style output, the complete provenance graph, provenance without related-primary-source discovery, and provenance without deduplication. These are controlled fixture ablations, not live provider measurements.

## 4. Results

| Method | Task | Precision | Recall | F1 |
|---|---|---:|---:|---:|
| Claim Trail | Relation classification | 100.0% | 100.0% | 100.0% |
| LLM-only-style | Relation classification | 86.7% | 65.0% | 74.3% |
| Claim Trail | Exact evidence extraction | 100.0% | 100.0% | 100.0% |
| LLM-only-style | Exact evidence extraction | 8.3% | 7.7% | 8.0% |

Claim Trail produces 20 true-positive relation labels with no false positives or false negatives. The baseline produces 13 true positives, two false positives, and misses seven labels. For extraction, Claim Trail matches all 13 gold fragments. The baseline exactly matches one fragment, produces 11 unvalidated paraphrases, and misses 12 gold fragments.

The result supports a limited claim: on the stored contract cases, an exact-match gate prevents generated paraphrases from being represented as quotations, while a multi-relation graph preserves context that a one-label baseline drops.

## 5. Reproducibility

Run `bun run test:evaluation` and `bun run evaluate`. The `/evaluation` dashboard calls the same `evaluateBenchmark()` function. Each analysis exports product JSON, Markdown, W3C PROV-inspired JSON-LD, and a self-contained snapshot containing page text, hashes, versions, lineage, fragments, graph, and run report. The manifest records input/config hashes, provider identifiers, pipeline version, and source-version IDs; provider secrets are excluded.

Schema 3.0 stores a proof snapshot on every `SUPPORTS`, `REFUTES`, `QUOTES`, and `DERIVED_FROM` edge: exact text, source URL, attribution, publication and retrieval time, document offsets and line numbers, relation explanation, and temporal status. The PROV-O export emits `prov:Entity`, `prov:Activity`, and `prov:Agent`, plus `prov:wasDerivedFrom`, `prov:wasQuotedFrom`, `prov:hadPrimarySource`, and attribution relations.

## 6. Negative results

The executable report publishes unavailable links, ambiguous claims, missing primary sources, persisted Groq/Tavily failures, paywalls that were not bypassed, missing attribution-error coverage, and cases where the graph exposes an evidence gap but cannot resolve it. `not_run` and `not_observed` remain distinct from success. The five-case AVeriTeC sprint remains `not-run` until real provider executions are saved.

## 7. Threats to validity

The benchmark is small, authored with knowledge of the implementation, English-only, and built from stored excerpts. Therefore 100% Claim Trail performance is a contract score, not evidence of generalization. The baseline is deterministic and deliberately simple; it captures an unvalidated workflow but not the full capability of a contemporary LLM. Source independence is heuristic when metadata and explicit citation links are missing. Text similarity can group boilerplate or miss translated and heavily edited reprints. A page hash detects text change but does not determine whether the change affects the claim.

Stronger future evaluation should use independently collected claims, blinded annotation by multiple reviewers, inter-annotator agreement, temporal recrawls, and live named-model baselines with fixed prompts and archived outputs.

## 8. Conclusion

Claim Trail’s main contribution is not another truth score. It is an inspectable record that separates summaries from evidence, quotations from generated wording, and independent sources from repeated publication. The contract benchmark shows these constraints are executable and measurable; the next step is testing them under independent annotation and open-web variation.
