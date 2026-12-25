import type { Analysis } from "./types";
import { SCHEMA_VERSION } from "./types";

export function toExportJson(analysis: Analysis) {
  return {
    schema_version: SCHEMA_VERSION, generated_at: new Date().toISOString(), analysis: {
      id: analysis.id, mode: analysis.mode, created_at: analysis.createdAt, updated_at: analysis.updatedAt, pipeline_version: analysis.pipelineVersion,
    }, original_claim: analysis.originalInput, confirmed_claim: analysis.confirmedClaim, requested_source_url: analysis.requestedSourceUrl ?? null, evidence_status: analysis.evidenceSummary,
    nodes: analysis.nodes, edges: analysis.edges, sources: analysis.sources.map(({ readableText: _text, ...source }) => source), fragments: analysis.fragments,
    atomic_claims: analysis.atomicClaims ?? [], source_versions: analysis.sourceVersions ?? [], source_lineage: analysis.sourceLineage ?? [],
    claim_event_at: analysis.claimEventAt ?? null, source_independence_findings: analysis.independenceFindings ?? [],
    run_report: analysis.runReport, reproducibility: analysis.reproducibility,
    corrections: analysis.edges.filter((edge) => edge.originalRelationType), warnings: analysis.warnings,
  };
}

export function toReproducibleSnapshot(analysis: Analysis) {
  return {
    schema_version: SCHEMA_VERSION,
    snapshot: analysis.reproducibility,
    claim: { original: analysis.originalInput, confirmed: analysis.confirmedClaim, requested_source_url: analysis.requestedSourceUrl ?? null, atomic_claims: analysis.atomicClaims ?? [] },
    sources: analysis.sources.map(({ readableText, ...source }) => ({ ...source, snapshot_text: readableText ?? null })),
    source_versions: analysis.sourceVersions ?? [],
    source_lineage: analysis.sourceLineage ?? [],
    claim_event_at: analysis.claimEventAt ?? null,
    source_independence_findings: analysis.independenceFindings ?? [],
    fragments: analysis.fragments,
    graph: { nodes: analysis.nodes, edges: analysis.edges },
    run_report: analysis.runReport,
  };
}

export function toProvJsonLd(analysis: Analysis) {
  const context = { prov: "http://www.w3.org/ns/prov#", claim: "https://claimtrail.dev/ns#", schema: "https://schema.org/" };
  const entityId = (value: string) => `urn:claim-trail:entity:${encodeURIComponent(value)}`;
  const activityId = `urn:claim-trail:activity:${encodeURIComponent(analysis.id)}`;
  const agentId = (source: Analysis["sources"][number]) => `urn:claim-trail:agent:${encodeURIComponent((source.organization ?? source.author ?? source.domain).toLocaleLowerCase())}`;
  const agents = [...new Map(analysis.sources.map((source) => [agentId(source), { "@id": agentId(source), "@type": source.organization ? ["prov:Agent", "prov:Organization"] : source.author ? ["prov:Agent", "prov:Person"] : ["prov:Agent", "prov:Organization"], "schema:name": source.organization ?? source.author ?? source.domain }])).values()];
  const primaryBySource = new Map((analysis.sourceLineage ?? []).filter((entry) => entry.canonicalSourceId !== entry.sourceId).map((entry) => [entry.sourceId, entry.canonicalSourceId]));
  const sources = analysis.sources.map((source) => ({
    "@id": entityId(source.id), "@type": source.sourceKind === "primary" ? ["prov:Entity", "prov:PrimarySource"] : "prov:Entity",
    "schema:url": { "@id": source.canonicalUrl }, "schema:datePublished": source.publishedAt, "prov:generatedAtTime": source.retrievedAt,
    "prov:wasAttributedTo": { "@id": agentId(source) }, "prov:hadPrimarySource": primaryBySource.has(source.id) ? { "@id": entityId(primaryBySource.get(source.id)!) } : undefined,
    "claim:contentHash": source.contentHash,
  }));
  const fragments = analysis.fragments.map((fragment) => ({ "@id": entityId(fragment.id), "@type": ["prov:Entity", "claim:EvidenceFragment"], "prov:value": fragment.exactText, "prov:wasQuotedFrom": { "@id": entityId(fragment.sourceId) }, "claim:position": fragment.position ?? null }));
  const relations = analysis.edges.map((edge) => {
    const standardRelation = edge.relationType === "DERIVED_FROM" ? { "prov:wasDerivedFrom": { "@id": entityId(edge.toNodeId) } } : edge.relationType === "QUOTES" ? { "prov:wasQuotedFrom": { "@id": entityId(edge.toNodeId) } } : {};
    return { "@id": entityId(edge.id), "@type": ["prov:EntityInfluence", "claim:EvidenceRelation"], "prov:influencer": { "@id": entityId(edge.fromNodeId) }, "prov:entity": { "@id": entityId(edge.toNodeId) }, ...standardRelation, "claim:relationType": edge.relationType, "claim:validationState": edge.validationState, "claim:proof": edge.proof ?? null };
  });
  const graph = [
    { "@id": entityId(`claim:${analysis.id}`), "@type": ["prov:Entity", "claim:Claim"], "schema:text": analysis.confirmedClaim, "prov:wasGeneratedBy": { "@id": activityId } },
    ...sources, ...agents, ...fragments, ...relations,
    { "@id": activityId, "@type": "prov:Activity", "prov:startedAtTime": analysis.runReport?.startedAt ?? analysis.createdAt, "prov:endedAtTime": analysis.runReport?.completedAt ?? analysis.updatedAt, "claim:pipelineVersion": analysis.pipelineVersion },
  ];
  return { "@context": context, "@graph": graph };
}

