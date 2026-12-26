import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { locateFragment } from "../../core/src";
import { GroqResponsesProvider, type ModelClassificationResult } from "../../../apps/web/src/server/providers";
import { corpus } from "./protocol";
import report from "./recovery-report.json";
import { digest } from "./recovery";

const [dir, mode] = process.argv.slice(2);
if (!dir || !["--query", "--offline"].includes(mode ?? "")) {
  throw Error("Usage: bun recovery-review.ts <recovery directory> --query|--offline");
}
const key = process.env.GROQ_API_KEY?.trim();
if (mode === "--query" && !key) throw Error("Missing GROQ_API_KEY");
const provider = mode === "--query" ? new GroqResponsesProvider(key!, undefined, { quoteMode: "verbatim" }) : null;
const rows = [];
for (const { id, sha256 } of report.rows) {
  if (!sha256) continue;
  const entry = corpus.cases.find(item => item.id === id);
  if (!entry || !/^[a-f0-9]{64}$/.test(sha256)) throw Error("Invalid source");
  const text = await readFile(join(dir, sha256 + ".txt"), "utf8");
  if (digest(text) !== sha256) throw Error("Snapshot mismatch");
  for (const quoteMode of ["verbatim", "indexed_passage"] as const) {
    const file = join(dir, id + "-" + sha256 + "-" + quoteMode + ".json");
    if (provider && !await Bun.file(file).exists()) {
      if (rows.length) await Bun.sleep(9500);
      const client = quoteMode === "verbatim" ? provider : new GroqResponsesProvider(key!, undefined, { quoteMode });
      const r = await client.classify(entry.claim, text, entry.language);
      if (!r) throw Error("Missing classification");
      await writeFile(file, JSON.stringify({ model: client.identifier, r }), { flag: "wx", mode: 0o600 });
    }
    const { model, r }: { model: string; r: ModelClassificationResult } = JSON.parse(await readFile(file, "utf8"));
    if (!model || (provider && model !== provider.identifier)) throw Error("Model mismatch");
    const match = r.outcome === "classified" ? locateFragment(text, r.exactText, r.passageRange) : null;
    rows.push({
      id, sha256, model, quoteMode, outcome: r.outcome, proposedRelation: r.relation,
      match: match?.matchMethod ?? null, position: match?.position ?? null,
      fragmentSha256: match ? digest(match.exactText) : null,
    });
    if (r.outcome !== "classified" || match) break;
  }
}
console.log(JSON.stringify({ baselineSnapshot: report.baselineSnapshot, rows }, null, 2));
