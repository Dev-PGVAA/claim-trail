# Feasibility evaluation

Run `bun run test:evaluation` and `bun run evaluate`. The 15 version-controlled fixtures cover supported, refuted, mixed, insufficient, derived/duplicate, unavailable-primary, and three NIH ODS sports-supplement scenarios. The executable benchmark calculates micro precision, recall, and F1 for evidence-relation classification and exact-fragment extraction. The dashboard at `/evaluation` calls the same function.

The included LLM-only-style method is a deterministic unvalidated behavioral proxy, not a live benchmark of a named model. Claim Trail's 100% result is a contract score on authored fixtures, not an open-web accuracy estimate. See `docs/technical-paper.md` for formulas, results, and threats to validity.

The dashboard includes the five-case AVeriTeC manifest, marks each primary run as partial, and links to the recorded outcomes. The gold comparison remains pending. The [blinded live feasibility sprint](feasibility-sprint.md) recorded five partial primary runs and a separate five-case diagnostic repeat. The decision was **narrow**, based on retrieval failures and one manually reviewed passage-coverage miss.

Latency comparison requires at least four saved live analyses with the same search/model pair and compares the median of the earlier and later halves. The sprint's failure-heavy timings are documented separately from that tracking measure.
