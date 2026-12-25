import { describe, expect, test } from "bun:test";
import { localizeRuntimeMessage } from "./i18n";

describe("runtime message localization", () => {
  test("localizes claim decomposition warnings in both directions", () => {
    const english = "If this includes independent facts, edit it to keep one atomic claim.";
    const russian = "Если здесь несколько независимых фактов, оставьте одно атомарное утверждение.";
    expect(localizeRuntimeMessage(english, "ru")).toBe(russian);
    expect(localizeRuntimeMessage(russian, "en")).toBe(english);
  });

  test("localizes persisted source errors without changing the source title", () => {
    const russian = "COVID-19: Адрес источника ведёт в заблокированную сеть.";
    expect(localizeRuntimeMessage(russian, "en")).toBe("COVID-19: The source host resolves to a blocked network address.");
    expect(localizeRuntimeMessage("COVID-19: Источник вернул HTTP 403.", "en")).toBe("COVID-19: The source returned HTTP 403.");
  });

  test("localizes persisted execution labels", () => {
    expect(localizeRuntimeMessage("Найти и устранить дубликаты URL", "en")).toBe("Search and deduplicate candidate URLs");
    expect(localizeRuntimeMessage("Search and deduplicate candidate URLs", "ru")).toBe("Найти и устранить дубликаты URL");
    expect(localizeRuntimeMessage("Structured model provider timed out.", "ru")).toBe("Провайдер модели не ответил вовремя.");
    expect(localizeRuntimeMessage("Only claim-evidence relations can be manually corrected.", "ru")).toBe("Вручную можно исправлять только доказательные связи с утверждением.");
  });
});
