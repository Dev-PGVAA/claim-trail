import { describe, expect, test } from "bun:test";
import { loadDemoCase, loadInstructionalDemoCase } from "@claim/fixtures";
import { runLiveAnalysis, type FetchedArticle } from "../server/pipeline";
import {
  defaultWorkspaceFilters,
  focusedEvidenceTrail,
  formatVerdictNarrative,
  projectWorkspace,
  resolveSelection,
} from "./workspace-projection";

const longPad = " Дополнительный контекст статьи для проверки минимальной длины текста и сохранения снимка страницы для воспроизводимого аудита.";
const fakeFetched = (url: string, title: string, text: string): FetchedArticle => ({
  finalUrl: url, html: "", readableText: text, title, author: null, organization: new URL(url).hostname,
  publishedAt: "2025-05-01T00:00:00.000Z", httpStatus: 200, contentType: "text/html", retrievalMethod: "html",
  outboundEvidenceLinks: [],
});

describe("workspace projection & focused trail (Acceptance B)", () => {
  test("selecting one argument in the 4-page / 2-quote A-test highlights exactly 3 nodes and 2 edges", async () => {
    const claim = "Креатин повышает результативность в коротких интенсивных подходах.";
    const pages: Record<string, FetchedArticle> = {
      "https://workoutify.example/1": fakeFetched("https://workoutify.example/1", "Workoutify", `Вводный текст. Креатин повышает мощность в коротких взрывных подходах.${longPad}`),
      "https://fitguide.example/2": fakeFetched("https://fitguide.example/2", "FitGuide", `Вводный текст. Приём креатина улучшает результаты в повторных коротких спринтах.${longPad}`),
      "https://blog.example/3": fakeFetched("https://blog.example/3", "Sleep Blog", `Текст про сон и восстановление после прогулок.${longPad}`),
      "https://other.example/4": fakeFetched("https://other.example/4", "Diet Notes", `Общие заметки о воде и режиме дня.${longPad}`),
    };
    const analysis = await runLiveAnalysis(claim, claim, "ru", [], [claim], null, null, {
      search: { identifier: "searxng", search: async () => Object.keys(pages).map((url, idx) => ({ url, title: pages[url]!.title!, rank: idx + 1, snippet: "креатин" })) },
      fallbackSearch: null,
      scientificSearch: null,
      model: {
        identifier: "groq:test",
        classify: async (_c, text) => {
          if (text.includes("взрывных подходах")) {
            const q = "Креатин повышает мощность в коротких взрывных подходах.";
            const s = text.indexOf(q);
            return { outcome: "classified", relation: "SUPPORTS", exactText: q, passageId: "P2", passageRange: { start: s, end: s + q.length }, matchMethod: "indexed_passage", explanation: "Поддерживает тезис.", summary: "Обзор креатина.", sourceRole: "secondary", sourceRoleExplanation: "Вторичная статья." };
          }
          if (text.includes("повторных коротких спринтах")) {
            const q = "Приём креатина улучшает результаты в повторных коротких спринтах.";
            const s = text.indexOf(q);
            return { outcome: "classified", relation: "SUPPORTS", exactText: q, passageId: "P2", passageRange: { start: s, end: s + q.length }, matchMethod: "indexed_passage", explanation: "Поддерживает тезис.", summary: "Руководство по креатину.", sourceRole: "secondary", sourceRoleExplanation: "Вторичная статья." };
          }
          return { outcome: "no_relevant_quote", relation: "INSUFFICIENT", explanation: "Нет цитаты.", summary: "Другая тема.", sourceRole: "secondary", sourceRoleExplanation: "Блог." };
        },
      },
      fetchArticle: async (url) => pages[url]!,
    });

    const projection = projectWorkspace(analysis, defaultWorkspaceFilters());
    expect(projection.visibleArguments).toHaveLength(2);
    expect(projection.excludedPages).toHaveLength(2);

    const firstArgEdge = projection.visibleArguments[0]!.edge;
    const trail = focusedEvidenceTrail({ kind: "edge", id: firstArgEdge.id }, projection.visibleNodes, projection.visibleEdges)!;
    // B acceptance criterion: 3 nodes (Source, Fragment, Claim) and 2 edges (QUOTES, SUPPORTS)
    expect(trail.activeNodes.size).toBe(3);
    expect(trail.activeEdges.size).toBe(2);

    const narrative = formatVerdictNarrative(analysis.evidenceSummary, analysis, "ru");
    expect(narrative.headline).toBe("Есть поддержка");
    expect(narrative.basis).toContain("Обе из вторичных публикаций");
    expect(narrative.basis).toContain("нет фрагмента первоисточника");
  });

  test("collapseDuplicates hides orphaned fragments of duplicate copies and resolves selection safely", () => {
    const bridge = loadInstructionalDemoCase();
    const base = projectWorkspace(bridge, defaultWorkspaceFilters());
    expect(base.visibleArguments).toHaveLength(3);

    const collapsed = projectWorkspace(bridge, { ...defaultWorkspaceFilters(), collapseDuplicates: true });
    // Duplicate Daily Wire source AND its fragment must both be excluded
    expect(collapsed.visibleArguments).toHaveLength(2);
    expect(collapsed.visibleNodes.some((n) => n.id.includes("source:2"))).toBe(false);

    // If selection pointed to the hidden duplicate edge, resolveSelection picks the next visible argument
    const duplicateArg = base.visibleArguments.find((a) => a.isDuplicateCopy)!;
    const nextSelection = resolveSelection({ kind: "edge", id: duplicateArg.edge.id }, collapsed);
    expect(nextSelection?.kind).toBe("edge");
    expect(nextSelection?.id).not.toBe(duplicateArg.edge.id);
    expect(collapsed.visibleEdgeIds.has(nextSelection!.id)).toBe(true);
  });

  test("primaryOnly on secondary-only case marks emptyBecauseOfFilters without changing base summary", () => {
    const everest = loadDemoCase("everest-height");
    const filtered = projectWorkspace(everest, { ...defaultWorkspaceFilters(), primaryOnly: true });
    expect(filtered.visibleArguments).toHaveLength(0);
    expect(filtered.emptyBecauseOfFilters).toBe(true);
    expect(everest.evidenceSummary?.status).toBe("MIXED");
  });
});
