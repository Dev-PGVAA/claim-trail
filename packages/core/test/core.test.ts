import { describe, expect, test } from "bun:test";
import {
  analyzeSensitivity,
  analyzeSourceIndependence,
  applyCorrection,
  calculateEvidenceSummary,
  decomposeClaim,
  deriveSourceLineage,
  isBlockedNetworkAddress,
  locateFragment,
  normalizeClaim,
  revertCorrection,
  safePublicUrl,
  simulateWithoutSourceGroup,
  simulateWithoutSourceGroups,
  textSimilarity,
  toExportJson,
  toMarkdownReport,
  toProvJsonLd,
  validateEvidenceEdges,
  validateFragment,
  validateGraph,
  validateProvJsonLd,
  type Analysis,
  type EvidenceFragment,
  type GraphEdge,
  type Source,
} from "../src";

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

describe("citation gate (A2 verbatim guarantee)", () => {
  test("marks exact stored text valid and blocks a support edge with a missing citation", () => {
    const valid = validateFragment(fragment, source);
    expect(valid.validationState).toBe("valid");
    expect(valid.matchMethod).toBe("exact");
    const invalidEdges = validateEvidenceEdges([{ ...edge, evidenceFragmentId: null }], [valid]);
    expect(invalidEdges[0]?.validationState).toBe("invalid");
  });

  test("rejects whitespace-only or meaningless short strings", () => {
    expect(validateFragment({ ...fragment, exactText: " " }, source).validationState).toBe("invalid");
    expect(validateFragment({ ...fragment, exactText: "..." }, source).validationState).toBe("invalid");
    expect(validateFragment({ ...fragment, exactText: "a" }, source).validationState).toBe("invalid");
  });

  test("rewrites exactText to verbatim source.readableText.slice(start, end) on whitespace/case match and syncs node & proof", () => {
    const text = "Intro line.\n  Креатин\n  повышает   результативность  в коротких подходах на 10–20%.";
    const src: Source = { ...source, readableText: text, summary: text };
    const candidateFrag: EvidenceFragment = {
      ...fragment,
      exactText: "креатин повышает результативность в коротких подходах на 10–20%.",
    };
    const validated = validateFragment(candidateFrag, src);
    expect(validated.validationState).toBe("valid");
    expect(validated.matchMethod).toBe("normalized_whitespace_case");
    expect(validated.position).not.toBeNull();
    expect(validated.exactText).toBe(text.slice(validated.position!.start, validated.position!.end));
    expect(validated.exactText).toBe("Креатин\n  повышает   результативность  в коротких подходах на 10–20%.");

    const checked = validateGraph({
      id: "analysis:sync", originalInput: text, confirmedClaim: "Креатин повышает результативность в коротких подходах.",
      status: "completed", mode: "live", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.1.0",
      warnings: [], errors: [], evidenceSummary: null,
      nodes: [
        { id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "automatic", confidence: 1, metadata: {} },
        { id: src.id, type: "PUBLICATION", label: "Source", createdBy: "automatic", confidence: 1, metadata: { sourceId: src.id } },
        { id: fragment.id, type: "EVIDENCE_FRAGMENT", label: candidateFrag.exactText, createdBy: "automatic", confidence: 1, metadata: { sourceId: src.id } },
      ],
      edges: [edge], sources: [src], fragments: [candidateFrag], events: [],
    });
    const fragNode = checked.nodes.find((n) => n.id === fragment.id);
    expect(fragNode?.label).toBe(validated.exactText);
    expect(checked.edges[0]?.proof?.exactText).toBe(validated.exactText);
    expect(checked.edges[0]?.proof?.matchMethod).toBe("normalized_whitespace_case");
  });

  test("handles repeated phrases with preferredRange, composite Unicode, numbers, and negations without fuzzy corruption", () => {
    const repeated = "Context one. Creatine improves sprint output. Context two. Creatine improves sprint output. End.";
    const secondStart = repeated.lastIndexOf("Creatine improves sprint output.");
    const secondLoc = locateFragment(repeated, "Creatine improves sprint output.", { start: secondStart, end: secondStart + "Creatine improves sprint output.".length });
    expect(secondLoc?.position.start).toBe(secondStart);

    // Composite Unicode (NFD e + combining acute accent) and multi-unit lowercase İ (U+0130 -> i + U+0307)
    const composite = "Prefix İ report on cafe\u0301 says water boils at 100 degrees and not 80 degrees.";
    const compLoc = locateFragment(composite, "İ REPORT ON café says water boils at 100 degrees");
    expect(compLoc).not.toBeNull();
    expect(compLoc!.exactText).toBe(composite.slice(compLoc!.position.start, compLoc!.position.end));
    expect(compLoc!.exactText).toBe("İ report on cafe\u0301 says water boils at 100 degrees");

    // Must not split a combining grapheme or match altered numbers/negations/skipped words
    expect(locateFragment("cafe\u0301 is open", "cafe")).toBeNull();
    expect(locateFragment(composite, "water boils at 80 degrees")).toBeNull();
    expect(locateFragment(composite, "water boils at 100 degrees and 80 degrees")).toBeNull();
  });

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
    expect(checked.evidenceSummary?.independentSourceCount).toBe(0);
  });
});

