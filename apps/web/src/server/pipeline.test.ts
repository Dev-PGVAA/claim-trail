import { describe, expect, test } from "bun:test";
import { applyCorrection, revertCorrection, validateProvJsonLd, toProvJsonLd, type Analysis } from "@claim/core";
import { candidateSources, ensureEvidenceGap, runLiveAnalysis, type FetchedArticle } from "./pipeline";
import type { ModelClassificationResult, SearchProvider, StructuredModelProvider } from "./providers";

function analysis(): Analysis {
  const createdAt = "2026-08-09T00:00:00.000Z";
  return {
    id: "live:test", originalInput: "The Sun is a planet in the Solar System.", confirmedClaim: "The Sun is a planet in the Solar System.", status: "partial", mode: "live", locale: "en", createdAt, updatedAt: createdAt, pipelineVersion: "1.0.0", warnings: [], errors: [], evidenceSummary: null,
    nodes: [{ id: "claim:test", type: "CLAIM", label: "The Sun is a planet in the Solar System.", createdBy: "automatic", confidence: 1, metadata: {} }], edges: [], sources: [], fragments: [], events: [],
  };
}

function fakeFetched(url: string, title: string, text: string, outboundEvidenceLinks: string[] = []): FetchedArticle {
  return {
    finalUrl: url,
    html: "",
    readableText: text,
    title,
    author: null,
    organization: new URL(url).hostname,
    publishedAt: "2025-04-01T00:00:00.000Z",
    httpStatus: 200,
    contentType: "text/html; charset=utf-8",
    retrievalMethod: "html",
    outboundEvidenceLinks,
  };
}

const longPad = " Дополнительный контекст статьи для проверки минимальной длины читаемого текста в источнике и корректности сохранения снимка страницы для аудита.";

describe("ensureEvidenceGap", () => {
  test("adds one truthful missing-evidence relation to an otherwise disconnected claim", () => {
    const current = ensureEvidenceGap(analysis(), "claim:test");
    expect(current.nodes.find((node) => node.type === "MISSING_EVIDENCE")?.label).toBe("No exact quotation passed validation");
    expect(current.edges).toHaveLength(1);
    expect(current.edges[0]).toMatchObject({ relationType: "INSUFFICIENT", toNodeId: "claim:test", evidenceFragmentId: null });
  });

  test("does not duplicate an existing evidence gap", () => {
    const current = ensureEvidenceGap(analysis(), "claim:test");
    ensureEvidenceGap(current, "claim:test");
    expect(current.edges).toHaveLength(1);
  });
});

describe("candidateSources", () => {
  test("uses one supplied public article without calling search", async () => {
    const search = { identifier: "test-search", search: async () => { throw new Error("search should be skipped"); } };
    await expect(candidateSources("Земля совершает один оборот вокруг Солнца примерно за 365 дней.", "https://example.com/ru/article", search)).resolves.toEqual([
      { url: "https://example.com/ru/article", title: "example.com", rank: 1, snippet: "User-supplied public article" },
    ]);
  });

  test("preserves provider search when no article URL is supplied", async () => {
    const results = [{ url: "https://example.org/result", title: "Result", rank: 1, snippet: "Snippet" }];
    const search = { identifier: "test-search", search: async () => results };
    await expect(candidateSources("A sufficiently long public factual claim.", null, search)).resolves.toBe(results);
  });
});

