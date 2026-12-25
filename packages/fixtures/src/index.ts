import raw from "../cases.json";
import { deriveSourceLineage, SCHEMA_VERSION, validateGraph, type Analysis, type EvidenceStatus, type RelationType, type Source } from "@claim/core";

type ExtraSource = {
  title: string;
  url: string;
  kind: "primary" | "secondary" | "unknown";
  text: string;
  published_at?: string | null;
  author?: string | null;
  organization?: string | null;
  derived?: boolean;
};

type ExplicitRelation = {
  source_index: number;
  fragment: string;
  relation: "SUPPORTS" | "REFUTES" | "ADDS_CONTEXT" | "INSUFFICIENT" | "CONTRADICTS";
  explanation: string;
};

type StructuralEdgeSpec = {
  from_source_index: number;
  to_source_index: number;
  relation: "DERIVED_FROM" | "DUPLICATES" | "CITES";
  use_fragment_index?: number;
  explanation: string;
};

type RawCase = {
  id: string;
  title: string;
  category: string;
  status: EvidenceStatus;
  claim: string;
  source_title: string;
  source_url: string;
  source_text: string;
  fragment: string;
  source_kind: "primary" | "secondary" | "unknown";
  availability?: "unavailable";
  missing_primary?: boolean;
  instructional?: boolean;
  extra_sources?: ExtraSource[];
  relations: ExplicitRelation[];
  structural_edges?: StructuralEdgeSpec[];
  context_note?: { label: string; explanation: string };
  expected: { nodes: number; edges: RelationType[]; primary: string };
};

export type DemoCase = RawCase;
export const demoCases = raw.cases as DemoCase[];

/**
 * Standalone instructional demo case (Section C) showcasing "What changes without this source?"
 * Uses explicitly fictional outlets and short saved notices. Stored separately from the 15 contract fixtures.
 */
export const instructionalDemoCase: DemoCase = {
  id: "bridge-opening-what-if",
  title: "Instructional example: North Bridge opening date",
  category: "Instructional example",
  status: "MIXED",
  instructional: true,
  claim: "North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00.",
  source_title: "Rivermoor Municipal Bulletin (fictional)",
  source_url: "https://bulletin.rivermoor-example.test/notices/north-bridge-opening",
  source_text:
    "Rivermoor Municipal Bulletin — Oct 12, 2026. The Rivermoor Public Works Department announced that the North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00 after final deck lighting checks. Cyclists will share the north approach ramp during the opening weekend.",
  fragment:
    "The Rivermoor Public Works Department announced that the North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00 after final deck lighting checks.",
  source_kind: "primary",
  extra_sources: [
    {
      title: "Rivermoor Daily Wire (fictional syndicated reprint)",
      url: "https://dailywire.rivermoor-example.test/local/north-bridge-friday",
      kind: "secondary",
      published_at: "2026-10-13T10:30:00.000Z",
      organization: "Rivermoor Daily Wire",
      text:
        "Rivermoor Daily Wire — Oct 13, 2026. The Rivermoor Public Works Department announced that the North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00 after final deck lighting checks. Cyclists will share the north approach ramp during the opening weekend.",
    },
    {
      title: "Rivermoor Transit Notice #418 (fictional)",
      url: "https://transit.rivermoor-example.test/bulletins/notice-418",
      kind: "primary",
      published_at: "2026-10-15T16:15:00.000Z",
      organization: "Rivermoor Transit Authority",
      text:
        "Transit Notice #418 — Oct 15, 2026. Opening of the North Pedestrian Bridge in Rivermoor is postponed from Friday, October 16 to Monday, October 19, 2026 at 09:00 while engineers complete railing anchor inspections. Shuttle route 14 will continue crossing at West Ferry.",
    },
  ],
  relations: [
    {
      source_index: 0,
      fragment:
        "The Rivermoor Public Works Department announced that the North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00 after final deck lighting checks.",
      relation: "SUPPORTS",
      explanation: "The original October 12 municipal announcement states that the bridge opens on Friday, October 16 at 09:00.",
    },
    {
      source_index: 1,
      fragment:
        "The Rivermoor Public Works Department announced that the North Pedestrian Bridge in Rivermoor opens to pedestrians on Friday, October 16, 2026 at 09:00 after final deck lighting checks.",
      relation: "SUPPORTS",
      explanation: "This secondary wire article repeats the same October 12 Friday opening announcement verbatim (same publication group).",
    },
    {
      source_index: 2,
      fragment:
        "Opening of the North Pedestrian Bridge in Rivermoor is postponed from Friday, October 16 to Monday, October 19, 2026 at 09:00 while engineers complete railing anchor inspections.",
      relation: "REFUTES",
      explanation: "The October 15 transit notice explicitly postpones the opening from Friday, October 16 to Monday, October 19 at 09:00.",
    },
  ],
  structural_edges: [
    {
      from_source_index: 1,
      to_source_index: 0,
      relation: "DUPLICATES",
      explanation: "Rivermoor Daily Wire repeats the municipal bulletin announcement and is grouped into the same publication cluster.",
    },
  ],
  expected: {
    nodes: 7,
    edges: ["QUOTES", "SUPPORTS", "REFUTES", "DUPLICATES"],
    primary: "found",
  },
};

