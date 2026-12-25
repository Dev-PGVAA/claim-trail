# Claim Trail feasibility sprint

## Research question

Can Tavily retrieval plus Groq structured classification produce a useful auditable evidence graph for five unseen AVeriTeC claims while keeping every evidence relation anchored to an exact saved quotation?

## Run protocol

1. Open `/evaluation` and use the five fixed AVeriTeC claims in order.
2. Submit each claim without the supplied evidence URL so the retrieval path remains blind to the gold source.
3. Record the saved analysis ID, provider identifiers, total duration, recovered source, exact-quote validity, predicted relation, and any 429, timeout, fetch, or extraction failure.
4. Compare against the manifest label only after the run is saved. Do not count an unavailable or partial result as correct.
5. Decide `go`, `narrow`, or `stop`. A `go` decision requires five inspectable runs, no fabricated evidence edge, and an explicit error taxonomy.

| Case | Analysis ID | Duration | Source recovered | Exact quote valid | Predicted relation | Gold label | Failure | Decision |
|---|---|---:|---|---|---|---|---|---|
| Sean Connery / Apple | — | — | — | — | — | Refuted | not run | — |
| Trump 2017 taxes | — | — | — | — | — | Supported | not run | — |
| Mail ballot counting | — | — | — | — | — | Refuted | not run | — |
| New Zealand Food Bill | — | — | — | — | — | Refuted | not run | — |
| Border barriers | — | — | — | — | — | Not Enough Evidence | not run | — |

## External IR / knowledge-graph review packet

Send a reviewer the public project page, this protocol, one successful graph, one partial/failed graph, and the technical paper. Ask for answers to four bounded questions:

1. Does each evidence edge have enough provenance to be audited independently?
2. Are duplicate, derived, and primary-source distinctions technically defensible?
3. Which retrieval or graph failure would most damage real-world usefulness?
4. What is the smallest evaluation change needed before presenting this as research evidence?

Log real feedback below. Preserve disagreement and record a concrete decision rather than rewriting the reviewer into an endorsement.

| Date | Reviewer role | Observation | Severity | Decision | Change / reason not changed |
|---|---|---|---|---|---|
| — | — | Awaiting external review | — | pending | — |

## Attribution and boundary

The sprint cases are selected from AVeriTeC by Schlichtkrull, Guo, and Vlachos (2023), licensed CC BY-NC 4.0. The sports-supplement demo cases use exact public statements from the U.S. National Institutes of Health Office of Dietary Supplements. Stored fixtures verify the Claim Trail contract; only recorded live runs can support claims about Tavily/Groq speed or open-web generalization.
