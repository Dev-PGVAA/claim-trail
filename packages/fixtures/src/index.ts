import raw from "../cases.json";
import { SCHEMA_VERSION, type Analysis, type EvidenceStatus, type Source } from "@claim/core";
import { validateGraph } from "@claim/core";

type RawCase = {
  id: string; title: string; category: string; status: EvidenceStatus; claim: string; source_title: string; source_url: string;
  source_text: string; fragment: string; source_kind: "primary" | "secondary" | "unknown"; availability?: "unavailable";
  expected: { nodes: number; edges: string[]; primary: string };
};

export type DemoCase = RawCase;
export const demoCases = raw.cases as DemoCase[];

const now = "2026-08-08T00:00:00.000Z";
const sourceFor = (item: DemoCase): Source => ({
  id: `${item.id}:source`, requestedUrl: item.source_url, finalUrl: item.source_url, canonicalUrl: item.source_url,
  domain: new URL(item.source_url).hostname, title: item.source_title, author: null, organization: null, publishedAt: null,
  retrievedAt: now, contentType: "text/html", httpStatus: item.availability === "unavailable" ? 503 : 200, contentHash: null,
  sourceKind: item.source_kind, availabilityState: item.availability ?? "available", metadataConfidence: 0.8,
  summary: item.source_text, readableText: item.source_text,
});

