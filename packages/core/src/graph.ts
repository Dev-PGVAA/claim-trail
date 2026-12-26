import type { AcceptedSourceRoles, Analysis, EvidenceSummary, GraphEdge, RelationType, Source } from "./types";
import { attachEdgeProofs, validateEvidenceEdges, validateFragment } from "./evidence";
import { analyzeSourceIndependence } from "./provenance";

export type SummaryCalculationOptions = {
  excludedSourceIds?: Iterable<string>;
};

export type ClusterResolution = {
  clusterBySourceId: Map<string, string>;
  sourceIdsByCluster: Map<string, string[]>;
  method: "lineage" | "copy_edges" | "heuristic_unclustered";
};

export function resolveSourceClusters(
  analysis: Pick<Analysis, "sources" | "edges"> & Partial<Pick<Analysis, "sourceLineage">>,
): ClusterResolution {
  const sourceIds = new Set(analysis.sources.map((source) => source.id));
  const clusterBySourceId = new Map<string, string>();
  const lineageEntries = (analysis.sourceLineage ?? []).filter((entry) => sourceIds.has(entry.sourceId));

  let method: ClusterResolution["method"] = "heuristic_unclustered";
  if (lineageEntries.length > 0) {
    method = "lineage";
    for (const entry of lineageEntries) {
      clusterBySourceId.set(entry.sourceId, entry.clusterId);
    }
    for (const source of analysis.sources) {
      if (!clusterBySourceId.has(source.id)) {
        clusterBySourceId.set(source.id, `source-cluster:solo:${source.id}`);
      }
    }
  } else {
    const copyEdges = analysis.edges.filter(
      (edge) =>
        (edge.relationType === "DUPLICATES" || edge.relationType === "DERIVED_FROM") &&
        sourceIds.has(edge.fromNodeId) &&
        sourceIds.has(edge.toNodeId),
    );
    if (copyEdges.length > 0) {
      method = "copy_edges";
      const parent = new Map<string, string>(analysis.sources.map((source) => [source.id, source.id]));
      const find = (id: string): string => {
        let root = id;
        while (parent.get(root) !== root) root = parent.get(root)!;
        let cursor = id;
        while (cursor !== root) {
          const next = parent.get(cursor)!;
          parent.set(cursor, root);
          cursor = next;
        }
        return root;
      };
      for (const edge of copyEdges) {
        const fromRoot = find(edge.fromNodeId);
        const toRoot = find(edge.toNodeId);
        if (fromRoot !== toRoot) parent.set(fromRoot, toRoot);
      }
      for (const source of analysis.sources) {
        clusterBySourceId.set(source.id, `copy-cluster:${find(source.id)}`);
      }
    } else {
      for (const source of analysis.sources) {
        clusterBySourceId.set(source.id, `unclustered:${source.id}`);
      }
    }
  }

  const sourceIdsByCluster = new Map<string, string[]>();
  for (const source of analysis.sources) {
    const clusterId = clusterBySourceId.get(source.id)!;
    const list = sourceIdsByCluster.get(clusterId) ?? [];
    list.push(source.id);
    sourceIdsByCluster.set(clusterId, list);
  }
  return { clusterBySourceId, sourceIdsByCluster, method };
}

export function validateGraph(analysis: Analysis): Analysis {
  const sources = new Map(analysis.sources.map((source) => [source.id, source]));
  const fragments = analysis.fragments.map((fragment) => {
    const source = sources.get(fragment.sourceId);
    return source ? validateFragment(fragment, source) : { ...fragment, validationState: "invalid" as const, position: null, matchMethod: "none" as const };
  });
  const fragmentsById = new Map(fragments.map((fragment) => [fragment.id, fragment]));
  // Keep EVIDENCE_FRAGMENT node labels strictly synchronized with the canonical exactText from readableText.
  const nodes = analysis.nodes.map((node) => {
    if (node.type !== "EVIDENCE_FRAGMENT") return node;
    const fragment = fragmentsById.get(node.id);
    return fragment && fragment.validationState === "valid" ? { ...node, label: fragment.exactText } : node;
  });
  const prepared = attachEdgeProofs({ ...analysis, nodes, fragments });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edgeIds = new Set<string>();
  const edges = validateEvidenceEdges(prepared.edges, fragments).map((edge) => {
    if (edgeIds.has(edge.id) || !nodeIds.has(edge.fromNodeId) || !nodeIds.has(edge.toNodeId)) return { ...edge, validationState: "invalid" as const };
    edgeIds.add(edge.id);
    return edge;
  });
  const validated = { ...prepared, nodes, fragments, edges };
  return { ...validated, independenceFindings: analyzeSourceIndependence(validated), evidenceSummary: calculateEvidenceSummary(validated) };
}

