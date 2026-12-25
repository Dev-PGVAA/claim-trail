import {
  calculateEvidenceSummary,
  evidenceRelations,
  resolveSourceClusters,
  type Analysis,
  type EvidenceFragment,
  type EvidenceSummary,
  type GraphEdge,
  type GraphNode,
  type Source,
} from "@claim/core";

export type Selection = { kind: "node"; id: string } | { kind: "edge"; id: string } | null;

export const allFilterValues = [
  "CLAIM", "PERSON", "ORGANIZATION", "PUBLICATION", "PRIMARY_SOURCE", "EVIDENCE_FRAGMENT", "COUNTERCLAIM", "MISSING_EVIDENCE",
  "SAID_BY", "PUBLISHED_IN", "CITES", "QUOTES", "DERIVED_FROM", "DUPLICATES", "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS",
] as const;

export const defaultFilterSet = () => new Set<string>(allFilterValues);

export type WorkspaceFilterState = {
  primaryOnly: boolean;
  collapseDuplicates: boolean;
  hideContext: boolean;
  showUncertain: boolean;
  enabledTypes: Set<string>;
};

export const defaultWorkspaceFilters = (): WorkspaceFilterState => ({
  primaryOnly: false,
  collapseDuplicates: false,
  hideContext: false,
  showUncertain: true,
  enabledTypes: defaultFilterSet(),
});

export type ProjectedArgument = {
  index: number;
  edge: GraphEdge;
  fragment: EvidenceFragment;
  source: Source;
  quotesEdge: GraphEdge | null;
  clusterId: string;
  clusterSize: number;
  isDuplicateCopy: boolean;
};

export type ExcludedPageItem = {
  id: string;
  sourceId: string | null;
  title: string;
  domain: string | null;
  url: string | null;
  reason: string;
  outcomeCode: string | null;
};

export type WorkspaceProjection = {
  visibleNodes: GraphNode[];
  visibleEdges: GraphEdge[];
  visibleNodeIds: Set<string>;
  visibleEdgeIds: Set<string>;
  visibleAnalysis: Analysis;
  visibleArguments: ProjectedArgument[];
  excludedPages: ExcludedPageItem[];
  derivedSourceIds: Set<string>;
  isFiltered: boolean;
  hasAnyArgumentsInAnalysis: boolean;
  emptyBecauseOfFilters: boolean;
};

const sourceNodeTypes = new Set(["PRIMARY_SOURCE", "PUBLICATION"]);

