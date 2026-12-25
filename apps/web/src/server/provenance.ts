import { createHash } from "node:crypto";
import { deriveSourceLineage, PIPELINE_VERSION, validateGraph, type Analysis, type SourceVersion } from "@claim/core";

const boundedNumber = (value: string | undefined, fallback: number, minimum: number, maximum: number) => {
  const parsed = value && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
};

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function isAnalysisArray(items: Analysis[] | SourceVersion[]): items is Analysis[] {
  return items.length > 0 && "confirmedClaim" in items[0]!;
}

function previousVersion(sourceUrl: string, historyOrVersions: Analysis[] | SourceVersion[]) {
  const versions: SourceVersion[] = isAnalysisArray(historyOrVersions)
    ? historyOrVersions.flatMap((analysis) => analysis.sourceVersions ?? [])
    : historyOrVersions;
  return versions
    .filter((version) => version.canonicalUrl === sourceUrl)
    .sort((left, right) => right.capturedAt.localeCompare(left.capturedAt))[0] ?? null;
}

export function attachProvenance(
  analysis: Analysis,
  historyOrVersions: Analysis[] | SourceVersion[],
  providers: { search: string; model: string },
) {
  analysis.sourceVersions = analysis.sources.map((source): SourceVersion => {
    const contentHash = sha256(source.readableText ?? source.summary ?? "");
    source.contentHash = contentHash;
    const previous = previousVersion(source.canonicalUrl, historyOrVersions);
    const changeState = previous ? previous.contentHash === contentHash ? "unchanged" as const : "changed" as const : "initial" as const;
    return {
      id: `version:${sha256(`${source.canonicalUrl}:${source.retrievedAt}:${contentHash}`).slice(0, 24)}`,
      sourceId: source.id,
      canonicalUrl: source.canonicalUrl,
      contentHash,
      capturedAt: source.retrievedAt,
      textLength: (source.readableText ?? "").length,
      previousVersionId: previous?.id ?? null,
      changeState,
    };
  });
  analysis.sourceLineage = deriveSourceLineage(analysis.sources);
  analysis.reproducibility = {
    snapshotId: `snapshot:${analysis.id}`,
    generatedAt: analysis.updatedAt,
    inputHash: sha256(`${analysis.originalInput}\n${analysis.confirmedClaim}\n${analysis.requestedSourceUrl ?? ""}\n${analysis.searchQuery ?? ""}`),
    configHash: sha256(JSON.stringify({
      pipelineVersion: analysis.pipelineVersion || PIPELINE_VERSION,
      providers,
      sourceLimit: boundedNumber(process.env.MAX_LIVE_SOURCES, 4, 1, 6),
      fetchAttemptLimit: boundedNumber(process.env.MAX_LIVE_FETCH_ATTEMPTS, 8, 1, 12),
      modelInputCharacters: boundedNumber(process.env.MODEL_INPUT_CHARACTERS, 4_800, 1_500, 8_000),
    })),
    pipelineVersion: analysis.pipelineVersion,
    searchProvider: providers.search,
    modelProvider: providers.model,
    sourceVersionIds: analysis.sourceVersions.map((version) => version.id),
  };
  const validated = validateGraph(analysis);
  Object.assign(analysis, validated);
  return analysis;
}

export function addLineageEdges(analysis: Analysis) {
  const russian = analysis.locale === "ru";
  for (const entry of analysis.sourceLineage ?? []) {
    if (entry.sourceId === entry.canonicalSourceId) continue;
    if (!analysis.nodes.some((node) => node.id === entry.sourceId) || !analysis.nodes.some((node) => node.id === entry.canonicalSourceId)) continue;
    const relationType = entry.relation === "DUPLICATE" ? "DUPLICATES" as const : "DERIVED_FROM" as const;
    if (analysis.edges.some((edge) => edge.fromNodeId === entry.sourceId && edge.toNodeId === entry.canonicalSourceId && (edge.relationType === relationType || edge.relationType === "DUPLICATES" || edge.relationType === "DERIVED_FROM"))) continue;
    const proofFragment = analysis.fragments.find((fragment) => fragment.validationState === "valid" && fragment.sourceId === entry.canonicalSourceId)
      ?? analysis.fragments.find((fragment) => fragment.validationState === "valid" && fragment.sourceId === entry.sourceId);
    if (relationType === "DERIVED_FROM" && !proofFragment) continue;
    analysis.edges.push({
      id: `edge:lineage:${entry.sourceId}:${entry.canonicalSourceId}`,
      fromNodeId: entry.sourceId,
      toNodeId: entry.canonicalSourceId,
      relationType,
      explanation: entry.relation === "DUPLICATE"
        ? (russian ? "Сохранённая страница идентична или почти идентична каноническому источнику группы." : "The saved page is identical or near-identical to the group’s canonical source.")
        : (russian ? "Сохранённая страница существенно пересекается с каноническим источником и считается частью цепочки перепечаток." : "The saved page substantially overlaps the canonical source and is treated as a reprint chain."),
      confidence: entry.confidence,
      evidenceFragmentId: relationType === "DERIVED_FROM" ? proofFragment?.id ?? null : null,
      createdBy: "automatic",
      validationState: relationType === "DERIVED_FROM" ? "valid" : "not_applicable",
      originalRelationType: null,
      note: null,
    });
  }
  const validated = validateGraph(analysis);
  Object.assign(analysis, validated);
  return analysis;
}

export function prepareFixtureAnalysis(analysis: Analysis, historyOrVersions: Analysis[] | SourceVersion[] = []) {
  analysis.atomicClaims = [{ id: "atomic:1", text: analysis.confirmedClaim, order: 0, selected: true }];
  analysis.updatedAt = analysis.updatedAt || analysis.createdAt;
  const filteredHistory = isAnalysisArray(historyOrVersions)
    ? historyOrVersions.filter((item) => item.id !== analysis.id)
    : historyOrVersions;
  attachProvenance(analysis, filteredHistory, { search: "fixture-snapshot", model: "fixture-contract" });
  addLineageEdges(analysis);
  analysis.runReport = {
    startedAt: analysis.createdAt,
    completedAt: analysis.updatedAt,
    durationMs: 0,
    searchProvider: "fixture-snapshot",
    modelProvider: "fixture-contract",
    requestedSources: analysis.sources.length,
    fetchedSources: analysis.sources.filter((source) => source.availabilityState === "available").length,
    validatedFragments: analysis.fragments.filter((fragment) => fragment.validationState === "valid").length,
    steps: analysis.events.map((event, index) => ({
      id: `fixture-step:${index + 1}`,
      stage: event.stage,
      label: event.message,
      status: event.stage === "failed" ? "failed" as const : "completed" as const,
      startedAt: event.at,
      completedAt: event.at,
      durationMs: 0,
      sourceId: null,
      detail: null,
    })),
  };
  const validated = validateGraph(analysis);
  Object.assign(analysis, validated);
  return analysis;
}