export const allDemoCases: DemoCase[] = [...demoCases, instructionalDemoCase];

const now = "2026-08-08T00:00:00.000Z";

function buildSources(item: DemoCase): Source[] {
  const mainSource: Source = {
    id: `${item.id}:source`,
    requestedUrl: item.source_url,
    finalUrl: item.source_url,
    canonicalUrl: item.source_url,
    domain: new URL(item.source_url).hostname,
    title: item.source_title,
    author: null,
    organization: item.instructional ? "Rivermoor Public Works (fictional)" : null,
    publishedAt: item.instructional ? "2026-10-12T08:00:00.000Z" : null,
    retrievedAt: now,
    contentType: "text/html",
    httpStatus: item.availability === "unavailable" ? 503 : 200,
    contentHash: null,
    sourceKind: item.source_kind,
    availabilityState: item.availability ?? "available",
    metadataConfidence: 0.8,
    summary: item.source_text,
    readableText: item.source_text,
  };
  const extras = (item.extra_sources ?? []).map((extra, idx): Source => ({
    id: `${item.id}:source:${idx + 2}`,
    requestedUrl: extra.url,
    finalUrl: extra.url,
    canonicalUrl: extra.url,
    domain: new URL(extra.url).hostname,
    title: extra.title,
    author: extra.author ?? null,
    organization: extra.organization ?? null,
    publishedAt: extra.published_at ?? null,
    retrievedAt: now,
    contentType: "text/html",
    httpStatus: 200,
    contentHash: null,
    sourceKind: extra.kind,
    availabilityState: "available",
    metadataConfidence: 0.8,
    summary: extra.text,
    readableText: extra.text,
  }));
  return [mainSource, ...extras];
}

