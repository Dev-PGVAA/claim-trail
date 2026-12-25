import { safePublicUrl } from "@claim/core";
import { z } from "zod";

export type SearchResult = { url: string; title: string; rank: number; snippet: string };
export interface SearchProvider { search(claim: string): Promise<SearchResult[]>; readonly identifier: string; }
export interface StructuredModelProvider { readonly identifier: string; classify(claim: string, text: string, locale?: "en" | "ru"): Promise<{ relation: "SUPPORTS" | "REFUTES" | "ADDS_CONTEXT" | "INSUFFICIENT"; exactText: string; explanation: string; summary: string; sourceRole: "primary" | "secondary" | "unknown"; sourceRoleExplanation: string } | null>; }

const classificationSchema = z.object({
  relation: z.enum(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"]),
  exactText: z.string().min(1).max(1000),
  explanation: z.string().min(1).max(600),
  summary: z.string().min(1).max(1200),
  sourceRole: z.enum(["primary", "secondary", "unknown"]),
  sourceRoleExplanation: z.string().min(1).max(600),
}).strict();

const evidenceJsonSchema = {
  type: "object",
  properties: {
    relation: { type: "string", enum: ["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"] },
    exactText: { type: "string" },
    explanation: { type: "string" },
    summary: { type: "string" },
    sourceRole: { type: "string", enum: ["primary", "secondary", "unknown"] },
    sourceRoleExplanation: { type: "string" },
  },
  required: ["relation", "exactText", "explanation", "summary", "sourceRole", "sourceRoleExplanation"],
  additionalProperties: false,
} as const;

type Classification = z.infer<typeof classificationSchema>;

function usesRequestedLanguage(value: Classification, locale: "en" | "ru") {
  const authored = [value.explanation, value.summary, value.sourceRoleExplanation];
  return locale === "ru" ? authored.every((text) => /\p{Script=Cyrillic}/u.test(text)) : authored.every((text) => !/\p{Script=Cyrillic}/u.test(text));
}

const boundedNumber = (value: string | undefined, fallback: number, minimum: number, maximum: number) => {
  const parsed = value && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
};

function relevantDocumentSlice(claim: string, text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  const limit = boundedNumber(process.env.MODEL_INPUT_CHARACTERS, 4_800, 1_500, 8_000);
  if (compact.length <= limit) return compact;
  const terms = claim.toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  const lower = compact.toLocaleLowerCase();
  const match = terms.map((term) => lower.indexOf(term)).filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? 0;
  let start = Math.max(0, match - Math.floor(limit * .28));
  if (start + limit > compact.length) start = compact.length - limit;
  return compact.slice(start, start + limit);
}

function retryAfterMilliseconds(response: Response) {
  const value = response.headers.get("retry-after");
  if (!value) return 1_500;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? 1_500 : Math.max(0, date - Date.now());
}

async function isOutputParseFailure(response: Response) {
  if (response.status !== 400) return false;
  try {
    const payload = await response.clone().json() as { error?: { code?: unknown } };
    return payload.error?.code === "output_parse_failed";
  } catch { return false; }
}

export class TavilySearchProvider implements SearchProvider {
  readonly identifier = "tavily";
  constructor(private readonly apiKey: string) {}
  async search(claim: string) {
    let response: Response;
    try {
      response = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(boundedNumber(process.env.SEARCH_TIMEOUT_MS, 15_000, 1_000, 60_000)), body: JSON.stringify({ api_key: this.apiKey, query: claim, search_depth: "basic", max_results: 12, include_answer: false }) });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("Search provider timed out.");
      throw error;
    }
    if (!response.ok) throw new Error(`Search provider returned ${response.status}.`);
    const payload = await response.json() as { results?: Array<{ url?: string; title?: string; content?: string }> };
    return (payload.results ?? []).flatMap((result, index) => {
      if (!result.url) return [];
      const checked = safePublicUrl(result.url);
      return checked.ok ? [{ url: checked.url.toString(), title: result.title ?? "Unknown", rank: index + 1, snippet: result.content ?? "" }] : [];
    });
  }
}

export class GroqResponsesProvider implements StructuredModelProvider {
  readonly identifier: string;
  constructor(private readonly apiKey: string, private readonly model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b") { this.identifier = `groq:${model}`; }
  async classify(claim: string, text: string, locale: "en" | "ru" = "en") {
    const outputLanguage = locale === "ru" ? "Russian" : "English";
    const instructions = `Classify the document's relation to the claim and summarize the article's relevant contents. Write every model-authored natural-language field—summary, explanation, and sourceRoleExplanation—only in ${outputLanguage}. Keep exactText unchanged in the source language and quote only an exact, contiguous fragment from the provided document. The summary must be concise, grounded only in the document, and must not be presented as evidence. Classify sourceRole as primary only when this document is the original record, dataset, report, or direct statement responsible for the fact; use secondary when it reports or interprets another source; otherwise use unknown. Explain that role without inventing metadata. Do not invent text, URLs, sources, or facts. If no exact fragment is useful, return INSUFFICIENT with a short explanation and an exact relevant sentence.`;
    const userContent = `Claim: ${claim}\n\nDocument:\n${relevantDocumentSlice(claim, text)}`;
    for (let languageAttempt = 0; languageAttempt < 2; languageAttempt += 1) {
      const languageInstruction = languageAttempt === 0 ? instructions : `${instructions} Your previous response used the wrong language. This retry must use ${outputLanguage} in all three model-authored fields.`;
      let response: Response | null = null;
      for (let transportAttempt = 0; transportAttempt < 2; transportAttempt += 1) {
        const systemContent = transportAttempt === 0 ? languageInstruction : `${languageInstruction} Output the JSON object immediately. Do not include reasoning, a preamble, or any text outside the schema.`;
        const body = JSON.stringify({
          model: this.model,
          messages: [{ role: "system", content: systemContent }, { role: "user", content: userContent }],
          reasoning_effort: "low",
          max_completion_tokens: 700,
          response_format: { type: "json_schema", json_schema: { name: "evidence_classification", strict: true, schema: evidenceJsonSchema } },
        });
        try {
          response = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" }, signal: AbortSignal.timeout(boundedNumber(process.env.MODEL_TIMEOUT_MS, 15_000, 1_000, 60_000)), body });
        } catch (error) {
          if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("Structured model provider timed out.");
          throw error;
        }
        if (response.ok) break;
        if (transportAttempt === 1) throw new Error(`Structured model provider returned ${response.status}.`);
        if (response.status === 429) {
          const maximumWait = boundedNumber(process.env.GROQ_RETRY_MAX_MS, 15_000, 0, 30_000);
          await new Promise((resolve) => setTimeout(resolve, Math.min(maximumWait, retryAfterMilliseconds(response!))));
          continue;
        }
        if (await isOutputParseFailure(response)) continue;
        throw new Error(`Structured model provider returned ${response.status}.`);
      }
      if (!response?.ok) return null;
      const payload = await response.json() as { choices?: Array<{ message?: { content?: string | null } }> };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) return null;
      try {
        const classification = classificationSchema.parse(JSON.parse(content));
        if (usesRequestedLanguage(classification, locale)) return classification;
      } catch { return null; }
    }
    return null;
  }
}

export function configuredProviders() {
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  return {
    search: tavilyKey ? new TavilySearchProvider(tavilyKey) : null,
    model: groqKey ? new GroqResponsesProvider(groqKey) : null,
  };
}