export function loadDemoCase(id: string): Analysis {
  const item = demoCases.find((candidate) => candidate.id === id);
  if (!item) throw new Error("Demo case not found.");
  const source = sourceFor(item);
  const fragmentId = `${source.id}:fragment`;
  const hasFragment = Boolean(item.fragment);
  const evidenceRelation = item.status === "REFUTED" ? "REFUTES" : item.status === "INSUFFICIENT" ? "INSUFFICIENT" : "SUPPORTS" as const;
  const nodes: Analysis["nodes"] = [
    { id: `${item.id}:claim`, type: "CLAIM", label: item.claim, createdBy: "fixture", confidence: 1, metadata: {} },
    { id: source.id, type: item.source_kind === "primary" ? "PRIMARY_SOURCE" : "PUBLICATION", label: item.source_title, createdBy: "fixture", confidence: 0.8, metadata: { sourceId: source.id } },
    ...(hasFragment ? [{ id: fragmentId, type: "EVIDENCE_FRAGMENT" as const, label: item.fragment, createdBy: "fixture" as const, confidence: 1, metadata: { sourceId: source.id } }] : [{ id: `${item.id}:missing`, type: "MISSING_EVIDENCE" as const, label: item.availability ? "Primary source unavailable" : "No verified fragment found", createdBy: "fixture" as const, confidence: 1, metadata: {} }]),
  ];
  const edges: Analysis["edges"] = hasFragment ? [
    { id: `${item.id}:source-fragment`, fromNodeId: fragmentId, toNodeId: source.id, relationType: "QUOTES", explanation: "This exact fragment quotes the stored source snapshot.", confidence: 1, evidenceFragmentId: fragmentId, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
    { id: `${item.id}:evidence`, fromNodeId: fragmentId, toNodeId: `${item.id}:claim`, relationType: evidenceRelation, explanation: "The stored fixture fragment is an exact match in the source snapshot.", confidence: 0.86, evidenceFragmentId: fragmentId, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
  ] : [{ id: `${item.id}:insufficient`, fromNodeId: `${item.id}:missing`, toNodeId: `${item.id}:claim`, relationType: "INSUFFICIENT", explanation: "No valid evidence fragment is available for this claim.", confidence: 1, evidenceFragmentId: null, createdBy: "fixture", validationState: "not_applicable", originalRelationType: null, note: null }];
  if (item.status === "MIXED") {
    const counterId = `${item.id}:counter`; const counterFragmentId = `${counterId}:fragment`;
    nodes.push({ id: counterId, type: "COUNTERCLAIM", label: `Context for: ${item.claim}`, createdBy: "fixture", confidence: 0.75, metadata: {} }, { id: counterFragmentId, type: "EVIDENCE_FRAGMENT", label: item.source_text, createdBy: "fixture", confidence: 0.8, metadata: { sourceId: source.id } });
    edges.push({ id: `${item.id}:counter-source`, fromNodeId: counterFragmentId, toNodeId: source.id, relationType: "QUOTES", explanation: "This context fragment quotes the stored source snapshot.", confidence: 1, evidenceFragmentId: counterFragmentId, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null });
    edges.push({ id: `${item.id}:context`, fromNodeId: counterFragmentId, toNodeId: `${item.id}:claim`, relationType: "REFUTES", explanation: "The fixture records a conflicting or more precise source statement.", confidence: 0.72, evidenceFragmentId: counterFragmentId, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null });
  }
  if (item.id === "hubble-duplicate" || item.id === "gps-derived") {
    const derivedId = `${item.id}:derived`;
    nodes.push({ id: derivedId, type: "PUBLICATION", label: "Derived coverage", createdBy: "fixture", confidence: 0.75, metadata: { derived: true } });
    edges.push({ id: item.id === "gps-derived" ? `${item.id}:duplicates` : `${item.id}:derived-from`, fromNodeId: derivedId, toNodeId: source.id, relationType: item.id === "gps-derived" ? "DUPLICATES" : "DERIVED_FROM", explanation: "This fixture publication is dependent on the source above and is not independent evidence.", confidence: 0.88, evidenceFragmentId: item.id === "gps-derived" ? null : fragmentId, createdBy: "fixture", validationState: item.id === "gps-derived" ? "not_applicable" : "valid", originalRelationType: null, note: null });
  }
  const analysis: Analysis = { id: `demo:${item.id}`, originalInput: item.claim, confirmedClaim: item.claim, status: item.availability ? "partial" : "completed", mode: "demo", createdAt: now, updatedAt: now, pipelineVersion: `fixture-${SCHEMA_VERSION}`, warnings: item.availability ? ["Primary source unavailable. The result is partial."] : ["Demo fixture: source snapshots are stored for reproducible validation."], errors: item.availability ? ["Source unavailable: fixture simulates a public source that could not be retrieved."] : [], evidenceSummary: null, nodes, edges, sources: [source], fragments: hasFragment ? [{ id: fragmentId, sourceId: source.id, exactText: item.fragment, prefix: "", suffix: "", validationState: "valid", explanation: null }] : [], events: [{ stage: "queued", message: "Fixture selected", at: now }, { stage: "validating", message: "Validated stored evidence fragments", at: now }, { stage: item.availability ? "partial" : "completed", message: "Built reproducible fixture graph", at: now }] };
  if (item.status === "MIXED") {
    analysis.fragments.push({ id: `${item.id}:counter:fragment`, sourceId: source.id, exactText: item.source_text, prefix: "", suffix: "", validationState: "valid", explanation: "Fixture context fragment" });
    analysis.edges.push({ id: `${item.id}:adds-context`, fromNodeId: `${item.id}:counter`, toNodeId: `${item.id}:claim`, relationType: "ADDS_CONTEXT", explanation: "The source provides historical or measurement context alongside conflicting evidence.", confidence: 0.72, evidenceFragmentId: `${item.id}:counter:fragment`, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null });
  }
  if (item.id === "hubble-duplicate") analysis.edges.push({ id: `${item.id}:cites`, fromNodeId: `${item.id}:derived`, toNodeId: source.id, relationType: "CITES", explanation: "Derived coverage explicitly cites the primary source in this fixture.", confidence: 0.88, evidenceFragmentId: null, createdBy: "fixture", validationState: "not_applicable", originalRelationType: null, note: null });
  if (item.id === "gps-derived") analysis.edges.push({ id: `${item.id}:derived-from`, fromNodeId: `${item.id}:derived`, toNodeId: source.id, relationType: "DERIVED_FROM", explanation: "The duplicate publication is also recorded as derived from the primary source.", confidence: 0.88, evidenceFragmentId: fragmentId, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null });
  if (item.id === "amazon-length") {
    const contextId = `${item.id}:context`;
    analysis.nodes.push({ id: contextId, type: "COUNTERCLAIM", label: "Measurement methods produce varying length claims", createdBy: "fixture", confidence: 0.7, metadata: {} });
    analysis.edges.push({ id: `${item.id}:context-edge`, fromNodeId: contextId, toNodeId: `${item.id}:claim`, relationType: "ADDS_CONTEXT", explanation: "The fixture supplies context but no valid fragment resolving the absolute claim.", confidence: 0.7, evidenceFragmentId: null, createdBy: "fixture", validationState: "not_applicable", originalRelationType: null, note: null });
  }
  return validateGraph(analysis);
}
