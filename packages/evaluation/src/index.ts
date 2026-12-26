import {
  applyCorrection,
  calculateEvidenceSummary,
  simulateWithoutSourceGroup,
  toProvJsonLd,
  validateFragment,
  validateProvJsonLd,
  type Analysis,
  type RelationType,
} from "@claim/core";
import { demoCases, instructionalDemoCase, loadDemoCase, loadInstructionalDemoCase, type DemoCase } from "@claim/fixtures";
import { averitecSprint } from "./averitec-sprint";

export const BENCHMARK_VERSION = "contract-suite-3.1.0";
const evidenceRelations = new Set<RelationType>(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"]);

const unique = <T>(values: T[]) => [...new Set(values)];

export type FixtureContractResult = {
  id: string;
  title: string;
  status: string;
  expectedStatus: string;
  nodeCount: number;
  expectedNodes: number;
  primaryState: string;
  expectedPrimary: string;
  evidenceRelations: RelationType[];
  validFragments: number;
  provValid: boolean;
  passed: boolean;
};

function checkFixtureContract(item: DemoCase): FixtureContractResult {
  const analysis = loadDemoCase(item.id);
  const actualRelations = unique(
    analysis.edges
      .filter((edge) => evidenceRelations.has(edge.relationType) && edge.validationState !== "invalid")
      .map((edge) => edge.relationType),
  );
  const expectedEvidenceRelations = unique(
    item.expected.edges.filter((rel): rel is RelationType => evidenceRelations.has(rel)),
  );
  const relationsMatch =
    actualRelations.length === expectedEvidenceRelations.length &&
    expectedEvidenceRelations.every((rel) => actualRelations.includes(rel));
  const provValid = validateProvJsonLd(toProvJsonLd(analysis)).ok;
  const noInvalidEdges = !analysis.edges.some((edge) => edge.validationState === "invalid");
  const passed =
    analysis.evidenceSummary?.status === item.status &&
    analysis.nodes.length === item.expected.nodes &&
    analysis.evidenceSummary?.primarySourceState === item.expected.primary &&
    relationsMatch &&
    noInvalidEdges &&
    provValid;

  return {
    id: item.id,
    title: item.title,
    status: analysis.evidenceSummary?.status ?? "INSUFFICIENT",
    expectedStatus: item.status,
    nodeCount: analysis.nodes.length,
    expectedNodes: item.expected.nodes,
    primaryState: analysis.evidenceSummary?.primarySourceState ?? "unknown",
    expectedPrimary: item.expected.primary,
    evidenceRelations: actualRelations,
    validFragments: analysis.fragments.filter((fragment) => fragment.validationState === "valid").length,
    provValid,
    passed,
  };
}

/**
 * Controlled algorithmic mechanism checks: runs genuinely different algorithm paths
 * on the exact same inputs (never hardcoded by variant name and never presented as a live LLM benchmark).
 */
function runMechanismChecks() {
  // 1. Exact-quote gate ON vs bypassed on deliberate paraphrases & altered numbers
  let testedFragments = 0;
  let rejectedByGate = 0;
  for (const item of demoCases) {
    const analysis = loadDemoCase(item.id);
    for (const fragment of analysis.fragments) {
      const source = analysis.sources.find((s) => s.id === fragment.sourceId);
      if (!source) continue;
      testedFragments += 1;
      const mutated = {
        ...fragment,
        position: null,
        exactText: `Paraphrased summary: ${fragment.exactText.replace(/\b\d+\b/, "99999")}`,
      };
      const checked = validateFragment(mutated, source);
      if (checked.validationState === "invalid") rejectedByGate += 1;
    }
  }

  // 2. Source-cluster deduplication ON vs raw unclustered publication count on copy/derived scenarios
  const copyCaseIds = ["hubble-duplicate", "gps-derived", instructionalDemoCase.id];
  const clusterComparisons = copyCaseIds.map((id) => {
    const analysis = loadDemoCase(id);
    const withClustering = calculateEvidenceSummary(analysis);
    // Run the exact same summary function with lineage AND copy edges stripped to measure raw unclustered count
    const withoutClusteringAnalysis: Analysis = {
      ...analysis,
      sourceLineage: [],
      edges: analysis.edges.filter((edge) => edge.relationType !== "DUPLICATES" && edge.relationType !== "DERIVED_FROM"),
    };
    const withoutClustering = calculateEvidenceSummary(withoutClusteringAnalysis);
    return {
      id,
      title: id === instructionalDemoCase.id ? instructionalDemoCase.title : (demoCases.find((c) => c.id === id)?.title ?? id),
      loadedSources: withClustering.fetchedSourceCount ?? analysis.sources.length,
      availableGroupsWithDeduplication: withClustering.availableClusterCount ?? 0,
      availableGroupsWithoutDeduplication: withoutClustering.availableClusterCount ?? 0,
      argumentGroupsWithDeduplication: withClustering.independentSourceCount,
      argumentGroupsWithoutDeduplication: withoutClustering.independentSourceCount,
    };
  });

  // 3. Pure counterfactual check on instructional demo (must not mutate original)
  const instructional = loadInstructionalDemoCase();
  const snapshotBefore = JSON.stringify(instructional);
  const withoutCopies = simulateWithoutSourceGroup(instructional, instructional.sources[1]!.id);
  const withoutPostponement = simulateWithoutSourceGroup(instructional, instructional.sources[2]!.id);
  const counterfactualPassed = Boolean(
    withoutCopies &&
    withoutCopies.excludedSourceIds.length === 2 &&
    withoutCopies.baseline.status === "MIXED" &&
    withoutCopies.withoutGroup.status === "REFUTED" &&
    withoutPostponement &&
    withoutPostponement.withoutGroup.status === "SUPPORTED" &&
    JSON.stringify(instructional) === snapshotBefore,
  );

  // 4. Gap correction guard (forbids turning fragment-less INSUFFICIENT edge into SUPPORTS/REFUTES)
  const gapFixture = loadDemoCase("unknown-radio");
  const gapEdge = gapFixture.edges.find((e) => e.relationType === "INSUFFICIENT");
  let gapGuardBlocksFabrication = false;
  if (gapEdge) {
    try {
      applyCorrection(gapFixture, gapEdge.id, "SUPPORTS", "Attempted override");
    } catch {
      gapGuardBlocksFabrication = true;
    }
  }

  return {
    scope: "Controlled offline mechanism checks running real code paths on stored snapshots; NOT an empirical live-LLM benchmark.",
    paraphraseGate: {
      testedMutations: testedFragments,
      rejectedByGate,
      admittedWithoutGate: testedFragments,
      rejectionRate: testedFragments ? rejectedByGate / testedFragments : 1,
    },
    clusterDeduplication: clusterComparisons,
    counterfactualPurity: {
      demoId: instructional.id,
      passed: counterfactualPassed,
      baselineStatus: withoutCopies?.baseline.status ?? "INSUFFICIENT",
      withoutCopyGroupStatus: withoutCopies?.withoutGroup.status ?? "INSUFFICIENT",
      withoutConflictSourceStatus: withoutPostponement?.withoutGroup.status ?? "INSUFFICIENT",
    },
    gapGuardBlocksFabrication,
  };
}

function negativeResults(analyses: Analysis[]) {
  const groq = analyses.filter((analysis) => analysis.errors.some((error) => /groq|structured model|провайдер модели/i.test(error))).map((analysis) => analysis.id);
  const searchErrors = analyses.filter((analysis) => analysis.errors.some((error) => /searxng|tavily|search provider|провайдер поиска/i.test(error))).map((analysis) => analysis.id);
  return [
    { category: "broken_links", status: "observed", caseIds: ["unavailable-primary"], note: "The fixture preserves an unavailable primary-source failure instead of inventing evidence." },
    { category: "paywalls", status: "not_observed", caseIds: [], note: "Paywalls remain a documented retrieval limitation; no fixture claims a bypass." },
    { category: "ambiguous_claims", status: "observed", caseIds: ["amazon-length", "supplement-citrulline"], note: "Ambiguous or underdetermined claims remain INSUFFICIENT." },
    { category: "incorrect_attribution", status: "not_observed", caseIds: [], note: "The contract can store unknown attribution; an independently labelled attribution-error case is still needed." },
    { category: "missing_primary_source", status: "observed", caseIds: ["unknown-radio"], note: "The graph records a missing primary source explicitly." },
    { category: "groq_errors", status: groq.length ? "observed" : "not_run", caseIds: groq, note: "Only persisted live-run errors are counted; fixture runs do not simulate Groq performance." },
    { category: "tavily_errors", status: searchErrors.length ? "observed" : "not_run", caseIds: searchErrors, note: "Only persisted live-run search errors (SearXNG/Tavily) are counted; fixture runs do not simulate live search." },
    { category: "graph_no_help", status: "observed", caseIds: ["unknown-radio"], note: "When no usable evidence exists, the graph exposes the gap but cannot resolve the claim." },
  ] as const;
}

export const caseStudies = [
  { slug: "true", fixtureId: "mariner-4", verdict: "SUPPORTED", title: "Истинное: первые крупные планы Марса" },
  { slug: "false", fixtureId: "sun-planet", verdict: "REFUTED", title: "Ложное: Солнце — планета" },
  { slug: "disputed", fixtureId: "pluto-planets", verdict: "MIXED", title: "Спорное: классификация Плутона" },
  { slug: "what-if", fixtureId: instructionalDemoCase.id, verdict: "MIXED", title: "Учебный пример: дата открытия северного моста" },
] as const;

const median = (values: number[]) => {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function summarizeLatency(analyses: Analysis[]) {
  const allSamples = analyses
    .filter((analysis) => analysis.mode === "live" && analysis.runReport && analysis.runReport.durationMs > 0)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    .map((analysis) => ({
      id: analysis.id,
      createdAt: analysis.createdAt,
      durationMs: analysis.runReport!.durationMs,
      searchProvider: analysis.runReport!.searchProvider,
      modelProvider: analysis.runReport!.modelProvider,
    }));
  const signatureCounts = new Map<string, number>();
  for (const sample of allSamples) {
    const signature = `${sample.searchProvider} + ${sample.modelProvider}`;
    signatureCounts.set(signature, (signatureCounts.get(signature) ?? 0) + 1);
  }
  const providerSignature = [...signatureCounts].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
  const samples = providerSignature ? allSamples.filter((sample) => `${sample.searchProvider} + ${sample.modelProvider}` === providerSignature) : [];
  if (samples.length < 4) return { status: "needs-data" as const, minimumSamples: 4, providerSignature, samples, baselineMedianMs: null, currentMedianMs: null, changePercent: null };
  const split = Math.floor(samples.length / 2);
  const baselineMedianMs = median(samples.slice(0, split).map((sample) => sample.durationMs));
  const currentMedianMs = median(samples.slice(split).map((sample) => sample.durationMs));
  return { status: "measured" as const, minimumSamples: 4, providerSignature, samples, baselineMedianMs, currentMedianMs, changePercent: ((currentMedianMs - baselineMedianMs) / baselineMedianMs) * 100 };
}

export function evaluateBenchmark(analyses: Analysis[] = []) {
  const cases = demoCases.map(checkFixtureContract);
  const passedCount = cases.filter((item) => item.passed).length;
  const provResolvedCount = cases.filter((item) => item.provValid).length;
  const mechanisms = runMechanismChecks();

  return {
    benchmarkVersion: BENCHMARK_VERSION,
    caseCount: cases.length,
    instructionalDemoId: instructionalDemoCase.id,
    scope: "Separated into (1) offline contract checks on 15 stored fixtures, (2) controlled mechanism illustrations on real code paths, and (3) live measurements. Offline contract passes do not measure open-web accuracy or compare against a live LLM.",
    contractSummary: {
      totalFixtures: cases.length,
      passedFixtures: passedCount,
      provLinksResolvedFixtures: provResolvedCount,
      allPassed: passedCount === cases.length && provResolvedCount === cases.length && mechanisms.counterfactualPurity.passed && mechanisms.gapGuardBlocksFabrication,
    },
    mechanisms,
    cases,
    sportsSupplementCaseCount: demoCases.filter((item) => item.category === "Sports supplements").length,
    averitecSprint,
    latency: summarizeLatency(analyses),
    negativeResults: negativeResults(analyses),
    expansionTarget: {
      current: cases.length,
      next: "Repeat the paired run with working retrieval and identical visible passages before scaling to independently annotated live claims",
      averitecStatus: averitecSprint.status,
    },
  };
}

export { averitecSprint } from "./averitec-sprint";
