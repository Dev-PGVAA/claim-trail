import { lookup } from "node:dns/promises";
import { canonicalizeUrl, isBlockedNetworkAddress, safePublicUrl } from "@claim/core";
import { shouldAllowFakeIpDns } from "./runtime-mode";

const boundedNumber = (value: string | undefined, fallback: number, minimum: number, maximum: number) => {
  const parsed = value && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
};
const configuredMaxBytes = () => boundedNumber(process.env.FETCH_MAX_BYTES, 1_000_000, 10_000, 10_000_000);
const configuredTimeoutMs = () => boundedNumber(process.env.FETCH_TIMEOUT_MS, 8_000, 1_000, 60_000);

async function readBoundedBuffer(response: Response, limit: number): Promise<Uint8Array> {
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > limit) throw new Error("The source response exceeds the configured size limit.");
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > limit) throw new Error("The source response exceeds the configured size limit.");
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new Error("The source response exceeds the configured size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}
export const browserCompatibleHeaders = {
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 ClaimProvenanceExplorer/1.0",
};

export function sourceResponseProblem(status: number, contentType: string) {
  if (status < 200 || status > 299) return `The source returned HTTP ${status}.`;
  if (!/(?:text\/html|application\/xhtml\+xml)/i.test(contentType)) return "The source is not an HTML page.";
  return null;
}

export function accessBarrierProblem(text: string) {
  const sample = text.replace(/\s+/g, " ").trim().slice(0, 5_000).toLocaleLowerCase();
  const explicitBarrier = [
    /there was a problem providing the content you requested/,
    /sorry, you have been blocked/,
    /attention required.{0,240}cloudflare/,
    /cloudflare.{0,240}attention required/,
    /checking (?:if the site connection is secure|your browser)/,
    /verify (?:that )?you are (?:a )?human/,
    /enable cookies.{0,240}(?:blocked|cloudflare|security)/,
  ];
  if (explicitBarrier.some((pattern) => pattern.test(sample))) return "The source returned an access or anti-bot page instead of the requested article.";
  return null;
}

export function isFakeIpTunnelAddress(value: string) {
  const address = value.toLocaleLowerCase().replace(/^\[|\]$/g, "").replace(/%.+$/, "");
  if (address.includes(":")) return /^fc00:(?:0{0,4}:){0,6}/.test(address);
  const parts = address.split(".").map(Number);
  return parts.length === 4 && parts[0] === 198 && (parts[1] === 18 || parts[1] === 19) && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255);
}

async function assertPublicTarget(value: string) {
  const checked = safePublicUrl(value);
  if (!checked.ok) throw new Error(checked.reason);
  const addresses = await lookup(checked.url.hostname, { all: true });
  const allowFakeIp = shouldAllowFakeIpDns();
  if (!addresses.length || addresses.some((result) => isBlockedNetworkAddress(result.address) && !(allowFakeIp && isFakeIpTunnelAddress(result.address)))) {
    throw new Error("The source host resolves to a blocked network address.");
  }
  return checked.url;
}

export async function fetchPublicHtml(requestedUrl: string) {
  const maxBytes = configuredMaxBytes();
  const timeoutMs = configuredTimeoutMs();
  let url = await assertPublicTarget(requestedUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: browserCompatibleHeaders });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("The source redirect could not be followed safely.");
      url = await assertPublicTarget(new URL(location, url).toString());
      continue;
    }
    const contentType = response.headers.get("content-type") ?? "";
    const responseProblem = sourceResponseProblem(response.status, contentType);
    if (responseProblem) {
      await response.body?.cancel();
      throw new Error(responseProblem);
    }
    const buffer = await readBoundedBuffer(response, maxBytes);
    const charset = contentType.match(/charset\s*=\s*["']?([^;\s"']+)/i)?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
    const html = decoder.decode(buffer);
    const barrierProblem = accessBarrierProblem(extractReadableText(html));
    if (barrierProblem) throw new Error(barrierProblem);
    return { finalUrl: canonicalizeUrl(url.toString()), html, httpStatus: response.status, contentType };
  }
  throw new Error("The source could not be fetched.");
}

export function pmcIdFromUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname !== "pmc.ncbi.nlm.nih.gov") return null;
    return url.pathname.match(/\/articles\/(PMC\d+)(?:\/|$)/i)?.[1]?.toLocaleUpperCase() ?? null;
  } catch { return null; }
}