export function projectWorkspace(analysis: Analysis, filterState: WorkspaceFilterState): WorkspaceProjection {
  const { primaryOnly, collapseDuplicates, hideContext, showUncertain, enabledTypes } = filterState;
  const sourcesById = new Map(analysis.sources.map((s) => [s.id, s]));
  const fragmentsById = new Map(analysis.fragments.map((f) => [f.id, f]));
  const { clusterBySourceId, sourceIdsByCluster } = resolveSourceClusters(analysis);

  const derivedSourceIds = new Set<string>([
    ...analysis.nodes.filter((node) => node.metadata?.derived === true).map((node) => node.id),
    ...(analysis.sourceLineage ?? [])
      .filter((entry) => entry.relation === "DUPLICATE" || entry.relation === "REPRINT")
      .map((entry) => entry.sourceId),
  ]);

  const hiddenSourceIds = new Set<string>();
  for (const source of analysis.sources) {
    if (primaryOnly && source.sourceKind !== "primary") hiddenSourceIds.add(source.id);
    if (collapseDuplicates && derivedSourceIds.has(source.id)) hiddenSourceIds.add(source.id);
  }
  for (const node of analysis.nodes) {
    if (!sourceNodeTypes.has(node.type)) continue;
    if (!enabledTypes.has(node.type)) hiddenSourceIds.add(node.id);
    if (primaryOnly && node.type === "PUBLICATION") hiddenSourceIds.add(node.id);
    if (collapseDuplicates && derivedSourceIds.has(node.id)) hiddenSourceIds.add(node.id);
  }

  // First pass: non-fragment nodes
  const visibleNodes = analysis.nodes.filter((node) => {
    if (!enabledTypes.has(node.type)) return false;
    if (sourceNodeTypes.has(node.type)) return !hiddenSourceIds.has(node.id);
    if (node.type === "EVIDENCE_FRAGMENT") {
      const frag = fragmentsById.get(node.id);
      const sourceId = frag?.sourceId ?? (typeof node.metadata?.sourceId === "string" ? node.metadata.sourceId : null);
      if (sourceId && hiddenSourceIds.has(sourceId)) return false;
    }
    return true;
  });

  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));
  const visibleEdges = analysis.edges.filter((edge) => {
    if (!visibleNodeIds.has(edge.fromNodeId) || !visibleNodeIds.has(edge.toNodeId)) return false;
    if (!enabledTypes.has(edge.relationType)) return false;
    if (hideContext && edge.relationType === "ADDS_CONTEXT") return false;
    if (!showUncertain && edge.validationState !== "valid") return false;
    return true;
  });
  const visibleEdgeIds = new Set(visibleEdges.map((edge) => edge.id));

  const claimNodeIds = new Set(analysis.nodes.filter((n) => n.type === "CLAIM").map((n) => n.id));
  const isClaimArgumentEdge = (edge: GraphEdge) =>
    edge.validationState === "valid" &&
    evidenceRelations.includes(edge.relationType) &&
    Boolean(edge.evidenceFragmentId) &&
    (claimNodeIds.size === 0 || claimNodeIds.has(edge.toNodeId));

  const hasAnyArgumentsInAnalysis = analysis.edges.some((edge) => {
    if (!isClaimArgumentEdge(edge)) return false;
    const frag = fragmentsById.get(edge.evidenceFragmentId!);
    const src = frag ? sourcesById.get(frag.sourceId) : undefined;
    return Boolean(frag && frag.validationState === "valid" && src);
  });

  const visibleArguments: ProjectedArgument[] = [];
  for (const edge of visibleEdges) {
    if (!isClaimArgumentEdge(edge)) continue;
    const fragment = fragmentsById.get(edge.evidenceFragmentId!);
    if (!fragment || fragment.validationState !== "valid") continue;
    const source = sourcesById.get(fragment.sourceId);
    if (!source) continue;
    const quotesEdge = visibleEdges.find(
      (candidate) => candidate.relationType === "QUOTES" && candidate.fromNodeId === fragment.id && candidate.toNodeId === source.id,
    ) ?? null;
    const clusterId = clusterBySourceId.get(source.id) ?? `unclustered:${source.id}`;
    const clusterSize = sourceIdsByCluster.get(clusterId)?.length ?? 1;
    visibleArguments.push({
      index: visibleArguments.length + 1,
      edge,
      fragment,
      source,
      quotesEdge,
      clusterId,
      clusterSize,
      isDuplicateCopy: derivedSourceIds.has(source.id),
    });
  }

  // Excluded pages = loaded sources with no accepted valid argument fragment + failed fetch steps with no source record
  const acceptedSourceIds = new Set(
    analysis.edges
      .filter((edge) => isClaimArgumentEdge(edge))
      .map((edge) => fragmentsById.get(edge.evidenceFragmentId!)?.sourceId)
      .filter((sid): sid is string => Boolean(sid)),
  );
  const steps = analysis.runReport?.steps ?? [];
  const excludedPages: ExcludedPageItem[] = [];

  for (const source of analysis.sources) {
    if (acceptedSourceIds.has(source.id)) continue;
    const sourceStep = [...steps].reverse().find(
      (step) => step.sourceId === source.id && (step.status === "skipped" || step.status === "failed"),
    );
    const matchingWarning = analysis.warnings.find((w) => source.title && w.startsWith(`${source.title}:`))
      ?? analysis.errors.find((e) => source.title && e.startsWith(`${source.title}:`));
    const reason = sourceStep?.detail
      ?? (matchingWarning ? matchingWarning.slice((source.title?.length ?? 0) + 1).trim() : null)
      ?? (source.availabilityState !== "available"
        ? `Source ${source.availabilityState}`
        : derivedSourceIds.has(source.id)
          ? "Dependent or duplicate publication without separate validated quote"
          : "No validated quotation found in this page");
    excludedPages.push({
      id: `excluded:${source.id}`,
      sourceId: source.id,
      title: source.title ?? source.domain,
      domain: source.domain,
      url: source.canonicalUrl,
      reason,
      outcomeCode: sourceStep?.outcomeCode ?? (source.availabilityState !== "available" ? "unavailable" : null),
    });
  }

  for (const step of steps) {
    if (step.stage === "fetch" && (step.status === "failed" || step.status === "skipped") && !step.sourceId) {
      excludedPages.push({
        id: `excluded:${step.id}`,
        sourceId: null,
        title: step.label,
        domain: null,
        url: null,
        reason: step.detail ?? "Source could not be fetched",
        outcomeCode: step.outcomeCode ?? "fetch_failed",
      });
    }
  }

  const isFiltered =
    primaryOnly ||
    collapseDuplicates ||
    hideContext ||
    !showUncertain ||
    allFilterValues.some((value) => !enabledTypes.has(value));

  return {
    visibleNodes,
    visibleEdges,
    visibleNodeIds,
    visibleEdgeIds,
    visibleAnalysis: { ...analysis, nodes: visibleNodes, edges: visibleEdges },
    visibleArguments,
    excludedPages,
    derivedSourceIds,
    isFiltered,
    hasAnyArgumentsInAnalysis,
    emptyBecauseOfFilters: isFiltered && visibleArguments.length === 0 && hasAnyArgumentsInAnalysis,
  };
}