describe("Acceptance A — end-to-end runLiveAnalysis with mocked providers", () => {
  const claim = "Креатин повышает результативность в коротких интенсивных подходах.";

  test("4 distinct pages -> 2 accepted secondary quotes, 2 rejections -> 2 argument groups, 0 primary, valid PROV-LD", async () => {
    const pages: Record<string, FetchedArticle> = {
      "https://workoutify.example/creatine": fakeFetched(
        "https://workoutify.example/creatine",
        "Workoutify: Креатин в тренировках",
        `Обзор спортивных добавок. Креатин повышает мощность в коротких взрывных подходах на 10–20% по данным обзоров.${longPad}`,
      ),
      "https://fitguide.example/creatine-guide": fakeFetched(
        "https://fitguide.example/creatine-guide",
        "FitGuide: Польза креатина",
        `Практическое руководство для атлетов. Приём моногидрата креатина улучшает результаты в повторных коротких спринтах и подходах с высокой интенсивностью.${longPad}`,
      ),
      "https://general-blog.example/gym-tips": fakeFetched(
        "https://general-blog.example/gym-tips",
        "General Gym Tips",
        `В этой заметке обсуждаются режим сна, гидратация и выбор кроссовок для бега на длинные дистанции.${longPad}`,
      ),
      "https://nutrition-portal.example/overview": fakeFetched(
        "https://nutrition-portal.example/overview",
        "Nutrition Portal",
        `Статья перечисляет популярные добавки для фитнеса и базовые советы по сбалансированному рациону.${longPad}`,
      ),
    };

    const search: SearchProvider = {
      identifier: "searxng",
      search: async () => Object.entries(pages).map(([url, page], index) => ({
        url, title: page.title ?? url, rank: index + 1, snippet: "креатин результативность",
      })),
    };

    const model: StructuredModelProvider = {
      identifier: "groq:test-model",
      quoteMode: "indexed_passage",
      classify: async (_claim, text): Promise<ModelClassificationResult> => {
        if (text.includes("Workoutify") || text.includes("10–20%")) {
          const quote = "Креатин повышает мощность в коротких взрывных подходах на 10–20% по данным обзоров.";
          const start = text.indexOf(quote);
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: quote, passageId: "P2",
            passageRange: { start, end: start + quote.length }, matchMethod: "indexed_passage",
            explanation: "Вторичный обзор подтверждает рост результативности в коротких подходах.",
            summary: "Статья описывает влияние креатина на короткие подходы.",
            sourceRole: "secondary", sourceRoleExplanation: "Статья пересказывает опубликованные обзоры.",
          };
        }
        if (text.includes("повторных коротких спринтах")) {
          const quote = "Приём моногидрата креатина улучшает результаты в повторных коротких спринтах и подходах с высокой интенсивностью.";
          const start = text.indexOf(quote);
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: quote, passageId: "P2",
            passageRange: { start, end: start + quote.length }, matchMethod: "indexed_passage",
            explanation: "Руководство подтверждает эффект креатина при коротких интенсивных нагрузках.",
            summary: "Руководство по применению креатина.",
            sourceRole: "secondary", sourceRoleExplanation: "Популярное руководство, ссылающееся на исследования.",
          };
        }
        if (text.includes("режим сна")) {
          return {
            outcome: "no_relevant_quote", relation: "INSUFFICIENT",
            explanation: "В статье нет сведений о креатине.",
            summary: "Общие советы по тренировкам и сну.",
            sourceRole: "secondary", sourceRoleExplanation: "Общая заметка без ссылок на исследования.",
          };
        }
        return {
          outcome: "invalid_passage_id", requestedPassageId: "P99", relation: "SUPPORTS",
          explanation: "Несуществующий ID.",
          summary: "Обзор добавок.",
          sourceRole: "secondary", sourceRoleExplanation: "Обзорная публикация.",
        };
      },
    };

    const result = await runLiveAnalysis(claim, claim, "ru", [], [claim], null, null, {
      search,
      fallbackSearch: null,
      scientificSearch: null,
      model,
      fetchArticle: async (url) => pages[url]!,
    });

    expect(result.status).toBe("completed");
    expect(result.errors).toHaveLength(0);
    expect(result.sources).toHaveLength(4);
    expect(result.fragments.filter((f) => f.validationState === "valid")).toHaveLength(2);
    expect(result.warnings).toHaveLength(2);
    expect(result.evidenceSummary).toMatchObject({
      status: "SUPPORTED",
      supportingCount: 2,
      refutingCount: 0,
      fetchedSourceCount: 4,
      validatedFragmentCount: 2,
      availableClusterCount: 4,
      independentSourceCount: 2,
      acceptedSourceRoles: { primary: 0, secondary: 2, unknown: 0 },
    });

    // Separate timed stages & outcome codes
    const outcomes = result.runReport?.steps.map((s) => s.outcomeCode) ?? [];
    expect(outcomes).toContain("fetch_ok");
    expect(outcomes).toContain("quote_validated");
    expect(outcomes).toContain("no_relevant_quote");
    expect(outcomes).toContain("invalid_passage_id");

    // PROV JSON-LD internal links all valid
    expect(validateProvJsonLd(toProvJsonLd(result))).toEqual({ ok: true, unresolvedIds: [] });

    // Manual correction & revert on a live evidence edge
    const supportEdge = result.edges.find((e) => e.relationType === "SUPPORTS")!;
    const corrected = applyCorrection(result, supportEdge.id, "ADDS_CONTEXT", "Только вторичный пересказ");
    expect(corrected.evidenceSummary?.supportingCount).toBe(1);
    expect(corrected.evidenceSummary?.independentSourceCount).toBe(1);
    const reverted = revertCorrection(corrected, supportEdge.id);
    expect(reverted.evidenceSummary?.supportingCount).toBe(2);
    expect(reverted.edges.find((e) => e.id === supportEdge.id)?.createdBy).toBe("automatic");
  });

  test("when all candidates are rejected -> status INSUFFICIENT and 0 argument groups (without technical failure)", async () => {
    const pages: Record<string, FetchedArticle> = {
      "https://a.example/1": fakeFetched("https://a.example/1", "Page A", `Несвязанный текст о питании и прогулках на свежем воздухе.${longPad}`),
      "https://b.example/2": fakeFetched("https://b.example/2", "Page B", `Ещё одна несвязанная статья о планировании отдыха.${longPad}`),
    };
    const result = await runLiveAnalysis(claim, claim, "ru", [], [claim], null, null, {
      search: { identifier: "searxng", search: async () => Object.keys(pages).map((url, idx) => ({ url, title: `Page ${idx + 1}`, rank: idx + 1, snippet: "text" })) },
      fallbackSearch: null,
      scientificSearch: null,
      model: {
        identifier: "groq:test",
        classify: async () => ({
          outcome: "no_relevant_quote", relation: "INSUFFICIENT",
          explanation: "Релевантной цитаты нет.", summary: "Статья на другую тему.",
          sourceRole: "secondary", sourceRoleExplanation: "Вторичная заметка.",
        }),
      },
      fetchArticle: async (url) => pages[url]!,
    });

    expect(result.status).toBe("completed");
    expect(result.evidenceSummary?.status).toBe("INSUFFICIENT");
    expect(result.evidenceSummary?.independentSourceCount).toBe(0);
    expect(result.evidenceSummary?.fetchedSourceCount).toBe(2);
    expect(result.evidenceSummary?.availableClusterCount).toBe(2);
  });

  test("groups duplicate copies into 1 argument group and falls back to open-knowledge when primary pages all fail", async () => {
    const sharedText = `Креатин достоверно повышает производительность в коротких высокоинтенсивных подходах.${longPad}`;
    const pages: Record<string, FetchedArticle> = {
      "https://copy1.example/a": fakeFetched("https://copy1.example/a", "Copy 1", sharedText),
      "https://copy2.example/b": fakeFetched("https://copy2.example/b", "Copy 2", sharedText),
    };
    const result = await runLiveAnalysis(claim, claim, "ru", [], [claim], null, null, {
      search: {
        identifier: "searxng",
        search: async () => [
          { url: "https://dead1.example/403", title: "Dead 1", rank: 1, snippet: "creatine" },
          { url: "https://dead2.example/403", title: "Dead 2", rank: 2, snippet: "creatine" },
        ],
      },
      fallbackSearch: {
        identifier: "open-knowledge:wikipedia+europepmc",
        search: async () => [
          { url: "https://copy1.example/a", title: "Copy 1", rank: 1, snippet: "creatine" },
          { url: "https://copy2.example/b", title: "Copy 2", rank: 2, snippet: "creatine" },
        ],
      },
      scientificSearch: null,
      model: {
        identifier: "groq:test",
        classify: async (_c, text) => {
          const quote = "Креатин достоверно повышает производительность в коротких высокоинтенсивных подходах.";
          const start = text.indexOf(quote);
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: quote, passageId: "P1",
            passageRange: { start, end: start + quote.length }, matchMethod: "indexed_passage",
            explanation: "Подтверждает тезис.", summary: "Текст про креатин.",
            sourceRole: "secondary", sourceRoleExplanation: "Вторичный источник.",
          };
        },
      },
      fetchArticle: async (url) => {
        if (url.includes("dead")) throw new Error("The source returned HTTP 403.");
        return pages[url]!;
      },
    });

    expect(result.sources).toHaveLength(2);
    expect(result.fragments).toHaveLength(2);
    expect(result.evidenceSummary?.status).toBe("SUPPORTED");
    // Two identical copies -> 1 publication group!
    expect(result.evidenceSummary?.independentSourceCount).toBe(1);
    expect(result.runReport?.searchProvider).toContain("open-knowledge");
  });

  test("falls back to configuredProviders() when dependencies only supply latestVersionsForUrls (POST /api/analyses path)", async () => {
    const prevGroq = process.env.GROQ_API_KEY;
    const prevSearxng = process.env.SEARXNG_URL;
    const prevProvider = process.env.SEARCH_PROVIDER;
    const prevFetch = globalThis.fetch;
    process.env.GROQ_API_KEY = "test-key";
    process.env.SEARCH_PROVIDER = "searxng";
    process.env.SEARXNG_URL = "http://127.0.0.1:8888";
    let sawGroq = false;
    globalThis.fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith("https://api.groq.com/")) {
        sawGroq = true;
        return Response.json({
          choices: [{
            message: {
              content: JSON.stringify({
                relation: "SUPPORTS",
                noRelevantPassage: false,
                passageId: "P1",
                explanation: "Подтверждает утверждение.",
                summary: "Статья о креатине.",
                sourceRole: "primary",
                sourceRoleExplanation: "Официальный обзор.",
              }),
            },
          }],
        });
      }
      return Response.json({ results: [] });
    };
    try {
      const result = await runLiveAnalysis(
        claim,
        claim,
        "ru",
        [],
        [claim],
        "https://ods.od.nih.gov/factsheets/creatine",
        null,
        {
          fetchArticle: async (url) => fakeFetched(url, "NIH ODS", `Креатин повышает результативность в коротких интенсивных подходах.${longPad}`),
          latestVersionsForUrls: async () => [],
        },
      );
      expect(sawGroq).toBe(true);
      expect(result.runReport?.modelProvider).not.toBe("unconfigured");
      expect(result.evidenceSummary?.status).toBe("SUPPORTED");
    } finally {
      globalThis.fetch = prevFetch;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = prevGroq;
      if (prevSearxng === undefined) delete process.env.SEARXNG_URL; else process.env.SEARXNG_URL = prevSearxng;
      if (prevProvider === undefined) delete process.env.SEARCH_PROVIDER; else process.env.SEARCH_PROVIDER = prevProvider;
    }
  });

  test("follows outbound primary-source citation hop from a secondary article and streams progress events", async () => {
    const events: string[] = [];
    const pmcUrl = "https://pmc.ncbi.nlm.nih.gov/articles/PMC5469049/";
    const pages: Record<string, FetchedArticle> = {
      "https://blog.example/creatine": fakeFetched(
        "https://blog.example/creatine",
        "Fitness Blog",
        `Популярная заметка о добавках. Креатин помогает в коротких подходах по данным обзора ISSN.${longPad}`,
        [pmcUrl],
      ),
      [pmcUrl]: fakeFetched(
        pmcUrl,
        "ISSN Position Stand: Creatine",
        `Peer-reviewed position stand. Creatine supplementation is the most effective ergogenic nutritional supplement for high-intensity exercise capacity.${longPad}`,
      ),
    };

    const result = await runLiveAnalysis(claim, claim, "ru", [], [claim], null, null, {
      search: { identifier: "searxng", search: async () => [{ url: "https://blog.example/creatine", title: "Fitness Blog", rank: 1, snippet: "креатин" }] },
      fallbackSearch: null,
      scientificSearch: null,
      onProgress: (ev) => events.push(ev.type),
      model: {
        identifier: "groq:test",
        classify: async (_c, text) => {
          if (text.includes("ergogenic")) {
            const q = "Creatine supplementation is the most effective ergogenic nutritional supplement for high-intensity exercise capacity.";
            const s = text.indexOf(q);
            return {
              outcome: "classified", relation: "SUPPORTS", exactText: q, passageId: "P2",
              passageRange: { start: s, end: s + q.length }, matchMethod: "indexed_passage",
              explanation: "Рецензируемый обзор ISSN подтверждает эффект при высокоинтенсивных нагрузках.",
              summary: "Научная позиция ISSN о креатине.",
              sourceRole: "primary", sourceRoleExplanation: "Рецензируемый научный консенсус-обзор.",
            };
          }
          const q = "Креатин помогает в коротких подходах по данным обзора ISSN.";
          const s = text.indexOf(q);
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: q, passageId: "P2",
            passageRange: { start: s, end: s + q.length }, matchMethod: "indexed_passage",
            explanation: "Блог пересказывает выводы обзора ISSN.",
            summary: "Популярная статья о креатине.",
            sourceRole: "secondary", sourceRoleExplanation: "Популярный блог со ссылкой на обзор.",
          };
        },
      },
      fetchArticle: async (url) => pages[url]!,
    });

    expect(result.sources).toHaveLength(2);
    expect(result.evidenceSummary?.acceptedSourceRoles).toEqual({ primary: 1, secondary: 1, unknown: 0 });
    expect(result.edges.some((e) => e.relationType === "CITES")).toBe(true);
    expect(events).toContain("citation_hop");
    expect(events).toContain("quote_validated");
  });
});

