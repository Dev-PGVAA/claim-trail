# External review invitation draft

**Subject**<br>
`Claim Trail — request for a short review of evidence provenance`

Hello,

I'm building Claim Trail, an open-source prototype for tracing claims to exact quotations in saved web pages. It records source snapshots and UTF-16 quote ranges, groups copies and reprints, and shows how the evidence summary changes when a publication group is removed.

I'd appreciate a brief technical review from an information retrieval or knowledge graph perspective. In a blinded five-claim live sprint, the production fetcher retrieved no usable sources. A diagnostic repeat recovered one snapshot through Wikipedia's API. The indexed model abstained because its displayed passages stopped before the relevant section. The free-quote mode saw that section, and its quote matched the saved text exactly. All indexed analyses finished partial, and the AVeriTeC labels remain sealed.

- Project overview and the instructional source-removal demo. [Claim Trail](../README.md)
- Architecture, evaluation design and threats to validity. [Technical paper](technical-paper.md) and [four-page PDF](technical-paper.pdf)
- Blinded protocol, both live passes, and manual quote and relation judgments. [Feasibility sprint](feasibility-sprint.md)
- Run records with timings, raw model responses, and the matched range for the New Zealand Food Bill case. The border barriers case provides an example of a partial analysis with no accessible sources. [Sanitized results](../artifacts/feasibility-sprint/results.json)

1. Could a reviewer independently audit an evidence edge using the exact UTF-16 range, saved text, match method and PROV-LD?
2. Are canonical URLs, content hashes and the 0.72/0.90 Jaccard thresholds defensible for grouping sources? What would you change about the source-removal calculation?
3. Which retrieval, extraction or passage-selection failure would most affect usefulness in practice?
4. What's the smallest change you would make to the evaluation before moving to 40–50 independently annotated claims?

Even brief comments on one or two of these questions would help. I’ll record the feedback and the resulting decisions in the sprint notes.

Thank you,<br>
Artem Volkov
