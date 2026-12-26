// Offline comparison of the old P40 cutoff with the character-budget selector.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { extractIndexedPassages } from "../../../apps/web/src/server/providers";
import { corpus } from "./protocol";
import type { SnapshotIndex } from "./types";

const dir = process.argv[2];
if (!dir) throw Error("Provide a local benchmark snapshot directory");
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const raw = await readFile(join(dir, "snapshots.json"), "utf8");
const index: SnapshotIndex = JSON.parse(raw);
if (index.corpusSha256 !== digest(JSON.stringify(corpus))) throw Error("Corpus mismatch");
process.env.MODEL_INPUT_CHARACTERS = "4800";
const pairs = [];
for (const item of corpus.cases) {
  for (const url of item.sources) {
    const source = index.snapshots.find(s => s.requestedUrl === url);
    if (!source) throw Error("Missing snapshot record");
    if (source.outcome !== "readable_html") continue;
    if (!source.sha256 || !/^[a-f0-9]{64}$/.test(source.sha256)) throw Error("Invalid digest");
    const text = await readFile(join(dir, source.sha256 + ".txt"), "utf8");
    if (digest(text) !== source.sha256) throw Error("Snapshot mismatch");
    const { passages, formatted } = extractIndexedPassages(item.claim, text);
    if (formatted.length > 4800 || passages.some(p => text.slice(p.start, p.end) !== p.text)) {
      throw Error("Invalid passage boundaries or budget");
    }
    let oldCount = 0;
    let budget = 4800;
    for (const line of formatted ? formatted.split("\n") : []) {
      if (oldCount === 40 || line.length + 1 > budget) break;
      budget -= line.length + 1;
      oldCount++;
    }
    pairs.push({ id: item.id, source: source.sha256, oldCount, newCount: passages.length });
  }
}
console.log(JSON.stringify({
  snapshot: digest(raw), pairs: pairs.length,
  expanded: pairs.filter(p => p.newCount > p.oldCount),
  additionalPassages: pairs.reduce((sum, p) => sum + p.newCount - p.oldCount, 0),
}, null, 2));
