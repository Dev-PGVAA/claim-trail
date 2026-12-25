import type { Analysis, EvidenceSummary, GraphEdge, GraphNode, RelationType, Source } from "./types";
import { attachEdgeProofs, validateEvidenceEdges, validateFragment } from "./evidence";
import { analyzeSourceIndependence } from "./provenance";

export function validateGraph(analysis: Analysis): Analysis {
  const sources = new Map(analysis.sources.map((source) => [source.id, source]));
  const fragments = analysis.fragments.map((fragment) => {
    const source = sources.get(fragment.sourceId);
    return source ? validateFragment(fragment, source) : { ...fragment, validationState: "invalid" as const, position: null };
  });
  const prepared = attachEdgeProofs({ ...analysis, fragments });
  const nodeIds = new Set(analysis.nodes.map((node) => node.id));
  const edgeIds = new Set<string>();
  const edges = validateEvidenceEdges(prepared.edges, fragments).map((edge) => {
    if (edgeIds.has(edge.id) || !nodeIds.has(edge.fromNodeId) || !nodeIds.has(edge.toNodeId)) return { ...edge, validationState: "invalid" as const };
    edgeIds.add(edge.id);
    return edge;
  });
  const validated = { ...prepared, fragments, edges };
  return { ...validated, independenceFindings: analyzeSourceIndependence(validated), evidenceSummary: calculateEvidenceSummary(validated) };
}

export function calculateEvidenceSummary(analysis: Pick<Analysis, "edges" | "sources" | "nodes" | "fragments"> & Partial<Pick<Analysis, "sourceLineage">>): EvidenceSummary {
  const evidence = analysis.edges.filter((edge) => edge.validationState === "valid");
  const supporting = evidence.filter((edge) => edge.relationType === "SUPPORTS");
  const refuting = evidence.filter((edge) => edge.relationType === "REFUTES");
  const fragments = new Map(analysis.fragments.map((fragment) => [fragment.id, fragment]));
  const availableSourceIds = new Set(analysis.sources.filter((source) => source.availabilityState === "available").map((source) => source.id));
  const citedSourceIds = new Set(evidence.flatMap((edge) => edge.evidenceFragmentId ? [fragments.get(edge.evidenceFragmentId)?.sourceId].filter((id): id is string => Boolean(id && availableSourceIds.has(id))) : []));
  const derivedPublications = new Set(analysis.edges.filter((edge) => edge.relationType === "DERIVED_FROM" || edge.relationType === "DUPLICATES").map((edge) => edge.fromNodeId));
  const allLineage = (analysis.sourceLineage ?? []).filter((entry) => availableSourceIds.has(entry.sourceId));
  const citedClusterIds = new Set(allLineage.filter((entry) => citedSourceIds.size === 0 || citedSourceIds.has(entry.sourceId)).map((entry) => entry.clusterId));
  const independentSourceCount = citedClusterIds.size
    ? new Set(allLineage.filter((entry) => citedClusterIds.has(entry.clusterId) && (entry.relation === "PRIMARY" || entry.relation === "INDEPENDENT")).map((entry) => entry.clusterId)).size
    : analysis.sources.filter((source) => source.availabilityState === "available" && !derivedPublications.has(source.id) && (citedSourceIds.size === 0 || citedSourceIds.has(source.id))).length;
  const primary = analysis.sources.find((source) => source.sourceKind === "primary");
  const primarySourceState = primary ? (primary.availabilityState === "available" ? "found" : "unavailable") : analysis.nodes?.some((node) => node.type === "MISSING_EVIDENCE") ? "not_found" : "unknown";
  const status = supporting.length && refuting.length ? "MIXED" : supporting.length ? "SUPPORTED" : refuting.length ? "REFUTED" : "INSUFFICIENT";
  const conflicts = evidence.filter((edge) => edge.relationType === "CONTRADICTS").length + (supporting.length && refuting.length ? 1 : 0);
  return {
    status, supportingCount: supporting.length, refutingCount: refuting.length, independentSourceCount, primarySourceState,
    unresolvedConflicts: conflicts,
    explanation: status === "MIXED" ? "Valid supporting and refuting fragments are both present; inspect the source context." : status === "SUPPORTED" ? "Valid supporting fragments are present. This is an evidence status, not a truth verdict." : status === "REFUTED" ? "Valid refuting fragments are present. This is an evidence status, not a truth verdict." : "No valid support or refute fragments were found. This does not mean the claim is false.",
  };
}

export const evidenceRelations: RelationType[] = ["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"];

export function applyCorrection(analysis: Analysis, edgeId: string, relationType: RelationType, note?: string): Analysis {
  if (!evidenceRelations.includes(relationType)) throw new Error("That relation cannot be used as a manual evidence correction.");
  const target = analysis.edges.find((edge) => edge.id === edgeId);
  if (!target) throw new Error("Edge not found.");
  const currentOrOriginal = target.originalRelationType ?? target.relationType;
  if (!evidenceRelations.includes(currentOrOriginal)) throw new Error("Only claim-evidence relations can be manually corrected.");
  const edges = analysis.edges.map((edge) => edge.id === edgeId ? {
    ...edge, originalRelationType: edge.originalRelationType ?? edge.relationType, relationType, note: note || null, createdBy: "manual" as const,
  } : edge);
  return validateGraph({ ...analysis, edges });
}

export function revertCorrection(analysis: Analysis, edgeId: string): Analysis {
  const edges = analysis.edges.map((edge) => edge.id === edgeId && edge.originalRelationType ? {
    ...edge, relationType: edge.originalRelationType, originalRelationType: null, note: null, createdBy: "automatic" as const,
  } : edge);
  return validateGraph({ ...analysis, edges });
}
