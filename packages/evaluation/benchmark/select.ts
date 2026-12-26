import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { labels, type Case, type Label } from "./types";

const revision = "2178d0bbe0103f40eba2b0f3555f0e15df146052";
const datasetUrl = `https://raw.githubusercontent.com/MichSchli/AVeriTeC/${revision}/data/dev.json`;
const corpusFile = new URL("./corpus-en.json", import.meta.url);

type DatasetRow = {
  claim: string;
  label: Label;
  fact_checking_article: string;
  questions: { answers: { source_url: string; source_medium: string }[] }[];
};

// Use combinations of distinctive words from the public sprint claims.
// Filter using only claim text, before accessing labels, answers or URLs.
const sealedClaimWords = [
  ["connery", "jobs"],
  ["trump", "750", "tax"],
  ["ballot", "weeks", "november"],
  ["zealand", "food bill"],
  ["border", "barrier", "crossings"],
];
const isBlindClaim = (claim: string) => {
  const words = claim.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ");
  return sealedClaimWords.some((terms) => terms.every((term) => words.includes(term)));
};

const challenges = new Map([
  [49, "paywall-candidate"],
  [234, "misattribution"],
]);

function evidenceUrls(row: DatasetRow) {
  const urls = new Set<string>();
  for (const { answers } of row.questions) {
    for (const answer of answers) {
      if (answer.source_medium !== "Web text") continue;
      const url = URL.parse(answer.source_url);
      if (!url || !["http:", "https:"].includes(url.protocol)) continue;
      if (url.hostname === "web.archive.org" || url.username || url.password) continue;
      url.hash = "";
      urls.add(url.href);
    }
  }
  return [...urls].slice(0, 2);
}

function sampleRank(id: string) {
  return createHash("sha256").update(`claim-trail-v1/${id}`).digest("hex");
}

const response = await fetch(datasetUrl, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`AVeriTeC returned HTTP ${response.status}`);
const rows = await response.json() as DatasetRow[];
const eligible = rows.map((row, index) => ({ row, index })).filter(({ row }) => !isBlindClaim(row.claim));
if (rows.length !== 500 || rows.length - eligible.length !== sealedClaimWords.length) {
  throw new Error("AVeriTeC corpus or blinded exclusions changed");
}
const candidates: Case[] = eligible.flatMap(({ row, index }) => {
  const sources = evidenceUrls(row);
  if (!sources.length) return [];
  const challenge = challenges.get(index);
  return [{
    id: `averitec-dev-${index}`, language: "en", claim: row.claim, gold: row.label,
    factCheck: row.fact_checking_article, sources, tags: challenge ? [challenge] : [],
  }];
});
const selected: Case[] = [];
for (const [label, count] of labels.map((label, index) => [label, [13, 16, 8, 8][index]!] as const)) {
  const stratum = candidates.filter((entry) => entry.gold === label);
  const forced = stratum.filter((entry) => entry.tags.length);
  const remainder = stratum.filter((entry) => !entry.tags.length)
    .sort((a, b) => sampleRank(a.id).localeCompare(sampleRank(b.id)));
  const sample = [...forced, ...remainder.slice(0, count - forced.length)];
  if (sample.length !== count) throw new Error(`Unexpected sample size for ${label}`);
  selected.push(...sample);
}
if (selected.filter((entry) => entry.tags.length).length !== challenges.size) {
  throw new Error("A challenge case is missing");
}

const content = JSON.stringify({ version: "1.0.0", revision, cases: selected }, null, 2) + "\n";
if (process.argv[2] === "--write") {
  await writeFile(corpusFile, content);
} else if (await readFile(corpusFile, "utf8") !== content) {
  throw new Error("Versioned AVeriTeC corpus differs from the pinned selection");
}
console.log(`AVeriTeC ${revision}: ${selected.length} selected, ${rows.length - eligible.length} blinded exclusions`);
