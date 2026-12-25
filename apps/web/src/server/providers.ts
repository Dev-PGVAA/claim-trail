import { canonicalizeUrl, safePublicUrl } from "@claim/core";
import { z } from "zod";
import { isPublicDemoMode } from "./runtime-mode";
import { ensureRootEnvLoaded } from "./env";

export type SearchResult = { url: string; title: string; rank: number; snippet: string };
export type SearchOptions = { extraQuery?: string | null };
export interface SearchProvider {
  search(claim: string, options?: SearchOptions): Promise<SearchResult[]>;
  readonly identifier: string;
}

export type IndexedPassage = {
  id: string;
  start: number;
  end: number;
  text: string;
};

export type ModelClassificationResult =
  | {
      outcome: "classified";
      relation: "SUPPORTS" | "REFUTES" | "ADDS_CONTEXT" | "INSUFFICIENT";
      exactText: string;
      passageId?: string;
      passageRange?: { start: number; end: number };
      matchMethod: "indexed_passage" | "exact";
      explanation: string;
      summary: string;
      sourceRole: "primary" | "secondary" | "unknown";
      sourceRoleExplanation: string;
    }
  | {
      outcome: "no_relevant_quote";
      relation: "INSUFFICIENT";
      explanation: string;
      summary: string;
      sourceRole: "primary" | "secondary" | "unknown";
      sourceRoleExplanation: string;
    }
  | {
      outcome: "invalid_passage_id";
      requestedPassageId: string;
      relation: "SUPPORTS" | "REFUTES" | "ADDS_CONTEXT" | "INSUFFICIENT";
      explanation: string;
      summary: string;
      sourceRole: "primary" | "secondary" | "unknown";
      sourceRoleExplanation: string;
    };

export interface StructuredModelProvider {
  readonly identifier: string;
  readonly quoteMode?: "indexed_passage" | "verbatim";
  classify(claim: string, text: string, locale?: "en" | "ru"): Promise<ModelClassificationResult | null>;
}

