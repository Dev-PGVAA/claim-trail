import { describe, expect, test } from "bun:test";
import { analyzeSourceIndependence, applyCorrection, decomposeClaim, deriveSourceLineage, isBlockedNetworkAddress, normalizeClaim, safePublicUrl, textSimilarity, toExportJson, toMarkdownReport, toProvJsonLd, validateEvidenceEdges, validateFragment, validateGraph, type Analysis, type EvidenceFragment, type GraphEdge, type Source } from "../src";

const source: Source = { id: "source:1", requestedUrl: "https://example.com/article?utm_source=test", finalUrl: "https://example.com/article", canonicalUrl: "https://example.com/article", domain: "example.com", title: "Example", author: null, organization: null, publishedAt: null, retrievedAt: "2026-08-08T00:00:00.000Z", contentType: "text/html", httpStatus: 200, contentHash: null, sourceKind: "primary", availabilityState: "available", metadataConfidence: 1, summary: "Voyager 1 entered interstellar space in 2012.", readableText: "Voyager 1 entered interstellar space in 2012." };
const fragment: EvidenceFragment = { id: "source:1:fragment", sourceId: source.id, exactText: "Voyager 1 entered interstellar space in 2012.", prefix: "", suffix: "", validationState: "invalid", explanation: null };
const edge: GraphEdge = { id: "edge:1", fromNodeId: fragment.id, toNodeId: "claim:1", relationType: "SUPPORTS", explanation: "Exact source text matches the fixture.", confidence: .9, evidenceFragmentId: fragment.id, createdBy: "automatic", validationState: "valid", originalRelationType: null, note: null };

describe("claim validation", () => {
  test("normalizes a valid English claim without starting analysis", () => { const result = normalizeClaim("  Voyager 1 entered interstellar space in 2012  "); expect(result.ok).toBe(true); if (result.ok) expect(result.value).toBe("Voyager 1 entered interstellar space in 2012."); });
  test("normalizes a valid Russian claim", () => { const result = normalizeClaim("  утверждение: Земля совершает один оборот вокруг Солнца примерно за 365 дней  "); expect(result.ok).toBe(true); if (result.ok) expect(result.value).toBe("Земля совершает один оборот вокруг Солнца примерно за 365 дней."); });
  test("accepts accented Latin characters in English claims", () => { expect(normalizeClaim("Erwin Schrödinger published his wave equation paper in 1926.").ok).toBe(true); });
  test("rejects unsupported short or unsupported-script input", () => { expect(normalizeClaim("too short").ok).toBe(false); expect(normalizeClaim("A これは検証するには十分な長さの日本語の主張です。追加の文字も含まれます。").ok).toBe(false); });
  test("decomposes a compound claim into selectable atomic statements", () => { expect(decomposeClaim("Voyager launched in 1977 and it entered interstellar space in 2012.")).toEqual(["Voyager launched in 1977.", "it entered interstellar space in 2012."]); });
  test("decomposes a compound Russian claim", () => {
    expect(decomposeClaim("Voyager запустили в 1977 году и аппарат вышел в межзвёздное пространство в 2012 году.")).toEqual(["Voyager запустили в 1977 году.", "аппарат вышел в межзвёздное пространство в 2012 году."]);
    expect(decomposeClaim("Креатин повышает результативность в коротких интенсивных подходах, а аргинин стабильно увеличивает максимальную мышечную силу.")).toEqual([
      "Креатин повышает результативность в коротких интенсивных подходах.",
      "аргинин стабильно увеличивает максимальную мышечную силу.",
    ]);
  });
});

