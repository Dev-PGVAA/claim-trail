# Passage-only review pilot

The optional live check asks the same Groq model to assess only the claim and the canonical quote. It receives no original label, rationale, URL or surrounding article. A disagreement, timeout, malformed response or provider error withholds the relation as INSUFFICIENT. The second call cannot reverse a relation or promote an inconclusive finding. The original source and quote remain available. Look for `metadata.passageReview` on the evidence node. This is a consistency check with correlated errors. Agreement does not prove a claim.

## Frozen pilot

The [resumed benchmark](benchmark.md) yielded 20 validated quotations from 25 proposals. The two identical Article 1 claim–quote pairs count once here, leaving 19 pairs. The review used Groq openai/gpt-oss-20b. After HTTP 429 the run resumed with the first nine results preserved. The [pair-level log](../artifacts/passage-review.json) contains IDs and labels only. The original 60-case scores remain unchanged.

| Preliminary AI assessment of original relation | Retained | Withheld |
| --- | ---: | ---: |
| Justified | 6 | 1 |
| Needs context | 7 | 3 |
| Unjustified | 0 | 2 |

The preliminary AI assessor saw the original relation. These categories are diagnostic and have no independent human ground truth. The two unjustified examples compare total population to an urban subset and use a bare affirmative reply without the question. The check withheld both. It also withheld relevant atmospheric background and retained seven ambiguous links. In a separate New Zealand follow-up, the selected passage reported an allegation. The review returned INSUFFICIENT for the original REFUTES proposal. This extra probe is excluded from the table.

## Decision

Keep the feature off by default. Have bilingual reviewers assess the 19 unique pairs before showing them model outputs. Record disagreements, missing subjects, dates, source attribution and population scope separately. Evaluate the rule on new cases before changing the default.
