import { describe, expect, test } from "bun:test";
import {
  accessBarrierProblem,
  browserCompatibleHeaders,
  extractHtmlMetadata,
  extractOutboundEvidenceLinks,
  extractPmcBioCMetadata,
  extractPmcBioCText,
  extractPmcBioCTitle,
  extractReadableText,
  isFakeIpTunnelAddress,
  pmcIdFromUrl,
  pubmedIdFromUrl,
  sourceResponseProblem,
  wikipediaArticleFromUrl,
} from "./fetcher";

describe("public article response validation", () => {
  test("rejects HTML error responses before their body can become evidence", () => {
    expect(sourceResponseProblem(403, "text/html; charset=utf-8")).toBe("The source returned HTTP 403.");
    expect(sourceResponseProblem(200, "application/pdf")).toBe("The source is not an HTML page.");
    expect(sourceResponseProblem(200, "text/html; charset=utf-8")).toBeNull();
    expect(sourceResponseProblem(200, "application/xhtml+xml")).toBeNull();
  });

  test("recognizes the block pages found by the ivermectin stress test", () => {
    expect(accessBarrierProblem("ScienceDirect There was a problem providing the content you requested. Reference number: abc")).not.toBeNull();
    expect(accessBarrierProblem("Attention Required! | Cloudflare Please enable cookies. Sorry, you have been blocked")).not.toBeNull();
    expect(accessBarrierProblem("This article reports the results of a randomized clinical trial and discusses its limitations.")).toBeNull();
  });

  test("uses browser-compatible navigation headers for publisher pages", () => {
    expect(browserCompatibleHeaders["user-agent"]).toContain("Mozilla/5.0");
    expect(browserCompatibleHeaders.accept).toContain("text/html");
  });

  test("decodes visible named and numeric HTML entities before quotation validation", () => {
    expect(extractReadableText("<article>A &lt; B &amp;&amp; C &gt; D; &#1048;&#1080;&#45;&#1090;&#1077;&#1089;&#1090; &#x1F680; &ldquo;It&rsquo;s&mdash;verified&hellip;&rdquo;</article>"))
      .toBe("A < B && C > D; Ии-тест 🚀 “It’s—verified…”");
  });

  test("recognizes PMC article URLs and extracts official BioC passage text", () => {
    expect(pmcIdFromUrl("https://pmc.ncbi.nlm.nih.gov/articles/PMC7550891/")).toBe("PMC7550891");
    expect(pmcIdFromUrl("https://example.org/articles/PMC7550891/")).toBeNull();
    const payload = [{ documents: [{ passages: [{ text: "Article title", infons: { section_type: "TITLE" } }, { text: "Second passage." }] }] }];
    expect(extractPmcBioCText(payload)).toBe("Article title\n\nSecond passage.");
    expect(extractPmcBioCTitle(payload)).toBe("Article title");
    expect(extractPmcBioCText({ error: "not an article" })).toBe("");
  });

  test("extracts publication attribution and dates for temporal evidence checks", () => {
    expect(extractHtmlMetadata('<meta property="article:published_time" content="2020-10-26"><meta name="author" content="Jane Doe"><meta property="og:site_name" content="Example News">')).toEqual({ author: "Jane Doe", organization: "Example News", publishedAt: "2020-10-26T00:00:00.000Z" });
    expect(extractPmcBioCMetadata([{ documents: [{ infons: { authors: "A. Researcher", journal: "Example Journal", year: "2021" }, passages: [] }] }])).toEqual({ author: "A. Researcher", organization: "Example Journal", publishedAt: "2021-01-01T00:00:00.000Z" });
  });

  test("recognizes EN and RU Wikipedia article URLs for clean API extraction", () => {
    expect(wikipediaArticleFromUrl("https://ru.wikipedia.org/wiki/%D0%9A%D1%80%D0%B5%D0%B0%D1%82%D0%B8%D0%BD")).toEqual({ lang: "ru", title: "Креатин" });
    expect(wikipediaArticleFromUrl("https://en.wikipedia.org/wiki/Creatine")).toEqual({ lang: "en", title: "Creatine" });
    expect(wikipediaArticleFromUrl("https://en.wikipedia.org/wiki/Special:Search")).toBeNull();
  });

  test("identifies RFC 2544 Fake-IP TUN addresses without allowing loopback or LAN", () => {
    expect(isFakeIpTunnelAddress("198.18.0.42")).toBe(true);
    expect(isFakeIpTunnelAddress("198.19.12.5")).toBe(true);
    expect(isFakeIpTunnelAddress("127.0.0.1")).toBe(false);
    expect(isFakeIpTunnelAddress("192.168.1.1")).toBe(false);
    expect(isFakeIpTunnelAddress("169.254.169.254")).toBe(false);
  });

  test("preserves clean block boundaries between headings and paragraphs and extracts outbound primary citation links", () => {
    const html = `<article><h2>Для чего нужен креатин</h2><p>Он повышает мощность в коротких подходах. См. обзор <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5469049/">ISSN position stand</a> и <a href="https://shop-atlet.ru/buy">купить</a>.</p></article>`;
    const text = extractReadableText(html);
    expect(text).toBe("Для чего нужен креатин\n\nОн повышает мощность в коротких подходах. См. обзор ISSN position stand и купить.");
    const links = extractOutboundEvidenceLinks(html, "https://shop-atlet.ru/blog/creatine", text);
    expect(links).toEqual(["https://pmc.ncbi.nlm.nih.gov/articles/PMC5469049"]);
    expect(pubmedIdFromUrl("https://pubmed.ncbi.nlm.nih.gov/28615996/")).toBe("28615996");
  });
});
