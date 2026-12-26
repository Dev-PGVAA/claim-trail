import { expect, test } from "bun:test";
import { passageContext } from "./passage-context";

test("preserves the selected occurrence, including nearby Russian sentences", () => {
  const text = "Да.\n\nРешение принято? Да. Голосование закрыто. Дальше другая тема.";
  const start = text.lastIndexOf("Да.");
  const found = passageContext(text, "Да.", { start, end: start + 3 }, "ru")!;
  expect(found.text).toBe("Решение принято? Да. Голосование закрыто.");
  expect(text.slice(found.start, found.end)).toBe(found.text);
});

test("caps both sides without splitting surrogate pairs", () => {
  const text = "x".repeat(100) + "📄" + "x".repeat(319) + "quote" + "y".repeat(319) + "📄" + "z".repeat(100);
  const start = text.indexOf("quote");
  const found = passageContext(text, "quote", { start, end: start + 5 }, "en")!;
  expect(found.text).toBe("x".repeat(319) + "quote" + "y".repeat(319));
});

test("skips empty context, invalid offsets and mismatched snapshots", () => {
  for (const pos of [null, { start: -1, end: 4 }, { start: 0, end: 17 }, { start: 0, end: 5 }]) {
    expect(passageContext("quote", "quote", pos, "en")).toBeNull();
  }
  expect(passageContext("different", "quote", { start: 0, end: 5 }, "en")).toBeNull();
  expect(passageContext("  quote  ", "quote", { start: 2, end: 7 }, "en")).toBeNull();
});
