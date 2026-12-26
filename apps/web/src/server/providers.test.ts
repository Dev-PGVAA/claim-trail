import { afterEach, describe, expect, test } from "bun:test";
import {
  extractIndexedPassages,
  extractSearchKeywords,
  GroqResponsesProvider,
  rankAndDiversifyCandidates,
  relevantDocumentSlice,
  SearxngSearchProvider,
  stripPassageIdLeak,
  TavilySearchProvider,
} from "./providers";

const originalFetch = globalThis.fetch;
const originalModelInputCharacters = process.env.MODEL_INPUT_CHARACTERS;
const originalSearchTimeout = process.env.SEARCH_TIMEOUT_MS;
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalModelInputCharacters === undefined) delete process.env.MODEL_INPUT_CHARACTERS;
  else process.env.MODEL_INPUT_CHARACTERS = originalModelInputCharacters;
  if (originalSearchTimeout === undefined) delete process.env.SEARCH_TIMEOUT_MS;
  else process.env.SEARCH_TIMEOUT_MS = originalSearchTimeout;
});

describe("TavilySearchProvider & candidate ranking", () => {
  test("applies a timeout signal and discards unsafe or malformed result URLs", async () => {
    process.env.SEARCH_TIMEOUT_MS = "1000";
    let request: Request | undefined;
    globalThis.fetch = async (input, init) => {
      request = new Request(input, init);
      return Response.json({ results: [
        { url: "https://example.org/article", title: "Public article", content: "Snippet" },
        { url: "javascript:alert(1)", title: "Unsafe" },
        { url: "not a URL", title: "Malformed" },
      ] });
    };
    await expect(new TavilySearchProvider("test-key").search("A sufficiently long factual claim for testing."))
      .resolves.toEqual([{ url: "https://example.org/article", title: "Public article", rank: 1, snippet: "Snippet" }]);
    expect(request?.signal).toBeDefined();
  });

  test("falls back to legacy body api_key when Bearer auth returns 403", async () => {
    let calls = 0;
    globalThis.fetch = async (_input, init) => {
      calls += 1;
      const headers = new Headers(init?.headers);
      if (headers.get("authorization")) return new Response("Forbidden", { status: 403 });
      return Response.json({ results: [{ url: "https://example.org/ok", title: "OK", content: "Text" }] });
    };
    await expect(new TavilySearchProvider("tvly-test").search("A sufficiently long factual claim for testing."))
      .resolves.toEqual([{ url: "https://example.org/ok", title: "OK", rank: 1, snippet: "Text" }]);
    expect(calls).toBe(2);
  });

  test("selects highest-density relevant slice and diversifies candidate domains", () => {
    process.env.MODEL_INPUT_CHARACTERS = "1500";
    const intro = "Dietary supplements are widely used during athletic training and sports events. ".repeat(60);
    const target = "Overall, creatine enhances performance during repeated short bursts of intense intermittent activity such as sprinting and weightlifting.";
    const outro = "General hydration and nutrition guidance for athletes. ".repeat(40);
    const slice = relevantDocumentSlice("Creatine supplements can improve performance during repeated short bursts of intense activity.", `${intro}${target}${outro}`);
    expect(slice).toContain("creatine enhances performance");
    expect(extractSearchKeywords("Креатин повышает результативность в коротких подходах")).toContain("креатин");

    const ranked = rankAndDiversifyCandidates("Creatine improves sprint performance", [
      { url: "https://shop-atlet.ru/catalog/creatine", title: "Креатин купить в интернет-магазине цена", rank: 1, snippet: "купить креатин доставка" },
      { url: "https://same.org/1", title: "Creatine sprint guide 1", rank: 2, snippet: "creatine performance" },
      { url: "https://same.org/2", title: "Creatine sprint guide 2", rank: 3, snippet: "creatine performance" },
      { url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5469049/", title: "Creatine clinical review", rank: 4, snippet: "sprint performance" },
    ]);
    expect(new URL(ranked[0]!.url).hostname).toBe("pmc.ncbi.nlm.nih.gov");
    expect(new URL(ranked.at(-1)!.url).hostname).toBe("shop-atlet.ru");
    expect(stripPassageIdLeak("Пассаж P14 содержит утверждение, что креатин полезен.", "ru")).toBe("Выбранная цитата содержит утверждение, что креатин полезен.");
    expect(stripPassageIdLeak("Passage [P3] confirms creatine helps.", "en")).toBe("The selected quotation confirms creatine helps.");
  });
});

describe("SearxngSearchProvider", () => {
  test("queries local SearXNG JSON API and filters out non-article and unsafe URLs", async () => {
    globalThis.fetch = async () => Response.json({
      results: [
        { url: "https://ods.od.nih.gov/factsheets/ExerciseAndAthleticPerformance-Consumer/", title: "NIH ODS", content: "Creatine facts" },
        { url: "https://example.org/brochure.pdf", title: "PDF" },
        { url: "https://www.youtube.com/watch?v=123", title: "Video" },
        { url: "http://127.0.0.1:8080/internal", title: "Local" },
      ],
    });
    await expect(new SearxngSearchProvider("http://127.0.0.1:8888").search("Creatine improves intense exercise performance."))
      .resolves.toEqual([{ url: "https://ods.od.nih.gov/factsheets/ExerciseAndAthleticPerformance-Consumer/", title: "NIH ODS", rank: 1, snippet: "Creatine facts" }]);
  });
});

describe("GroqResponsesProvider (A3 indexed passage selection)", () => {
  test("extracts exact UTF-16 passage ranges matching readableText.slice(start, end)", () => {
    const doc = "First intro sentence about spaceflight. Voyager 1 entered interstellar space in 2012. Follow-up telemetry continued afterward.";
    const { passages, formatted } = extractIndexedPassages("Voyager 1 entered interstellar space in 2012.", doc);
    expect(passages.length).toBeGreaterThanOrEqual(2);
    for (const p of passages) {
      expect(doc.slice(p.start, p.end)).toBe(p.text);
    }
    expect(formatted).toContain("[P1]");
    expect(formatted).toContain("Voyager 1 entered interstellar space in 2012.");
  });

  test("keeps evidence after 40 short paragraphs within the formatted budget", () => {
    process.env.MODEL_INPUT_CHARACTERS = "1500";
    const quote = "The council moved the hearing to Friday.";
    const doc = "📄 Header\n".repeat(45) + quote + "\n" + "Additional text.\n".repeat(100);
    const { passages, formatted } = extractIndexedPassages("When is the hearing?", doc);
    const selected = passages.find(p => p.text === quote)!;
    expect(selected.id).toBe("P46");
    expect(doc.slice(selected.start, selected.end)).toBe(quote);
    expect(formatted.length).toBeLessThanOrEqual(1500);
    expect(formatted).toContain("[P46] " + quote);
  });

  test("resolves selected passageId on server without trusting model text or offsets", async () => {
    let request: Request | undefined;
    const doc = "Background note. Voyager 1 entered interstellar space in 2012.";
    globalThis.fetch = async (input, init) => {
      request = new Request(input, init);
      return Response.json({
        choices: [{
          message: {
            content: JSON.stringify({
              relation: "SUPPORTS",
              noRelevantPassage: false,
              passageId: "P2",
              explanation: "Документ прямо подтверждает утверждение.",
              summary: "Статья сообщает о выходе Voyager 1 в межзвёздное пространство в 2012 году.",
              sourceRole: "primary",
              sourceRoleExplanation: "Это прямой отчёт владельца миссии.",
            }),
          },
        }],
      });
    };
    const provider = new GroqResponsesProvider("test-key", "openai/gpt-oss-20b");
    const result = await provider.classify("Voyager 1 entered interstellar space in 2012.", doc, "ru");
    expect(result).toMatchObject({
      outcome: "classified",
      relation: "SUPPORTS",
      passageId: "P2",
      exactText: "Voyager 1 entered interstellar space in 2012.",
      matchMethod: "indexed_passage",
      sourceRole: "primary",
    });
    expect(request?.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    const payload = await request?.json();
    expect(payload?.response_format.json_schema.strict).toBe(true);
    expect(payload?.messages[0].content).toContain("only in Russian");
    expect(payload?.messages[1].content).toContain("[P2] Voyager 1 entered interstellar space in 2012.");
  });

  test("explicitly distinguishes no_relevant_quote and invalid_passage_id", async () => {
    const doc = "First sentence about weather. Second sentence about clouds.";
    globalThis.fetch = async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            relation: "INSUFFICIENT",
            noRelevantPassage: true,
            passageId: null,
            explanation: "The document does not discuss the claim.",
            summary: "Article about weather and clouds.",
            sourceRole: "secondary",
            sourceRoleExplanation: "General weather note.",
          }),
        },
      }],
    });
    const noQuote = await new GroqResponsesProvider("test-key").classify("Voyager 1 entered interstellar space in 2012.", doc, "en");
    expect(noQuote?.outcome).toBe("no_relevant_quote");

    globalThis.fetch = async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            relation: "SUPPORTS",
            noRelevantPassage: false,
            passageId: "P99",
            explanation: "Claimed passage P99.",
            summary: "Article about weather and clouds.",
            sourceRole: "secondary",
            sourceRoleExplanation: "General weather note.",
          }),
        },
      }],
    });
    const badId = await new GroqResponsesProvider("test-key").classify("Voyager 1 entered interstellar space in 2012.", doc, "en");
    expect(badId).toMatchObject({ outcome: "invalid_passage_id", requestedPassageId: "P99" });
  });

  test("retries once when model-authored fields ignore the selected language", async () => {
    let requests = 0;
    globalThis.fetch = async () => {
      requests += 1;
      const localized = requests === 1
        ? { explanation: "The document supports the claim.", summary: "A short English summary.", sourceRoleExplanation: "This is a primary report." }
        : { explanation: "Документ подтверждает утверждение.", summary: "Краткое русское резюме.", sourceRoleExplanation: "Это первичный отчёт." };
      return Response.json({
        choices: [{
          message: { content: JSON.stringify({ relation: "SUPPORTS", noRelevantPassage: false, passageId: "P1", sourceRole: "primary", ...localized }) },
        }],
      });
    };
    await expect(new GroqResponsesProvider("test-key").classify("A sufficiently long factual claim for testing.", "The stored source sentence.", "ru")).resolves.toMatchObject({ outcome: "classified", summary: "Краткое русское резюме." });
    expect(requests).toBe(2);
  });

  test("does not pass malformed structured output into the pipeline", async () => {
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({ relation: "TRUE", passageId: "P1", explanation: "invalid relation" }) } }] });
    await expect(new GroqResponsesProvider("test-key").classify("A sufficiently long English claim for testing.", "A document sentence.")).resolves.toBeNull();
  });

  test("retries one rate-limited request using retry-after", async () => {
    let requests = 0;
    globalThis.fetch = async () => {
      requests += 1;
      if (requests === 1) return Response.json({ error: { message: "rate limited" } }, { status: 429, headers: { "retry-after": "0" } });
      return Response.json({ choices: [{ message: { content: JSON.stringify({ relation: "REFUTES", noRelevantPassage: false, passageId: "P1", explanation: "The document directly contradicts the claim.", summary: "The document classifies the Sun as a star.", sourceRole: "primary", sourceRoleExplanation: "The source is a direct institutional record." }) } }] });
    };
    await expect(new GroqResponsesProvider("test-key").classify("The Sun is a planet in the Solar System.", "The Sun is a star, not a planet.")).resolves.toMatchObject({ outcome: "classified", relation: "REFUTES" });
    expect(requests).toBe(2);
  });

  test("retries one Groq structured-output parse failure with a JSON-only instruction", async () => {
    let requests = 0;
    let retryRequest: Request | undefined;
    globalThis.fetch = async (input, init) => {
      requests += 1;
      if (requests === 1) return Response.json({ error: { code: "output_parse_failed", message: "Parsing failed" } }, { status: 400 });
      retryRequest = new Request(input, init);
      return Response.json({ choices: [{ message: { content: JSON.stringify({ relation: "SUPPORTS", noRelevantPassage: false, passageId: "P1", explanation: "The document directly supports the claim.", summary: "The document contains the relevant result.", sourceRole: "primary", sourceRoleExplanation: "This is the original report." }) } }] });
    };
    await expect(new GroqResponsesProvider("test-key").classify("A sufficiently long factual claim for testing.", "The stored source sentence.", "en")).resolves.toMatchObject({ outcome: "classified", relation: "SUPPORTS" });
    expect(requests).toBe(2);
    expect((await retryRequest?.json())?.messages[0].content).toContain("Do not include reasoning");
  });

  test("locates Cyrillic claim terms inside a long Russian article", async () => {
    process.env.MODEL_INPUT_CHARACTERS = "1500";
    let request: Request | undefined;
    globalThis.fetch = async (input, init) => {
      request = new Request(input, init);
      return Response.json({ choices: [{ message: { content: JSON.stringify({ relation: "SUPPORTS", noRelevantPassage: false, passageId: "P1", explanation: "Статья прямо подтверждает утверждение.", summary: "Материал описывает движение Земли вокруг Солнца.", sourceRole: "secondary", sourceRoleExplanation: "Это научно-популярное изложение." }) } }] });
    };
    const prefix = "Вводный текст без ключевых терминов. ".repeat(90);
    const sentence = "Земля совершает один оборот вокруг Солнца примерно за 365 дней.";
    await new GroqResponsesProvider("test-key").classify(sentence, `${prefix}${sentence}`, "ru");
    const payload = await request?.json();
    expect(payload?.messages[1].content).toContain(sentence);
  });

  test("falls back to default model when GROQ_MODEL is blank and normalizes timeout errors", async () => {
    const previousModel = process.env.GROQ_MODEL;
    process.env.GROQ_MODEL = "   ";
    try {
      const provider = new GroqResponsesProvider("test-key");
      expect(provider.identifier).toBe("groq:openai/gpt-oss-20b");
      globalThis.fetch = async () => { throw new DOMException("The operation timed out.", "TimeoutError"); };
      await expect(provider.classify("A sufficiently long factual claim for testing.", "The stored source sentence.")).rejects.toThrow("Structured model provider timed out.");
    } finally {
      if (previousModel === undefined) delete process.env.GROQ_MODEL;
      else process.env.GROQ_MODEL = previousModel;
    }
  });
});

