import type { Analysis, EvidenceFragment, FragmentMatchMethod, FragmentPosition, GraphEdge, Source, TemporalStatus } from "./types";

const normalizeStrict = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase();

function isMeaningfulQuote(value: string) {
  const trimmed = value.trim();
  if (trimmed.length < 3) return false;
  const nonSpace = trimmed.replace(/\s+/g, "");
  if (nonSpace.length < 3) return false;
  const alnum = trimmed.match(/[\p{L}\p{N}]/gu);
  return Boolean(alnum && alnum.length >= 2);
}

function buildPosition(text: string, start: number, end: number): FragmentPosition {
  const startLine = text.slice(0, start).split("\n").length;
  const endLine = startLine + text.slice(start, end).split("\n").length - 1;
  return { start, end, startLine, endLine };
}

type GraphemeUnit = { start: number; end: number; isSpace: boolean; raw: string };

function segmentGraphemeUnits(text: string): GraphemeUnit[] {
  const units: GraphemeUnit[] = [];
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const cpLen = cp > 0xffff ? 2 : 1;
    let end = i + cpLen;
    // Group trailing combining marks (\p{M}) with their base character so slicing never splits a composite character.
    while (end < text.length) {
      const nextCp = text.codePointAt(end)!;
      const nextLen = nextCp > 0xffff ? 2 : 1;
      const nextChar = text.slice(end, end + nextLen);
      if (!/^\p{M}$/u.test(nextChar)) break;
      end += nextLen;
    }
    const raw = text.slice(i, end);
    units.push({ start: i, end, isSpace: /^\s+$/u.test(raw), raw });
    i = end;
  }
  return units;
}

function trimRange(text: string, start: number, end: number): [number, number] {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s]!)) s += 1;
  while (e > s && /\s/.test(text[e - 1]!)) e -= 1;
  return [s, e];
}

export type LocatedFragment = {
  position: FragmentPosition;
  exactText: string;
  matchMethod: Exclude<FragmentMatchMethod, "none">;
};

export function locateFragment(
  text: string,
  candidate: string,
  preferredRange?: { start: number; end: number } | null,
): LocatedFragment | null {
  if (!text || !isMeaningfulQuote(candidate)) return null;
  const trimmed = candidate.trim();
  const normalizedNeedle = normalizeStrict(trimmed);

  // 0. If a preferred UTF-16 range is supplied (e.g., server-indexed passage), verify it first so repeated phrases keep their exact occurrence.
  if (
    preferredRange &&
    Number.isInteger(preferredRange.start) &&
    Number.isInteger(preferredRange.end) &&
    preferredRange.start >= 0 &&
    preferredRange.end <= text.length &&
    preferredRange.end > preferredRange.start
  ) {
    const [tStart, tEnd] = trimRange(text, preferredRange.start, preferredRange.end);
    if (tEnd > tStart) {
      const slice = text.slice(tStart, tEnd);
      if (slice === trimmed) {
        return { position: buildPosition(text, tStart, tEnd), exactText: slice, matchMethod: "exact" };
      }
      if (normalizeStrict(slice) === normalizedNeedle) {
        return { position: buildPosition(text, tStart, tEnd), exactText: slice, matchMethod: "normalized_whitespace_case" };
      }
    }
  }

  // 1. Literal exact substring search first, ensuring we do not slice off a trailing combining mark.
  let literalFrom = 0;
  while (literalFrom < text.length) {
    const start = text.indexOf(trimmed, literalFrom);
    if (start < 0) break;
    const end = start + trimmed.length;
    const nextChar = end < text.length ? text.slice(end, end + (text.codePointAt(end)! > 0xffff ? 2 : 1)) : "";
    if (!nextChar || !/^\p{M}$/u.test(nextChar)) {
      const exactText = text.slice(start, end);
      return { position: buildPosition(text, start, end), exactText, matchMethod: "exact" };
    }
    literalFrom = start + 1;
  }

  // 2. Whitespace-collapsing + case/NFC normalization strictly to locate exact UTF-16 coordinates in source text.
  const graphemes = segmentGraphemeUnits(text);
  let normalizedText = "";
  const unitStarts: number[] = [];
  const unitEnds: number[] = [];
  let previousSpace = true;

  for (const grapheme of graphemes) {
    if (grapheme.isSpace) {
      if (previousSpace) continue;
      normalizedText += " ";
      unitStarts.push(grapheme.start);
      unitEnds.push(grapheme.end);
      previousSpace = true;
      continue;
    }
    const chunk = grapheme.raw.normalize("NFC").toLocaleLowerCase();
    for (let u = 0; u < chunk.length; u += 1) {
      normalizedText += chunk[u]!;
      unitStarts.push(grapheme.start);
      unitEnds.push(grapheme.end);
    }
    previousSpace = false;
  }
  if (normalizedText.endsWith(" ")) {
    normalizedText = normalizedText.slice(0, -1);
    unitStarts.pop();
    unitEnds.pop();
  }

  if (!normalizedNeedle) return null;
  let searchFrom = 0;
  while (searchFrom < normalizedText.length) {
    const found = normalizedText.indexOf(normalizedNeedle, searchFrom);
    if (found < 0) break;
    const endIdx = found + normalizedNeedle.length - 1;
    const startsOnBoundary = found === 0 || unitStarts[found - 1] !== unitStarts[found];
    const endsOnBoundary = endIdx === unitEnds.length - 1 || unitEnds[endIdx + 1] !== unitEnds[endIdx];
    if (startsOnBoundary && endsOnBoundary) {
      const rawStart = unitStarts[found]!;
      const rawEnd = unitEnds[endIdx]!;
      const [start, end] = trimRange(text, rawStart, rawEnd);
      if (end > start) {
        const canonicalSlice = text.slice(start, end);
        if (normalizeStrict(canonicalSlice) === normalizedNeedle && isMeaningfulQuote(canonicalSlice)) {
          return {
            position: buildPosition(text, start, end),
            exactText: canonicalSlice,
            matchMethod: canonicalSlice === trimmed ? "exact" : "normalized_whitespace_case",
          };
        }
      }
    }
    searchFrom = found + 1;
  }

  return null;
}

