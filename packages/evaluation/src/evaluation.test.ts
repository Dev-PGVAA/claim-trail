import { describe, expect, test } from "bun:test";
import { loadDemoCase } from "@claim/fixtures";
import { evaluateBenchmark, summarizeLatency } from "./index";

describe("reproducible contract suite & evaluation boundaries (Section E)", () => {
  test("verifies all 15 contract fixtures, PROV-LD integrity, and real mechanism checks", () => {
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

    expect(report.negativeResults.find((item) => item.category === "graph_no_help")?.status).toBe("observed");
  });

  test("reports the recorded partial AVeriTeC runs while keeping gold labels sealed", async () => {
    const { averitecSprint: sprint } = evaluateBenchmark();
    const resultsPath = new URL("../../../artifacts/feasibility-sprint/results.json", import.meta.url);
    const results = await Bun.file(resultsPath).json();
    expect(sprint).toMatchObject({ status: "partial", decision: results.decision, labelsSealed: true });
    expect(sprint.cases).toHaveLength(5);
    expect(sprint.cases).toEqual(results.primary.map((item: {
      caseId: string; claim: string; analysisStatus: string;
    }) => ({ id: item.caseId, claim: item.claim, status: item.analysisStatus })));

    for (const phase of ["primary", "diagnostic"] as const) {
      const runs: Array<{ fetchAttempts: unknown[]; sources: unknown[] }> = results[phase];
      expect(sprint[phase]).toEqual({
        fetchAttempts: runs.reduce((total, item) => total + item.fetchAttempts.length, 0),
        usableSnapshots: runs.reduce((total, item) => total + item.sources.length, 0),
      });
    }
    const paired = results.diagnostic.find((item: { caseId: string }) => item.caseId === sprint.pairedComparison.caseId);
    expect(sprint.pairedComparison.indexedAccepted).toBe(paired.indexedAcceptedFragments.length);
    expect(sprint.pairedComparison.verbatimAccepted).toBe(paired.verbatim.filter(
      (item: { fragment?: { validationState: string } }) => item.fragment?.validationState === "valid",
    ).length);
    expect(sprint.cases.every((item) => !("expectedLabel" in item) && !("evidenceUrls" in item))).toBe(true);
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
