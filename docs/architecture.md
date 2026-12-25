# Architecture

```mermaid
flowchart LR
  UI["Next.js 16 UI + i18n"] --> Routes["/ and /analyses/:id"]
  Routes --> API["Route handlers"]
  API --> Core["Core pipeline"]
  Core --> Store["PostgreSQL repository"]
  Core --> Providers["Search / model adapters"]
  Core --> Fixtures["Versioned fixtures"]
  UI -->|"poll"| API
```

The web application owns the user interaction, durable analysis routes, export routes, and a small presentation-only English/Russian language layer. The claim and provider boundary remains English: switching the interface language does not translate, mutate, or reinterpret a stored claim.

`packages/core` owns claim validation, URL policy, exact-fragment validation, graph invariants, aggregate evidence status, fixture loading and provider contracts. `packages/fixtures` contains version-controlled offline artifacts. Runtime persistence uses PostgreSQL; tests use the in-memory implementation behind the same repository interface.

Live sources are accepted only through the safe fetcher. It rejects non-HTTP(S) URLs, localhost, private/reserved addresses and unsafe redirects. HTML becomes plain text during extraction; raw HTML is never inserted into the browser. For a recognized PMC article whose public HTML is an access placeholder, the fetcher can fall back to NCBI's official BioC full-text endpoint for the same PMCID under the same timeout and response-size limits. Sources with too little readable text are skipped, and a model classification only becomes a graph relation after its exact quote validates against that saved text. This keeps an ungrounded model response visible as a limitation instead of allowing it to influence the evidence status.

The result is an evidence map, not a truth verdict. Confidence describes the relationship classification, not the probability that a claim is true.

## Research and provenance layer

`packages/evaluation` owns the executable 15-case contract benchmark, the bounded LLM-only-style baseline, the five-case AVeriTeC sprint manifest, and comparable-provider latency aggregation. The evaluation dashboard, tests, CLI output, and technical paper use the same metric function.

Analyses add backward-compatible records inside the existing JSONB payload:

- `atomicClaims` preserves decomposition while exactly one claim is selected for the provider run;
- `sourceVersions` records SHA-256, capture time, previous version, and change state;
- `sourceLineage` records primary, independent, reprint, and duplicate cluster membership;
- `independenceFindings` records copy/syndication clusters, shared primary sources, citation cycles, and indirect self-citation paths;
- `claimEventAt` and edge `proof.temporalStatus` make post-event evidence explicit rather than silently treating it as contemporaneous;
- every support, refute, quote, and derivation edge carries a proof snapshot with the exact fragment, URL, attribution, timestamps, locator, and explanation;
- `runReport` stores provider identifiers, counts, duration, and per-source outcomes;
- HTTP failures and recognizable access/anti-bot bodies are rejected before source creation, model classification, fragment validation, and lineage counting;
- model-authored summaries and explanations must match the persisted analysis locale, while exact source text is never translated;
- `reproducibility` stores non-secret input/config hashes and source-version IDs.

JSON-LD export maps sources/fragments/claims to `prov:Entity`, analysis execution to `prov:Activity`, responsibility to `prov:Agent`, and lineage to `prov:wasDerivedFrom`, `prov:wasQuotedFrom`, and `prov:hadPrimarySource` without claiming formal certification. Snapshot export is the self-contained replay artifact and intentionally includes saved readable source text; product JSON continues to omit that text.