export type GroundedArgumentEdge = {
  edge: GraphEdge;
  fragmentId: string;
  sourceId: string;
  clusterId: string;
};

export function collectGroundedClaimArguments(
  analysis: Pick<Analysis, "edges" | "sources" | "nodes" | "fragments"> & Partial<Pick<Analysis, "sourceLineage">>,
  options: SummaryCalculationOptions = {},
): GroundedArgumentEdge[] {
  const excluded = new Set(options.excludedSourceIds ?? []);
  const claimNodeIds = new Set(analysis.nodes.filter((node) => node.type === "CLAIM").map((node) => node.id));
  const availableSourceIds = new Set(
    analysis.sources
      .filter((source) => source.availabilityState === "available" && !excluded.has(source.id))
      .map((source) => source.id),
  );
  const fragmentsById = new Map(analysis.fragments.map((fragment) => [fragment.id, fragment]));
  const quotesByFragmentId = new Map<string, Set<string>>();
  for (const edge of analysis.edges) {
    if (edge.relationType === "QUOTES" && edge.validationState === "valid") {
      const targets = quotesByFragmentId.get(edge.fromNodeId) ?? new Set<string>();
      targets.add(edge.toNodeId);
      quotesByFragmentId.set(edge.fromNodeId, targets);
    }
  }
  const { clusterBySourceId } = resolveSourceClusters(analysis);

  const seenByFragmentAndRelation = new Set<string>();
  const results: GroundedArgumentEdge[] = [];
  for (const edge of analysis.edges) {
    if (edge.validationState !== "valid") continue;
    if (edge.relationType !== "SUPPORTS" && edge.relationType !== "REFUTES") continue;
    if (claimNodeIds.size > 0 && !claimNodeIds.has(edge.toNodeId)) continue;
    if (!edge.evidenceFragmentId) continue;
    const fragment = fragmentsById.get(edge.evidenceFragmentId);
    if (!fragment || fragment.validationState !== "valid") continue;
    if (edge.fromNodeId !== fragment.id) continue;
    if (!availableSourceIds.has(fragment.sourceId)) continue;
    if (edge.proof && (edge.proof.fragmentId !== fragment.id || edge.proof.sourceId !== fragment.sourceId)) continue;
    const quotedTargets = quotesByFragmentId.get(fragment.id);
    if (quotedTargets && !quotedTargets.has(fragment.sourceId)) continue;
    const dedupeKey = `${fragment.id}::${edge.relationType}`;
    if (seenByFragmentAndRelation.has(dedupeKey)) continue;
    seenByFragmentAndRelation.add(dedupeKey);
    results.push({
      edge,
      fragmentId: fragment.id,
      sourceId: fragment.sourceId,
      clusterId: clusterBySourceId.get(fragment.sourceId) ?? `unclustered:${fragment.sourceId}`,
    });
  }
  return results;
}

