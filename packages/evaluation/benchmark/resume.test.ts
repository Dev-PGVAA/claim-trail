import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { corpus } from "./protocol";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

test("resume checks identity and pairing before writing and keeps successful answers", () => {
  const dir = mkdtempSync(join(tmpdir(), "claim-resume-"));
  try {
    const text = "A stored source.";
    const url = corpus.cases[0]!.sources[0]!;
    const corpusSha256 = hash(JSON.stringify(corpus));
    const index = JSON.stringify({ corpusSha256, anchorMatches: {}, snapshots: [{
      requestedUrl: url, finalUrl: url, outcome: "readable_html", sha256: hash(text), textLength: text.length,
    }] });
    writeFileSync(join(dir, "snapshots.json"), index);
    writeFileSync(join(dir, hash(text) + ".txt"), text);
    const header = { corpusSha256, snapshotSha256: hash(index), model: "groq:openai/gpt-oss-20b" };
    const rows = corpus.cases.map(entry => ({
      id: entry.id, elapsedMs: entry.sources.includes(url) ? 42 : 0,
      proposals: entry.sources.filter(u => u === url).map(sourceId => ({
        sourceId, durationMs: 42, result: { outcome: "no_relevant_quote", relation: "INSUFFICIENT" },
      })),
    }));
    const previous = join(dir, "previous.jsonl");
    const output = join(dir, "groq-verbatim.jsonl");
    function resume(meta: typeof header, records: typeof rows) {
      writeFileSync(previous, [meta, ...records].map(row => JSON.stringify(row)).join("\n"));
      return Bun.spawnSync([process.execPath, "--no-env-file", join(import.meta.dir, "compare.ts"), dir, "--resume", previous],
        { env: { GROQ_API_KEY: "offline-fixture", GROQ_MODEL: "openai/gpt-oss-20b" } });
    }
    expect(resume({ ...header, model: "other" }, rows).exitCode).not.toBe(0);
    expect(resume({ ...header, snapshotSha256: "wrong" }, rows).exitCode).not.toBe(0);
    expect(resume(header, rows.slice(1)).exitCode).not.toBe(0);
    expect(resume(header, [...rows].reverse()).exitCode).not.toBe(0);
    expect(existsSync(output)).toBe(false);
    const result = resume(header, rows);
    expect(result.stderr.toString()).toBe("");
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout.toString()).modelReport.casesWithModelResponse).toBeGreaterThan(0);
    expect(resume(header, rows).exitCode).not.toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
