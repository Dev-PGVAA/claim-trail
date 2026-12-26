import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  canonicalizeUrl, deriveSourceLineage, locateFragment, textSimilarity, type Source,
} from "../../core/src";
import { GroqResponsesProvider, type ModelClassificationResult } from "../../../apps/web/src/server/providers";
import { corpus } from "./protocol";
import { labels, type Case, type Label, type SnapshotIndex } from "./types";

type Proposal = {
  sourceId: string;
  durationMs: number;
  result: ModelClassificationResult | null;
  failure?: string;
};
type ModelRun = {
  model: string;
  corpusSha256: string;
  snapshotSha256: string;
  cases: { id: string; elapsedMs: number; proposals: Proposal[] }[];
};
type Judgement = { gold: Label; prediction: Label | null };

const [directory, mode, previousLog, ...extra] = process.argv.slice(2);
if (!directory || extra.length || (mode === "--resume" ? !previousLog : previousLog || (mode && mode !== "--query"))) {
  throw new Error("Usage: bun run compare.ts <snapshot directory> [--query | --resume <previous.jsonl>]");
}
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const indexText = await readFile(join(directory, "snapshots.json"), "utf8");
const index = JSON.parse(indexText) as SnapshotIndex;
if (index.corpusSha256 !== digest(JSON.stringify(corpus))) {
  throw new Error("Snapshot belongs to a different corpus");
}
const snapshotSha256 = digest(indexText);
const snapshot = new Map(index.snapshots.map((entry) => [entry.requestedUrl, entry]));
const sourcesByUrl = new Map<string, Source>();
for (const item of index.snapshots) {
  if (item.outcome !== "readable_html") continue;
  if (!item.sha256?.match(/^[a-f0-9]{64}$/)) throw new Error("Missing snapshot digest");
  const text = await readFile(join(directory, `${item.sha256}.txt`), "utf8");
  if (digest(text) !== item.sha256 || text.length !== item.textLength) {
    throw new Error(`Snapshot body mismatch for ${item.requestedUrl}`);
  }
  sourcesByUrl.set(item.requestedUrl, {
    id: item.requestedUrl,
    requestedUrl: item.requestedUrl,
    finalUrl: item.finalUrl,
    canonicalUrl: canonicalizeUrl(item.finalUrl),
    domain: new URL(item.finalUrl).hostname,
    title: null,
    author: null,
    organization: null,
    publishedAt: null,
    retrievedAt: item.fetchedAt,
    contentType: item.responseType,
    httpStatus: item.status,
    contentHash: item.sha256,
    sourceKind: "unknown",
    availabilityState: "available",
    metadataConfidence: 0,
    summary: null,
    readableText: text,
  });
}
const availableSources = (entry: Case) => entry.sources.flatMap((url) => {
  const source = sourcesByUrl.get(url);
  return source ? [source] : [];
});
const corpusRows = corpus.cases.map((entry) => {
  const sources = availableSources(entry);
  const lineage = deriveSourceLineage(sources);
  return {
    id: entry.id,
    tags: entry.tags,
    outcomes: entry.sources.map((url) => snapshot.get(url)?.outcome ?? "missing_snapshot"),
    documents: sources.length,
    clusters: new Set(lineage.map((source) => source.clusterId)).size,
    similarity: sources.length === 2 ? textSimilarity(sources[0]!.readableText!, sources[1]!.readableText!) : null,
    lineage: lineage.filter((source) => source.relation === "DUPLICATE" || source.relation === "REPRINT"),
  };
});

const modelFile = join(directory, "groq-verbatim.jsonl");
async function readRun(path: string, model?: string): Promise<ModelRun> {
  const [header, ...records] = (await readFile(path, "utf8")).trimEnd().split("\n");
  const run = { ...JSON.parse(header!), cases: records.map((row) => JSON.parse(row)) } as ModelRun;
  if (run.corpusSha256 !== index.corpusSha256 || run.snapshotSha256 !== snapshotSha256 ||
      run.cases.length !== corpus.cases.length || (model && model !== run.model)) {
    throw new Error("Model run incomplete or bound to another snapshot or model");
  }
  for (const [i, entry] of corpus.cases.entries()) {
    const row = run.cases[i]!;
    const expected = availableSources(entry);
    if (row.id !== entry.id || row.proposals.length !== expected.length ||
        row.proposals.some((proposal, j) => proposal.sourceId !== expected[j]!.id)) {
      throw new Error(`Model run source order or pairing mismatch for ${entry.id}`);
    }
  }
  return run;
}