/**
 * Computes the exact highlighted trail WITHOUT traversing through the shared CLAIM node into unrelated quotes.
 * Selecting an argument edge highlights exactly its 3 nodes (Source, Fragment, Claim) and 2 edges (QUOTES, Relation).
 */
export function focusedEvidenceTrail(
  focus: Selection,
  nodes: GraphNode[],
  edges: GraphEdge[],
): { activeNodes: Set<string>; activeEdges: Set<string> } | null {
  if (!focus) return null;
  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  const activeNodes = new Set<string>();
  const activeEdges = new Set<string>();

  if (focus.kind === "edge") {
    const startEdge = edges.find((e) => e.id === focus.id);
    if (!startEdge) return null;
    activeEdges.add(startEdge.id);
    activeNodes.add(startEdge.fromNodeId);
    activeNodes.add(startEdge.toNodeId);

    const fromNode = nodesById.get(startEdge.fromNodeId);
    if (startEdge.relationType === "QUOTES") {
      // QUOTES: fragment -> source. Also include claim-facing edge(s) from this fragment only.
      for (const edge of edges) {
        if (edge.fromNodeId === startEdge.fromNodeId && edge.id !== startEdge.id) {
          activeEdges.add(edge.id);
          activeNodes.add(edge.toNodeId);
        }
      }
    } else if (fromNode?.type === "EVIDENCE_FRAGMENT") {
      // Argument edge: fragment -> claim. Add ONLY the QUOTES edge(s) connecting this fragment to its source.
      for (const edge of edges) {
        if (edge.relationType === "QUOTES" && edge.fromNodeId === startEdge.fromNodeId) {
          activeEdges.add(edge.id);
          activeNodes.add(edge.toNodeId);
        }
      }
    }
    return { activeNodes, activeEdges };
  }

  // focus.kind === "node"
  const node = nodesById.get(focus.id);
  if (!node) return null;

  // Selecting the shared CLAIM gives a clean full overview (no dimming)
  if (node.type === "CLAIM") return null;

  activeNodes.add(node.id);
  if (node.type === "EVIDENCE_FRAGMENT") {
    for (const edge of edges) {
      if (edge.fromNodeId === node.id) {
        activeEdges.add(edge.id);
        activeNodes.add(edge.toNodeId);
      }
    }
    return { activeNodes, activeEdges };
  }

  if (sourceNodeTypes.has(node.type)) {
    const ownFragmentIds = new Set<string>();
    for (const edge of edges) {
      if (edge.relationType === "QUOTES" && edge.toNodeId === node.id) {
        activeEdges.add(edge.id);
        activeNodes.add(edge.fromNodeId);
        ownFragmentIds.add(edge.fromNodeId);
      } else if (
        (edge.relationType === "DERIVED_FROM" || edge.relationType === "DUPLICATES" || edge.relationType === "CITES") &&
        (edge.fromNodeId === node.id || edge.toNodeId === node.id)
      ) {
        activeEdges.add(edge.id);
        activeNodes.add(edge.fromNodeId);
        activeNodes.add(edge.toNodeId);
      }
    }
    for (const edge of edges) {
      if (ownFragmentIds.has(edge.fromNodeId) && edge.relationType !== "QUOTES") {
        activeEdges.add(edge.id);
        activeNodes.add(edge.toNodeId);
      }
    }
    return { activeNodes, activeEdges };
  }

  for (const edge of edges) {
    if (edge.fromNodeId === node.id || edge.toNodeId === node.id) {
      activeEdges.add(edge.id);
      activeNodes.add(edge.fromNodeId);
      activeNodes.add(edge.toNodeId);
    }
  }
  return { activeNodes, activeEdges };
}

export function resolveSelection(current: Selection, projection: WorkspaceProjection): Selection {
  if (current) {
    if (current.kind === "edge" && projection.visibleEdgeIds.has(current.id)) return current;
    if (current.kind === "node" && projection.visibleNodeIds.has(current.id)) return current;
  }
  const preferredArg =
    projection.visibleArguments.find((a) => a.edge.relationType === "SUPPORTS" || a.edge.relationType === "REFUTES")
    ?? projection.visibleArguments[0];
  if (preferredArg) return { kind: "edge", id: preferredArg.edge.id };
  const fallbackEdge = projection.visibleEdges.find((edge) => evidenceRelations.includes(edge.relationType)) ?? projection.visibleEdges[0];
  if (fallbackEdge) return { kind: "edge", id: fallbackEdge.id };
  const fallbackNode = projection.visibleNodes[0];
  return fallbackNode ? { kind: "node", id: fallbackNode.id } : null;
}

