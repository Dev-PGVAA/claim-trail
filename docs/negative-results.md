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

## Blinded live sprint

| Failure | Observation | Consequence |
|---|---|---|
| Search availability | Local SearXNG refused the connection. Tavily returned HTTP 403 on both attempts for each primary run and HTTP 200 on each diagnostic repeat. | The primary pass used the stock Wikipedia/Europe PMC search fallback. Conditions differed on the repeat. |
| Article availability | All 39 primary fetches failed. The diagnostic pass loaded one of 40 candidates using the fixed Wikipedia API fallback. | All ten indexed analyses were partial. No primary-source snapshot was verified. |
| Indexed passage coverage | The one saved page contained useful evidence beyond the 40 displayed passages. The paired verbatim run retained and quoted it. | Indexed mode correctly abstained on its displayed input and missed useful evidence at the snapshot level. |
| Fabrication filtering | There was one proposed free quotation, which matched literally. | The run provides no observed rejections and too little paired coverage for a rate estimate. |

The [sprint decision](feasibility-sprint.md) is **narrow**. The AVeriTeC gold comparison is pending and the labels remain sealed.
