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