describe("Optional passage-only review", () => {
  const claim = "The city council approved the bridge on Friday.";
  const url = "https://example.org/council";
  for (const mode of ["agree", "disagree", "unavailable", "invalid"] as const) {
    test(mode, async () => {
      const calls: string[][] = [];
      const model: StructuredModelProvider = {
        identifier: "review-test",
        async classify() {
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: mode === "invalid" ? "Not in this snapshot." : claim.toLowerCase(),
            matchMethod: "exact", explanation: "Original reasoning.", summary: "Council summary.",
            sourceRole: "secondary", sourceRoleExplanation: "News report.",
          };
        },
        async reviewRelation(...args) {
          calls.push(args);
          if (mode === "unavailable") throw Error("private provider details");
          return mode === "agree" ? "SUPPORTS" : "REFUTES";
        },
      };
      const result = await runLiveAnalysis(claim, claim, "en", [], [claim], url, null, {
        search: null, fallbackSearch: null, scientificSearch: null, model,
        fetchArticle: async () => fakeFetched(url, "Council", claim + longPad + longPad),
      });
      expect(calls).toEqual(mode === "invalid" ? [] : [[claim, claim]]);
      expect(result.evidenceSummary?.status).toBe(mode === "agree" ? "SUPPORTED" : "INSUFFICIENT");
      expect(result.edges.some(e => e.relationType === "REFUTES")).toBe(false);
      expect(JSON.stringify(result)).not.toContain("private provider details");
      if (mode === "invalid") return;
      expect(result.fragments[0]?.exactText).toBe(claim);
      expect(result.nodes.find(n => n.type === "EVIDENCE_FRAGMENT")?.metadata.passageReview).toMatchObject({
        proposed: "SUPPORTS", reviewed: mode === "agree" ? "SUPPORTS" : mode === "disagree" ? "REFUTES" : "unavailable",
      });
      expect(validateProvJsonLd(toProvJsonLd(result)).ok).toBe(true);
    });
  }
});

