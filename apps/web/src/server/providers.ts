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

const sliceStopwords = new Set([
  "about", "after", "again", "against", "almost", "also", "although", "always", "among", "another", "around",
  "because", "before", "being", "between", "both", "could", "does", "during", "each", "either", "every",
  "from", "have", "having", "into", "just", "many", "more", "most", "much", "neither", "only", "other",
  "over", "same", "should", "since", "some", "such", "than", "that", "their", "them", "then", "there",
  "these", "they", "this", "those", "through", "under", "very", "were", "what", "when", "where", "which",
  "while", "with", "within", "without", "would",
  "более", "будет", "будут", "была", "были", "было", "быть", "всего", "всех", "даже", "если", "есть",
  "затем", "здесь", "или", "именно", "когда", "которая", "которого", "которой", "котором", "которую",
  "которые", "который", "которых", "кроме", "либо", "между", "менее", "можно", "может", "могут", "надо",
  "него", "неё", "никогда", "нужно", "однако", "около", "очень", "перед", "пока", "после", "почти",
  "просто", "свои", "своих", "себя", "сейчас", "сильно", "среди", "также", "такой", "такие", "только",
  "того", "тогда", "тоже", "тому", "хотя", "через", "чтобы", "этим", "этих", "этого", "этой", "этом", "этот",
]);

export function extractSearchKeywords(claim: string, maxTerms = 5): string[] {
  const raw = claim.toLocaleLowerCase().match(/[\p{L}\p{N}-]{3,}/gu) ?? [];
  const filtered = raw.filter((token) => token.length >= 4 && !sliceStopwords.has(token));
  const pool = filtered.length ? filtered : raw;
  const unique = [...new Set(pool)];
  return unique.slice(0, maxTerms);
}

export function relevantDocumentSlice(claim: string, text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  const limit = boundedNumber(process.env.MODEL_INPUT_CHARACTERS, 4_800, 1_500, 8_000);
  if (compact.length <= limit) return compact;
  const allTerms = [...new Set(claim.toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])];
  const meaningful = allTerms.filter((term) => !sliceStopwords.has(term));
  const terms = meaningful.length ? meaningful : allTerms;
  if (!terms.length) return compact.slice(0, limit);
  const lower = compact.toLocaleLowerCase();
  const step = Math.max(250, Math.floor(limit / 6));
  let bestStart = 0;
  let bestScore = -1;
  for (let start = 0; start < compact.length; start += step) {
    const windowEnd = Math.min(compact.length, start + limit);
    const segment = lower.slice(start, windowEnd);
    let score = 0;
    let distinctHits = 0;
    for (const term of terms) {
      if (segment.includes(term)) {
        distinctHits += 1;
        score += Math.min(12, term.length);
      }
    }
    score += distinctHits * 6;
    if (score > bestScore) {
      bestScore = score;
      bestStart = start;
    }
    if (windowEnd >= compact.length) break;
  }
  if (bestStart + limit > compact.length) bestStart = Math.max(0, compact.length - limit);
  if (bestStart > 0) {
    const spaceIndex = compact.indexOf(" ", bestStart);
    if (spaceIndex > bestStart && spaceIndex - bestStart < 80) bestStart = spaceIndex + 1;
  }
  return compact.slice(bestStart, bestStart + limit);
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

const nonArticleHostPattern = /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|x\.com|twitter\.com|vk\.com|t\.me|pinterest\.com|reddit\.com)$/i;

function isLikelyPublicArticleUrl(url: URL) {
  if (nonArticleHostPattern.test(url.hostname)) return false;
  if (/\.(?:pdf|png|jpe?g|gif|webp|svg|mp4|mp3|zip|docx?|xlsx?|pptx?)$/i.test(url.pathname)) return false;
  return true;
}

