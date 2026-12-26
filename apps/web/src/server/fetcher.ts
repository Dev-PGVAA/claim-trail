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
    if (!/^(?:pmc\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov)$/i.test(url.hostname)) return null;
    return url.pathname.match(/\/(?:pmc\/)?articles\/(PMC\d+)(?:\/|$)/i)?.[1]?.toLocaleUpperCase() ?? null;
  } catch { return null; }
}

export function pubmedIdFromUrl(value: string) {
  try {
    const url = new URL(value);
    if (!/^(?:pubmed\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov)$/i.test(url.hostname)) return null;
    const match = url.hostname.startsWith("pubmed.")
      ? url.pathname.match(/^\/(\d{5,10})\/?$/)
      : url.pathname.match(/^\/pubmed\/(\d{5,10})\/?$/);
    return match?.[1] ?? null;
  } catch { return null; }
}

const citationHostPattern = /(?:^|\.)(?:pmc\.ncbi\.nlm\.nih\.gov|pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov|ods\.od\.nih\.gov|nih\.gov|who\.int|cdc\.gov|cochrane\.org|cochranelibrary\.com|nasa\.gov|usgs\.gov|nature\.com|science\.org|thelancet\.com|nejm\.org|bmj\.com|jamanetwork\.com|arxiv\.org|doi\.org)$/i;

/**
 * Extracts outbound primary/scientific citation URLs from HTML anchors and plain-text PMC/PMID mentions
 * so Claim Trail can follow a secondary article's citation trail to its underlying study/report.
 */
export function extractOutboundEvidenceLinks(html: string, baseUrl: string, plainText = ""): string[] {
  const seen = new Set<string>();
  const links: string[] = [];
  const baseHost = (() => { try { return new URL(baseUrl).hostname.toLocaleLowerCase(); } catch { return ""; } })();

  const addCandidate = (raw: string) => {
    try {
      const resolved = new URL(raw, baseUrl).toString();
      const checked = safePublicUrl(resolved);
      if (!checked.ok) return;
      if (checked.url.hostname.toLocaleLowerCase() === baseHost) return;
      if (!citationHostPattern.test(checked.url.hostname)) return;
      if (/\.(?:pdf|png|jpe?g|gif|webp|svg|css|js|xml|zip)$/i.test(checked.url.pathname)) return;
      const canonical = canonicalizeUrl(checked.url.toString());
      if (seen.has(canonical)) return;
      seen.add(canonical);
      links.push(canonical);
    } catch { /* ignore invalid link */ }
  };

  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)) {
    const href = match[2]?.trim();
    if (href && !href.startsWith("#") && !href.startsWith("mailto:") && !href.startsWith("javascript:")) {
      addCandidate(href);
    }
  }

  // Plain-text PMC / PMID mentions inside article copy
  const textPool = plainText || html;
  for (const match of textPool.matchAll(/\b(PMC\d{5,9})\b/gi)) {
    addCandidate(`https://pmc.ncbi.nlm.nih.gov/articles/${match[1]!.toLocaleUpperCase()}/`);
  }
  for (const match of textPool.matchAll(/\bPMID\s*[:#]?\s*(\d{6,9})\b/gi)) {
    addCandidate(`https://pubmed.ncbi.nlm.nih.gov/${match[1]!}/`);
  }

  // Prefer open-access PMC & NIH factsheets first
  const priority = (url: string) =>
    url.includes("pmc.ncbi.nlm.nih.gov") ? 0
      : url.includes("ods.od.nih.gov") ? 1
        : url.includes("pubmed.ncbi.nlm.nih.gov") ? 2
          : url.includes("nih.gov") || url.includes("who.int") || url.includes("nasa.gov") || url.includes("usgs.gov") ? 3
            : 4;
  return links.sort((a, b) => priority(a) - priority(b)).slice(0, 6);
}

export function extractPmcBioCText(payload: unknown) {
  if (!Array.isArray(payload)) return "";
  return payload.flatMap((collection) => {
    if (!collection || typeof collection !== "object" || !("documents" in collection) || !Array.isArray(collection.documents)) return [];
    return collection.documents.flatMap((document: unknown) => {
      if (!document || typeof document !== "object" || !("passages" in document) || !Array.isArray(document.passages)) return [];
      return document.passages.flatMap((passage: unknown) => passage && typeof passage === "object" && "text" in passage && typeof passage.text === "string" ? [passage.text.trim()] : []);
    });
  }).filter(Boolean).join("\n\n").trim();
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
    if (key && content && !values.has(key)) values.set(key, extractReadableText(content).replace(/\s+/g, " ").trim());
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
    return {
      finalUrl: canonicalizeUrl(requestedUrl),
      html: "",
      readableText,
      title: extractPmcBioCTitle(payload),
      ...extractPmcBioCMetadata(payload),
      httpStatus: response.status,
      contentType: response.headers.get("content-type") ?? "application/json",
      retrievalMethod: "pmc-bioc" as const,
      outboundEvidenceLinks: [] as string[],
    };
  }
  throw new Error("The official PMC full-text endpoint did not return a usable article.");
}

