import { z } from "zod";

export const SCHEMA_VERSION = "3.0.0";
export const PIPELINE_VERSION = "3.1.0";

export const nodeTypeSchema = z.enum([
  "CLAIM", "PERSON", "ORGANIZATION", "PUBLICATION", "PRIMARY_SOURCE",
  "EVIDENCE_FRAGMENT", "COUNTERCLAIM", "MISSING_EVIDENCE",
]);
export type NodeType = z.infer<typeof nodeTypeSchema>;

export const relationTypeSchema = z.enum([
  "SAID_BY", "PUBLISHED_IN", "CITES", "QUOTES", "DERIVED_FROM", "DUPLICATES",
  "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS",
]);
export type RelationType = z.infer<typeof relationTypeSchema>;

export const evidenceStatusSchema = z.enum(["SUPPORTED", "REFUTED", "MIXED", "INSUFFICIENT"]);
export type EvidenceStatus = z.infer<typeof evidenceStatusSchema>;
export const validationStateSchema = z.enum(["valid", "invalid", "not_applicable"]);
export type ValidationState = z.infer<typeof validationStateSchema>;

export const graphNodeSchema = z.object({
  id: z.string().min(1), type: nodeTypeSchema, label: z.string().min(1),
  createdBy: z.enum(["automatic", "manual", "fixture"]), confidence: z.number().min(0).max(1),
  metadata: z.record(z.unknown()).default({}),
});
export type GraphNode = z.infer<typeof graphNodeSchema>;

export const fragmentPositionSchema = z.object({
  start: z.number().int().nonnegative(), end: z.number().int().positive(),
  startLine: z.number().int().positive(), endLine: z.number().int().positive(),
});
export type FragmentPosition = z.infer<typeof fragmentPositionSchema>;

export const temporalStatusSchema = z.enum(["pre_event", "post_event", "same_time", "unknown", "not_applicable"]);
export type TemporalStatus = z.infer<typeof temporalStatusSchema>;

export const fragmentMatchMethodSchema = z.enum(["exact", "normalized_whitespace_case", "indexed_passage", "none"]);
export type FragmentMatchMethod = z.infer<typeof fragmentMatchMethodSchema>;

export const edgeProofSchema = z.object({
  fragmentId: z.string().min(1), sourceId: z.string().min(1), exactText: z.string().min(1).max(1000),
  sourceUrl: z.string().url(), author: z.string().nullable(), publishedAt: z.string().nullable(), retrievedAt: z.string(),
  position: fragmentPositionSchema, relationExplanation: z.string().min(1), temporalStatus: temporalStatusSchema,
  matchMethod: fragmentMatchMethodSchema.optional(),
});
export type EdgeProof = z.infer<typeof edgeProofSchema>;

export const graphEdgeSchema = z.object({
  id: z.string().min(1), fromNodeId: z.string().min(1), toNodeId: z.string().min(1),
  relationType: relationTypeSchema, explanation: z.string().min(1), confidence: z.number().min(0).max(1),
  evidenceFragmentId: z.string().nullable().default(null), createdBy: z.enum(["automatic", "manual", "fixture"]),
  validationState: validationStateSchema, originalRelationType: relationTypeSchema.nullable().default(null),
  originalCreatedBy: z.enum(["automatic", "manual", "fixture"]).nullable().optional(),
  originalExplanation: z.string().nullable().optional(),
  note: z.string().nullable().default(null), proof: edgeProofSchema.nullable().optional(),
});
export type GraphEdge = z.infer<typeof graphEdgeSchema>;

export const sourceSchema = z.object({
  id: z.string(), requestedUrl: z.string().url(), finalUrl: z.string().url().nullable(), canonicalUrl: z.string().url(),
  domain: z.string(), title: z.string().nullable(), author: z.string().nullable(), organization: z.string().nullable(),
  publishedAt: z.string().nullable(), retrievedAt: z.string(), contentType: z.string().nullable(), httpStatus: z.number().int().nullable(),
  contentHash: z.string().nullable(), sourceKind: z.enum(["primary", "secondary", "unknown"]),
  roleExplanation: z.string().max(600).nullable().optional(),
  availabilityState: z.enum(["available", "unavailable", "skipped", "timeout"]), metadataConfidence: z.number().min(0).max(1),
  summary: z.string().max(1200).nullable().default(null),
  readableText: z.string().optional(),
});
export type Source = z.infer<typeof sourceSchema>;

export const atomicClaimSchema = z.object({
  id: z.string().min(1), text: z.string().min(1).max(500), order: z.number().int().nonnegative(),
  selected: z.boolean().default(false),
});
export type AtomicClaim = z.infer<typeof atomicClaimSchema>;

export const sourceVersionSchema = z.object({
  id: z.string().min(1), sourceId: z.string().min(1), canonicalUrl: z.string().url(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/), capturedAt: z.string(), textLength: z.number().int().nonnegative(),
  previousVersionId: z.string().nullable().default(null), changeState: z.enum(["initial", "unchanged", "changed"]),
});
export type SourceVersion = z.infer<typeof sourceVersionSchema>;

export const sourceLineageSchema = z.object({
  sourceId: z.string().min(1), clusterId: z.string().min(1), canonicalSourceId: z.string().min(1),
  relation: z.enum(["PRIMARY", "INDEPENDENT", "REPRINT", "DUPLICATE"]),
  matchedBy: z.enum(["declared_primary", "unique_content", "canonical_url", "content_hash", "text_similarity"]),
  confidence: z.number().min(0).max(1),
});
export type SourceLineage = z.infer<typeof sourceLineageSchema>;

