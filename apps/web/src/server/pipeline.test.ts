import { describe, expect, test } from "bun:test";
import type { Analysis } from "@claim/core";
import { candidateSources, ensureEvidenceGap } from "./pipeline";

function analysis(): Analysis {
  const createdAt = "2026-08-09T00:00:00.000Z";
  return {
    id: "live:test", originalInput: "The Sun is a planet in the Solar System.", confirmedClaim: "The Sun is a planet in the Solar System.", status: "partial", mode: "live", locale: "en", createdAt, updatedAt: createdAt, pipelineVersion: "1.0.0", warnings: [], errors: [], evidenceSummary: null,
    nodes: [{ id: "claim:test", type: "CLAIM", label: "The Sun is a planet in the Solar System.", createdBy: "automatic", confidence: 1, metadata: {} }], edges: [], sources: [], fragments: [], events: [],
  };
}

describe("ensureEvidenceGap", () => {
  test("adds one truthful missing-evidence relation to an otherwise disconnected claim", () => {
    const current = ensureEvidenceGap(analysis(), "claim:test");
    expect(current.nodes.find((node) => node.type === "MISSING_EVIDENCE")?.label).toBe("No exact quotation passed validation");
    expect(current.edges).toHaveLength(1);
    expect(current.edges[0]).toMatchObject({ relationType: "INSUFFICIENT", toNodeId: "claim:test", evidenceFragmentId: null });
  });

  test("does not duplicate an existing evidence gap", () => {
    const current = ensureEvidenceGap(analysis(), "claim:test");
    ensureEvidenceGap(current, "claim:test");
    expect(current.edges).toHaveLength(1);
  });
});

describe("candidateSources", () => {
  test("uses one supplied public article without calling search", async () => {
    const search = { identifier: "test-search", search: async () => { throw new Error("search should be skipped"); } };
    await expect(candidateSources("Земля совершает один оборот вокруг Солнца примерно за 365 дней.", "https://example.com/ru/article", search)).resolves.toEqual([
      { url: "https://example.com/ru/article", title: "example.com", rank: 1, snippet: "User-supplied public article" },
    ]);
  });

  test("preserves provider search when no article URL is supplied", async () => {
    const results = [{ url: "https://example.org/result", title: "Result", rank: 1, snippet: "Snippet" }];
    const search = { identifier: "test-search", search: async () => results };
    await expect(candidateSources("A sufficiently long public factual claim.", null, search)).resolves.toBe(results);
  });
});
