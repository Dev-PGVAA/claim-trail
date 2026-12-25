# Negative results register

This register mirrors the categories emitted by `evaluateBenchmark()`. It distinguishes observed evidence, missing coverage, and work that has not been run.

| Category | Current status | Evidence boundary |
|---|---|---|
| Broken or unavailable links | observed | `unavailable-primary` preserves an unavailable source and creates no evidence edge. |
| Paywalls | not observed in fixtures | Claim Trail does not bypass paywalls, login, CAPTCHA, or access controls. |
| Ambiguous claims | observed | `amazon-length` and `supplement-citrulline` remain insufficient rather than receiving forced verdicts. |
| Incorrect attribution | not observed | A separately annotated attribution-error fixture is still required before claiming measured performance. |
| Missing primary source | observed | `unknown-radio` records the gap explicitly. |
| Groq errors | live records only | Counted only from persisted live analyses; fixtures do not simulate provider quality. |
| Tavily errors | live records only | Counted only from persisted live analyses; fixtures do not simulate provider quality. |
| Graph does not help | observed | With no usable evidence, the graph exposes the gap but cannot resolve the claim. |

The benchmark starts at 15 manually inspectable fixtures and targets 40-50 independently reviewed cases. AVeriTeC comparison remains `not-run`; no AVeriTeC score is claimed.
