import type { Analysis, EvidenceFragment, FragmentPosition, GraphEdge, Source, TemporalStatus } from "./types";

const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLocaleLowerCase();

function positionFor(text: string, exactText: string): FragmentPosition | null {
  let start = text.indexOf(exactText);
  let end = start < 0 ? -1 : start + exactText.length;
  if (start < 0) {
    const normalizedNeedle = normalize(exactText);
    let normalizedText = ""; const offsets: number[] = [];
    let previousSpace = false;
    for (let index = 0; index < text.length; index++) {
      const character = text[index]!; const isSpace = /\s/.test(character);
      if (isSpace && previousSpace) continue;
      const chunk = isSpace ? " " : character.toLocaleLowerCase();
      for (let unit = 0; unit < chunk.length; unit++) {
        normalizedText += chunk[unit]!;
        offsets.push(index);
      }
      previousSpace = isSpace;
    }
    const normalizedStart = normalizedText.indexOf(normalizedNeedle);
    if (normalizedStart >= 0) {
      start = offsets[normalizedStart] ?? -1;
      const lastOffset = offsets[normalizedStart + normalizedNeedle.length - 1];
      end = lastOffset === undefined ? -1 : lastOffset + 1;
    }
  }
  if (start < 0 || end <= start) return null;
  const startLine = text.slice(0, start).split("\n").length;
  const endLine = startLine + text.slice(start, end).split("\n").length - 1;
  return { start, end, startLine, endLine };
}

export function validateFragment(fragment: EvidenceFragment, source: Source): EvidenceFragment {
  const position = source.readableText ? positionFor(source.readableText, fragment.exactText) : null;
  return {
    ...fragment, validationState: position ? "valid" : "invalid", position,
    prefix: position && source.readableText ? source.readableText.slice(Math.max(0, position.start - 120), position.start) : fragment.prefix,
    suffix: position && source.readableText ? source.readableText.slice(position.end, position.end + 120) : fragment.suffix,
  };
}

export const proofRequiredRelations = new Set(["SUPPORTS", "REFUTES", "QUOTES", "DERIVED_FROM"] as const);

function temporalStatus(publishedAt: string | null, claimEventAt: string | null | undefined): TemporalStatus {
  if (!publishedAt || !claimEventAt) return "unknown";
  const published = Date.parse(publishedAt); const event = Date.parse(claimEventAt);
  if (!Number.isFinite(published) || !Number.isFinite(event)) return "unknown";
  if (published === event) return "same_time";
  return published > event ? "post_event" : "pre_event";
}

export function inferClaimEventAt(claim: string) {
  const year = claim.match(/\b(18|19|20)\d{2}\b/)?.[0];
  return year ? `${year}-12-31T23:59:59.999Z` : null;
}

export function attachEdgeProofs(analysis: Analysis): Analysis {
  const fragments = new Map(analysis.fragments.map((fragment) => [fragment.id, fragment]));
  const sources = new Map(analysis.sources.map((source) => [source.id, source]));
  const claimEventAt = analysis.claimEventAt ?? inferClaimEventAt(analysis.confirmedClaim);
  const edges = analysis.edges.map((edge) => {
    if (!proofRequiredRelations.has(edge.relationType as "SUPPORTS" | "REFUTES" | "QUOTES" | "DERIVED_FROM")) return edge;
    const fragment = edge.evidenceFragmentId ? fragments.get(edge.evidenceFragmentId) : undefined;
    const source = fragment ? sources.get(fragment.sourceId) : undefined;
    if (!fragment?.position || fragment.validationState !== "valid" || !source) return { ...edge, proof: null };
    return { ...edge, proof: {
      fragmentId: fragment.id, sourceId: source.id, exactText: fragment.exactText, sourceUrl: source.canonicalUrl,
      author: source.author ?? source.organization, publishedAt: source.publishedAt, retrievedAt: source.retrievedAt,
      position: fragment.position, relationExplanation: edge.explanation,
      temporalStatus: temporalStatus(source.publishedAt, claimEventAt),
    } };
  });
  return { ...analysis, claimEventAt, edges };
}

export function validateEvidenceEdges(edges: GraphEdge[], fragments: EvidenceFragment[]) {
  const byId = new Map(fragments.map((fragment) => [fragment.id, fragment]));
  return edges.map((edge) => {
    const needsCitation = proofRequiredRelations.has(edge.relationType as "SUPPORTS" | "REFUTES" | "QUOTES" | "DERIVED_FROM");
    const fragment = edge.evidenceFragmentId ? byId.get(edge.evidenceFragmentId) : undefined;
    const proofMatches = Boolean(edge.proof && fragment && edge.proof.fragmentId === fragment.id && edge.proof.sourceId === fragment.sourceId && edge.proof.exactText === fragment.exactText);
    if (needsCitation) {
      return fragment && fragment.validationState === "valid" && proofMatches
        ? { ...edge, validationState: "valid" as const }
        : { ...edge, validationState: "invalid" as const };
    }
    if (edge.evidenceFragmentId) {
      return fragment && fragment.validationState === "valid"
        ? { ...edge, validationState: "valid" as const }
        : { ...edge, validationState: "invalid" as const };
    }
    return { ...edge, validationState: "not_applicable" as const };
  });
}
