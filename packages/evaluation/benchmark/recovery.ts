import { createHash } from "node:crypto";
import { corpus } from "./protocol";
import plan from "./recovery-plan.json";
import baseline from "./report-resumed.json";

export const digest = (text: string) => createHash("sha256").update(text).digest("hex");
export type Attempt = {
  requestedUrl: string;
  outcome: string;
  fetchedAt: string;
  sha256?: string;
};

export function summarize(attempts: Attempt[]) {
  if (digest(JSON.stringify(corpus)) !== baseline.corpusSha256) throw Error("Corpus mismatch");
  const covered = new Set(baseline.corpusRows.filter(row => row.outcomes.includes("readable_html")).map(row => row.id));
  if (covered.size !== baseline.sourceRecovery.casesWithReadable) throw Error("Baseline mismatch");
  if (attempts.length !== plan.length) throw Error("Incomplete recovery run");
  const recovered = new Set<string>();
  const withoutFactCheck = new Set<string>();
  const rows = plan.map(({ id, kind, url }, i) => {
    const attempt = attempts[i]!;
    if (url !== attempt.requestedUrl || covered.has(id) || !baseline.corpusRows.some(row => row.id === id)) {
      throw Error("Unexpected recovery target");
    }
    const { outcome, sha256, fetchedAt } = attempt;
    if (outcome === "readable_html") {
      if (!sha256 || !/^[a-f0-9]{64}$/.test(sha256)) throw Error("Missing or invalid text hash");
      recovered.add(id);
      // The Factly article is itself a fact check, even though it differs from the dataset verdict page.
      if (new URL(url).hostname !== "factly.in") withoutFactCheck.add(id);
    }
    return { id, kind, requestedUrl: url, outcome, fetchedAt, sha256 };
  });
  return {
    baselineSnapshot: baseline.snapshotSha256,
    totalCases: corpus.cases.length,
    baselineReadable: covered.size,
    additionalCases: [...recovered],
    combinedReadable: covered.size + recovered.size,
    combinedExcludingNewFactlyArticle: covered.size + withoutFactCheck.size,
    rows,
  };
}