export const runStepSchema = z.object({
  id: z.string().min(1), stage: z.string().min(1).optional(), label: z.string().min(1),
  status: z.enum(["completed", "skipped", "failed"]), startedAt: z.string(), completedAt: z.string(),
  durationMs: z.number().int().nonnegative(), sourceId: z.string().nullable().default(null), detail: z.string().nullable().default(null),
  outcomeCode: z.string().min(1).optional(),
});
export type RunStep = z.infer<typeof runStepSchema>;

export const runReportSchema = z.object({
  startedAt: z.string(), completedAt: z.string(), durationMs: z.number().int().nonnegative(),
  searchProvider: z.string(), modelProvider: z.string(), requestedSources: z.number().int().nonnegative(),
  fetchedSources: z.number().int().nonnegative(), validatedFragments: z.number().int().nonnegative(), steps: z.array(runStepSchema),
  searchQueries: z.array(z.string()).optional(),
  candidateCount: z.number().int().nonnegative().optional(),
  fetchAttempts: z.number().int().nonnegative().optional(),
  classifiedSources: z.number().int().nonnegative().optional(),
  quoteMode: z.enum(["indexed_passage", "verbatim"]).optional(),
  selectionNotes: z.array(z.string()).optional(),
});
export type RunReport = z.infer<typeof runReportSchema>;

export const reproducibilitySchema = z.object({
  snapshotId: z.string().min(1), generatedAt: z.string(), inputHash: z.string().regex(/^[a-f0-9]{64}$/),
  configHash: z.string().regex(/^[a-f0-9]{64}$/), pipelineVersion: z.string(), searchProvider: z.string(), modelProvider: z.string(),
  sourceVersionIds: z.array(z.string()),
});
export type ReproducibilityManifest = z.infer<typeof reproducibilitySchema>;

export const fragmentSchema = z.object({
  id: z.string(), sourceId: z.string(), exactText: z.string().min(1).max(1000), prefix: z.string(), suffix: z.string(),
  validationState: validationStateSchema, explanation: z.string().nullable().default(null), position: fragmentPositionSchema.nullable().optional(),
  matchMethod: fragmentMatchMethodSchema.optional(),
});
export type EvidenceFragment = z.infer<typeof fragmentSchema>;

export const acceptedSourceRolesSchema = z.object({
  primary: z.number().int().nonnegative(),
  secondary: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
});
export type AcceptedSourceRoles = z.infer<typeof acceptedSourceRolesSchema>;

export const evidenceSummarySchema = z.object({
  status: evidenceStatusSchema, supportingCount: z.number().int().nonnegative(), refutingCount: z.number().int().nonnegative(),
  independentSourceCount: z.number().int().nonnegative(), primarySourceState: z.enum(["found", "unavailable", "not_found", "unknown"]),
  unresolvedConflicts: z.number().int().nonnegative(), explanation: z.string(),
  fetchedSourceCount: z.number().int().nonnegative().optional(),
  totalSourceCount: z.number().int().nonnegative().optional(),
  validatedFragmentCount: z.number().int().nonnegative().optional(),
  availableClusterCount: z.number().int().nonnegative().optional(),
  clusterMethod: z.enum(["lineage", "copy_edges", "heuristic_unclustered"]).optional(),
  acceptedSourceRoles: acceptedSourceRolesSchema.optional(),
});
export type EvidenceSummary = z.infer<typeof evidenceSummarySchema>;

export const independenceFindingSchema = z.object({
  type: z.enum(["copy", "syndicated", "common_primary_source", "citation_cycle", "indirect_self_citation"]),
  sourceIds: z.array(z.string().min(1)).min(1), primarySourceId: z.string().nullable().default(null),
  explanation: z.string().min(1), confidence: z.number().min(0).max(1),
});
export type IndependenceFinding = z.infer<typeof independenceFindingSchema>;

export const analysisStatusSchema = z.enum(["queued", "normalizing", "searching", "fetching", "extracting", "linking", "validating", "completed", "partial", "failed"]);
export type AnalysisStatus = z.infer<typeof analysisStatusSchema>;

export const analysisSchema = z.object({
  id: z.string(), originalInput: z.string(), confirmedClaim: z.string(), status: analysisStatusSchema,
  mode: z.enum(["demo", "live"]), locale: z.enum(["en", "ru"]).optional(), requestedSourceUrl: z.string().url().nullable().optional(), searchQuery: z.string().max(500).nullable().optional(), createdAt: z.string(), updatedAt: z.string(), pipelineVersion: z.string(),
  warnings: z.array(z.string()).default([]), errors: z.array(z.string()).default([]), evidenceSummary: evidenceSummarySchema.nullable(),
  nodes: z.array(graphNodeSchema).default([]), edges: z.array(graphEdgeSchema).default([]), sources: z.array(sourceSchema).default([]),
  fragments: z.array(fragmentSchema).default([]), events: z.array(z.object({ stage: analysisStatusSchema, message: z.string(), at: z.string() })).default([]),
  atomicClaims: z.array(atomicClaimSchema).optional(), sourceVersions: z.array(sourceVersionSchema).optional(),
  sourceLineage: z.array(sourceLineageSchema).optional(), runReport: runReportSchema.nullable().optional(),
  reproducibility: reproducibilitySchema.nullable().optional(), claimEventAt: z.string().nullable().optional(),
  independenceFindings: z.array(independenceFindingSchema).optional(),
});
export type Analysis = z.infer<typeof analysisSchema>;

export const claimInputSchema = z.string().trim().min(20, "Enter at least 20 characters.").max(500, "Keep the claim to 500 characters or fewer.");

export type ApiError = { error: { code: string; message: string; details?: Record<string, unknown> } };
