import { describe, expect, test } from "bun:test";
import { loadDemoCase } from "@claim/fixtures";
import { evaluateBenchmark, summarizeLatency } from "./index";

describe("reproducible contract suite & evaluation boundaries (Section E)", () => {
  test("verifies all 15 contract fixtures, PROV-LD integrity, real mechanism checks, and sealed AVeriTeC sprint", () => {
    const report = evaluateBenchmark();
    expect(report.caseCount).toBe(15);
    expect(report.sportsSupplementCaseCount).toBe(3);
    expect(report.contractSummary.allPassed).toBe(true);
    expect(report.contractSummary.passedFixtures).toBe(15);
    expect(report.contractSummary.provLinksResolvedFixtures).toBe(15);

    // Real mechanism checks (no hardcoded variant-name scores)
    expect(report.mechanisms.paraphraseGate.testedMutations).toBeGreaterThan(10);
    expect(report.mechanisms.paraphraseGate.rejectionRate).toBe(1);
    expect(report.mechanisms.counterfactualPurity.passed).toBe(true);
    expect(report.mechanisms.gapGuardBlocksFabrication).toBe(true);
    const bridgeComp = report.mechanisms.clusterDeduplication.find((c) => c.id === report.instructionalDemoId)!;
    expect(bridgeComp.argumentGroupsWithDeduplication).toBe(2);
    expect(bridgeComp.argumentGroupsWithoutDeduplication).toBe(3);

    // Blinded AVeriTeC sprint keeps gold labels sealed
    expect(report.averitecSprint.cases).toHaveLength(5);
    expect(report.averitecSprint.status).toBe("not-run");
    expect(report.averitecSprint.labelsSealed).toBe(true);
    expect("expectedLabel" in report.averitecSprint.cases[0]!).toBe(false);

    expect(report.negativeResults.find((item) => item.category === "graph_no_help")?.status).toBe("observed");
  });

  test("does not claim a before/after latency result without enough live runs", () => {
    expect(evaluateBenchmark().latency).toMatchObject({ status: "needs-data", minimumSamples: 4, samples: [] });
  });

  test("compares medians only within the dominant provider configuration", () => {
    const sample = (id: string, createdAt: string, durationMs: number, searchProvider = "searxng") => {
      const analysis = loadDemoCase("mariner-4");
      analysis.id = id; analysis.mode = "live"; analysis.createdAt = createdAt;
      analysis.runReport = { ...analysis.runReport!, durationMs, searchProvider, modelProvider: "groq:openai/gpt-oss-20b" };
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
    expect(report).toMatchObject({ status: "measured", providerSignature: "searxng + groq:openai/gpt-oss-20b", baselineMedianMs: 1100, currentMedianMs: 900 });
  });
});