export function buildDemoAnalysis(item: DemoCase): Analysis {
  const sources = buildSources(item);
  const claimId = `${item.id}:claim`;
  const nodes: Analysis["nodes"] = [
    { id: claimId, type: "CLAIM", label: item.claim, createdBy: "fixture", confidence: 1, metadata: item.instructional ? { instructional: true } : {} },
    ...sources.map((source, index) => {
      const extraMeta = index > 0 ? item.extra_sources?.[index - 1] : undefined;
      return {
        id: source.id,
        type: (source.sourceKind === "primary" ? "PRIMARY_SOURCE" : "PUBLICATION") as "PRIMARY_SOURCE" | "PUBLICATION",
        label: source.title ?? source.domain,
        createdBy: "fixture" as const,
        confidence: 0.8,
        metadata: { sourceId: source.id, ...(extraMeta?.derived ? { derived: true } : {}) },
      };
    }),
  ];

  const fragments: Analysis["fragments"] = [];
  const edges: Analysis["edges"] = [];

  if (item.relations.length > 0) {
    item.relations.forEach((rel, index) => {
      const source = sources[rel.source_index];
      if (!source) throw new Error(`${item.id}: invalid source_index ${rel.source_index}`);
      const fragmentId = index === 0 ? `${source.id}:fragment` : `${source.id}:fragment:${index + 1}`;
      fragments.push({
        id: fragmentId,
        sourceId: source.id,
        exactText: rel.fragment,
        prefix: "",
        suffix: "",
        validationState: "valid",
        explanation: rel.explanation,
      });
      nodes.push({
        id: fragmentId,
        type: "EVIDENCE_FRAGMENT",
        label: rel.fragment,
        createdBy: "fixture",
        confidence: 1,
        metadata: { sourceId: source.id },
      });
      edges.push({
        id: `${item.id}:quotes:${index + 1}`,
        fromNodeId: fragmentId,
        toNodeId: source.id,
        relationType: "QUOTES",
        explanation: "This exact fragment quotes the stored source snapshot.",
        confidence: 1,
        evidenceFragmentId: fragmentId,
        createdBy: "fixture",
        validationState: "valid",
        originalRelationType: null,
        note: null,
      });
      edges.push({
        id: `${item.id}:evidence:${index + 1}`,
        fromNodeId: fragmentId,
        toNodeId: claimId,
        relationType: rel.relation,
        explanation: rel.explanation,
        confidence: 0.86,
        evidenceFragmentId: fragmentId,
        createdBy: "fixture",
        validationState: "valid",
        originalRelationType: null,
        note: null,
      });
    });
  } else {
    const missingId = `${item.id}:missing`;
    nodes.push({
      id: missingId,
      type: "MISSING_EVIDENCE",
      label: item.availability ? "Primary source unavailable" : item.missing_primary ? "Primary source not found" : "No verified fragment found",
      createdBy: "fixture",
      confidence: 1,
      metadata: item.missing_primary ? { missingPrimary: true } : {},
    });
    edges.push({
      id: `${item.id}:insufficient`,
      fromNodeId: missingId,
      toNodeId: claimId,
      relationType: "INSUFFICIENT",
      explanation: "No valid evidence fragment is available for this claim.",
      confidence: 1,
      evidenceFragmentId: null,
      createdBy: "fixture",
      validationState: "not_applicable",
      originalRelationType: null,
      note: null,
    });
  }

  if (item.context_note) {
    const contextId = `${item.id}:context`;
    nodes.push({
      id: contextId,
      type: "COUNTERCLAIM",
      label: item.context_note.label,
      createdBy: "fixture",
      confidence: 0.7,
      metadata: {},
    });
    edges.push({
      id: `${item.id}:context-edge`,
      fromNodeId: contextId,
      toNodeId: claimId,
      relationType: "ADDS_CONTEXT",
      explanation: item.context_note.explanation,
      confidence: 0.7,
      evidenceFragmentId: null,
      createdBy: "fixture",
      validationState: "not_applicable",
      originalRelationType: null,
      note: null,
    });
  }

  (item.structural_edges ?? []).forEach((spec, index) => {
    const fromSource = sources[spec.from_source_index];
    const toSource = sources[spec.to_source_index];
    if (!fromSource || !toSource) throw new Error(`${item.id}: invalid structural edge source index`);
    const refFragment = typeof spec.use_fragment_index === "number" ? fragments[spec.use_fragment_index] : undefined;
    edges.push({
      id: `${item.id}:struct:${index + 1}`,
      fromNodeId: fromSource.id,
      toNodeId: toSource.id,
      relationType: spec.relation,
      explanation: spec.explanation,
      confidence: 0.88,
      evidenceFragmentId: spec.relation === "DERIVED_FROM" ? (refFragment?.id ?? null) : null,
      createdBy: "fixture",
      validationState: spec.relation === "DERIVED_FROM" ? "valid" : "not_applicable",
      originalRelationType: null,
      note: null,
    });
  });

  const warnings = item.instructional
    ? ["Instructional example: uses fictional publications to demonstrate source grouping and counterfactual removal."]
    : item.availability
      ? ["Primary source unavailable. The result is partial."]
      : ["Demo fixture: source snapshots are stored for reproducible validation."];

  const analysis: Analysis = {
    id: `demo:${item.id}`,
    originalInput: item.claim,
    confirmedClaim: item.claim,
    status: item.availability ? "partial" : "completed",
    mode: "demo",
    createdAt: now,
    updatedAt: now,
    pipelineVersion: `fixture-${SCHEMA_VERSION}`,
    warnings,
    errors: item.availability ? ["Source unavailable: fixture simulates a public source that could not be retrieved."] : [],
    evidenceSummary: null,
    nodes,
    edges,
    sources,
    fragments,
    sourceLineage: deriveSourceLineage(sources),
    events: [
      { stage: "queued", message: "Fixture selected", at: now },
      { stage: "validating", message: "Validated stored evidence fragments", at: now },
      { stage: item.availability ? "partial" : "completed", message: "Built reproducible fixture graph", at: now },
    ],
  };

  return validateGraph(analysis);
}

export function loadDemoCase(id: string): Analysis {
  const item = allDemoCases.find((candidate) => candidate.id === id);
  if (!item) throw new Error("Demo case not found.");
  return buildDemoAnalysis(item);
}

export function loadInstructionalDemoCase(): Analysis {
  return buildDemoAnalysis(instructionalDemoCase);
}
