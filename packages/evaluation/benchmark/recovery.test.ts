import { expect, test } from "bun:test";
import report from "./recovery-report.json";
import { summarize } from "./recovery";

test("replay the public recovery report without publisher text or network", () => {
  expect(JSON.parse(JSON.stringify(summarize(report.rows)))).toEqual(report);
});

test("multiple readable pages for a case only count once", () => {
  const rows = report.rows.map(row => ({ ...row, outcome: "readable_html", sha256: "a".repeat(64) }));
  const result = summarize(rows);
  expect(result.additionalCases.length).toBe(new Set(rows.map(row => row.id)).size);
  expect(result.combinedExcludingNewFactlyArticle).toBe(result.combinedReadable);
});

test("reject truncated, reordered or unhashed results", () => {
  expect(() => summarize(report.rows.slice(1))).toThrow("Incomplete");
  expect(() => summarize([...report.rows].reverse())).toThrow("Unexpected");
  expect(() => summarize(report.rows.map(row => ({ ...row, sha256: undefined })))).toThrow("hash");
});

test("supplemental review preserves failed attempts and only retries unmatched quotes", async () => {
  const { default: review } = await import("./recovery-review.json");
  expect(review.baselineSnapshot).toBe(report.baselineSnapshot);
  const primary = review.rows.filter(row => row.quoteMode === "verbatim");
  expect(primary.map(row => row.sha256)).toEqual(report.rows.flatMap(row => row.sha256 ? [row.sha256] : []));
  expect(review.rows.filter(row => row.quoteMode === "indexed_passage").map(row => row.sha256))
    .toEqual(primary.filter(row => row.outcome === "classified" && !row.match).map(row => row.sha256));
  for (const row of review.rows) {
    if (row.match) {
      expect(row.fragmentSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(row.position!.end).toBeGreaterThan(row.position!.start);
    } else {
      expect(row.position).toBeNull();
      expect(row.fragmentSha256).toBeNull();
    }
  }
});