if (mode === "--query" || mode === "--resume") {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) throw new Error("GROQ_API_KEY is required for --query");
  process.env.MODEL_TIMEOUT_MS = "15000";
  process.env.GROQ_RETRY_MAX_MS = "30000";
  const provider = new GroqResponsesProvider(key, undefined, { quoteMode: "verbatim" });
  const run: ModelRun = { model: provider.identifier, corpusSha256: index.corpusSha256, snapshotSha256, cases: [] };
  const previous = previousLog ? await readRun(previousLog, run.model) : undefined;
  // Reserve the file and save completed cases as JSON lines. A replay refuses interrupted runs.
  await writeFile(modelFile, JSON.stringify({ ...run, cases: undefined }) + "\n", { flag: "wx", mode: 0o600 });
  // Space calls across the provider window. Exclude pacing delays from model latencies.
  const deadline = performance.now() + 720_000;
  let nextCall = 0;
  let stopReason: string | undefined;
  for (const [i, entry] of corpus.cases.entries()) {
    const proposals: Proposal[] = [];
    for (const [j, source] of availableSources(entry).entries()) {
      const prior = previous?.cases[i]?.proposals[j];
      if (prior?.result) {
        proposals.push(prior);
        continue;
      }
      if (!stopReason && performance.now() < nextCall) await Bun.sleep(nextCall - performance.now());
      if (performance.now() >= deadline) stopReason ??= "deadline";
      if (stopReason) {
        proposals.push({ sourceId: source.id, durationMs: 0, result: null, failure: `not_attempted_${stopReason}` });
        continue;
      }
      const requestStart = performance.now();
      let result: ModelClassificationResult | null = null;
      let failure: string | undefined;
      try {
        result = await provider.classify(entry.claim, source.readableText!, entry.language);
        if (!result) failure = "empty_or_unusable_provider_response";
      } catch (error) {
        failure = error instanceof Error ? error.message : "provider_error";
        if (/returned 429(?:\.|$)/.test(failure)) stopReason = "rate_limit";
        if (/returned (?:401|403)(?:\.|$)/.test(failure)) stopReason = "authorization";
      }
      nextCall = performance.now() + 9500;
      proposals.push({
        sourceId: source.id, durationMs: Math.round(performance.now() - requestStart), result, failure,
      });
    }
    const row = { id: entry.id, proposals, elapsedMs: proposals.reduce((sum, proposal) => sum + proposal.durationMs, 0) };
    await writeFile(modelFile, JSON.stringify(row) + "\n", { flag: "a" });
  }
}

function predict(results: ModelClassificationResult[], sourceAvailable: boolean): Label | null {
  if (!sourceAvailable) return null;
  const supports = results.some((result) => result.relation === "SUPPORTS");
  const refutes = results.some((result) => result.relation === "REFUTES");
  if (supports && refutes) return "Conflicting Evidence/Cherrypicking";
  if (supports) return "Supported";
  if (refutes) return "Refuted";
  return "Not Enough Evidence";
}

