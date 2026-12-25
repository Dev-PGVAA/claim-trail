# Methodology and limitations

Claim Provenance Explorer creates a human-verifiable map of available evidence. It does not establish absolute truth, assess author intent, assign universal trust scores, or replace professional fact-checking.

An evidence edge is only eligible for `SUPPORTS` or `REFUTES` when its exact saved fragment validates against the extracted source text. Unknown metadata stays unknown. Derived and duplicate publications do not increase independent-source count. If a primary source is absent or unavailable, the graph shows that gap explicitly.

## Source roles and independence

- **Primary source:** the original record, dataset, report, or direct statement made by the person or organization responsible for the relevant fact. A government or university domain alone is not sufficient.
- **Duplicate:** the same canonical URL, the same SHA-256 readable-text hash, or a near-identical text match (Jaccard similarity at least 0.90) within the analysis.
- **Reprint / derived publication:** substantial text overlap (0.72–0.90) with a canonical member, indicating dependency without exact identity.
- **Independent source:** an available canonical member that is neither a duplicate nor a reprint of another cluster. Independence is counted by lineage cluster, not by URL count.

The model proposes a source role from the document content and explains it. The role remains a classification with visible confidence, not a universal trust score. URL, hash, and text-overlap rules are deterministic; they can still miss translations or heavily edited reprints.

Every captured readable page receives SHA-256. A new capture with the same canonical URL links to the most recent saved version and is marked `unchanged` or `changed`. The change flag does not claim that the edit affects the analyzed statement.

Live analysis only visits public HTTP(S) pages returned by the configured search provider or the single article URL explicitly supplied by the user. A supplied URL skips search but still passes through the same DNS, redirect, content-type, size, model-output, and exact-quotation checks. The app does not log in, solve CAPTCHAs, bypass paywalls, or retain full third-party articles by default. The reproducible demo mode never calls the network or an AI provider.
