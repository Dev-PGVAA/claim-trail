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

## Context comparison

With both switches enabled, a successful passage check can trigger an additional request to the same model. Each request is independent of the other's output. The server verifies the quote's stored UTF-16 offsets against the snapshot, includes the rest of the containing sentence and up to one adjacent sentence on each side, then caps each extension at 320 UTF-16 units. A long neighboring sentence can therefore be truncated. There is no request for an invalid range, an unavailable initial review or a window containing only the quote and whitespace.

The snapshot reader shows the two assessments, highlights the original quote and displays the wider half-open range. The evidence node stores the additional range and assessment in `metadata.passageReview.context`. If this call fails, the context result is marked unavailable. An expanded excerpt cannot rescue, reverse or suppress a relation. The original quotation, graph and exact-match rules remain unchanged.

On the archived New Zealand example the isolated quote [1904, 2189) received INSUFFICIENT. The expanded excerpt [1670, 2402) received REFUTES. The rebuttal was outside the highlighted passage. This case illustrates why a reviewer must inspect the words that carry the relation. It is separate from the 19-pair pilot.

For the [19-pair comparison](../artifacts/context-review.json), we used the first stored source for each unique pair, the earlier quote-only labels, and one fresh Groq request per expanded excerpt with openai/gpt-oss-20b. All 19 expanded labels matched the earlier labels. This measures consistency across the two input formats. Without independent expert decisions it gives no estimate of semantic accuracy. Keep this mode optional because it increases request cost and latency without a measured accuracy benefit.
