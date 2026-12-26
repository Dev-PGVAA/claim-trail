import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { locateFragment } from "../../core/src";
import { capture } from "./capture-page";
import { corpus } from "./protocol";
import type { Snapshot } from "./types";

const directory = process.argv[2];
if (!directory) throw new Error("Usage: bun run capture.ts <new local snapshot directory>");
await mkdir(directory, { mode: 0o700 });
const requested = [...new Set(corpus.cases.flatMap((entry) => entry.sources))];
const startedAt = new Date().toISOString();
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

const snapshots = new Map<string, Snapshot>();
const pending = requested.slice();
await Promise.all(Array.from({ length: 5 }, async () => {
  for (;;) {
    const url = pending.shift();
    if (!url) return;
    snapshots.set(url, await capture(directory, url));
  }
}));
const ordered = requested.map((url) => snapshots.get(url)!);
const anchorMatches: Record<string, string[]> = {};
for (const entry of corpus.cases) {
  if (!entry.anchor) continue;
  const matchingUrls: string[] = [];
  for (const url of entry.sources) {
    const snapshot = snapshots.get(url);
    if (!snapshot?.sha256) continue;
    const text = await Bun.file(join(directory, `${snapshot.sha256}.txt`)).text();
    if (locateFragment(text, entry.anchor)) matchingUrls.push(url);
  }
  anchorMatches[entry.id] = matchingUrls;
}
const index = {
  corpusVersion: corpus.version,
  corpusSha256: digest(JSON.stringify(corpus)),
  startedAt,
  completedAt: new Date().toISOString(),
  snapshots: ordered,
  anchorMatches,
};
await writeFile(join(directory, "snapshots.json"), JSON.stringify(index, null, 2) + "\n", { mode: 0o600 });
const counts: Record<string, number> = {};
for (const { outcome } of ordered) counts[outcome] = (counts[outcome] ?? 0) + 1;
console.log(JSON.stringify({ cases: corpus.cases.length, distinctUrls: ordered.length, counts }, null, 2));