describe("Context review is advisory", () => {
  for (const mode of ["restored", "conflict", "timeout", "first-failed"] as const) {
    test(mode, async () => {
      const claim = "The council approved the new bridge on Friday.";
      const quote = "It approved the new bridge on Friday.";
      const text = "The council met. " + quote + " The meeting ended." + longPad + longPad;
      const calls: string[] = [];
      const model: StructuredModelProvider = {
        identifier: "local-test", reviewContext: true,
        async classify() {
          return {
            outcome: "classified", relation: "SUPPORTS", exactText: quote, matchMethod: "exact",
            explanation: "Original assessment.", summary: "Minutes.",
            sourceRole: "primary", sourceRoleExplanation: "Council minutes.",
          };
        },
        async reviewRelation(_, passage) {
          calls.push(passage);
          if (mode === "first-failed" || (calls.length === 2 && mode === "timeout")) throw Error("sensitive details");
          if (calls.length === 1) return mode === "restored" ? "INSUFFICIENT" : "SUPPORTS";
          return mode === "conflict" ? "REFUTES" : "SUPPORTS";
        },
      };
      const result = await runLiveAnalysis(claim, claim, "en", [], [claim], "https://example.org/minutes", null, {
        search: null, fallbackSearch: null, scientificSearch: null, model,
        fetchArticle: async url => fakeFetched(url, "Minutes", text),
      });
      const node = result.nodes.find(n => n.type === "EVIDENCE_FRAGMENT")!;
      const review = node.metadata.passageReview as {context?:{start:number;end:number;relation:string}};
      expect(calls[0]).toBe(quote);
      expect(result.fragments[0]?.exactText).toBe(quote);
      expect(result.fragments[0]?.position?.start).toBe(text.indexOf(quote));
      expect(result.evidenceSummary?.status).toBe(["restored","first-failed"].includes(mode) ? "INSUFFICIENT" : "SUPPORTED");
      expect(JSON.stringify(result)).not.toContain("sensitive details");
      if (mode === "first-failed") {
        expect(calls.length).toBe(1);
        expect(review.context).toBeUndefined();
        return;
      }
      expect(calls.length).toBe(2);
      const context = review.context!;
      expect(text.slice(context.start, context.end)).toBe(calls[1]);
      expect(calls[1]).toContain("The council met.");
      expect(context.relation).toBe(mode === "timeout" ? "unavailable" : mode === "conflict" ? "REFUTES" : "SUPPORTS");
      expect(validateProvJsonLd(toProvJsonLd(result)).ok).toBe(true);
    });
  }
});