describe("safe source policy", () => {
  test("allows public HTTP(S) but blocks internal targets", () => { expect(safePublicUrl("https://example.com/path").ok).toBe(true); expect(safePublicUrl("file:///etc/passwd").ok).toBe(false); expect(safePublicUrl("http://127.0.0.1:3000").ok).toBe(false); expect(safePublicUrl("http://192.168.1.4").ok).toBe(false); expect(safePublicUrl("http://localhost./secret").ok).toBe(false); expect(safePublicUrl("http://api.localhost/secret").ok).toBe(false); expect(safePublicUrl("https://user:pass@example.com/path").ok).toBe(false); });
  test("blocks mapped IPv6 and non-routable DNS results", () => {
    expect(isBlockedNetworkAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedNetworkAddress("100.64.0.1")).toBe(true);
    expect(isBlockedNetworkAddress("203.0.113.10")).toBe(true);
    expect(isBlockedNetworkAddress("8.8.8.8")).toBe(false);
  });
});

describe("citation gate", () => {
  test("marks exact stored text valid and blocks a support edge with a missing citation", () => { const valid = validateFragment(fragment, source); expect(valid.validationState).toBe("valid"); const invalidEdges = validateEvidenceEdges([{ ...edge, evidenceFragmentId: null }], [valid]); expect(invalidEdges[0]?.validationState).toBe("invalid"); });
  test("stores position, complete proof metadata, and a post-event warning on required edges", () => {
    const datedSource = { ...source, author: "Example Author", publishedAt: "2013-01-02T00:00:00.000Z" };
    const checked = validateGraph({ id: "analysis:proof", originalInput: datedSource.readableText!, confirmedClaim: datedSource.readableText!, claimEventAt: "2012-12-31T23:59:59.999Z", status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [{ id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "fixture", confidence: 1, metadata: {} }, { id: fragment.id, type: "EVIDENCE_FRAGMENT", label: fragment.exactText, createdBy: "fixture", confidence: 1, metadata: {} }], edges: [edge], sources: [datedSource], fragments: [fragment], events: [] });
    expect(checked.edges[0]?.validationState).toBe("valid");
    expect(checked.edges[0]?.proof).toMatchObject({ sourceUrl: source.canonicalUrl, author: "Example Author", temporalStatus: "post_event", position: { start: 0, end: source.readableText!.length, startLine: 1, endLine: 1 } });
  });
  test("does not count a non-exact model quote as supporting evidence", () => {
    const analysis: Analysis = { id: "analysis:invalid-quote", originalInput: source.readableText!, confirmedClaim: source.readableText!, status: "completed", mode: "live", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "1.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [{ id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "automatic", confidence: 1, metadata: {} }, { id: fragment.id, type: "EVIDENCE_FRAGMENT", label: "Invented quote", createdBy: "automatic", confidence: .7, metadata: {} }], edges: [{ ...edge, evidenceFragmentId: fragment.id }], sources: [source], fragments: [{ ...fragment, exactText: "Invented quote" }], events: [] };
    const checked = validateGraph(analysis);
    expect(checked.edges[0]?.validationState).toBe("invalid");
    expect(checked.evidenceSummary?.status).toBe("INSUFFICIENT");
  });
});

describe("correction audit and export", () => {
  test("retains original relation during manual correction and exports schema version", () => {
    const analysis: Analysis = { id: "analysis:1", originalInput: "Voyager 1 entered interstellar space in 2012.", confirmedClaim: "Voyager 1 entered interstellar space in 2012.", requestedSourceUrl: "https://example.com/article", status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "1.0.0", warnings: [], errors: [], evidenceSummary: { status: "SUPPORTED", supportingCount: 1, refutingCount: 0, independentSourceCount: 1, primarySourceState: "found", unresolvedConflicts: 0, explanation: "Supported." }, nodes: [{ id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "fixture", confidence: 1, metadata: {} }, { id: fragment.id, type: "EVIDENCE_FRAGMENT", label: fragment.exactText, createdBy: "fixture", confidence: 1, metadata: {} }], edges: [edge], sources: [source], fragments: [validateFragment(fragment, source)], events: [] };
    const corrected = applyCorrection(analysis, edge.id, "REFUTES", "Fixture correction"); const exported = toExportJson(corrected); expect(corrected.evidenceSummary?.independentSourceCount).toBe(1); expect(corrected.edges[0]?.originalRelationType).toBe("SUPPORTS"); expect(corrected.edges[0]?.createdBy).toBe("manual"); expect(exported.schema_version).toBe("3.0.0"); expect(exported.requested_source_url).toBe("https://example.com/article"); expect(toProvJsonLd(corrected)["@graph"].length).toBeGreaterThan(2);
  });
});

describe("source independence", () => {
  test("groups identical hashes and counts the declared primary as canonical", () => {
    const duplicate = { ...source, id: "source:2", sourceKind: "secondary" as const, canonicalUrl: "https://example.net/reprint", requestedUrl: "https://example.net/reprint", finalUrl: "https://example.net/reprint", contentHash: "a".repeat(64) };
    const primary = { ...source, contentHash: "a".repeat(64) };
    const lineage = deriveSourceLineage([duplicate, primary]);
    expect(lineage.find((item) => item.sourceId === primary.id)?.relation).toBe("PRIMARY");
    expect(lineage.find((item) => item.sourceId === duplicate.id)?.relation).toBe("DUPLICATE");
  });
  test("detects citation cycles and indirect self-citation through an intermediary", () => {
    const second = { ...source, id: "source:2", requestedUrl: "https://middle.example/article", finalUrl: "https://middle.example/article", canonicalUrl: "https://middle.example/article", domain: "middle.example", organization: "Middle" };
    const third = { ...source, id: "source:3", requestedUrl: "https://example.com/other", finalUrl: "https://example.com/other", canonicalUrl: "https://example.com/other", domain: "example.com" };
    const relation = (id: string, fromNodeId: string, toNodeId: string): GraphEdge => ({ ...edge, id, fromNodeId, toNodeId, relationType: "CITES", evidenceFragmentId: null, validationState: "not_applicable" });
    const findings = analyzeSourceIndependence({ sources: [source, second, third], edges: [relation("a", source.id, second.id), relation("b", second.id, third.id), relation("c", third.id, source.id)] });
    expect(findings.some((finding) => finding.type === "citation_cycle")).toBe(true);
    expect(findings.some((finding) => finding.type === "indirect_self_citation")).toBe(true);
  });
  test("measures Cyrillic text similarity for Russian reprint detection", () => {
    const textA = "Земля совершает один полный оборот вокруг Солнца примерно за триста шестьдесят пять дней.";
    const textB = "Планета Земля совершает один полный оборот вокруг Солнца примерно за триста шестьдесят пять дней.";
    expect(textSimilarity(textA, textB)).toBeGreaterThan(0.72);
    const ruPrimary = { ...source, id: "source:ru-1", readableText: textA, summary: textA };
    const ruReprint = { ...source, id: "source:ru-2", sourceKind: "secondary" as const, canonicalUrl: "https://example.ru/reprint", requestedUrl: "https://example.ru/reprint", finalUrl: "https://example.ru/reprint", readableText: textB, summary: textB };
    const lineage = deriveSourceLineage([ruPrimary, ruReprint]);
    expect(lineage.find((item) => item.sourceId === ruReprint.id)?.relation).toBe("REPRINT");
  });
  test("does not count unavailable sources as independent when lineage is present", () => {
    const unavailable: Source = { ...source, id: "source:unavail", availabilityState: "unavailable", readableText: "" };
    const checked = validateGraph({ id: "analysis:unavail", originalInput: source.readableText!, confirmedClaim: source.readableText!, status: "partial", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [{ id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "fixture", confidence: 1, metadata: {} }], edges: [], sources: [unavailable], fragments: [], events: [], sourceLineage: deriveSourceLineage([unavailable]) });
    expect(checked.evidenceSummary?.independentSourceCount).toBe(0);
  });
  test("escapes pipe characters in markdown report table cells", () => {
    const piped: Source = { ...source, title: "NASA | Voyager Mission" };
    const report = toMarkdownReport({ id: "analysis:md", originalInput: source.readableText!, confirmedClaim: source.readableText!, status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [], edges: [], sources: [piped], fragments: [], events: [] });
    expect(report).toContain("NASA \\| Voyager Mission");
  });
});
