import { describe, expect, test } from "bun:test";
import { localizeLabel, localizeRuntimeMessage } from "./i18n";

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

  test("localizes persisted execution labels and dynamic pipeline messages bidirectionally", () => {
    expect(localizeRuntimeMessage("Найти и устранить дубликаты URL", "en")).toBe("Search and deduplicate candidate URLs");
    expect(localizeRuntimeMessage("Search and deduplicate candidate URLs", "ru")).toBe("Найти и устранить дубликаты URL");
    expect(localizeRuntimeMessage("Structured model provider timed out.", "ru")).toBe("Провайдер модели не ответил вовремя.");
    expect(localizeRuntimeMessage("Only claim-evidence relations can be manually corrected.", "ru")).toBe("Вручную можно исправлять только доказательные связи с утверждением.");

    // Dynamic regex patterns (pipeline steps, citation hop, Europe PMC, fallback notes)
    expect(localizeRuntimeMessage("12 candidate URLs found", "ru")).toBe("Найдено кандидатов URL: 12");
    expect(localizeRuntimeMessage("Найдено кандидатов URL: 12", "en")).toBe("12 candidate URLs found");
    expect(localizeRuntimeMessage("4200 characters saved", "ru")).toBe("Сохранено символов: 4200");
    expect(localizeRuntimeMessage("Сохранено символов: 4200", "en")).toBe("4200 characters saved");
    expect(localizeRuntimeMessage("Citation hop queued: pmc.ncbi.nlm.nih.gov (cited inside blog.example).", "ru"))
      .toBe("Переход к первоисточнику: pmc.ncbi.nlm.nih.gov (ссылка найдена внутри blog.example).");
    expect(localizeRuntimeMessage("Переход к первоисточнику: pmc.ncbi.nlm.nih.gov (ссылка найдена внутри blog.example).", "en"))
      .toBe("Citation hop queued: pmc.ncbi.nlm.nih.gov (cited inside blog.example).");
    expect(localizeRuntimeMessage('Added 2 open-access peer-reviewed candidates from Europe PMC using "creatine exercise review".', "ru"))
      .toBe("Добавлено 2 рецензируемых статей из Europe PMC по запросу «creatine exercise review» (русский тезис не изменён).");
    expect(localizeRuntimeMessage("Добавлено 2 рецензируемых статей из Europe PMC по запросу «creatine exercise review» (русский тезис не изменён).", "en"))
      .toBe('Added 2 open-access peer-reviewed candidates from Europe PMC using "creatine exercise review".');
    expect(localizeRuntimeMessage("Article: the model referenced an unknown passage ID (P99), so no evidence relation was added.", "ru"))
      .toBe("Article: модель указала несуществующий ID фрагмента (P99), поэтому доказательная связь не добавлена.");
    expect(localizeRuntimeMessage("SearXNG search failed (Local SearXNG instance is unreachable.); switched transparently to open public-knowledge search (Wikipedia + Europe PMC).", "ru"))
      .toBe("Поиск через SearXNG не сработал (Локальный контейнер SearXNG недоступен (проверь Docker).); выполнен прозрачный переход на открытый поиск (Wikipedia + Europe PMC).");
    expect(localizeRuntimeMessage("Only persisted live-run search errors (SearXNG/Tavily) are counted; fixture runs do not simulate live search.", "ru"))
      .toBe("Учитываются только сохранённые ошибки реального поиска (SearXNG/Tavily); фикстуры не имитируют живой поиск.");
  });

  test("localizes evidence statuses, execution stages, and machine outcome codes", () => {
    expect(localizeLabel("SUPPORTED", "ru")).toBe("Есть поддержка");
    expect(localizeLabel("REFUTED", "ru")).toBe("Есть опровержение");
    expect(localizeLabel("MIXED", "ru")).toBe("Источники расходятся");
    expect(localizeLabel("SUPPORTED", "en")).toBe("Support found");
    expect(localizeLabel("citation_hop", "ru")).toBe("переход по ссылке");
    expect(localizeLabel("indexed_passage", "ru")).toBe("Нумерованные отрывки");
    expect(localizeLabel("classify", "ru")).toBe("Модель");
  });

  test("round-trips relation-bearing runtime step labels and manual overrides", () => {
    const ruProposed = localizeRuntimeMessage("Proposed SUPPORTS", "ru");
    expect(ruProposed).toBe("Предложена связь «Подтверждает»");
    expect(localizeRuntimeMessage(ruProposed, "en")).toBe("Proposed SUPPORTS");
    expect(localizeRuntimeMessage("Предложена связь SUPPORTS", "ru")).toBe("Предложена связь «Подтверждает»");

    const ruValidated = localizeRuntimeMessage("Validated REFUTES fragment", "ru");
    expect(ruValidated).toBe("Проверена цитата со связью «Опровергает»");
    expect(localizeRuntimeMessage(ruValidated, "en")).toBe("Validated REFUTES fragment");

    const ruOverride = localizeRuntimeMessage("Manual relation override to ADDS_CONTEXT.", "ru");
    expect(ruOverride).toBe("Ручное изменение связи на «Добавляет контекст».");
    expect(localizeRuntimeMessage(ruOverride, "en")).toBe("Manual relation override to ADDS_CONTEXT.");
  });
});