export function calculateEvidenceSummary(
  analysis: Pick<Analysis, "edges" | "sources" | "nodes" | "fragments"> & Partial<Pick<Analysis, "sourceLineage">>,
  options: SummaryCalculationOptions = {},
): EvidenceSummary {
  const excluded = new Set(options.excludedSourceIds ?? []);
  const claimNodeIds = new Set(analysis.nodes.filter((node) => node.type === "CLAIM").map((node) => node.id));
  const includedSources = analysis.sources.filter((source) => !excluded.has(source.id));
  const availableSources = includedSources.filter((source) => source.availabilityState === "available");
  const availableSourceIds = new Set(availableSources.map((source) => source.id));
  const sourcesById = new Map(includedSources.map((source) => [source.id, source]));
  const { clusterBySourceId, method: clusterMethod } = resolveSourceClusters(analysis);

  const grounded = collectGroundedClaimArguments(analysis, options);
  const supportingFragmentIds = new Set(grounded.filter((item) => item.edge.relationType === "SUPPORTS").map((item) => item.fragmentId));
  const refutingFragmentIds = new Set(grounded.filter((item) => item.edge.relationType === "REFUTES").map((item) => item.fragmentId));
  const argumentSourceIds = new Set(grounded.map((item) => item.sourceId));

  const validatedFragmentIds = new Set(
    analysis.fragments
      .filter((fragment) => fragment.validationState === "valid" && availableSourceIds.has(fragment.sourceId))
      .map((fragment) => fragment.id),
  );

  const availableClusterCount = new Set(
    availableSources.map((source) => clusterBySourceId.get(source.id) ?? `unclustered:${source.id}`),
  ).size;

  // Groups with SUPPORTS / REFUTES arguments only; 0 when no grounded arguments exist.
  const independentSourceCount = argumentSourceIds.size === 0
    ? 0
    : new Set([...argumentSourceIds].map((sourceId) => clusterBySourceId.get(sourceId) ?? `unclustered:${sourceId}`)).size;

  const acceptedSourceRoles: AcceptedSourceRoles = { primary: 0, secondary: 0, unknown: 0 };
  for (const sourceId of argumentSourceIds) {
    const source = sourcesById.get(sourceId);
    if (!source) continue;
    acceptedSourceRoles[source.sourceKind] += 1;
  }

  const primarySources = includedSources.filter((source) => source.sourceKind === "primary");
  const hasExplicitMissingPrimary = analysis.nodes.some(
    (node) => node.type === "MISSING_EVIDENCE" && (node.metadata?.missingPrimary === true || /primary/i.test(node.label)),
  );
  const primarySourceState: EvidenceSummary["primarySourceState"] = primarySources.some((source) => source.availabilityState === "available")
    ? "found"
    : primarySources.length > 0
      ? "unavailable"
      : (hasExplicitMissingPrimary || (availableSources.length === 0 && analysis.nodes.some((node) => node.type === "MISSING_EVIDENCE")))
        ? "not_found"
        : "unknown";

  const supportingCount = supportingFragmentIds.size;
  const refutingCount = refutingFragmentIds.size;
  const status = supportingCount && refutingCount ? "MIXED" : supportingCount ? "SUPPORTED" : refutingCount ? "REFUTED" : "INSUFFICIENT";

  const explicitContradicts = new Set(
    analysis.edges
      .filter((edge) => {
        if (edge.validationState !== "valid" || edge.relationType !== "CONTRADICTS") return false;
        if (claimNodeIds.size > 0 && !claimNodeIds.has(edge.toNodeId)) return false;
        if (edge.evidenceFragmentId) {
          const frag = analysis.fragments.find((item) => item.id === edge.evidenceFragmentId);
          return Boolean(frag && frag.validationState === "valid" && availableSourceIds.has(frag.sourceId));
        }
        return true;
      })
      .map((edge) => edge.id),
  ).size;
  const conflicts = explicitContradicts + (supportingCount && refutingCount ? 1 : 0);

  const explanation = status === "MIXED"
    ? `${supportingCount} supporting and ${refutingCount} refuting validated fragments are present across ${independentSourceCount} publication ${independentSourceCount === 1 ? "group" : "groups"}.`
    : status === "SUPPORTED"
      ? `${supportingCount} validated ${supportingCount === 1 ? "fragment supports" : "fragments support"} the claim across ${independentSourceCount} publication ${independentSourceCount === 1 ? "group" : "groups"}.${acceptedSourceRoles.primary === 0 ? " No primary-source fragment is among the accepted quotes." : ""}`
      : status === "REFUTED"
        ? `${refutingCount} validated ${refutingCount === 1 ? "fragment refutes" : "fragments refute"} the claim across ${independentSourceCount} publication ${independentSourceCount === 1 ? "group" : "groups"}.${acceptedSourceRoles.primary === 0 ? " No primary-source fragment is among the accepted quotes." : ""}`
        : "No validated supporting or refuting fragments are present for this claim. This does not mean the claim is false.";

  return {
    status,
    supportingCount,
    refutingCount,
    independentSourceCount,
    primarySourceState,
    unresolvedConflicts: conflicts,
    explanation,
    fetchedSourceCount: availableSources.length,
    totalSourceCount: includedSources.length,
    validatedFragmentCount: validatedFragmentIds.size,
    availableClusterCount,
    clusterMethod,
    acceptedSourceRoles,
  };
}

export type CounterfactualSimulation = {
  clusterId: string;
  clusterIds: string[];
  excludedSourceIds: string[];
  excludedSources: Array<Pick<Source, "id" | "title" | "domain" | "sourceKind">>;
  excludedFragmentIds: string[];
  excludedArgumentEdgeIds: string[];
  baseline: EvidenceSummary;
  withoutGroup: EvidenceSummary;
  statusChanged: boolean;
  remainingArguments: Array<{
    edgeId: string;
    relationType: "SUPPORTS" | "REFUTES";
    fragmentId: string;
    exactText: string;
    sourceId: string;
    sourceTitle: string | null;
    sourceDomain: string;
  }>;
};

