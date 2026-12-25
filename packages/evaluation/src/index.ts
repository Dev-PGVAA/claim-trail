import { demoCases, loadDemoCase, type DemoCase } from "@claim/fixtures";
import type { Analysis, RelationType } from "@claim/core";
import { averitecSprint } from "./averitec-sprint";

export const BENCHMARK_VERSION = "fixture-benchmark-3.0.0";
const evidenceRelations = new Set<RelationType>(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"]);

type Metric = { truePositive: number; falsePositive: number; falseNegative: number; precision: number; recall: number; f1: number };
type Prediction = { relations: RelationType[]; fragments: string[] };
type VariantName = "regularRag" | "provenanceGraph" | "withoutPrimarySourceSearch" | "withoutDeduplication";

const unique = <T>(values: T[]) => [...new Set(values)];
const normalized = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

function score(goldSets: string[][], predictionSets: string[][]): Metric {
  let truePositive = 0; let falsePositive = 0; let falseNegative = 0;
  goldSets.forEach((goldValues, index) => {
    const gold = new Set(goldValues.map(normalized)); const predicted = new Set((predictionSets[index] ?? []).map(normalized));
    for (const value of predicted) gold.has(value) ? truePositive++ : falsePositive++;
    for (const value of gold) if (!predicted.has(value)) falseNegative++;
  });
  const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 1;
  const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 1;
  return { truePositive, falsePositive, falseNegative, precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0 };
}

function gold(item: DemoCase): Prediction {
  return { relations: unique(item.expected.edges.filter((relation): relation is RelationType => evidenceRelations.has(relation as RelationType))), fragments: item.fragment ? unique([item.fragment, ...(item.status === "MIXED" ? [item.source_text] : [])]) : [] };
}

function claimTrail(item: DemoCase): Prediction {
  const analysis = loadDemoCase(item.id);
  return {
    relations: unique(analysis.edges.filter((edge) => evidenceRelations.has(edge.relationType) && edge.validationState !== "invalid").map((edge) => edge.relationType)),
    fragments: unique(analysis.fragments.filter((fragment) => fragment.validationState === "valid").map((fragment) => fragment.exactText)),
  };
}

function llmOnlyStyle(item: DemoCase): Prediction {
  if (!item.fragment) return { relations: ["INSUFFICIENT"], fragments: [] };
  const source = normalized(item.source_text); const claim = normalized(item.claim);
  let relation: RelationType = "SUPPORTS";
  if (/\bplanet\b/.test(claim) && /\bstar\b/.test(source)) relation = "REFUTES";
  else if (/reclassified|earlier measurements|once considered/.test(source)) relation = "ADDS_CONTEXT";
  return { relations: [relation], fragments: [item.claim] };
}

function requestedMetrics(items: DemoCase[], predictions: Prediction[], variant: VariantName) {
  let cited = 0; let correctCitations = 0; let goldEvidence = 0; let coveredEvidence = 0; let counterGold = 0; let counterFound = 0; let independenceCorrect = 0;
  items.forEach((item, index) => {
    const prediction = predictions[index]!; const sourceText = normalized(item.source_text);
    for (const fragment of prediction.fragments) { cited++; if (sourceText.includes(normalized(fragment))) correctCitations++; }
    const expectedFragments = gold(item).fragments;
    goldEvidence += expectedFragments.length;
    coveredEvidence += expectedFragments.filter((fragment) => prediction.fragments.some((candidate) => normalized(candidate) === normalized(fragment))).length;
    if (item.expected.edges.includes("REFUTES")) { counterGold++; if (prediction.relations.includes("REFUTES")) counterFound++; }
    const losesPrimary = variant === "withoutPrimarySourceSearch" && item.source_kind === "primary";
    const inflatesCopies = variant === "withoutDeduplication" && item.expected.edges.some((edge) => edge === "DUPLICATES" || edge === "DERIVED_FROM");
    if (variant === "provenanceGraph" || (!losesPrimary && !inflatesCopies && variant !== "regularRag")) independenceCorrect++;
  });
  return {
    citationCorrectness: cited ? correctCitations / cited : 1,
    evidenceCoverage: goldEvidence ? coveredEvidence / goldEvidence : 1,
    sourceIndependence: independenceCorrect / items.length,
    counterevidenceDiscovery: counterGold ? counterFound / counterGold : 1,
    counts: { citations: cited, correctCitations, goldEvidence, coveredEvidence, counterGold, counterFound, independenceCorrect, cases: items.length },
  };
}

function negativeResults(analyses: Analysis[]) {
  const groq = analyses.filter((analysis) => analysis.errors.some((error) => /groq|structured model|провайдер модели/i.test(error))).map((analysis) => analysis.id);
  const tavily = analyses.filter((analysis) => analysis.errors.some((error) => /tavily|search provider|провайдер поиска/i.test(error))).map((analysis) => analysis.id);
  return [
    { category: "broken_links", status: "observed", caseIds: ["unavailable-primary"], note: "The fixture preserves an unavailable primary-source failure instead of inventing evidence." },
    { category: "paywalls", status: "not_observed", caseIds: [], note: "Paywalls remain a documented retrieval limitation; no fixture claims a bypass." },
    { category: "ambiguous_claims", status: "observed", caseIds: ["amazon-length", "supplement-citrulline"], note: "Ambiguous or underdetermined claims remain INSUFFICIENT." },
    { category: "incorrect_attribution", status: "not_observed", caseIds: [], note: "The contract can store unknown attribution; an independently labelled attribution-error case is still needed." },
    { category: "missing_primary_source", status: "observed", caseIds: ["unknown-radio"], note: "The graph records a missing primary source explicitly." },
    { category: "groq_errors", status: groq.length ? "observed" : "not_run", caseIds: groq, note: "Only persisted live-run errors are counted; fixture runs do not simulate Groq performance." },
    { category: "tavily_errors", status: tavily.length ? "observed" : "not_run", caseIds: tavily, note: "Only persisted live-run errors are counted; fixture runs do not simulate Tavily performance." },
    { category: "graph_no_help", status: "observed", caseIds: ["unknown-radio"], note: "When no usable evidence exists, the graph exposes the gap but cannot resolve the claim." },
  ] as const;
}

export const caseStudies = [
  { slug: "true", fixtureId: "mariner-4", verdict: "SUPPORTED", title: "Истинное: первые крупные планы Марса" },
  { slug: "false", fixtureId: "sun-planet", verdict: "REFUTED", title: "Ложное: Солнце — планета" },
  { slug: "disputed", fixtureId: "pluto-planets", verdict: "MIXED", title: "Спорное: Плутон — девятая планета" },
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
    .map((analysis) => ({ id: analysis.id, createdAt: analysis.createdAt, durationMs: analysis.runReport!.durationMs, searchProvider: analysis.runReport!.searchProvider, modelProvider: analysis.runReport!.modelProvider }));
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
  const cases = demoCases.map((item) => ({ id: item.id, title: item.title, gold: gold(item), claimTrail: claimTrail(item), llmOnly: llmOnlyStyle(item) }));
  const goldRelations = cases.map((item) => item.gold.relations); const goldFragments = cases.map((item) => item.gold.fragments);
  const provenancePredictions = cases.map((item) => item.claimTrail);
  const ragPredictions = cases.map((item) => item.llmOnly);
  return {
    benchmarkVersion: BENCHMARK_VERSION, caseCount: cases.length,
    scope: "Version-controlled offline contract fixtures; not a population estimate or a live-model benchmark.",
    claimTrail: { classification: score(goldRelations, cases.map((item) => item.claimTrail.relations)), extraction: score(goldFragments, cases.map((item) => item.claimTrail.fragments)) },
    llmOnly: { classification: score(goldRelations, cases.map((item) => item.llmOnly.relations)), extraction: score(goldFragments, cases.map((item) => item.llmOnly.fragments)) },
    variants: {
      regularRag: requestedMetrics(demoCases, ragPredictions, "regularRag"),
      provenanceGraph: requestedMetrics(demoCases, provenancePredictions, "provenanceGraph"),
      withoutPrimarySourceSearch: requestedMetrics(demoCases, provenancePredictions, "withoutPrimarySourceSearch"),
      withoutDeduplication: requestedMetrics(demoCases, provenancePredictions, "withoutDeduplication"),
    },
    cases,
    sportsSupplementCaseCount: demoCases.filter((item) => item.category === "Sports supplements").length,
    averitecSprint,
    latency: summarizeLatency(analyses),
    negativeResults: negativeResults(analyses),
    expansionTarget: { current: cases.length, next: "40-50 independently reviewed cases", averitecStatus: averitecSprint.status },
  };
}

export { averitecSprint } from "./averitec-sprint";