async function fetchPubmedViaEutils(requestedUrl: string, pmid: string) {
  const maxBytes = configuredMaxBytes();
  const timeoutMs = configuredTimeoutMs();
  const apiUrl = await assertPublicTarget(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${encodeURIComponent(pmid)}&retmode=xml`);
  const response = await fetch(apiUrl, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { ...browserCompatibleHeaders, accept: "application/xml,text/xml" } });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`PubMed API returned HTTP ${response.status}.`);
  }
  const xml = new TextDecoder().decode(await readBoundedBuffer(response, maxBytes));
  const titleRaw = xml.match(/<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/i)?.[1] ?? "";
  const journalRaw = xml.match(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/i)?.[1] ?? null;
  const yearRaw = xml.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/i)?.[1] ?? null;
  const pmcMatch = xml.match(/<ArticleId\s+IdType="pmc"[^>]*>(PMC\d+)<\/ArticleId>/i)?.[1] ?? null;
  const abstractParts = [...xml.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/gi)]
    .map((m) => extractReadableText(m[1]!).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const title = titleRaw ? extractReadableText(titleRaw).replace(/\s+/g, " ").trim() : `PubMed ${pmid}`;
  const readableText = [title, ...abstractParts].filter(Boolean).join("\n\n").trim();
  if (!readableText) throw new Error("PubMed returned no abstract text.");
  return {
    finalUrl: canonicalizeUrl(requestedUrl),
    html: "",
    readableText,
    title,
    author: null,
    organization: journalRaw ? extractReadableText(journalRaw).replace(/\s+/g, " ").trim() : "PubMed (NCBI)",
    publishedAt: isoDate(yearRaw),
    httpStatus: response.status,
    contentType: "application/xml",
    retrievalMethod: "pubmed-eutils" as const,
    outboundEvidenceLinks: pmcMatch ? [`https://pmc.ncbi.nlm.nih.gov/articles/${pmcMatch.toLocaleUpperCase()}/`] : [] as string[],
  };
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
  const readableText = page?.extract?.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() ?? "";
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
    outboundEvidenceLinks: extractOutboundEvidenceLinks("", page.fullurl ?? requestedUrl, readableText),
  };
}

export async function fetchPublicArticle(requestedUrl: string) {
  const wiki = wikipediaArticleFromUrl(requestedUrl);
  if (wiki) {
    try { return await fetchWikipediaPlainText(requestedUrl, wiki.lang, wiki.title); }
    catch { /* fall through to HTML fetch */ }
  }
  const pmid = pubmedIdFromUrl(requestedUrl);
  if (pmid) {
    try { return await fetchPubmedViaEutils(requestedUrl, pmid); }
    catch { /* fall through to HTML fetch */ }
  }
  try {
    const fetched = await fetchPublicHtml(requestedUrl);
    const title = fetched.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const readableText = extractReadableText(fetched.html);
    const outboundEvidenceLinks = extractOutboundEvidenceLinks(fetched.html, fetched.finalUrl, readableText);
    return {
      ...fetched,
      readableText,
      title: title ? extractReadableText(title).replace(/\s+/g, " ").trim() : null,
      ...extractHtmlMetadata(fetched.html),
      retrievalMethod: "html" as const,
      outboundEvidenceLinks,
    };
  } catch (htmlError) {
    const pmcId = pmcIdFromUrl(requestedUrl);
    if (!pmcId) throw htmlError;
    try { return await fetchPmcBioC(requestedUrl, pmcId); }
    catch { throw new Error("The PMC article could not be retrieved through HTML or the official full-text endpoint."); }
  }
}

export function extractReadableText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|form|footer|header|aside)[\s\S]*?<\/\1>/gi, " ")
    // Preserve clean paragraph/heading breaks so headings never glue onto the following sentence!
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|h[1-6]|li|div|section|article|blockquote|tr|dt|dd|figcaption)>/gi, "\n\n")
    .replace(/<(?:h[1-6]|p|li|blockquote)\b[^>]*>/gi, "\n\n")
    .replace(/<\/?(?:a|span|strong|em|b|i|u|mark|sup|sub|small|abbr|cite)\b[^>]*>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#(?:x[0-9a-f]+|\d+)|nbsp|amp|quot|apos|lt|gt|mdash|ndash|rsquo|lsquo|rdquo|ldquo|hellip|laquo|raquo|minus|times|deg|copy|reg|trade);/gi, (match, entity: string) => {
      const named: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", laquo: "«", raquo: "»", minus: "−", times: "×", deg: "°", copy: "©", reg: "®", trade: "™" };
      const lower = entity.toLocaleLowerCase();
      if (!lower.startsWith("#")) return named[lower] ?? match;
      const hexadecimal = lower.startsWith("#x");
      const codePoint = Number.parseInt(lower.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff) ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
