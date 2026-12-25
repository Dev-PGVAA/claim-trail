import { describe, expect, test } from "bun:test";
import { loadDemoCase } from "@claim/fixtures";
import { evaluateBenchmark, summarizeLatency } from "./index";

describe("reproducible evaluation", () => {
  test("scores all fixtures and exposes bounded comparison metrics", () => {
    const report = evaluateBenchmark();
    expect(report.caseCount).toBe(15);
    expect(report.sportsSupplementCaseCount).toBe(3);
    expect(report.averitecSprint.cases).toHaveLength(5);
    expect(report.averitecSprint.status).toBe("not-run");
    expect(report.claimTrail.classification.f1).toBe(1);
    expect(report.claimTrail.extraction.f1).toBe(1);
    expect(report.llmOnly.classification.f1).toBeLessThan(1);
    expect(report.llmOnly.extraction.f1).toBeLessThan(1);
    expect(report.variants.provenanceGraph.citationCorrectness).toBe(1);
    expect(report.variants.provenanceGraph.evidenceCoverage).toBe(1);
    expect(report.variants.withoutPrimarySourceSearch.sourceIndependence).toBeLessThan(1);
    expect(report.variants.withoutDeduplication.sourceIndependence).toBeLessThan(1);
    expect(report.variants.provenanceGraph.counterevidenceDiscovery).toBe(1);
    expect(report.negativeResults.find((item) => item.category === "graph_no_help")?.status).toBe("observed");
  });

  test("does not claim a before/after latency result without enough live runs", () => {
    expect(evaluateBenchmark().latency).toMatchObject({ status: "needs-data", minimumSamples: 4, samples: [] });
  });

  test("compares medians only within the dominant provider configuration", () => {
    const sample = (id: string, createdAt: string, durationMs: number, searchProvider = "tavily") => {
      const analysis = loadDemoCase("mariner-4");
      analysis.id = id; analysis.mode = "live"; analysis.createdAt = createdAt;
      analysis.runReport = { ...analysis.runReport!, durationMs, searchProvider, modelProvider: "groq" };
      return analysis;
    };
    const report = summarizeLatency([
      sample("run-1", "2026-01-01T00:00:00.000Z", 1000),
      sample("run-2", "2026-01-02T00:00:00.000Z", 1200),
      sample("run-3", "2026-01-03T00:00:00.000Z", 800),
      sample("run-4", "2026-01-04T00:00:00.000Z", 1000),
      sample("direct-1", "2026-01-05T00:00:00.000Z", 50, "user-supplied-url"),
      sample("direct-2", "2026-01-06T00:00:00.000Z", 60, "user-supplied-url"),
    ]);
    expect(report).toMatchObject({ status: "measured", providerSignature: "tavily + groq", baselineMedianMs: 1100, currentMedianMs: 900 });
  });
});