export function simulateWithoutSourceGroups(
  analysis: Analysis,
  targets: string[],
): CounterfactualSimulation | null {
  const { clusterBySourceId, sourceIdsByCluster } = resolveSourceClusters(analysis);
  const resolvedClusterIds = [...new Set(
    targets
      .map((target) => (sourceIdsByCluster.has(target) ? target : clusterBySourceId.get(target)))
      .filter((id): id is string => Boolean(id)),
  )];
  if (!resolvedClusterIds.length) return null;

  const excludedSourceIds = [...new Set(resolvedClusterIds.flatMap((cid) => sourceIdsByCluster.get(cid) ?? []))];
  if (!excludedSourceIds.length) return null;
  const excludedSet = new Set(excludedSourceIds);

  const baseline = calculateEvidenceSummary(analysis);
  const withoutGroup = calculateEvidenceSummary(analysis, { excludedSourceIds: excludedSet });
  const baselineArguments = collectGroundedClaimArguments(analysis);
  const remainingGrounded = collectGroundedClaimArguments(analysis, { excludedSourceIds: excludedSet });

  const sourcesById = new Map(analysis.sources.map((source) => [source.id, source]));
  const fragmentsById = new Map(analysis.fragments.map((fragment) => [fragment.id, fragment]));

  const excludedArgumentEdgeIds = baselineArguments
    .filter((item) => excludedSet.has(item.sourceId))
    .map((item) => item.edge.id);
  const excludedFragmentIds = analysis.fragments
    .filter((fragment) => excludedSet.has(fragment.sourceId))
    .map((fragment) => fragment.id);

  return {
    clusterId: resolvedClusterIds[0]!,
    clusterIds: resolvedClusterIds,
    excludedSourceIds,
    excludedSources: excludedSourceIds
      .map((id) => sourcesById.get(id))
      .filter((source): source is Source => Boolean(source))
      .map(({ id, title, domain, sourceKind }) => ({ id, title, domain, sourceKind })),
    excludedFragmentIds,
    excludedArgumentEdgeIds,
    baseline,
    withoutGroup,
    statusChanged: baseline.status !== withoutGroup.status,
    remainingArguments: remainingGrounded.map((item) => {
      const source = sourcesById.get(item.sourceId);
      const fragment = fragmentsById.get(item.fragmentId);
      return {
        edgeId: item.edge.id,
        relationType: item.edge.relationType as "SUPPORTS" | "REFUTES",
        fragmentId: item.fragmentId,
        exactText: fragment?.exactText ?? "",
        sourceId: item.sourceId,
        sourceTitle: source?.title ?? null,
        sourceDomain: source?.domain ?? "",
      };
    }),
  };
}

export function simulateWithoutSourceGroup(
  analysis: Analysis,
  sourceIdOrClusterId: string,
): CounterfactualSimulation | null {
  return simulateWithoutSourceGroups(analysis, [sourceIdOrClusterId]);
}

export type FlippingClusterInfo = {
  clusterId: string;
  label: string;
  sourceCount: number;
  resultingStatus: EvidenceSummary["status"];
};

export type SensitivityDiagnosis = {
  baselineStatus: EvidenceSummary["status"];
  argumentClusterCount: number;
  fragile: boolean;
  secondaryOnly: boolean;
  secondaryClusterIds: string[];
  flippingClusters: FlippingClusterInfo[];
  minFlipCount: number;
};

/**
 * Pure automatic fragility analysis: evaluates single-group removal for every argument-bearing
 * cluster and checks whether removing all non-primary sources collapses the evidence state.
 */