describe("Passage-only review requests", () => {
  test("disabled by default and sends only the claim and stored quote when enabled", async () => {
    expect(new GroqResponsesProvider("test").reviewRelation).toBeUndefined();
    let payload!: { messages: { content: string }[] };
    globalThis.fetch = async (_, options) => {
      payload = JSON.parse(String(options?.body));
      return Response.json({ choices: [{ message: { content: '{"relation":"ADDS_CONTEXT"}' } }] });
    };
    const provider = new GroqResponsesProvider("test", "review-model", { reviewRelations: true });
    expect(await provider.reviewRelation!("Claim", "Exact quote")).toBe("ADDS_CONTEXT");
    expect(JSON.parse(payload.messages[1].content)).toEqual({ claim: "Claim", passage: "Exact quote" });
  });

  test("rejects extra output fields and HTTP errors", async () => {
    const provider = new GroqResponsesProvider("test", "review-model", { reviewRelations: true });
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: '{"relation":"SUPPORTS","other":true}' } }] });
    await expect(provider.reviewRelation!("Claim", "Quote")).rejects.toThrow();
    globalThis.fetch = async () => new Response("private", { status: 429 });
    await expect(provider.reviewRelation!("Claim", "Quote")).rejects.toThrow("Passage review HTTP 429");
  });
});

test("context review requires both explicit switches", () => {
  expect(new GroqResponsesProvider("test").reviewContext).toBe(false);
  expect(new GroqResponsesProvider("test", "model", { reviewContext: true }).reviewContext).toBe(false);
  expect(new GroqResponsesProvider("test", "model", { reviewRelations: true }).reviewContext).toBe(false);
  expect(new GroqResponsesProvider("test", "model", { reviewRelations: true, reviewContext: true }).reviewContext).toBe(true);
});