describe("correction audit, PROV-LD integrity, and export (A6 & E2)", () => {
  test("preserves fixture author & original explanation during manual correction, restores on revert, and exports valid PROV-LD & Markdown", () => {
    const fixtureEdge: GraphEdge = { ...edge, createdBy: "fixture" };
    const analysis: Analysis = {
      id: "analysis:1", originalInput: "Voyager 1 entered interstellar space in 2012.", confirmedClaim: "Voyager 1 entered interstellar space in 2012.",
      requestedSourceUrl: "https://example.com/article", status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "1.0.0",
      warnings: [], errors: [], evidenceSummary: null,
      nodes: [
        { id: "claim:1", type: "CLAIM", label: "Voyager 1 entered interstellar space in 2012.", createdBy: "fixture", confidence: 1, metadata: {} },
        { id: source.id, type: "PRIMARY_SOURCE", label: "Example", createdBy: "fixture", confidence: 1, metadata: { sourceId: source.id } },
        { id: fragment.id, type: "EVIDENCE_FRAGMENT", label: fragment.exactText, createdBy: "fixture", confidence: 1, metadata: { sourceId: source.id } },
      ],
      edges: [
        { id: "edge:quotes", fromNodeId: fragment.id, toNodeId: source.id, relationType: "QUOTES", explanation: "Quotes source.", confidence: 1, evidenceFragmentId: fragment.id, createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        fixtureEdge,
      ],
      sources: [source], fragments: [validateFragment(fragment, source)], events: [],
    };
    const corrected = applyCorrection(analysis, edge.id, "REFUTES", "Reviewed context carefully");
    const correctedEdge = corrected.edges.find((item) => item.id === edge.id)!;
    expect(corrected.evidenceSummary?.independentSourceCount).toBe(1);
    expect(correctedEdge.originalRelationType).toBe("SUPPORTS");
    expect(correctedEdge.originalCreatedBy).toBe("fixture");
    expect(correctedEdge.originalExplanation).toBe("Exact source text matches the fixture.");
    expect(correctedEdge.explanation).toBe("Reviewed context carefully");
    expect(correctedEdge.createdBy).toBe("manual");
    expect(correctedEdge.note).toBe("Reviewed context carefully");

    const exported = toExportJson(corrected);
    expect(exported.schema_version).toBe("3.0.0");
    expect(exported.requested_source_url).toBe("https://example.com/article");

    const prov = toProvJsonLd(corrected);
    expect(validateProvJsonLd(prov)).toEqual({ ok: true, unresolvedIds: [] });

    const md = toMarkdownReport(corrected);
    expect(md).toContain("## Evidence arguments");
    expect(md).toContain("## Structural provenance links");
    expect(md).toContain("Manual note: Reviewed context carefully");

    const reverted = revertCorrection(corrected, edge.id);
    const revertedEdge = reverted.edges.find((item) => item.id === edge.id)!;
    expect(revertedEdge.relationType).toBe("SUPPORTS");
    expect(revertedEdge.createdBy).toBe("fixture");
    expect(revertedEdge.explanation).toBe("Exact source text matches the fixture.");
    expect(revertedEdge.originalRelationType).toBeNull();
    expect(revertedEdge.note).toBeNull();
  });

  test("forbids turning a missing-evidence gap without a confirmed fragment into SUPPORTS or REFUTES", () => {
    const gapAnalysis = validateGraph({
      id: "analysis:gap", originalInput: "An unverified claim about history.", confirmedClaim: "An unverified claim about history.",
      status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.1.0",
      warnings: [], errors: [], evidenceSummary: null,
      nodes: [
        { id: "claim:gap", type: "CLAIM", label: "An unverified claim about history.", createdBy: "fixture", confidence: 1, metadata: {} },
        { id: "missing:gap", type: "MISSING_EVIDENCE", label: "No verified fragment found", createdBy: "fixture", confidence: 1, metadata: {} },
      ],
      edges: [
        { id: "edge:gap", fromNodeId: "missing:gap", toNodeId: "claim:gap", relationType: "INSUFFICIENT", explanation: "No quote.", confidence: 1, evidenceFragmentId: null, createdBy: "fixture", validationState: "not_applicable", originalRelationType: null, note: null },
      ],
      sources: [], fragments: [], events: [],
    });
    expect(() => applyCorrection(gapAnalysis, "edge:gap", "SUPPORTS", "Force support")).toThrow(/without a validated quotation/i);
    expect(() => applyCorrection(gapAnalysis, "edge:gap", "REFUTES", "Force refute")).toThrow(/without a validated quotation/i);
  });
});

describe("source independence & unified summary (A1, A4 & C)", () => {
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

  test("distinguishes Cyrillic DUPLICATE (>=0.90), REPRINT (0.72..0.90), and INDEPENDENT (<0.72)", () => {
    // 12/13 ≈ 0.923 >= 0.90 -> DUPLICATE
    const textA = "Земля совершает один полный оборот вокруг Солнца примерно за триста шестьдесят пять дней.";
    const textDup = "Планета Земля совершает один полный оборот вокруг Солнца примерно за триста шестьдесят пять дней.";
    expect(textSimilarity(textA, textDup)).toBeGreaterThanOrEqual(0.9);
    const ruPrimary = { ...source, id: "source:ru-1", readableText: textA, summary: textA };
    const ruDuplicate = { ...source, id: "source:ru-2", sourceKind: "secondary" as const, canonicalUrl: "https://example.ru/dup", requestedUrl: "https://example.ru/dup", finalUrl: "https://example.ru/dup", readableText: textDup, summary: textDup };
    expect(deriveSourceLineage([ruPrimary, ruDuplicate]).find((item) => item.sourceId === ruDuplicate.id)?.relation).toBe("DUPLICATE");

    // 12/15 = 0.80 (0.72 <= 0.80 < 0.90) -> REPRINT
    const textReprint = "Планета Земля совершает один полный оборот вокруг Солнца примерно за триста шестьдесят пять дней. Годовой цикл.";
    const reprintSim = textSimilarity(textA, textReprint);
    expect(reprintSim).toBeGreaterThanOrEqual(0.72);
    expect(reprintSim).toBeLessThan(0.9);
    const ruReprint = { ...source, id: "source:ru-3", sourceKind: "secondary" as const, canonicalUrl: "https://example.ru/reprint", requestedUrl: "https://example.ru/reprint", finalUrl: "https://example.ru/reprint", readableText: textReprint, summary: textReprint };
    expect(deriveSourceLineage([ruPrimary, ruReprint]).find((item) => item.sourceId === ruReprint.id)?.relation).toBe("REPRINT");

    // Boundary checks: exact 0.72 -> REPRINT, < 0.72 -> INDEPENDENT, exact 0.90 -> DUPLICATE
    const baseTen = "alpha1 beta1 gamma1 delta1 epsilon1 zeta1 eta11 theta1 iota1 kappa1";
    const nineOfTen = "alpha1 beta1 gamma1 delta1 epsilon1 zeta1 eta11 theta1 iota1"; // 9/10 = 0.90
    expect(textSimilarity(baseTen, nineOfTen)).toBeCloseTo(0.9, 5);
    const sBase = { ...source, id: "s:base", readableText: baseTen, summary: baseTen };
    const sExact90 = { ...source, id: "s:90", sourceKind: "secondary" as const, canonicalUrl: "https://example.org/90", requestedUrl: "https://example.org/90", finalUrl: "https://example.org/90", readableText: nineOfTen, summary: nineOfTen };
    expect(deriveSourceLineage([sBase, sExact90]).find((item) => item.sourceId === "s:90")?.relation).toBe("DUPLICATE");

    const base25 = Array.from({ length: 25 }, (_, i) => `token${String(i).padStart(2, "0")}`).join(" ");
    const exact18of25 = Array.from({ length: 18 }, (_, i) => `token${String(i).padStart(2, "0")}`).join(" "); // 18/25 = 0.72
    const under17of25 = Array.from({ length: 17 }, (_, i) => `token${String(i).padStart(2, "0")}`).join(" "); // 17/25 = 0.68
    expect(textSimilarity(base25, exact18of25)).toBeCloseTo(0.72, 5);
    expect(textSimilarity(base25, under17of25)).toBeLessThan(0.72);
    const s25 = { ...source, id: "s:25", readableText: base25, summary: base25 };
    const s72 = { ...source, id: "s:72", sourceKind: "secondary" as const, canonicalUrl: "https://example.org/72", requestedUrl: "https://example.org/72", finalUrl: "https://example.org/72", readableText: exact18of25, summary: exact18of25 };
    const s68 = { ...source, id: "s:68", sourceKind: "secondary" as const, canonicalUrl: "https://example.org/68", requestedUrl: "https://example.org/68", finalUrl: "https://example.org/68", readableText: under17of25, summary: under17of25 };
    expect(deriveSourceLineage([s25, s72]).find((item) => item.sourceId === "s:72")?.relation).toBe("REPRINT");
    expect(deriveSourceLineage([s25, s68]).find((item) => item.sourceId === "s:68")?.relation).toBe("INDEPENDENT");
  });

  test("returns 0 argument groups when available sources exist without SUPPORTS/REFUTES arguments", () => {
    const checked = validateGraph({
      id: "analysis:no-args", originalInput: source.readableText!, confirmedClaim: source.readableText!,
      status: "completed", mode: "live", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.1.0",
      warnings: [], errors: [], evidenceSummary: null,
      nodes: [
        { id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "automatic", confidence: 1, metadata: {} },
        { id: source.id, type: "PUBLICATION", label: "Source", createdBy: "automatic", confidence: 1, metadata: { sourceId: source.id } },
      ],
      edges: [], sources: [source], fragments: [], events: [], sourceLineage: deriveSourceLineage([source]),
    });
    expect(checked.evidenceSummary?.fetchedSourceCount).toBe(1);
    expect(checked.evidenceSummary?.availableClusterCount).toBe(1);
    expect(checked.evidenceSummary?.independentSourceCount).toBe(0);
    expect(checked.evidenceSummary?.status).toBe("INSUFFICIENT");
  });

  test("does not count unavailable sources as independent when lineage is present", () => {
    const unavailable: Source = { ...source, id: "source:unavail", availabilityState: "unavailable", readableText: "" };
    const checked = validateGraph({ id: "analysis:unavail", originalInput: source.readableText!, confirmedClaim: source.readableText!, status: "partial", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [{ id: "claim:1", type: "CLAIM", label: "Claim", createdBy: "fixture", confidence: 1, metadata: {} }], edges: [], sources: [unavailable], fragments: [], events: [], sourceLineage: deriveSourceLineage([unavailable]) });
    expect(checked.evidenceSummary?.independentSourceCount).toBe(0);
  });

  test("pure counterfactual simulation excludes whole copy clusters and never mutates original analysis", () => {
    const text1 = "The North Bridge opens to pedestrians on Friday October 16 at 09:00 after safety tests.";
    const text3 = "Transit update: North Bridge opening is postponed from Friday October 16 to Monday October 19 at 09:00.";
    const s1: Source = { ...source, id: "s:1", sourceKind: "primary", canonicalUrl: "https://bulletin.example.test/1", requestedUrl: "https://bulletin.example.test/1", finalUrl: "https://bulletin.example.test/1", domain: "bulletin.example.test", title: "Bulletin", readableText: text1, summary: text1, contentHash: "1".repeat(64) };
    const s2: Source = { ...source, id: "s:2", sourceKind: "secondary", canonicalUrl: "https://wire.example.test/2", requestedUrl: "https://wire.example.test/2", finalUrl: "https://wire.example.test/2", domain: "wire.example.test", title: "Wire Copy", readableText: text1, summary: text1, contentHash: "1".repeat(64) };
    const s3: Source = { ...source, id: "s:3", sourceKind: "primary", canonicalUrl: "https://transit.example.test/3", requestedUrl: "https://transit.example.test/3", finalUrl: "https://transit.example.test/3", domain: "transit.example.test", title: "Transit Notice", readableText: text3, summary: text3, contentHash: "3".repeat(64) };
    const base = validateGraph({
      id: "analysis:cf", originalInput: "North Bridge opens Friday October 16.", confirmedClaim: "North Bridge opens Friday October 16.",
      status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.1.0",
      warnings: [], errors: [], evidenceSummary: null,
      nodes: [
        { id: "c:1", type: "CLAIM", label: "North Bridge opens Friday October 16.", createdBy: "fixture", confidence: 1, metadata: {} },
        { id: "s:1", type: "PRIMARY_SOURCE", label: "Bulletin", createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:1" } },
        { id: "s:2", type: "PUBLICATION", label: "Wire Copy", createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:2" } },
        { id: "s:3", type: "PRIMARY_SOURCE", label: "Transit Notice", createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:3" } },
        { id: "f:1", type: "EVIDENCE_FRAGMENT", label: text1, createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:1" } },
        { id: "f:2", type: "EVIDENCE_FRAGMENT", label: text1, createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:2" } },
        { id: "f:3", type: "EVIDENCE_FRAGMENT", label: text3, createdBy: "fixture", confidence: 1, metadata: { sourceId: "s:3" } },
      ],
      edges: [
        { id: "q:1", fromNodeId: "f:1", toNodeId: "s:1", relationType: "QUOTES", explanation: "Quotes", confidence: 1, evidenceFragmentId: "f:1", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        { id: "q:2", fromNodeId: "f:2", toNodeId: "s:2", relationType: "QUOTES", explanation: "Quotes", confidence: 1, evidenceFragmentId: "f:2", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        { id: "q:3", fromNodeId: "f:3", toNodeId: "s:3", relationType: "QUOTES", explanation: "Quotes", confidence: 1, evidenceFragmentId: "f:3", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        { id: "e:1", fromNodeId: "f:1", toNodeId: "c:1", relationType: "SUPPORTS", explanation: "Friday", confidence: 1, evidenceFragmentId: "f:1", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        { id: "e:2", fromNodeId: "f:2", toNodeId: "c:1", relationType: "SUPPORTS", explanation: "Copy of Friday", confidence: 1, evidenceFragmentId: "f:2", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
        { id: "e:3", fromNodeId: "f:3", toNodeId: "c:1", relationType: "REFUTES", explanation: "Postponed", confidence: 1, evidenceFragmentId: "f:3", createdBy: "fixture", validationState: "valid", originalRelationType: null, note: null },
      ],
      sources: [s1, s2, s3],
      fragments: [
        { id: "f:1", sourceId: "s:1", exactText: text1, prefix: "", suffix: "", validationState: "valid", explanation: null },
        { id: "f:2", sourceId: "s:2", exactText: text1, prefix: "", suffix: "", validationState: "valid", explanation: null },
        { id: "f:3", sourceId: "s:3", exactText: text3, prefix: "", suffix: "", validationState: "valid", explanation: null },
      ],
      sourceLineage: deriveSourceLineage([s1, s2, s3]),
      events: [],
    });
    const beforeJson = JSON.stringify(base);
    expect(calculateEvidenceSummary(base)).toMatchObject({ status: "MIXED", independentSourceCount: 2, availableClusterCount: 2 });

    // Exclude copy cluster via s:2 -> removes both s:1 and s:2 -> REFUTED
    const withoutCopies = simulateWithoutSourceGroup(base, "s:2")!;
    expect(withoutCopies.excludedSourceIds.sort()).toEqual(["s:1", "s:2"]);
    expect(withoutCopies.baseline.status).toBe("MIXED");
    expect(withoutCopies.withoutGroup.status).toBe("REFUTED");
    expect(withoutCopies.withoutGroup.independentSourceCount).toBe(1);
    expect(withoutCopies.remainingArguments).toHaveLength(1);
    expect(withoutCopies.remainingArguments[0]?.sourceId).toBe("s:3");

    // Exclude transit notice -> SUPPORTED (1 cluster)
    const withoutTransit = simulateWithoutSourceGroup(base, "s:3")!;
    expect(withoutTransit.withoutGroup.status).toBe("SUPPORTED");
    expect(withoutTransit.withoutGroup.independentSourceCount).toBe(1);

    // Multi-group exclusion (both clusters) -> INSUFFICIENT (0 groups)
    const withoutBoth = simulateWithoutSourceGroups(base, ["s:2", "s:3"])!;
    expect(withoutBoth.clusterIds).toHaveLength(2);
    expect(withoutBoth.withoutGroup.status).toBe("INSUFFICIENT");
    expect(withoutBoth.withoutGroup.independentSourceCount).toBe(0);

    // Automatic fragility diagnosis identifies both flipping clusters
    const diagnosis = analyzeSensitivity(base);
    expect(diagnosis.fragile).toBe(true);
    expect(diagnosis.minFlipCount).toBe(1);
    expect(diagnosis.flippingClusters).toHaveLength(2);
    expect(diagnosis.secondaryOnly).toBe(false);

    // Original analysis untouched
    expect(JSON.stringify(base)).toBe(beforeJson);
  });

  test("escapes pipe characters in markdown report table cells", () => {
    const piped: Source = { ...source, title: "NASA | Voyager Mission" };
    const report = toMarkdownReport({ id: "analysis:md", originalInput: source.readableText!, confirmedClaim: source.readableText!, status: "completed", mode: "demo", createdAt: source.retrievedAt, updatedAt: source.retrievedAt, pipelineVersion: "3.0.0", warnings: [], errors: [], evidenceSummary: null, nodes: [], edges: [], sources: [piped], fragments: [], events: [] });
    expect(report).toContain("NASA \\| Voyager Mission");
  });
});