export function validateFragment(fragment: EvidenceFragment, source: Source): EvidenceFragment {
  const located = source.readableText
    ? locateFragment(source.readableText, fragment.exactText, fragment.position ?? null)
    : null;
  if (!located || !source.readableText) {
    return {
      ...fragment,
      validationState: "invalid",
      position: null,
      matchMethod: "none",
    };
  }
  const matchMethod: FragmentMatchMethod =
    fragment.matchMethod === "indexed_passage" && located.matchMethod === "exact"
      ? "indexed_passage"
      : located.matchMethod;
  return {
    ...fragment,
    exactText: located.exactText,
    validationState: "valid",
    position: located.position,
    matchMethod,
    prefix: source.readableText.slice(Math.max(0, located.position.start - 120), located.position.start),
    suffix: source.readableText.slice(located.position.end, located.position.end + 120),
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
    return {
      ...edge,
      proof: {
        fragmentId: fragment.id,
        sourceId: source.id,
        exactText: fragment.exactText,
        sourceUrl: source.canonicalUrl,
        author: source.author ?? source.organization,
        publishedAt: source.publishedAt,
        retrievedAt: source.retrievedAt,
        position: fragment.position,
        relationExplanation: edge.explanation,
        temporalStatus: temporalStatus(source.publishedAt, claimEventAt),
        matchMethod: fragment.matchMethod,
      },
    };
  });
  return { ...analysis, claimEventAt, edges };
}

export function validateEvidenceEdges(edges: GraphEdge[], fragments: EvidenceFragment[]) {
  const byId = new Map(fragments.map((fragment) => [fragment.id, fragment]));
  return edges.map((edge) => {
    const needsCitation = proofRequiredRelations.has(edge.relationType as "SUPPORTS" | "REFUTES" | "QUOTES" | "DERIVED_FROM");
    const fragment = edge.evidenceFragmentId ? byId.get(edge.evidenceFragmentId) : undefined;
    const proofMatches = Boolean(
      edge.proof &&
      fragment &&
      edge.proof.fragmentId === fragment.id &&
      edge.proof.sourceId === fragment.sourceId &&
      edge.proof.exactText === fragment.exactText,
    );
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