function scores(rows: Judgement[]) {
  const perClass = Object.fromEntries(labels.map((label) => {
    const tp = rows.filter((row) => row.gold === label && row.prediction === label).length;
    const fp = rows.filter((row) => row.gold !== label && row.prediction === label).length;
    const fn = rows.filter((row) => row.gold === label && row.prediction !== label).length;
    return [label, { tp, fp, fn, f1: 2 * tp / (2 * tp + fp + fn || 1) }];
  }));
  const counts = Object.values(perClass);
  const numerator = counts.reduce((total, item) => total + 2 * item.tp, 0);
  const denominator = counts.reduce((total, item) => total + 2 * item.tp + item.fp + item.fn, 0);
  const represented = counts.filter((item) => item.tp + item.fp + item.fn > 0);
  return {
    n: rows.length, abstained: rows.filter((row) => !row.prediction).length, perClass,
    microF1: denominator ? numerator / denominator : null,
    macroF1: represented.length ? represented.reduce((total, item) => total + item.f1, 0) / represented.length : null,
  };
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

let modelReport: unknown = { status: "not_run" };
if (await Bun.file(modelFile).exists()) {
  const run = await readRun(modelFile);
  let proposed = 0;
  let rejected = 0;
  let retained = 0;
  const failureCounts: Record<string, number> = {};
  let attempted = 0;
  let notAttempted = 0;
  const successfulLatencies: number[] = [];
  const comparisons = corpus.cases.map((entry, i) => {
    const row = run.cases[i]!;
    const expected = availableSources(entry);
    const outputs = row.proposals.flatMap((proposal) => {
      if (!proposal.result) return [];
      const source = sourcesByUrl.get(proposal.sourceId)!;
      return [{ source, result: proposal.result }];
    });
    for (const proposal of row.proposals) {
      if (proposal.failure) failureCounts[proposal.failure] = (failureCounts[proposal.failure] ?? 0) + 1;
      if (proposal.failure?.startsWith("not_attempted_")) notAttempted++;
      else attempted++;
    }
    if (outputs.length && outputs.length === row.proposals.length) successfulLatencies.push(row.elapsedMs);

    const valid = outputs.filter(({ source, result }) => {
      if (result.outcome !== "classified") return false;
      proposed++;
      const found = locateFragment(source.readableText!, result.exactText);
      const validSlice = Boolean(found &&
        source.readableText!.slice(found.position.start, found.position.end) === found.exactText);
      if (!validSlice) rejected++;
      return validSlice;
    });
    const byId = new Map(valid.map((item) => [item.source.id, item.result]));
    const groups = new Set<string>();
    const lineage = deriveSourceLineage(expected);
    const clustered: ModelClassificationResult[] = [];
    for (const item of lineage) {
      const result = byId.get(item.sourceId);
      // Preserve an argument of each direction per cluster, including disagreements.
      const key = `${item.clusterId}/${result?.relation}`;
      if (!result || groups.has(key)) continue;
      groups.add(key);
      clustered.push(result);
    }
    retained += clustered.length;
    return {
      id: entry.id, language: entry.language, gold: entry.gold,
      baseline: predict(outputs.map((item) => item.result), outputs.length > 0),
      gated: predict(clustered, outputs.length > 0),
      snapshotSources: expected.length, baselineSources: outputs.length, validQuotes: valid.length,
      retainedClusterArguments: clustered.length,
    };
  });
  const cohorts = { all: comparisons, en: comparisons.filter((row) => row.language === "en"),
    ru: comparisons.filter((row) => row.language === "ru") };
  modelReport = {
    status: notAttempted ? "partial" : "completed",
    model: run.model,
    attempted, notAttempted, failureCounts,
    casesWithModelResponse: comparisons.filter((row) => row.baselineSources > 0).length,
    casesWithAllModelResponses: successfulLatencies.length,
    citationValidity: proposed ? (proposed - rejected) / proposed : null,
    quoteRejectionRate: proposed ? rejected / proposed : null,
    proposedQuotes: proposed, rejectedQuotes: rejected, retainedClusterArguments: retained,
    completedModelCases: successfulLatencies.length,
    medianModelCaseMs: successfulLatencies.length >= 10 ? median(successfulLatencies) : null,
    classification: Object.fromEntries(Object.entries(cohorts).map(([name, rows]) => [name, {
      baseline: scores(rows.map((row) => ({ gold: row.gold, prediction: row.baseline }))),
      gated: scores(rows.map((row) => ({ gold: row.gold, prediction: row.gated }))),
    }])),
    comparisons,
  };
}

const outcomes: Record<string, number> = {};
for (const item of index.snapshots) outcomes[item.outcome] = (outcomes[item.outcome] ?? 0) + 1;
console.log(JSON.stringify({
  corpusVersion: corpus.version,
  corpusSha256: index.corpusSha256,
  snapshotSha256,
  startedAt: index.startedAt,
  completedAt: index.completedAt,
  sourceRecovery: {
    distinctUrls: index.snapshots.length, outcomes,
    casesWithReadable: corpusRows.filter((row) => row.documents).length,
    casesWithEverySourceReadable: corpusRows.filter((row) => row.documents === row.outcomes.length).length,
    readMedianMs: median(index.snapshots.filter((item) => item.sha256).map((item) => item.elapsedMs)),
    allRequestsMedianMs: median(index.snapshots.map((item) => item.elapsedMs)),
    russianAnchors: Object.values(index.anchorMatches).filter((matches) => matches.length).length,
  },
  corpusRows,
  modelReport,
}, null, 2));
