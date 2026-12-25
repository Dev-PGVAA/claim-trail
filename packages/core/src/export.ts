import type { Analysis, GraphNode } from "./types";
import { SCHEMA_VERSION } from "./types";

export function toExportJson(analysis: Analysis) {
  return {
    schema_version: SCHEMA_VERSION, generated_at: new Date().toISOString(), analysis: {
      id: analysis.id, mode: analysis.mode, created_at: analysis.createdAt, updated_at: analysis.updatedAt, pipeline_version: analysis.pipelineVersion,
    }, original_claim: analysis.originalInput, confirmed_claim: analysis.confirmedClaim, requested_source_url: analysis.requestedSourceUrl ?? null, search_query: analysis.searchQuery ?? null, evidence_status: analysis.evidenceSummary,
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
    claim: { original: analysis.originalInput, confirmed: analysis.confirmedClaim, requested_source_url: analysis.requestedSourceUrl ?? null, search_query: analysis.searchQuery ?? null, atomic_claims: analysis.atomicClaims ?? [] },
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

type ProvNodeRecord = Record<string, unknown> & { "@id": string };

function nodeProvType(node: GraphNode): string[] {
  switch (node.type) {
    case "CLAIM": return ["prov:Entity", "claim:Claim"];
    case "COUNTERCLAIM": return ["prov:Entity", "claim:Counterclaim"];
    case "MISSING_EVIDENCE": return ["prov:Entity", "claim:MissingEvidence"];
    case "EVIDENCE_FRAGMENT": return ["prov:Entity", "claim:EvidenceFragment"];
    case "PRIMARY_SOURCE": return ["prov:Entity", "prov:PrimarySource"];
    case "PUBLICATION": return node.metadata?.derived === true ? ["prov:Entity", "claim:DerivedPublication"] : ["prov:Entity", "claim:Publication"];
    case "PERSON": return ["prov:Agent", "prov:Person"];
    case "ORGANIZATION": return ["prov:Agent", "prov:Organization"];
  }
}

export function toProvJsonLd(analysis: Analysis) {
  const context = { prov: "http://www.w3.org/ns/prov#", claim: "https://claimtrail.dev/ns#", schema: "https://schema.org/" };
  const entityId = (value: string) => `urn:claim-trail:entity:${encodeURIComponent(value)}`;
  const activityId = `urn:claim-trail:activity:${encodeURIComponent(analysis.id)}`;
  const agentId = (source: Analysis["sources"][number]) => `urn:claim-trail:agent:${encodeURIComponent((source.organization ?? source.author ?? source.domain).toLocaleLowerCase())}`;

  const graphById = new Map<string, ProvNodeRecord>();
  const addRecord = (record: ProvNodeRecord) => {
    if (!graphById.has(record["@id"])) graphById.set(record["@id"], record);
  };

  // Activity record
  addRecord({
    "@id": activityId,
    "@type": "prov:Activity",
    "prov:startedAtTime": analysis.runReport?.startedAt ?? analysis.createdAt,
    "prov:endedAtTime": analysis.runReport?.completedAt ?? analysis.updatedAt,
    "claim:pipelineVersion": analysis.pipelineVersion,
  });

  // Agents derived from sources
  for (const source of analysis.sources) {
    addRecord({
      "@id": agentId(source),
      "@type": source.organization ? ["prov:Agent", "prov:Organization"] : source.author ? ["prov:Agent", "prov:Person"] : ["prov:Agent", "prov:Organization"],
      "schema:name": source.organization ?? source.author ?? source.domain,
    });
  }

  const sourcesById = new Map(analysis.sources.map((source) => [source.id, source]));
  const fragmentsById = new Map(analysis.fragments.map((fragment) => [fragment.id, fragment]));
  const primaryBySource = new Map(
    (analysis.sourceLineage ?? [])
      .filter((entry) => entry.canonicalSourceId !== entry.sourceId && sourcesById.has(entry.canonicalSourceId))
      .map((entry) => [entry.sourceId, entry.canonicalSourceId]),
  );

  // Source entities
  for (const source of analysis.sources) {
    addRecord({
      "@id": entityId(source.id),
      "@type": source.sourceKind === "primary" ? ["prov:Entity", "prov:PrimarySource"] : ["prov:Entity", "claim:Publication"],
      "schema:name": source.title ?? source.domain,
      "schema:url": { "@id": source.canonicalUrl },
      "schema:datePublished": source.publishedAt,
      "prov:generatedAtTime": source.retrievedAt,
      "prov:wasAttributedTo": { "@id": agentId(source) },
      ...(primaryBySource.has(source.id) ? { "prov:hadPrimarySource": { "@id": entityId(primaryBySource.get(source.id)!) } } : {}),
      "claim:contentHash": source.contentHash,
      "claim:availabilityState": source.availabilityState,
    });
  }

  // Fragment entities
  for (const fragment of analysis.fragments) {
    addRecord({
      "@id": entityId(fragment.id),
      "@type": ["prov:Entity", "claim:EvidenceFragment"],
      "prov:value": fragment.exactText,
      ...(sourcesById.has(fragment.sourceId) ? { "prov:wasQuotedFrom": { "@id": entityId(fragment.sourceId) } } : {}),
      "claim:position": fragment.position ?? null,
      ...(fragment.matchMethod ? { "claim:matchMethod": fragment.matchMethod } : {}),
      "claim:validationState": fragment.validationState,
    });
  }

  // Every graph node (CLAIM, COUNTERCLAIM, MISSING_EVIDENCE, derived PUBLICATION, etc.) using actual node IDs
  const hasClaimNode = analysis.nodes.some((node) => node.type === "CLAIM");
  for (const node of analysis.nodes) {
    const id = entityId(node.id);
    if (graphById.has(id)) continue;
    addRecord({
      "@id": id,
      "@type": nodeProvType(node),
      ...(node.type === "CLAIM" || node.type === "COUNTERCLAIM" ? { "schema:text": node.label } : { "schema:name": node.label }),
      "prov:wasGeneratedBy": { "@id": activityId },
      "claim:nodeType": node.type,
    });
  }
  if (!hasClaimNode) {
    addRecord({
      "@id": entityId(`claim:${analysis.id}`),
      "@type": ["prov:Entity", "claim:Claim"],
      "schema:text": analysis.confirmedClaim,
      "prov:wasGeneratedBy": { "@id": activityId },
    });
  }

  // Relation records referencing actual declared node IDs
  for (const edge of analysis.edges) {
    // Ensure edge endpoints exist even for legacy malformed graphs
    if (!graphById.has(entityId(edge.fromNodeId))) {
      addRecord({ "@id": entityId(edge.fromNodeId), "@type": "prov:Entity", "prov:wasGeneratedBy": { "@id": activityId } });
    }
    if (!graphById.has(entityId(edge.toNodeId))) {
      addRecord({ "@id": entityId(edge.toNodeId), "@type": "prov:Entity", "prov:wasGeneratedBy": { "@id": activityId } });
    }
    const standardRelation = edge.relationType === "DERIVED_FROM"
      ? { "prov:wasDerivedFrom": { "@id": entityId(edge.toNodeId) } }
      : edge.relationType === "QUOTES"
        ? { "prov:wasQuotedFrom": { "@id": entityId(edge.toNodeId) } }
        : {};
    addRecord({
      "@id": entityId(edge.id),
      "@type": ["prov:EntityInfluence", "claim:EvidenceRelation"],
      "prov:influencer": { "@id": entityId(edge.fromNodeId) },
      "prov:entity": { "@id": entityId(edge.toNodeId) },
      ...standardRelation,
      "claim:relationType": edge.relationType,
      "claim:validationState": edge.validationState,
      "claim:createdBy": edge.createdBy,
      ...(edge.originalRelationType ? { "claim:originalRelationType": edge.originalRelationType } : {}),
      ...(edge.note ? { "claim:auditNote": edge.note } : {}),
      "claim:proof": edge.proof ?? null,
    });
  }

  return { "@context": context, "@graph": [...graphById.values()] };
}

export function validateProvJsonLd(doc: ReturnType<typeof toProvJsonLd>): { ok: boolean; unresolvedIds: string[] } {
  const declaredIds = new Set<string>();
  for (const item of doc["@graph"]) {
    if (typeof item["@id"] === "string") declaredIds.add(item["@id"]);
  }
  const unresolvedIds = new Set<string>();
  const inspect = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const entry of value) inspect(entry);
      return;
    }
    const obj = value as Record<string, unknown>;
    for (const [key, nested] of Object.entries(obj)) {
      if (key === "@id") continue;
      if (nested && typeof nested === "object" && !Array.isArray(nested) && typeof (nested as Record<string, unknown>)["@id"] === "string") {
        const refId = (nested as Record<string, unknown>)["@id"] as string;
        if (refId.startsWith("urn:claim-trail:") && !declaredIds.has(refId)) {
          unresolvedIds.add(refId);
        }
      } else {
        inspect(nested);
      }
    }
  };
  for (const item of doc["@graph"]) inspect(item);
  return { ok: unresolvedIds.size === 0, unresolvedIds: [...unresolvedIds] };
}

