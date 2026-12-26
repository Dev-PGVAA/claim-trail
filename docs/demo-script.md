# Recorded two-minute tour

[Watch the tour](../assets/claim-trail-demo.mp4). The read-only recording follows a fictional bridge opening through conflicting sources, a graph, source removal, an Everest quotation, export choices and the evaluation boundary. The shorter interactive script below requires a writable local session.

# 90-second demo script

**0–10 s — Purpose.** “Claim Provenance Explorer maps a public claim to the evidence trail behind it. It does not claim to prove truth.”

**10–25 s — Confirmation boundary.** Enter `Voyager 1 entered interstellar space in 2012`, choose **Analyze claim**, and point out that the normalized wording must be confirmed before analysis starts. Cancel to show that no job has started.

**25–40 s — Reproducible demo.** Load **Voyager 1 status**. “This fixture uses no network, API key, or language model. The graph is repeatable.” Point at the supported badge and the source-to-fragment-to-claim trail.

**40–55 s — Inspectability.** Select the `SUPPORTS` edge. Read its explanation, exact fragment, validation state, source URL, and the note that confidence describes classification rather than truth probability.

**55–67 s — Accessible alternative.** Switch to **Table view**. “The same source, fragment, relation, confidence, and validation state are available without interpreting the graph.”

**67–78 s — Human correction.** Change the relation to `REFUTES`; show the automatic value is retained and the evidence status recalculates. Revert it.

**78–90 s — Reproducibility and limits.** Export JSON or Markdown. “Exports preserve schema version and manual corrections. The prototype shows evidence gaps as `INSUFFICIENT`, does not bypass access controls, and needs manual evaluation before any external claim about feasibility.”