export function analyzeSensitivity(analysis: Analysis): SensitivityDiagnosis {
  const baseline = calculateEvidenceSummary(analysis);
  const grounded = collectGroundedClaimArguments(analysis);
  const sourcesById = new Map(analysis.sources.map((s) => [s.id, s]));
  const argumentClusterIds = [...new Set(grounded.map((item) => item.clusterId))];

  const flippingClusters: FlippingClusterInfo[] = [];
  const secondaryClusterIds: string[] = [];

  for (const clusterId of argumentClusterIds) {
    const sim = simulateWithoutSourceGroup(analysis, clusterId);
    if (!sim) continue;
    const hasPrimaryInCluster = sim.excludedSources.some((s) => s.sourceKind === "primary");
    if (!hasPrimaryInCluster) secondaryClusterIds.push(clusterId);
    if (sim.statusChanged) {
      const lead = sim.excludedSources[0];
      flippingClusters.push({
        clusterId,
        label: lead?.title ?? lead?.domain ?? clusterId,
        sourceCount: sim.excludedSources.length,
        resultingStatus: sim.withoutGroup.status,
      });
    }
  }

  // Compute minimum number of groups whose removal flips the status (for SUPPORTED/REFUTED -> all groups; for MIXED -> min(supportGroups, refuteGroups))
  let minFlipCount = 0;
  if (baseline.status === "MIXED") {
    const supportClusters = new Set(grounded.filter((g) => g.edge.relationType === "SUPPORTS").map((g) => g.clusterId)).size;
    const refuteClusters = new Set(grounded.filter((g) => g.edge.relationType === "REFUTES").map((g) => g.clusterId)).size;
    minFlipCount = Math.min(supportClusters, refuteClusters);
  } else if (baseline.status === "SUPPORTED" || baseline.status === "REFUTED") {
    minFlipCount = argumentClusterIds.length;
  }

  const secondaryOnly =
    baseline.status !== "INSUFFICIENT" &&
    argumentClusterIds.length > 0 &&
    grounded.every((item) => sourcesById.get(item.sourceId)?.sourceKind !== "primary");

  return {
    baselineStatus: baseline.status,
    argumentClusterCount: argumentClusterIds.length,
    fragile: flippingClusters.length > 0,
    secondaryOnly,
    secondaryClusterIds,
    flippingClusters,
    minFlipCount,
  };
}

export const evidenceRelations: RelationType[] = ["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"];

export function canManuallyCorrectEdge(
  analysis: Pick<Analysis, "fragments" | "sources">,
  edge: GraphEdge,
  targetRelation?: RelationType,
): { allowed: boolean; reason?: string } {
  const currentOrOriginal = edge.originalRelationType ?? edge.relationType;
  if (!evidenceRelations.includes(currentOrOriginal)) {
    return { allowed: false, reason: "Only claim-evidence relations can be manually corrected." };
  }
  const fragment = edge.evidenceFragmentId
    ? analysis.fragments.find((item) => item.id === edge.evidenceFragmentId)
    : undefined;
  const source = fragment ? analysis.sources.find((item) => item.id === fragment.sourceId) : undefined;
  const hasGroundedFragment = Boolean(
    fragment && fragment.validationState === "valid" && source && source.availabilityState === "available",
  );
  if (!hasGroundedFragment && (!targetRelation || targetRelation === "SUPPORTS" || targetRelation === "REFUTES")) {
    return {
      allowed: false,
      reason: "A gap without a validated quotation cannot be changed to SUPPORTS or REFUTES.",
    };
  }
  return { allowed: true };
}

export function applyCorrection(analysis: Analysis, edgeId: string, relationType: RelationType, note?: string): Analysis {
  if (!evidenceRelations.includes(relationType)) throw new Error("That relation cannot be used as a manual evidence correction.");
  const target = analysis.edges.find((edge) => edge.id === edgeId);
  if (!target) throw new Error("Edge not found.");
  const permission = canManuallyCorrectEdge(analysis, target, relationType);
  if (!permission.allowed) throw new Error(permission.reason ?? "Only claim-evidence relations can be manually corrected.");
  const trimmedNote = note?.trim() || null;
  const edges = analysis.edges.map((edge) => edge.id === edgeId ? {
    ...edge,
    originalRelationType: edge.originalRelationType ?? edge.relationType,
    originalCreatedBy: edge.originalCreatedBy ?? edge.createdBy,
    originalExplanation: edge.originalExplanation ?? edge.explanation,
    relationType,
    explanation: trimmedNote ?? `Manual relation override to ${relationType}.`,
    note: trimmedNote,
    createdBy: "manual" as const,
  } : edge);
  return validateGraph({ ...analysis, edges });
}

export function revertCorrection(analysis: Analysis, edgeId: string): Analysis {
  const edges = analysis.edges.map((edge) => edge.id === edgeId && edge.originalRelationType ? {
    ...edge,
    relationType: edge.originalRelationType,
    createdBy: edge.originalCreatedBy ?? (analysis.mode === "demo" ? "fixture" as const : "automatic" as const),
    explanation: edge.originalExplanation ?? edge.explanation,
    originalRelationType: null,
    originalCreatedBy: null,
    originalExplanation: null,
    note: null,
  } : edge);
  return validateGraph({ ...analysis, edges });
}
