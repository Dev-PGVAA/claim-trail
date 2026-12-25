import type { Analysis, IndependenceFinding, Source, SourceLineage } from "./types";

const words = (value: string) => new Set(value.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((word) => word.length > 3));

export function textSimilarity(left: string, right: string) {
  const a = words(left); const b = words(right);
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((token) => b.has(token)).length;
  return intersection / (a.size + b.size - intersection);
}

function preferredCanonical(sources: Source[]) {
  return [...sources].sort((left, right) => {
    const primary = Number(right.sourceKind === "primary") - Number(left.sourceKind === "primary");
    if (primary) return primary;
    return left.retrievedAt.localeCompare(right.retrievedAt) || left.id.localeCompare(right.id);
  })[0]!;
}

export function deriveSourceLineage(sources: Source[]): SourceLineage[] {
  const clusters: Source[][] = [];
  for (const source of sources) {
    const match = clusters.find((cluster) => cluster.some((member) =>
      member.canonicalUrl === source.canonicalUrl ||
      Boolean(member.contentHash && source.contentHash && member.contentHash === source.contentHash) ||
      textSimilarity(member.readableText ?? member.summary ?? "", source.readableText ?? source.summary ?? "") >= 0.72,
    ));
    if (match) match.push(source); else clusters.push([source]);
  }
  return clusters.flatMap((cluster, index) => {
    const canonical = preferredCanonical(cluster);
    const clusterId = `source-cluster:${index + 1}:${canonical.id}`;
    return cluster.map((source) => {
      const sameUrl = source.canonicalUrl === canonical.canonicalUrl;
      const sameHash = Boolean(source.contentHash && canonical.contentHash && source.contentHash === canonical.contentHash);
      const similarity = textSimilarity(source.readableText ?? source.summary ?? "", canonical.readableText ?? canonical.summary ?? "");
      if (source.id === canonical.id) return { sourceId: source.id, clusterId, canonicalSourceId: canonical.id, relation: source.sourceKind === "primary" ? "PRIMARY" as const : "INDEPENDENT" as const, matchedBy: source.sourceKind === "primary" ? "declared_primary" as const : "unique_content" as const, confidence: source.sourceKind === "primary" ? 1 : 0.8 };
      if (sameUrl || sameHash || similarity >= 0.9) return { sourceId: source.id, clusterId, canonicalSourceId: canonical.id, relation: "DUPLICATE" as const, matchedBy: sameUrl ? "canonical_url" as const : sameHash ? "content_hash" as const : "text_similarity" as const, confidence: sameUrl || sameHash ? 1 : similarity };
      return { sourceId: source.id, clusterId, canonicalSourceId: canonical.id, relation: "REPRINT" as const, matchedBy: "text_similarity" as const, confidence: similarity };
    });
  });
}

const agentKey = (source: Source) => (source.organization ?? source.author ?? source.domain).trim().toLocaleLowerCase();

export function analyzeSourceIndependence(analysis: Pick<Analysis, "sources" | "edges"> & Partial<Pick<Analysis, "sourceLineage">>): IndependenceFinding[] {
  const findings: IndependenceFinding[] = [];
  const sources = new Map(analysis.sources.map((source) => [source.id, source]));
  const clusters = new Map<string, SourceLineage[]>();
  for (const entry of analysis.sourceLineage ?? []) clusters.set(entry.clusterId, [...(clusters.get(entry.clusterId) ?? []), entry]);
  for (const entries of clusters.values()) {
    if (entries.length < 2) continue;
    const canonical = entries[0]!.canonicalSourceId;
    const sourceIds = entries.map((entry) => entry.sourceId);
    const hasDuplicate = entries.some((entry) => entry.relation === "DUPLICATE");
    findings.push({ type: hasDuplicate ? "copy" : "syndicated", sourceIds, primarySourceId: canonical, explanation: hasDuplicate ? "Pages share a canonical URL, content hash, or near-identical saved text and count as one source cluster." : "Pages substantially overlap the same canonical publication and are treated as a syndication chain.", confidence: Math.min(...entries.map((entry) => entry.confidence)) });
    if (sources.get(canonical)?.sourceKind === "primary") findings.push({ type: "common_primary_source", sourceIds, primarySourceId: canonical, explanation: "Multiple publications resolve to the same declared primary source and count as one independent confirmation.", confidence: 1 });
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of analysis.edges) {
    if (!["CITES", "QUOTES", "DERIVED_FROM"].includes(edge.relationType) || !sources.has(edge.fromNodeId) || !sources.has(edge.toNodeId)) continue;
    adjacency.set(edge.fromNodeId, [...(adjacency.get(edge.fromNodeId) ?? []), edge.toNodeId]);
  }
  const cycles = new Set<string>();
  function walk(origin: string, current: string, path: string[]) {
    if (path.length > sources.size + 1) return;
    for (const next of adjacency.get(current) ?? []) {
      if (next === origin && path.length > 1) {
        const cycle = [...path, next]; const key = [...new Set(cycle)].sort().join("|");
        if (!cycles.has(key)) { cycles.add(key); findings.push({ type: "citation_cycle", sourceIds: cycle, primarySourceId: null, explanation: "The citation/derivation path returns to its starting source, so it cannot provide independent corroboration.", confidence: 1 }); }
      } else if (!path.includes(next)) walk(origin, next, [...path, next]);
    }
  }
  for (const sourceId of sources.keys()) walk(sourceId, sourceId, [sourceId]);
  for (const [origin, originSource] of sources) {
    const queue = (adjacency.get(origin) ?? []).map((sourceId) => ({ sourceId, path: [origin, sourceId] }));
    while (queue.length) {
      const current = queue.shift()!;
      const endpoint = sources.get(current.sourceId);
      if (current.path.length > 2 && endpoint && agentKey(endpoint) === agentKey(originSource)) {
        findings.push({ type: "indirect_self_citation", sourceIds: current.path, primarySourceId: origin, explanation: "A citation path returns to a source controlled by the same author, organization, or domain through intermediaries.", confidence: 0.9 });
        break;
      }
      if (current.path.length <= sources.size) for (const next of adjacency.get(current.sourceId) ?? []) if (!current.path.includes(next)) queue.push({ sourceId: next, path: [...current.path, next] });
    }
  }
  return findings;
}