const indexedClassificationSchema = z.object({
  relation: z.enum(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"]),
  noRelevantPassage: z.boolean(),
  passageId: z.string().min(1).max(32).nullable(),
  explanation: z.string().min(1).max(600),
  summary: z.string().min(1).max(1200),
  sourceRole: z.enum(["primary", "secondary", "unknown"]),
  sourceRoleExplanation: z.string().min(1).max(600),
}).strict();

const verbatimClassificationSchema = z.object({
  relation: z.enum(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"]),
  noRelevantPassage: z.boolean().optional(),
  exactText: z.string().max(1000).nullable(),
  explanation: z.string().min(1).max(600),
  summary: z.string().min(1).max(1200),
  sourceRole: z.enum(["primary", "secondary", "unknown"]),
  sourceRoleExplanation: z.string().min(1).max(600),
}).strict();

const indexedJsonSchema = {
  type: "object",
  properties: {
    relation: { type: "string", enum: ["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"] },
    noRelevantPassage: { type: "boolean" },
    passageId: { type: ["string", "null"] },
    explanation: { type: "string" },
    summary: { type: "string" },
    sourceRole: { type: "string", enum: ["primary", "secondary", "unknown"] },
    sourceRoleExplanation: { type: "string" },
  },
  required: ["relation", "noRelevantPassage", "passageId", "explanation", "summary", "sourceRole", "sourceRoleExplanation"],
  additionalProperties: false,
} as const;

const verbatimJsonSchema = {
  type: "object",
  properties: {
    relation: { type: "string", enum: ["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT"] },
    noRelevantPassage: { type: "boolean" },
    exactText: { type: ["string", "null"] },
    explanation: { type: "string" },
    summary: { type: "string" },
    sourceRole: { type: "string", enum: ["primary", "secondary", "unknown"] },
    sourceRoleExplanation: { type: "string" },
  },
  required: ["relation", "noRelevantPassage", "exactText", "explanation", "summary", "sourceRole", "sourceRoleExplanation"],
  additionalProperties: false,
} as const;

function usesRequestedLanguage(value: { explanation: string; summary: string; sourceRoleExplanation: string }, locale: "en" | "ru") {
  const authored = [value.explanation, value.summary, value.sourceRoleExplanation];
  return locale === "ru"
    ? authored.every((text) => /\p{Script=Cyrillic}/u.test(text))
    : authored.every((text) => !/\p{Script=Cyrillic}/u.test(text));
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

function bestWindowRange(claim: string, text: string, limit: number): { start: number; end: number } {
  if (text.length <= limit) return { start: 0, end: text.length };
  const allTerms = [...new Set(claim.toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])];
  const meaningful = allTerms.filter((term) => !sliceStopwords.has(term));
  const terms = meaningful.length ? meaningful : allTerms;
  if (!terms.length) return { start: 0, end: Math.min(text.length, limit) };
  const lower = text.toLocaleLowerCase();
  const step = Math.max(250, Math.floor(limit / 6));
  let bestStart = 0;
  let bestScore = -1;
  for (let start = 0; start < text.length; start += step) {
    const windowEnd = Math.min(text.length, start + limit);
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
    if (windowEnd >= text.length) break;
  }
  if (bestStart + limit > text.length) bestStart = Math.max(0, text.length - limit);
  if (bestStart > 0) {
    const spaceMatch = text.slice(bestStart, Math.min(text.length, bestStart + 80)).search(/\s/);
    if (spaceMatch > 0) bestStart += spaceMatch + 1;
  }
  return { start: bestStart, end: Math.min(text.length, bestStart + limit) };
}

export function relevantDocumentSlice(claim: string, text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  const limit = boundedNumber(process.env.MODEL_INPUT_CHARACTERS, 4_800, 1_500, 8_000);
  const { start, end } = bestWindowRange(claim, compact, limit);
  return compact.slice(start, end);
}

function splitChunkRanges(text: string, start: number, end: number, maxPassageLen = 420): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const trimSpan = (s: number, e: number): { start: number; end: number } | null => {
    let left = s;
    let right = e;
    while (left < right && /\s/.test(text[left]!)) left += 1;
    while (right > left && /\s/.test(text[right - 1]!)) right -= 1;
    return right > left ? { start: left, end: right } : null;
  };

  let cursor = start;
  const sub = text.slice(start, end);
  // Split at paragraph breaks or sentence endings (. ! ? followed by whitespace)
  const boundaryRegex = /(?:\n{2,}|(?<=[.!?…]["»”')\]]?)\s+(?=[\p{L}\p{N}"«“(\[]))/gu;
  let match: RegExpExecArray | null;
  const rawSpans: Array<{ start: number; end: number }> = [];
  while ((match = boundaryRegex.exec(sub)) !== null) {
    const spanEnd = start + match.index;
    const trimmed = trimSpan(cursor, spanEnd);
    if (trimmed) rawSpans.push(trimmed);
    cursor = start + match.index + match[0].length;
  }
  const tail = trimSpan(cursor, end);
  if (tail) rawSpans.push(tail);

  for (const span of rawSpans) {
    if (span.end - span.start <= maxPassageLen) {
      ranges.push(span);
      continue;
    }
    // Split oversized sentences cleanly at whitespace/punctuation boundaries so passages stay contiguous and concise
    let pos = span.start;
    while (pos < span.end) {
      const targetEnd = Math.min(span.end, pos + maxPassageLen);
      if (targetEnd >= span.end) {
        const finalSpan = trimSpan(pos, span.end);
        if (finalSpan) ranges.push(finalSpan);
        break;
      }
      const chunk = text.slice(pos, targetEnd);
      const breakAt = Math.max(chunk.lastIndexOf("; "), chunk.lastIndexOf(", "), chunk.lastIndexOf(" "));
      const splitEnd = breakAt > 80 ? pos + breakAt + 1 : targetEnd;
      const part = trimSpan(pos, splitEnd);
      if (part) ranges.push(part);
      pos = splitEnd;
    }
  }
  return ranges;
}

/**
 * Selects the highest-relevance window in original readableText (preserving exact UTF-16 offsets)
 * and numbers contiguous passages [P1], [P2], ... so Groq selects a passageId instead of retyping text.
 */
export function extractIndexedPassages(claim: string, readableText: string): { passages: IndexedPassage[]; formatted: string } {
  const limit = boundedNumber(process.env.MODEL_INPUT_CHARACTERS, 4_800, 1_500, 8_000);
  const { start, end } = bestWindowRange(claim, readableText, limit);
  const rawRanges = splitChunkRanges(readableText, start, end);
  const fallbackTrimmed = (() => {
    let s = start; let e = end;
    while (s < e && /\s/.test(readableText[s]!)) s += 1;
    while (e > s && /\s/.test(readableText[e - 1]!)) e -= 1;
    return e > s ? [{ start: s, end: e }] : [];
  })();

  // Merge only tiny non-sentence stubs (< 12 chars) with neighbors while keeping strict contiguity
  const merged: Array<{ start: number; end: number }> = [];
  for (const range of rawRanges.length ? rawRanges : fallbackTrimmed) {
    const prev = merged.at(-1);
    if (prev && (range.end - range.start < 12 || prev.end - prev.start < 12) && range.end - prev.start <= 460) {
      prev.end = range.end;
    } else {
      merged.push({ ...range });
    }
  }

  const passages: IndexedPassage[] = [];
  const lines: string[] = [];
  let budget = limit;
  for (const range of merged) {
    const text = readableText.slice(range.start, range.end);
    if (!text.trim()) continue;
    const id = `P${passages.length + 1}`;
    const line = `[${id}] ${text.replace(/\s+/g, " ")}`;
    if (passages.length > 0 && line.length + 1 > budget) break;
    passages.push({ id, start: range.start, end: range.end, text });
    lines.push(line);
    budget -= line.length + 1;
    if (passages.length >= 40) break;
  }

  return { passages, formatted: lines.join("\n") };
}

/**
 * Deduplicates by canonical URL, scores relevance against claim keywords,
 * and orders round-robin across distinct domains so one domain cannot monopolize fetch slots.
 */
export function rankAndDiversifyCandidates(claim: string, results: SearchResult[]): SearchResult[] {
  const keywords = extractSearchKeywords(claim, 8);
  const deduped = new Map<string, SearchResult>();
  for (const item of results) {
    const canonical = canonicalizeUrl(item.url);
    if (!deduped.has(canonical)) deduped.set(canonical, item);
  }
  const scored = [...deduped.values()].map((item) => {
    const haystack = `${item.title} ${item.snippet}`.toLocaleLowerCase();
    let score = 0;
    for (const term of keywords) {
      if (haystack.includes(term)) score += item.title.toLocaleLowerCase().includes(term) ? 3 : 2;
    }
    const domain = (() => { try { return new URL(item.url).hostname.replace(/^www\./, ""); } catch { return item.url; } })();
    return { item, score, domain };
  });

  const byDomain = new Map<string, typeof scored>();
  for (const entry of scored) {
    const bucket = byDomain.get(entry.domain) ?? [];
    bucket.push(entry);
    byDomain.set(entry.domain, bucket);
  }
  for (const bucket of byDomain.values()) {
    bucket.sort((a, b) => b.score - a.score || a.item.rank - b.item.rank);
  }
  // Sort domain buckets by their best item's relevance score (then best original rank)
  const orderedBuckets = [...byDomain.values()].sort(
    (a, b) => b[0]!.score - a[0]!.score || a[0]!.item.rank - b[0]!.item.rank,
  );

  const diversified: SearchResult[] = [];
  let round = 0;
  while (true) {
    let added = false;
    for (const bucket of orderedBuckets) {
      const candidate = bucket[round];
      if (candidate) {
        diversified.push({ ...candidate.item, rank: diversified.length + 1 });
        added = true;
      }
    }
    if (!added) break;
    round += 1;
  }
  return diversified;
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
  async search(claim: string, options?: SearchOptions): Promise<SearchResult[]> {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 15_000, 1_000, 60_000);
    const query = options?.extraQuery?.trim() || claim;
    const hasCyrillic = /\p{Script=Cyrillic}/u.test(query);
    const cleanBase = this.baseUrl.replace(/\/+$/, "");
    const queryUrl = `${cleanBase}/search?q=${encodeURIComponent(query)}&format=json&language=${hasCyrillic ? "ru-RU" : "en-US"}`;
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
  async search(claim: string, options?: SearchOptions) {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 15_000, 1_000, 60_000);
    const query = options?.extraQuery?.trim() || claim;
    const payloadBase = { query, search_depth: "basic", max_results: 12, include_answer: false };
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
  async search(claim: string, options?: SearchOptions): Promise<SearchResult[]> {
    const timeoutMs = boundedNumber(process.env.SEARCH_TIMEOUT_MS, 12_000, 1_000, 30_000);
    const headers = { accept: "application/json", "user-agent": "ClaimTrail/1.0 (https://github.com/Dev-PGVAA/claim-trail)" };
    const effective = options?.extraQuery?.trim() ? `${claim} ${options.extraQuery.trim()}` : claim;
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

    const searchEuropePmc = async (queryText: string): Promise<SearchResult[]> => {
      const latinTerms = queryText.match(/[A-Za-z0-9-]{4,}/g) ?? [];
      const epmcQuery = latinTerms.length >= 2 ? [...new Set(latinTerms)].slice(0, 6).join(" ") : (!hasCyrillic ? shortQuery : "");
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

    const extraLatinTerms = (options?.extraQuery?.match(/[A-Za-z0-9-]{4,}/g) ?? []).slice(0, 4).join(" ");
    const [wikiTitleHits, wikiPrimary, wikiEnExtra, epmcPrimary] = await Promise.allSettled([
      leadOne ? searchWikipediaTitle(wikiLang, leadOne) : Promise.resolve([]),
      searchWikipedia(wikiLang, shortQuery),
      hasCyrillic && extraLatinTerms ? searchWikipedia("en", extraLatinTerms) : Promise.resolve([]),
      searchEuropePmc(effective),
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
    if (wikiEnExtra.status === "fulfilled") addWiki(wikiEnExtra.value);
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
  readonly quoteMode: "indexed_passage" | "verbatim";
  constructor(
    private readonly apiKey: string,
    private readonly model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    options?: { quoteMode?: "indexed_passage" | "verbatim" },
  ) {
    this.identifier = `groq:${model}`;
    this.quoteMode = options?.quoteMode ?? "indexed_passage";
  }

  async classify(claim: string, text: string, locale: "en" | "ru" = "en"): Promise<ModelClassificationResult | null> {
    const outputLanguage = locale === "ru" ? "Russian" : "English";
    const isIndexed = this.quoteMode === "indexed_passage";
    const indexed = isIndexed ? extractIndexedPassages(claim, text) : null;
    if (isIndexed && (!indexed || indexed.passages.length === 0)) return null;

    const instructions = isIndexed
      ? `Classify the document's relation to the claim and summarize the article's relevant contents. Write every model-authored natural-language field—summary, explanation, and sourceRoleExplanation—only in ${outputLanguage}. The document is split into numbered contiguous passages like [P1], [P2], etc. Select ONLY ONE passageId (for example "P3") that directly supports, refutes, or adds context to the claim. NEVER invent a passage ID or quote text yourself. If NO passage actually supports, refutes, or adds relevant context to the claim, set noRelevantPassage=true, passageId=null, and relation="INSUFFICIENT" — do NOT force a quote when there is no basis. The summary must be concise, grounded only in the document, and must not be presented as evidence. Classify sourceRole as primary only when this document is the original study, dataset, official record, or direct statement responsible for the fact; use secondary when it reports or summarizes another source; otherwise use unknown. Do not assign primary role based solely on domain name.`
      : `Classify the document's relation to the claim and summarize the article's relevant contents. Write every model-authored natural-language field—summary, explanation, and sourceRoleExplanation—only in ${outputLanguage}. Keep exactText unchanged in the source language and quote only an exact, contiguous fragment from the provided document. If no passage provides a basis for a relation, set noRelevantPassage=true, exactText=null, and relation="INSUFFICIENT". Classify sourceRole as primary only when this document is the original record, study, or dataset; use secondary when it reports another source; otherwise use unknown.`;

    const userContent = isIndexed
      ? `Claim: ${claim}\n\nNumbered passages:\n${indexed!.formatted}`
      : `Claim: ${claim}\n\nDocument:\n${relevantDocumentSlice(claim, text)}`;

    const jsonSchema = isIndexed ? indexedJsonSchema : verbatimJsonSchema;

    for (let languageAttempt = 0; languageAttempt < 2; languageAttempt += 1) {
      const languageInstruction = languageAttempt === 0
        ? instructions
        : `${instructions} Your previous response used the wrong language. This retry must use ${outputLanguage} in all three model-authored fields.`;
      let response: Response | null = null;
      for (let transportAttempt = 0; transportAttempt < 2; transportAttempt += 1) {
        const systemContent = transportAttempt === 0
          ? languageInstruction
          : `${languageInstruction} Output the JSON object immediately. Do not include reasoning, a preamble, or any text outside the schema.`;
        const body = JSON.stringify({
          model: this.model,
          messages: [{ role: "system", content: systemContent }, { role: "user", content: userContent }],
          reasoning_effort: "low",
          max_completion_tokens: 700,
          response_format: { type: "json_schema", json_schema: { name: "evidence_classification", strict: true, schema: jsonSchema } },
        });
        try {
          response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" },
            signal: AbortSignal.timeout(boundedNumber(process.env.MODEL_TIMEOUT_MS, 15_000, 1_000, 60_000)),
            body,
          });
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
        const parsedRaw = JSON.parse(content);
        if (isIndexed) {
          const parsed = indexedClassificationSchema.parse(parsedRaw);
          if (!usesRequestedLanguage(parsed, locale)) continue;
          if (parsed.noRelevantPassage || !parsed.passageId) {
            return {
              outcome: "no_relevant_quote",
              relation: "INSUFFICIENT",
              explanation: parsed.explanation,
              summary: parsed.summary,
              sourceRole: parsed.sourceRole,
              sourceRoleExplanation: parsed.sourceRoleExplanation,
            };
          }
          const normalizedId = parsed.passageId.trim().replace(/^\[|\]$/g, "").toUpperCase();
          const passage = indexed!.passages.find((item) => item.id === normalizedId);
          if (!passage) {
            return {
              outcome: "invalid_passage_id",
              requestedPassageId: parsed.passageId,
              relation: parsed.relation,
              explanation: parsed.explanation,
              summary: parsed.summary,
              sourceRole: parsed.sourceRole,
              sourceRoleExplanation: parsed.sourceRoleExplanation,
            };
          }
          return {
            outcome: "classified",
            relation: parsed.relation,
            exactText: text.slice(passage.start, passage.end),
            passageId: passage.id,
            passageRange: { start: passage.start, end: passage.end },
            matchMethod: "indexed_passage",
            explanation: parsed.explanation,
            summary: parsed.summary,
            sourceRole: parsed.sourceRole,
            sourceRoleExplanation: parsed.sourceRoleExplanation,
          };
        }

        const parsed = verbatimClassificationSchema.parse(parsedRaw);
        if (!usesRequestedLanguage(parsed, locale)) continue;
        if (parsed.noRelevantPassage || !parsed.exactText?.trim()) {
          return {
            outcome: "no_relevant_quote",
            relation: "INSUFFICIENT",
            explanation: parsed.explanation,
            summary: parsed.summary,
            sourceRole: parsed.sourceRole,
            sourceRoleExplanation: parsed.sourceRoleExplanation,
          };
        }
        return {
          outcome: "classified",
          relation: parsed.relation,
          exactText: parsed.exactText,
          matchMethod: "exact",
          explanation: parsed.explanation,
          summary: parsed.summary,
          sourceRole: parsed.sourceRole,
          sourceRoleExplanation: parsed.sourceRoleExplanation,
        };
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function configuredProviders() {
  ensureRootEnvLoaded();
  if (isPublicDemoMode()) {
    return { search: null, model: null, tavilyKeyPresentButInactive: false };
  }
  const preferred = process.env.SEARCH_PROVIDER?.trim().toLowerCase();
  const searxngUrl = process.env.SEARXNG_URL?.trim();
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();

  let search: SearchProvider | null = null;
  if (preferred === "tavily" && tavilyKey) {
    search = new TavilySearchProvider(tavilyKey);
  } else if (preferred === "open-knowledge") {
    search = new OpenKnowledgeSearchProvider();
  } else if (preferred === "searxng" || (!preferred && searxngUrl)) {
    search = new SearxngSearchProvider(searxngUrl || "http://127.0.0.1:8888");
  }

  // Strict opt-in for Tavily: a leftover TAVILY_API_KEY without SEARCH_PROVIDER=tavily never enables paid search.
  const tavilyKeyPresentButInactive = Boolean(tavilyKey && preferred !== "tavily");

  return {
    search,
    model: groqKey ? new GroqResponsesProvider(groqKey) : null,
    tavilyKeyPresentButInactive,
  };
}