const escapeMarkdownCell = (value: string) => value.replace(/\r?\n+/g, " ").replaceAll("|", "\\|").trim();

export function toMarkdownReport(analysis: Analysis) {
  const summary = analysis.evidenceSummary;
  const rows = analysis.sources.map((source) => `| ${escapeMarkdownCell(source.title ?? "Unknown")} | ${source.sourceKind} | ${source.availabilityState} | ${escapeMarkdownCell(source.summary ?? "Not available")} | ${escapeMarkdownCell(source.canonicalUrl)} |`).join("\n");
  const evidence = analysis.edges.filter((edge) => edge.evidenceFragmentId).map((edge) => {
    const fragment = analysis.fragments.find((item) => item.id === edge.evidenceFragmentId);
    const proof = edge.proof;
    const exactText = (fragment?.exactText ?? "Unavailable fragment").replace(/\r?\n+/g, " ");
    const explanation = edge.explanation.replace(/\r?\n+/g, " ");
    return `- **${edge.relationType}** (${edge.createdBy}${edge.originalRelationType ? `; changed from ${edge.originalRelationType}` : ""}${edge.validationState === "invalid" ? "; invalid" : ""}): “${exactText}” — ${explanation}${proof ? ` [${proof.sourceUrl}] position ${proof.position.start}-${proof.position.end}; published ${proof.publishedAt ?? "unknown"}; retrieved ${proof.retrievedAt}; temporal ${proof.temporalStatus}` : ""}`;
  }).join("\n") || "- No valid evidence fragments were found.";
  return `# Claim provenance report\n\n## Claim\n\n${analysis.confirmedClaim}\n\nOriginal input: ${analysis.originalInput}\n\n## Evidence status\n\n**${summary?.status ?? "INSUFFICIENT"}** — ${summary?.explanation ?? "Not calculated."}\n\n- Supporting fragments: ${summary?.supportingCount ?? 0}\n- Refuting fragments: ${summary?.refutingCount ?? 0}\n- Independent sources: ${summary?.independentSourceCount ?? 0}\n- Primary source: ${summary?.primarySourceState ?? "unknown"}\n- Unresolved conflicts: ${summary?.unresolvedConflicts ?? 0}\n\n## Provenance and evidence\n\n${evidence}\n\n## Sources\n\nArticle summaries are AI-generated orientation only; exact saved fragments above are the evidence.\n\n| Source | Role | Availability | Summary | URL |\n|---|---|---|---|---|\n${rows}\n\n## Uncertainty\n\n${analysis.warnings.length ? analysis.warnings.map((warning) => `- ${warning}`).join("\n") : "- This report maps available evidence; it does not establish absolute truth."}\n\nSchema version: ${SCHEMA_VERSION}. Generated ${new Date().toISOString()}.`;
}
