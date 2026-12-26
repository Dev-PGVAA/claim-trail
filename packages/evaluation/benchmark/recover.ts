import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { capture } from "./capture-page";
import plan from "./recovery-plan.json";
import { digest, summarize, type Attempt } from "./recovery";

const [dir, mode] = process.argv.slice(2);
if (!dir || (mode && mode !== "--offline")) throw Error("Usage: bun recover.ts <directory> [--offline]");
const file = join(dir, "attempts.json");
let results: Attempt[];
if (mode === "--offline") {
  results = JSON.parse(await readFile(file, "utf8"));
} else {
  await mkdir(dir, { mode: 0o700 });
  results = [];
  for (const candidate of plan) {
    results.push(await capture(dir, candidate.url));
  }
  await writeFile(file, JSON.stringify(results, null, 2) + "\n", { mode: 0o600 });
}
const report = summarize(results);
for (const row of report.rows) {
  if (row.outcome !== "readable_html") continue;
  const text = await readFile(join(dir, row.sha256 + ".txt"), "utf8");
  if (digest(text) !== row.sha256) throw Error("Recovery text mismatch");
}
console.log(JSON.stringify(report, null, 2));
