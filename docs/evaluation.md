# Feasibility evaluation

Run `bun run test:evaluation` and `bun run evaluate`. The 15 version-controlled fixtures cover supported, refuted, mixed, insufficient, derived/duplicate, unavailable-primary, and three NIH ODS sports-supplement scenarios. The executable benchmark calculates micro precision, recall, and F1 for evidence-relation classification and exact-fragment extraction. The dashboard at `/evaluation` calls the same function.

The included LLM-only-style method is a deterministic unvalidated behavioral proxy, not a live benchmark of a named model. Claim Trail's 100% result is a contract score on authored fixtures, not an open-web accuracy estimate. See `docs/technical-paper.md` for formulas, results, and threats to validity.

The same dashboard exposes a five-case AVeriTeC sprint manifest. Its status remains `not-run` until each provider run is manually inspected and logged. Latency comparison requires at least four saved live analyses with the same search/model pair and compares the median of the earlier and later halves; it never substitutes fixture timings for provider performance.

Before claiming the feasibility gate externally, inspect the five public-source claims and record citation validity, graph coverage, source failures, processing time, and a go/narrow/stop decision using `docs/feasibility-sprint.md`. The repository intentionally does not claim that this human validation or external review has already occurred.