function ruPlural(count: number, one: string, few: string, many: string) {
  const form = new Intl.PluralRules("ru-RU").select(count);
  if (form === "one") return one;
  if (form === "few") return few;
  return many;
}

export function formatVerdictNarrative(
  summaryInput: EvidenceSummary | null | undefined,
  analysis: Analysis,
  language: "en" | "ru",
): { headline: string; basis: string } {
  const summary = summaryInput ?? calculateEvidenceSummary(analysis);
  const ru = language === "ru";
  const roles = summary.acceptedSourceRoles;
  const sup = summary.supportingCount;
  const ref = summary.refutingCount;
  const groups = summary.independentSourceCount;

  const roleClause = (() => {
    if (!roles || sup + ref === 0) return "";
    const totalAcceptedSources = roles.primary + roles.secondary + roles.unknown;
    if (totalAcceptedSources === 0) return "";
    if (roles.primary === 0 && roles.secondary === totalAcceptedSources) {
      return ru
        ? `${totalAcceptedSources === 1 ? "Она взята из вторичной публикации." : totalAcceptedSources === 2 ? "Обе из вторичных публикаций." : "Все из вторичных публикаций."} Среди принятых цитат нет фрагмента первоисточника.`
        : `${totalAcceptedSources === 1 ? "It comes from a secondary publication." : totalAcceptedSources === 2 ? "Both come from secondary publications." : "All come from secondary publications."} No primary-source fragment is among the accepted quotes.`;
    }
    if (roles.primary === 0) {
      return ru
        ? "Среди принятых цитат нет фрагмента первоисточника."
        : "No primary-source fragment is among the accepted quotes.";
    }
    if (roles.primary > 0 && roles.secondary > 0) {
      return ru
        ? `Среди принятых аргументов есть первоисточник (${roles.primary}) и вторичные публикации (${roles.secondary}).`
        : `Accepted arguments include ${roles.primary} primary and ${roles.secondary} secondary ${roles.secondary === 1 ? "publication" : "publications"}.`;
    }
    return ru
      ? `Среди принятых аргументов есть подтверждённый фрагмент первоисточника (${roles.primary}).`
      : `Accepted arguments include a verified primary-source fragment (${roles.primary}).`;
  })();

  if (summary.status === "SUPPORTED") {
    const lead = ru
      ? `${sup} ${ruPlural(sup, "цитата поддерживает", "цитаты поддерживают", "цитат поддерживают")} тезис (групп публикаций: ${groups}).`
      : `${sup} validated ${sup === 1 ? "quotation supports" : "quotations support"} the claim (${groups} publication ${groups === 1 ? "group" : "groups"}).`;
    return {
      headline: ru ? "Есть поддержка" : "Support found",
      basis: [lead, roleClause].filter(Boolean).join(" "),
    };
  }
  if (summary.status === "REFUTED") {
    const lead = ru
      ? `${ref} ${ruPlural(ref, "цитата опровергает", "цитаты опровергают", "цитат опровергают")} тезис (групп публикаций: ${groups}).`
      : `${ref} validated ${ref === 1 ? "quotation refutes" : "quotations refute"} the claim (${groups} publication ${groups === 1 ? "group" : "groups"}).`;
    return {
      headline: ru ? "Есть опровержение" : "Refutation found",
      basis: [lead, roleClause].filter(Boolean).join(" "),
    };
  }
  if (summary.status === "MIXED") {
    const lead = ru
      ? `Найдены и поддержка (${sup}), и опровержение (${ref}) в ${groups} ${ruPlural(groups, "группе", "группах", "группах")} публикаций.`
      : `Both supporting (${sup}) and refuting (${ref}) quotations are present across ${groups} publication ${groups === 1 ? "group" : "groups"}.`;
    return {
      headline: ru ? "Источники расходятся" : "Sources conflict",
      basis: [lead, roleClause].filter(Boolean).join(" "),
    };
  }
  return {
    headline: ru ? "Недостаточно данных" : "Insufficient evidence",
    basis: ru
      ? "Проверенных цитат «за» или «против» нет (0 групп с аргументами). Это не означает, что утверждение ложно."
      : "No validated supporting or refuting quotations were found (0 argument groups). This does not mean the claim is false.",
  };
}