export class SearxngSearchProvider implements SearchProvider {
  readonly identifier = "searxng";
  constructor(private readonly baseUrl: string) {}
  async search(claim: string): Promise<SearchResult[]> {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 15_000, 1_000, 60_000);
    const hasCyrillic = /\p{Script=Cyrillic}/u.test(claim);
    const cleanBase = this.baseUrl.replace(/\/+$/, "");
    const queryUrl = `${cleanBase}/search?q=${encodeURIComponent(claim)}&format=json&language=${hasCyrillic ? "ru-RU" : "en-US"}`;
    let response: Response;
    try {
      response = await fetch(queryUrl, {
        headers: { accept: "application/json", "user-agent": "ClaimTrail/1.0 (local-searxng)" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("Local SearXNG search timed out.");
      throw new Error("Local SearXNG instance is unreachable.");
    }
    if (!response.ok) throw new Error(`Local SearXNG returned ${response.status}.`);
    const payload = await response.json() as { results?: Array<{ url?: string; title?: string; content?: string }> };
    const seen = new Set<string>();
    const results: SearchResult[] = [];
    for (const item of payload.results ?? []) {
      if (!item.url) continue;
      const checked = safePublicUrl(item.url);
      if (!checked.ok || !isLikelyPublicArticleUrl(checked.url)) continue;
      const href = checked.url.toString();
      if (seen.has(href)) continue;
      seen.add(href);
      results.push({ url: href, title: item.title?.trim() || checked.url.hostname, rank: results.length + 1, snippet: item.content?.trim() ?? "" });
      if (results.length >= 12) break;
    }
    return results;
  }
}

export class TavilySearchProvider implements SearchProvider {
  readonly identifier = "tavily";
  constructor(private readonly apiKey: string) {}
  async search(claim: string) {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 15_000, 1_000, 60_000);
    const payloadBase = { query: claim, search_depth: "basic", max_results: 12, include_answer: false };
    const call = async (useBearer: boolean) => {
      try {
        return await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: useBearer
            ? { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` }
            : { "content-type": "application/json" },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify(useBearer ? payloadBase : { api_key: this.apiKey, ...payloadBase }),
        });
      } catch (error) {
        if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("Search provider timed out.");
        throw error;
      }
    };
    let response = await call(true);
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      response = await call(false);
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

export class OpenKnowledgeSearchProvider implements SearchProvider {
  readonly identifier = "open-knowledge:wikipedia+europepmc";
  async search(claim: string): Promise<SearchResult[]> {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 12_000, 1_000, 30_000);
    const headers = { accept: "application/json", "user-agent": "ClaimTrail/1.0 (https://github.com/Dev-PGVAA/claim-trail)" };
    const hasCyrillic = /\p{Script=Cyrillic}/u.test(claim);
    const wikiLang = hasCyrillic ? "ru" : "en";
    const keywords = extractSearchKeywords(claim, 5);
    const shortQuery = keywords.join(" ") || claim.slice(0, 120);
    const properNouns = [...new Set(claim.slice(1).match(/\b[\p{Lu}][\p{L}\p{N}-]{2,}\b/gu) ?? [])].slice(0, 3).join(" ");
    const leadTwo = keywords.slice(0, 2).join(" ");
    const leadOne = keywords[0] ?? "";

    const searchWikipedia = async (lang: "en" | "ru", query: string): Promise<SearchResult[]> => {
      if (!query.trim()) return [];
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=4&format=json`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return [];
      const data = await response.json() as { query?: { search?: Array<{ title?: string; snippet?: string }> } };
      return (data.query?.search ?? []).flatMap((item, index) => {
        if (!item.title) return [];
        const pageUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(item.title.replaceAll(" ", "_"))}`;
        const checked = safePublicUrl(pageUrl);
        return checked.ok ? [{ url: checked.url.toString(), title: `${item.title} — Wikipedia`, rank: index + 1, snippet: (item.snippet ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }] : [];
      });
    };

    const searchEuropePmc = async (query: string): Promise<SearchResult[]> => {
      const latinTerms = query.match(/[A-Za-z0-9-]{4,}/g) ?? [];
      const epmcQuery = latinTerms.length >= 2 ? latinTerms.slice(0, 5).join(" ") : (!hasCyrillic ? query : "");
      if (!epmcQuery.trim()) return [];
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`${epmcQuery} OPEN_ACCESS:Y`)}&format=json&pageSize=4`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return [];
      const data = await response.json() as { resultList?: { result?: Array<{ pmcid?: string; title?: string; journalTitle?: string }> } };
      return (data.resultList?.result ?? []).flatMap((item, index) => {
        if (!item.pmcid || !/^PMC\d+$/i.test(item.pmcid)) return [];
        const articleUrl = `https://pmc.ncbi.nlm.nih.gov/articles/${item.pmcid.toLocaleUpperCase()}/`;
        const checked = safePublicUrl(articleUrl);
        return checked.ok ? [{ url: checked.url.toString(), title: item.title ?? item.pmcid, rank: index + 1, snippet: item.journalTitle ?? "Europe PMC Open Access" }] : [];
      });
    };

    const searchWikipediaTitle = async (lang: "en" | "ru", term: string): Promise<SearchResult[]> => {
      if (!term.trim()) return [];
      const url = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(term)}&limit=3&namespace=0&format=json`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return [];
      const data = await response.json() as [string, string[], string[], string[]];
      const titles = Array.isArray(data?.[1]) ? data[1] : [];
      const urls = Array.isArray(data?.[3]) ? data[3] : [];
      return titles.flatMap((title, index) => {
        const rawUrl = urls[index];
        if (!title || !rawUrl) return [];
        const checked = safePublicUrl(rawUrl);
        return checked.ok ? [{ url: checked.url.toString(), title: `${title} — Wikipedia`, rank: index + 1, snippet: "" }] : [];
      });
    };

    const [wikiTitleHits, wikiPrimary, epmcPrimary] = await Promise.allSettled([
      leadOne ? searchWikipediaTitle(wikiLang, leadOne) : Promise.resolve([]),
      searchWikipedia(wikiLang, shortQuery),
      searchEuropePmc(shortQuery),
    ]);
    const wikiSeen = new Set<string>();
    const wikiResults: SearchResult[] = [];
    const addWiki = (items: SearchResult[]) => {
      for (const item of items) {
        if (!wikiSeen.has(item.url)) {
          wikiSeen.add(item.url);
          wikiResults.push(item);
        }
      }
    };
    if (wikiTitleHits.status === "fulfilled") addWiki(wikiTitleHits.value);
    if (wikiPrimary.status === "fulfilled") addWiki(wikiPrimary.value);
    for (const altQuery of [properNouns, leadTwo, leadOne]) {
      if (wikiResults.length >= 4) break;
      if (altQuery && altQuery !== shortQuery) addWiki(await searchWikipedia(wikiLang, altQuery).catch(() => []));
    }
    const epmcResults = epmcPrimary.status === "fulfilled" ? epmcPrimary.value : [];
    const interleaved: SearchResult[] = [];
    const maxLen = Math.max(wikiResults.length, epmcResults.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (epmcResults[i]) interleaved.push(epmcResults[i]!);
      if (wikiResults[i]) interleaved.push(wikiResults[i]!);
    }
    return interleaved.map((item, index) => ({ ...item, rank: index + 1 }));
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
  const preferred = process.env.SEARCH_PROVIDER?.trim().toLowerCase();
  const searxngUrl = process.env.SEARXNG_URL?.trim();
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  let search: SearchProvider | null = null;
  if (preferred === "tavily" && tavilyKey) {
    search = new TavilySearchProvider(tavilyKey);
  } else if (preferred === "searxng" || searxngUrl) {
    search = new SearxngSearchProvider(searxngUrl || "http://127.0.0.1:8888");
  } else if (tavilyKey) {
    search = new TavilySearchProvider(tavilyKey);
  }
  return {
    search,
    model: groqKey ? new GroqResponsesProvider(groqKey) : null,
  };
}