const escapeMarkdownCell = (value: string) => value.replace(/\r?\n+/g, " ").replaceAll("|", "\\|").trim();
const claimEvidenceRelationSet = new Set(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"]);

export function toMarkdownReport(analysis: Analysis) {
  const summary = analysis.evidenceSummary;
  const rows = analysis.sources.map((source) => `| ${escapeMarkdownCell(source.title ?? "Unknown")} | ${source.sourceKind} | ${source.availabilityState} | ${escapeMarkdownCell(source.summary ?? "Not available")} | ${escapeMarkdownCell(source.canonicalUrl)} |`).join("\n");
  const fragmentsById = new Map(analysis.fragments.map((item) => [item.id, item]));
  const nodesById = new Map(analysis.nodes.map((item) => [item.id, item]));

  const claimEdges = analysis.edges.filter((edge) => claimEvidenceRelationSet.has(edge.relationType));
  const structuralEdges = analysis.edges.filter((edge) => !claimEvidenceRelationSet.has(edge.relationType));

  const formatClaimEdge = (edge: Analysis["edges"][number]) => {
    const fragment = edge.evidenceFragmentId ? fragmentsById.get(edge.evidenceFragmentId) : undefined;
    const proof = edge.proof;
    const exactText = fragment ? `“${fragment.exactText.replace(/\r?\n+/g, " ")}”` : "(no validated quotation)";
    const explanation = edge.explanation.replace(/\r?\n+/g, " ");
    const manualMeta = edge.originalRelationType
      ? `; changed from ${edge.originalRelationType}${edge.originalExplanation ? `; original explanation: ${edge.originalExplanation.replace(/\r?\n+/g, " ")}` : ""}`
      : "";
    const notePart = edge.note ? ` | Manual note: ${edge.note.replace(/\r?\n+/g, " ")}` : "";
    const proofPart = proof
      ? ` [${proof.sourceUrl}] position ${proof.position.start}-${proof.position.end}; published ${proof.publishedAt ?? "unknown"}; retrieved ${proof.retrievedAt}; temporal ${proof.temporalStatus}`
      : "";
    return `- **${edge.relationType}** (${edge.createdBy}${manualMeta}${edge.validationState === "invalid" ? "; invalid" : ""}): ${exactText} — ${explanation}${notePart}${proofPart}`;
  };

  const formatStructuralEdge = (edge: Analysis["edges"][number]) => {
    const fromLabel = nodesById.get(edge.fromNodeId)?.label ?? edge.fromNodeId;
    const toLabel = nodesById.get(edge.toNodeId)?.label ?? edge.toNodeId;
    return `- **${edge.relationType}**: ${fromLabel.replace(/\r?\n+/g, " ").slice(0, 120)} → ${toLabel.replace(/\r?\n+/g, " ").slice(0, 120)} — ${edge.explanation.replace(/\r?\n+/g, " ")}`;
  };

  const evidenceBlock = claimEdges.map(formatClaimEdge).join("\n") || "- No valid evidence arguments were found.";
  const structuralBlock = structuralEdges.map(formatStructuralEdge).join("\n") || "- No structural provenance links recorded.";

  return `# Claim provenance report\n\n## Claim\n\n${analysis.confirmedClaim}\n\nOriginal input: ${analysis.originalInput}\n\n## Evidence status\n\n**${summary?.status ?? "INSUFFICIENT"}** — ${summary?.explanation ?? "Not calculated."}\n\n- Supporting fragments: ${summary?.supportingCount ?? 0}\n- Refuting fragments: ${summary?.refutingCount ?? 0}\n- Publication groups with arguments: ${summary?.independentSourceCount ?? 0}\n- Loaded sources: ${summary?.fetchedSourceCount ?? analysis.sources.filter((s) => s.availabilityState === "available").length}\n- Primary source: ${summary?.primarySourceState ?? "unknown"}\n- Unresolved conflicts: ${summary?.unresolvedConflicts ?? 0}\n\n## Evidence arguments\n\n${evidenceBlock}\n\n## Structural provenance links\n\n${structuralBlock}\n\n## Sources\n\nArticle summaries are AI-generated orientation only; exact saved fragments above are the evidence.\n\n| Source | Role | Availability | Summary | URL |\n|---|---|---|---|---|\n${rows}\n\n## Uncertainty\n\n${analysis.warnings.length ? analysis.warnings.map((warning) => `- ${warning}`).join("\n") : "- This report maps available evidence; it does not establish absolute truth."}\n\nSchema version: ${SCHEMA_VERSION}. Generated ${new Date().toISOString()}.`;
}