export function extractPmcBioCText(payload: unknown) {
  if (!Array.isArray(payload)) return "";
  return payload.flatMap((collection) => {
    if (!collection || typeof collection !== "object" || !("documents" in collection) || !Array.isArray(collection.documents)) return [];
    return collection.documents.flatMap((document: unknown) => {
      if (!document || typeof document !== "object" || !("passages" in document) || !Array.isArray(document.passages)) return [];
      return document.passages.flatMap((passage: unknown) => passage && typeof passage === "object" && "text" in passage && typeof passage.text === "string" ? [passage.text] : []);
    });
  }).join(" ").replace(/\s+/g, " ").trim();
}

export function extractPmcBioCTitle(payload: unknown) {
  if (!Array.isArray(payload)) return null;
  for (const collection of payload) {
    if (!collection || typeof collection !== "object" || !("documents" in collection) || !Array.isArray(collection.documents)) continue;
    for (const document of collection.documents) {
      if (!document || typeof document !== "object" || !("passages" in document) || !Array.isArray(document.passages)) continue;
      const title = document.passages.find((passage: unknown) => passage && typeof passage === "object" && "text" in passage && typeof passage.text === "string" && "infons" in passage && passage.infons && typeof passage.infons === "object" && "section_type" in passage.infons && passage.infons.section_type === "TITLE") as { text?: string } | undefined;
      if (title?.text) return title.text.replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

const isoDate = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value.trim());
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
};

export function extractHtmlMetadata(html: string) {
  const values = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attributes = new Map<string, string>();
    for (const match of tag.matchAll(/([:\w-]+)\s*=\s*(["'])(.*?)\2/gi)) attributes.set(match[1]!.toLocaleLowerCase(), match[3]!);
    const key = (attributes.get("property") ?? attributes.get("name") ?? attributes.get("itemprop"))?.toLocaleLowerCase();
    const content = attributes.get("content");
    if (key && content && !values.has(key)) values.set(key, extractReadableText(content));
  }
  const first = (...keys: string[]) => keys.map((key) => values.get(key)).find(Boolean) ?? null;
  return {
    author: first("author", "article:author", "parsely-author", "citation_author"),
    organization: first("og:site_name", "publisher"),
    publishedAt: isoDate(first("article:published_time", "datepublished", "date", "citation_publication_date", "parsely-pub-date")),
  };
}

export function extractPmcBioCMetadata(payload: unknown) {
  if (!Array.isArray(payload)) return { author: null, organization: null, publishedAt: null };
  for (const collection of payload) {
    if (!collection || typeof collection !== "object" || !("documents" in collection) || !Array.isArray(collection.documents)) continue;
    const document = collection.documents[0];
    if (!document || typeof document !== "object" || !("infons" in document) || !document.infons || typeof document.infons !== "object") continue;
    const infons = document.infons as Record<string, unknown>;
    return {
      author: typeof infons.authors === "string" ? infons.authors : typeof infons.author === "string" ? infons.author : null,
      organization: typeof infons.journal === "string" ? infons.journal : null,
      publishedAt: isoDate(infons.date ?? infons.year),
    };
  }
  return { author: null, organization: null, publishedAt: null };
}

async function fetchPmcBioC(requestedUrl: string, pmcId: string) {
  const maxBytes = configuredMaxBytes();
  const timeoutMs = configuredTimeoutMs();
  let apiUrl = await assertPublicTarget(`https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/${pmcId}/unicode`);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetch(apiUrl, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { ...browserCompatibleHeaders, accept: "application/json" } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("The source redirect could not be followed safely.");
      apiUrl = await assertPublicTarget(new URL(location, apiUrl).toString());
      continue;
    }
    if (!response.ok || !(response.headers.get("content-type") ?? "").toLocaleLowerCase().includes("application/json")) {
      await response.body?.cancel();
      throw new Error("The official PMC full-text endpoint did not return a usable article.");
    }
    const buffer = await readBoundedBuffer(response, maxBytes);
    const payload = JSON.parse(new TextDecoder().decode(buffer));
    const readableText = extractPmcBioCText(payload);
    if (!readableText) throw new Error("The official PMC full-text endpoint did not return a usable article.");
    return { finalUrl: canonicalizeUrl(requestedUrl), html: "", readableText, title: extractPmcBioCTitle(payload), ...extractPmcBioCMetadata(payload), httpStatus: response.status, contentType: response.headers.get("content-type") ?? "application/json", retrievalMethod: "pmc-bioc" as const };
  }
  throw new Error("The official PMC full-text endpoint did not return a usable article.");
}

export function wikipediaArticleFromUrl(value: string): { lang: "en" | "ru"; title: string } | null {
  try {
    const url = new URL(value);
    const match = url.hostname.toLocaleLowerCase().match(/^(en|ru)\.wikipedia\.org$/);
    if (!match || !url.pathname.startsWith("/wiki/")) return null;
    const rawTitle = decodeURIComponent(url.pathname.slice("/wiki/".length)).replaceAll("_", " ").trim();
    if (!rawTitle || rawTitle.includes(":")) return null;
    return { lang: match[1] as "en" | "ru", title: rawTitle };
  } catch { return null; }
}

async function fetchWikipediaPlainText(requestedUrl: string, lang: "en" | "ru", title: string) {
  const maxBytes = configuredMaxBytes();
  const timeoutMs = configuredTimeoutMs();
  const apiUrl = await assertPublicTarget(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|info&explaintext=1&inprop=url&redirects=1&titles=${encodeURIComponent(title)}&format=json&formatversion=2`);
  const response = await fetch(apiUrl, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { ...browserCompatibleHeaders, accept: "application/json" } });
  if (!response.ok || !(response.headers.get("content-type") ?? "").toLocaleLowerCase().includes("application/json")) {
    await response.body?.cancel();
    throw new Error("The official Wikipedia API did not return a usable article.");
  }
  const buffer = await readBoundedBuffer(response, maxBytes);
  const payload = JSON.parse(new TextDecoder().decode(buffer)) as { query?: { pages?: Array<{ title?: string; extract?: string; fullurl?: string; touched?: string; missing?: boolean }> } };
  const page = payload.query?.pages?.[0];
  const readableText = page?.extract?.replace(/\s+/g, " ").trim() ?? "";
  if (!page || page.missing || !readableText) throw new Error("The official Wikipedia API did not return a usable article.");
  return {
    finalUrl: canonicalizeUrl(page.fullurl ?? requestedUrl),
    html: "",
    readableText,
    title: page.title ? `${page.title} — Wikipedia` : title,
    author: null,
    organization: "Wikipedia",
    publishedAt: isoDate(page.touched),
    httpStatus: response.status,
    contentType: response.headers.get("content-type") ?? "application/json",
    retrievalMethod: "wikipedia-api" as const,
  };
}

export async function fetchPublicArticle(requestedUrl: string) {
  const wiki = wikipediaArticleFromUrl(requestedUrl);
  if (wiki) {
    try { return await fetchWikipediaPlainText(requestedUrl, wiki.lang, wiki.title); }
    catch { /* fall through to HTML fetch */ }
  }
  try {
    const fetched = await fetchPublicHtml(requestedUrl);
    const title = fetched.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    return { ...fetched, readableText: extractReadableText(fetched.html), title: title ? extractReadableText(title) : null, ...extractHtmlMetadata(fetched.html), retrievalMethod: "html" as const };
  } catch (htmlError) {
    const pmcId = pmcIdFromUrl(requestedUrl);
    if (!pmcId) throw htmlError;
    try { return await fetchPmcBioC(requestedUrl, pmcId); }
    catch { throw new Error("The PMC article could not be retrieved through HTML or the official full-text endpoint."); }
  }
}

export function extractReadableText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|form|footer|header|aside)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&(#(?:x[0-9a-f]+|\d+)|nbsp|amp|quot|apos|lt|gt|mdash|ndash|rsquo|lsquo|rdquo|ldquo|hellip|laquo|raquo|minus|times|deg|copy|reg|trade);/gi, (match, entity: string) => {
      const named: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", laquo: "«", raquo: "»", minus: "−", times: "×", deg: "°", copy: "©", reg: "®", trade: "™" };
      const lower = entity.toLocaleLowerCase();
      if (!lower.startsWith("#")) return named[lower] ?? match;
      const hexadecimal = lower.startsWith("#x");
      const codePoint = Number.parseInt(lower.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff) ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/\s+/g, " ").trim();
}
