import { passageContext } from "./passage-context";
import {
  canonicalizeUrl,
  PIPELINE_VERSION,
  validateFragment,
  validateGraph,
  type Analysis,
  type RunStep,
  type Source,
  type SourceVersion,
} from "@claim/core";
import {
  configuredProviders,
  OpenKnowledgeSearchProvider,
  rankAndDiversifyCandidates,
  searchEuropePmcOpenAccess,
  type SearchProvider,
  type SearchResult,
  type StructuredModelProvider,
} from "./providers";
import { fetchPublicArticle } from "./fetcher";
import { addLineageEdges, attachProvenance } from "./provenance";

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const minimumReadableCharacters = 180;
const localized = (locale: "en" | "ru", english: string, russian: string) => locale === "ru" ? russian : english;

const boundedNumber = (value: string | undefined, fallback: number, minimum: number, maximum: number) => {
  const parsed = value && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
};

export type FetchedArticle = Awaited<ReturnType<typeof fetchPublicArticle>>;

export type LiveProgressEvent = {
  type:
    | "search_started"
    | "search_done"
    | "scientific_search"
    | "fetch_started"
    | "fetch_done"
    | "citation_hop"
    | "classify_started"
    | "classify_done"
    | "quote_validated"
    | "saving";
  stage: string;
  label: string;
  detail?: string;
  status: "running" | "ok" | "skipped" | "error";
  domain?: string;
  relation?: string;
  outcomeCode?: string;
  at: string;
};

export type PipelineDependencies = {
  search?: SearchProvider | null;
  fallbackSearch?: SearchProvider | null;
  scientificSearch?: ((englishQuery: string) => Promise<SearchResult[]>) | null;
  model?: StructuredModelProvider | null;
  fetchArticle?: (url: string) => Promise<FetchedArticle>;
  latestVersionsForUrls?: (canonicalUrls: string[]) => Promise<SourceVersion[]>;
  maxFetchAttempts?: number;
  maxClassifications?: number;
  onProgress?: (event: LiveProgressEvent) => void;
};

function localizedSourceError(message: string, locale: "en" | "ru") {
  if (locale === "en") return message;
  if (/^The source returned HTTP \d+\.$/.test(message)) return `Источник вернул HTTP ${message.match(/\d+/)?.[0]}.`;
  if (/^Structured model provider returned \d+\.$/.test(message)) return `Провайдер модели вернул HTTP ${message.match(/\d+/)?.[0]}.`;
  if (/^Search provider returned \d+\.$/.test(message)) return `Провайдер поиска вернул HTTP ${message.match(/\d+/)?.[0]}.`;
  if (/^Local SearXNG returned \d+\.$/.test(message)) return `Локальный SearXNG вернул HTTP ${message.match(/\d+/)?.[0]}.`;
  const translations: Record<string, string> = {
    "The source returned an access or anti-bot page instead of the requested article.": "Источник вернул страницу ограничения доступа или антибот-проверки вместо запрошенной статьи.",
    "The source redirect could not be followed safely.": "Не удалось безопасно перейти по перенаправлению источника.",
    "The source is not an HTML page.": "Источник не является HTML-страницей.",
    "The source response exceeds the configured size limit.": "Ответ источника превышает установленный безопасный размер.",
    "The source host resolves to a blocked network address.": "Адрес источника ведёт в заблокированную сеть.",
    "Search provider timed out.": "Провайдер поиска не ответил вовремя.",
    "Local SearXNG search timed out.": "Локальный SearXNG не ответил вовремя.",
    "Local SearXNG instance is unreachable.": "Локальный контейнер SearXNG недоступен (проверь Docker).",
    "Structured model provider timed out.": "Провайдер модели не ответил вовремя.",
    "The PMC article could not be retrieved through HTML or the official full-text endpoint.": "Статью PMC не удалось загрузить ни как HTML, ни через официальный полнотекстовый endpoint.",
    "Source failed.": "Источник не удалось обработать.",
    "Live analysis failed.": "Live-анализ завершился ошибкой.",
    "The operation was aborted due to timeout": "Время ожидания источника истекло.",
  };
  return translations[message] ?? message;
}

export function ensureEvidenceGap(
  analysis: Analysis,
  claimNodeId: string,
  label = "No exact quotation passed validation",
  explanation = "No valid evidence fragment is available for this claim.",
) {
  if (analysis.fragments.length || analysis.edges.length || analysis.nodes.some((node) => node.type === "MISSING_EVIDENCE")) return analysis;
  const missingNodeId = `missing:${analysis.id}`;
  analysis.nodes.push({ id: missingNodeId, type: "MISSING_EVIDENCE", label, createdBy: "automatic", confidence: 1, metadata: {} });
  analysis.edges.push({
    id: `edge:${analysis.id}:insufficient`,
    fromNodeId: missingNodeId,
    toNodeId: claimNodeId,
    relationType: "INSUFFICIENT",
    explanation,
    confidence: 1,
    evidenceFragmentId: null,
    createdBy: "automatic",
    validationState: "not_applicable",
    originalRelationType: null,
    note: null,
  });
  return analysis;
}

export async function candidateSources(
  claim: string,
  directSourceUrl: string | null,
  search: SearchProvider | null,
  extraQuery?: string | null,
): Promise<SearchResult[]> {
  if (directSourceUrl) {
    return [{ url: directSourceUrl, title: new URL(directSourceUrl).hostname, rank: 1, snippet: "User-supplied public article" }];
  }
  return search ? search.search(claim, { extraQuery }) : [];
}

function safeDomain(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

export async function runLiveAnalysis(
  originalInput: string,
  confirmedClaim: string,
  locale: "en" | "ru" = "en",
  historyOrVersions: Analysis[] | SourceVersion[] = [],
  atomicClaimTexts: string[] = [confirmedClaim],
  directSourceUrl: string | null = null,
  searchQuery: string | null = null,
  dependencies?: PipelineDependencies,
): Promise<Analysis> {
  const createdAt = now();
  const runStartedMs = Date.now();
  const trimmedSearchQuery = searchQuery?.trim() || null;
  const runSteps: RunStep[] = [];
  const searchQueriesUsed: string[] = [];
  const selectionNotes: string[] = [];
  const emit = (event: Omit<LiveProgressEvent, "at">) => {
    try { dependencies?.onProgress?.({ ...event, at: now() }); } catch { /* ignore listener errors */ }
  };

  const recordStep = (
    stage: string,
    label: string,
    status: RunStep["status"],
    startedMs: number,
    sourceId: string | null = null,
    detail: string | null = null,
    outcomeCode?: string,
  ) => {
    const completedAt = now();
    runSteps.push({
      id: `step:${runSteps.length + 1}`,
      stage,
      label,
      status,
      startedAt: new Date(startedMs).toISOString(),
      completedAt,
      durationMs: Math.max(0, Date.now() - startedMs),
      sourceId,
      detail,
      ...(outcomeCode ? { outcomeCode } : {}),
    });
  };

  const claimNodeId = `claim:${id()}`;
  const sourceMode = directSourceUrl ? "user-supplied-url" : "provider-search";
  const selectedIndex = Math.max(0, atomicClaimTexts.indexOf(confirmedClaim));
  const analysis: Analysis = {
    id: id(),
    originalInput,
    confirmedClaim,
    status: "searching",
    mode: "live",
    locale,
    requestedSourceUrl: directSourceUrl,
    searchQuery: trimmedSearchQuery,
    createdAt,
    updatedAt: createdAt,
    pipelineVersion: PIPELINE_VERSION,
    warnings: [],
    errors: [],
    evidenceSummary: null,
    nodes: [{ id: claimNodeId, type: "CLAIM", label: confirmedClaim, createdBy: "automatic", confidence: 1, metadata: {} }],
    edges: [],
    sources: [],
    fragments: [],
    events: [
      { stage: "queued", message: localized(locale, "Analysis confirmed", "Анализ подтверждён"), at: createdAt },
      { stage: "searching", message: directSourceUrl ? localized(locale, "Using the supplied public article", "Используется указанная публичная статья") : localized(locale, "Searching configured public-source provider", "Поиск через настроенный провайдер публичных источников"), at: now() },
    ],
    atomicClaims: atomicClaimTexts.map((text, order) => ({
      id: `atomic:${order + 1}`,
      text,
      order,
      selected: order === selectedIndex,
    })),
  };

  const needsDefaultSearch = dependencies?.search === undefined;
  const needsDefaultModel = dependencies?.model === undefined;
  const defaultProviders = (needsDefaultSearch || needsDefaultModel) ? configuredProviders() : null;
  const search = needsDefaultSearch ? defaultProviders!.search : (dependencies?.search ?? null);
  const model = needsDefaultModel ? defaultProviders!.model : (dependencies?.model ?? null);
  const fallbackSearch = dependencies?.fallbackSearch !== undefined
    ? dependencies.fallbackSearch
    : new OpenKnowledgeSearchProvider();
  const scientificSearch = dependencies?.scientificSearch !== undefined
    ? dependencies.scientificSearch
    : (directSourceUrl ? null : searchEuropePmcOpenAccess);
  const fetchArticle = dependencies?.fetchArticle ?? fetchPublicArticle;

  if (!model) {
    recordStep("configuration", localized(locale, "Check live provider readiness", "Проверить готовность live-провайдеров"), "skipped", runStartedMs, null, localized(locale, "Structured model provider is not configured", "Провайдер модели не настроен"), "model_unconfigured");
    analysis.status = "partial";
    ensureEvidenceGap(
      analysis,
      claimNodeId,
      localized(locale, "Live providers are not configured", "Провайдеры анализа не настроены"),
      localized(locale, "A structured-model credential (GROQ_API_KEY) is required for live analysis. No sources were invented.", "Для live-анализа нужен серверный ключ модели (GROQ_API_KEY). Источники не были выдуманы."),
    );
    analysis.warnings.push(
      directSourceUrl
        ? localized(locale, "The structured-model provider is not configured. The supplied article was not classified.", "Провайдер модели не настроен. Указанная статья не была классифицирована.")
        : localized(locale, "Live providers are not configured. Load an offline demo case or add server-side provider keys.", "Live-провайдеры не настроены. Откройте офлайн-демо или добавьте серверные ключи."),
    );
    analysis.events.push({ stage: "partial", message: localized(locale, "Stopped without configured providers", "Анализ остановлен: провайдеры не настроены"), at: now() });
    analysis.updatedAt = now();
    attachProvenance(analysis, historyOrVersions, { search: directSourceUrl ? sourceMode : (search?.identifier ?? "unconfigured"), model: "unconfigured" });
    analysis.runReport = {
      startedAt: createdAt,
      completedAt: analysis.updatedAt,
      durationMs: Date.now() - runStartedMs,
      searchProvider: directSourceUrl ? sourceMode : (search?.identifier ?? "unconfigured"),
      modelProvider: "unconfigured",
      requestedSources: 0,
      fetchedSources: 0,
      validatedFragments: 0,
      steps: runSteps,
      quoteMode: "indexed_passage",
    };
    return validateGraph(analysis);
  }

  let activeSearchIdentifier = directSourceUrl ? sourceMode : (search?.identifier ?? fallbackSearch?.identifier ?? "open-knowledge:wikipedia+europepmc");
  const baseClassifications = directSourceUrl
    ? 1
    : (dependencies?.maxClassifications ?? boundedNumber(process.env.MAX_LIVE_SOURCES, 4, 1, 6));
  const maxFetchAttempts = directSourceUrl
    ? 1
    : (dependencies?.maxFetchAttempts ?? boundedNumber(process.env.MAX_LIVE_FETCH_ATTEMPTS, 8, 1, 12));
  const maxCitationHops = directSourceUrl ? 0 : 2;

  let candidateCount = 0;
  let fetchAttempts = 0;
  let classifiedSources = 0;
  let citationHopsQueued = 0;
  let citationHopBonusUsed = 0;
  let usedFallbackSearch = false;

  const seenRequestedUrls = new Set<string>();
  const seenFinalUrls = new Set<string>();

  const processCandidateQueue = async (initialCandidates: SearchResult[]) => {
    const queue = [...initialCandidates];
    while (queue.length > 0) {
      const hasPrimaryYet = analysis.sources.some((s) => s.sourceKind === "primary");
      const currentClassLimit = baseClassifications + (!hasPrimaryYet && citationHopBonusUsed < 1 ? 1 : 0);
      const next = queue.shift()!;
      const isHop = Boolean(next.citedBySourceId);
      if (!isHop && classifiedSources >= baseClassifications) break;
      if (isHop && classifiedSources >= currentClassLimit) continue;
      if (fetchAttempts >= maxFetchAttempts + (isHop ? 2 : 0)) break;

      const canonicalRequested = canonicalizeUrl(next.url);
      if (seenRequestedUrls.has(canonicalRequested)) continue;
      seenRequestedUrls.add(canonicalRequested);
      fetchAttempts += 1;
      if (isHop && classifiedSources >= baseClassifications) citationHopBonusUsed += 1;

      const domain = safeDomain(next.url);
      let sourceLabel = next.title;
      emit({
        type: "fetch_started",
        stage: "fetch",
        label: sourceLabel,
        domain,
        detail: isHop
          ? localized(locale, `Following citation from ${next.citedByTitle ?? "article"}`, `Переход по ссылке-первоисточнику из «${next.citedByTitle ?? "статьи"}»`)
          : localized(locale, "Fetching public article", "Загрузка публичной статьи"),
        status: "running",
      });

      let fetched: FetchedArticle;
      const fetchStarted = Date.now();
      try {
        fetched = await fetchArticle(next.url);
      } catch (error) {
        const detail = localizedSourceError(error instanceof Error ? error.message : "Source failed.", locale);
        analysis.errors.push(`${sourceLabel}: ${detail}`);
        recordStep("fetch", sourceLabel, "failed", fetchStarted, null, detail, "fetch_failed");
        emit({ type: "fetch_done", stage: "fetch", label: sourceLabel, domain, detail, status: "error", outcomeCode: "fetch_failed" });
        continue;
      }

      const finalCanonical = canonicalizeUrl(fetched.finalUrl);
      sourceLabel = fetched.title ?? next.title;
      const finalDomain = safeDomain(finalCanonical);
      if (seenFinalUrls.has(finalCanonical)) {
        analysis.warnings.push(`${sourceLabel}: ${localized(locale, "skipped because its final URL duplicates a page already loaded in this run.", "пропущено — конечный URL дублирует уже загруженную страницу.")}`);
        recordStep("fetch", sourceLabel, "skipped", fetchStarted, null, localized(locale, "Duplicate final URL after redirect", "Дубликат конечного URL после перенаправления"), "duplicate_final_url");
        emit({ type: "fetch_done", stage: "fetch", label: sourceLabel, domain: finalDomain, detail: localized(locale, "Duplicate URL skipped", "Дубликат URL пропущен"), status: "skipped", outcomeCode: "duplicate_final_url" });
        continue;
      }
      seenFinalUrls.add(finalCanonical);

      const readableText = fetched.readableText;
      const sourceId = `source:${id()}`;
      const source: Source = {
        id: sourceId,
        requestedUrl: next.url,
        finalUrl: fetched.finalUrl,
        canonicalUrl: finalCanonical,
        domain: new URL(finalCanonical).hostname,
        title: sourceLabel,
        author: fetched.author,
        organization: fetched.organization,
        publishedAt: fetched.publishedAt,
        retrievedAt: now(),
        contentType: fetched.contentType,
        httpStatus: fetched.httpStatus,
        contentHash: null,
        sourceKind: "unknown",
        availabilityState: "available",
        metadataConfidence: fetched.author || fetched.publishedAt ? 0.65 : 0.4,
        summary: null,
        readableText,
      };
      analysis.sources.push(source);
      analysis.nodes.push({
        id: sourceId,
        type: "PUBLICATION",
        label: sourceLabel,
        createdBy: "automatic",
        confidence: 0.4,
        metadata: { sourceId, ...(next.citedBySourceId ? { discoveredViaCitationHop: true, citedBySourceId: next.citedBySourceId } : {}) },
      });

      // Record explicit CITES edge from the secondary article that linked to this study/report!
      if (next.citedBySourceId && analysis.nodes.some((n) => n.id === next.citedBySourceId)) {
        analysis.edges.push({
          id: `edge:cites:${id()}`,
          fromNodeId: next.citedBySourceId,
          toNodeId: sourceId,
          relationType: "CITES",
          explanation: localized(locale, "The secondary publication links directly to this underlying source in its text.", "Вторичная публикация напрямую ссылается на этот первоисточник в тексте статьи."),
          confidence: 0.95,
          evidenceFragmentId: null,
          createdBy: "automatic",
          validationState: "not_applicable",
          originalRelationType: null,
          note: null,
        });
      }

      if (readableText.length < minimumReadableCharacters) {
        analysis.warnings.push(`${sourceLabel}: ${localized(locale, "skipped because the readable source text was too short to classify reliably.", "пропущено — извлечённый текст слишком короткий для надёжной классификации.")}`);
        recordStep("fetch", sourceLabel, "skipped", fetchStarted, sourceId, localized(locale, "Readable source text was too short", "Извлечённый текст слишком короткий"), "text_too_short");
        emit({ type: "fetch_done", stage: "fetch", label: sourceLabel, domain: finalDomain, detail: localized(locale, "Readable text too short", "Текст слишком короткий"), status: "skipped", outcomeCode: "text_too_short" });
        continue;
      }

      recordStep("fetch", sourceLabel, "completed", fetchStarted, sourceId, localized(locale, `${readableText.length} characters saved`, `Сохранено символов: ${readableText.length}`), "fetch_ok");
      emit({ type: "fetch_done", stage: "fetch", label: sourceLabel, domain: finalDomain, detail: localized(locale, `${readableText.length} chars saved`, `Сохранено ${readableText.length} симв.`), status: "ok", outcomeCode: "fetch_ok" });

      // Classification step (separate timing interval)
      classifiedSources += 1;
      const classifyStarted = Date.now();
      emit({ type: "classify_started", stage: "classify", label: sourceLabel, domain: finalDomain, detail: localized(locale, "Analyzing numbered passages with Groq", "Анализ нумерованных фрагментов через Groq"), status: "running" });

      let classification;
      try {
        classification = await model.classify(confirmedClaim, readableText, locale);
      } catch (error) {
        const detail = localizedSourceError(error instanceof Error ? error.message : "Structured model failed.", locale);
        analysis.errors.push(`${sourceLabel}: ${detail}`);
        recordStep("classify", sourceLabel, "failed", classifyStarted, sourceId, detail, "model_error");
        emit({ type: "classify_done", stage: "classify", label: sourceLabel, domain: finalDomain, detail, status: "error", outcomeCode: "model_error" });
        continue;
      }

      if (!classification) {
        const detail = localized(locale, "the model did not return a schema-valid response in the selected language.", "модель не вернула ответ на выбранном языке, соответствующий схеме.");
        analysis.errors.push(`${sourceLabel}: ${detail}`);
        recordStep("classify", sourceLabel, "failed", classifyStarted, sourceId, localized(locale, "No schema-valid classification in the selected language", "Нет ответа на выбранном языке, соответствующего схеме"), "model_error");
        emit({ type: "classify_done", stage: "classify", label: sourceLabel, domain: finalDomain, detail, status: "error", outcomeCode: "model_error" });
        continue;
      }

      source.summary = classification.summary;
      source.sourceKind = classification.sourceRole;
      source.roleExplanation = classification.sourceRoleExplanation;
      source.metadataConfidence = classification.sourceRole === "unknown" ? 0.4 : 0.65;
      const sourceNode = analysis.nodes.find((node) => node.id === sourceId);
      if (sourceNode) {
        sourceNode.type = classification.sourceRole === "primary" ? "PRIMARY_SOURCE" : "PUBLICATION";
        sourceNode.confidence = source.metadataConfidence;
        sourceNode.metadata = { ...sourceNode.metadata, roleExplanation: classification.sourceRoleExplanation };
      }

      // Citation Hop: if this is a secondary article citing a primary/scientific URL (PMC / PubMed / NIH / WHO / NASA / DOI), follow the trail!
      const outboundLinks = fetched.outboundEvidenceLinks ?? [];
      if (
        !directSourceUrl &&
        classification.sourceRole === "secondary" &&
        citationHopsQueued < maxCitationHops &&
        outboundLinks.length > 0
      ) {
        for (const hopUrl of outboundLinks) {
          if (citationHopsQueued >= maxCitationHops) break;
          const hopCanonical = canonicalizeUrl(hopUrl);
          if (seenRequestedUrls.has(hopCanonical) || seenFinalUrls.has(hopCanonical)) continue;
          if (queue.some((q) => canonicalizeUrl(q.url) === hopCanonical)) continue;
          citationHopsQueued += 1;
          candidateCount += 1;
          const hopDomain = safeDomain(hopUrl);
          queue.unshift({
            url: hopUrl,
            title: `${hopDomain} (${localized(locale, "cited source", "упомянутый первоисточник")})`,
            rank: 0,
            snippet: localized(locale, `Cited by ${sourceLabel}`, `Ссылка из статьи «${sourceLabel}»`),
            citedBySourceId: sourceId,
            citedByTitle: sourceLabel,
          });
          selectionNotes.push(localized(locale, `Citation hop queued: ${hopDomain} (cited inside ${source.domain}).`, `Переход к первоисточнику: ${hopDomain} (ссылка найдена внутри ${source.domain}).`));
          recordStep("search", `${sourceLabel} → ${hopDomain}`, "completed", Date.now(), sourceId, localized(locale, `Queued outbound primary-evidence citation: ${hopUrl}`, `Добавлена ссылка на первоисточник из статьи: ${hopUrl}`), "citation_hop");
          emit({
            type: "citation_hop",
            stage: "search",
            label: `${source.domain} → ${hopDomain}`,
            domain: hopDomain,
            detail: localized(locale, "Found outbound scientific/primary citation link", "В тексте статьи найдена ссылка на первоисточник"),
            status: "ok",
            outcomeCode: "citation_hop",
          });
        }
      }

      if (classification.outcome === "no_relevant_quote") {
        analysis.warnings.push(`${sourceLabel}: ${localized(locale, "no relevant quotation supporting, refuting, or contextualizing the claim was found in this article.", "в статье не найдено релевантной цитаты для подтверждения, опровержения или контекста.")}`);
        recordStep("classify", sourceLabel, "skipped", classifyStarted, sourceId, localized(locale, "No relevant passage in this article", "Нет релевантной цитаты в статье"), "no_relevant_quote");
        emit({ type: "classify_done", stage: "classify", label: sourceLabel, domain: finalDomain, detail: localized(locale, "No relevant passage in article", "Релевантной цитаты не найдено"), status: "skipped", outcomeCode: "no_relevant_quote" });
        continue;
      }

      if (classification.outcome === "invalid_passage_id") {
        analysis.warnings.push(`${sourceLabel}: ${localized(locale, `the model referenced an unknown passage ID (${classification.requestedPassageId}), so no evidence relation was added.`, `модель указала несуществующий ID фрагмента (${classification.requestedPassageId}), поэтому доказательная связь не добавлена.`)}`);
        recordStep("classify", sourceLabel, "skipped", classifyStarted, sourceId, localized(locale, `Invalid passage ID: ${classification.requestedPassageId}`, `Несуществующий ID фрагмента: ${classification.requestedPassageId}`), "invalid_passage_id");
        emit({ type: "classify_done", stage: "classify", label: sourceLabel, domain: finalDomain, detail: localized(locale, "Invalid passage ID rejected", "Несуществующий ID отклонён"), status: "skipped", outcomeCode: "invalid_passage_id" });
        continue;
      }

      recordStep("classify", sourceLabel, "completed", classifyStarted, sourceId, localized(locale, `Proposed ${classification.relation}`, `Предложена связь ${classification.relation}`), "classified_quote");
      emit({ type: "classify_done", stage: "classify", label: sourceLabel, domain: finalDomain, relation: classification.relation, detail: localized(locale, `Relation proposed: ${classification.relation}`, `Предложена связь: ${classification.relation}`), status: "ok", outcomeCode: "classified_quote" });

      // Exact-evidence verification step (separate timing interval)
      const validateStarted = Date.now();
      const fragmentId = `${sourceId}:fragment`;
      const fragment = validateFragment(
        {
          id: fragmentId,
          sourceId,
          exactText: classification.exactText,
          prefix: "",
          suffix: "",
          validationState: "invalid",
          explanation: classification.explanation,
          position: classification.passageRange
            ? { start: classification.passageRange.start, end: classification.passageRange.end, startLine: 1, endLine: 1 }
            : null,
          matchMethod: classification.matchMethod,
        },
        source,
      );

      if (fragment.validationState !== "valid") {
        analysis.warnings.push(`${sourceLabel}: ${localized(locale, "the model quote was not an exact match in the saved source text, so no evidence relation was added.", "цитата модели не совпала с сохранённым текстом источника, поэтому доказательная связь не добавлена.")}`);
        recordStep("evidence", sourceLabel, "skipped", validateStarted, sourceId, localized(locale, "Candidate quotation failed exact-match validation", "Цитата не прошла проверку точного совпадения"), "quote_not_found");
        emit({ type: "quote_validated", stage: "evidence", label: sourceLabel, domain: finalDomain, detail: localized(locale, "Quote failed verbatim check", "Цитата не совпала со снимком"), status: "skipped", outcomeCode: "quote_not_found" });
        continue;
      }

      let relation = classification.relation;
      let explanation = classification.explanation;
      const reviewMetadata: Record<string, unknown> = {};
      if (model.reviewRelation && relation !== "INSUFFICIENT") {
        const proposed = relation;
        let reviewed;
        try {
          reviewed = await model.reviewRelation(confirmedClaim, fragment.exactText);
        } catch {
          reviewed = "unavailable";
        }
        // The wider excerpt is diagnostic only. It never replaces the exact
        // fragment or changes the relation selected by the passage-only check.
        const window = model.reviewContext && reviewed !== "unavailable"
          ? passageContext(readableText, fragment.exactText, fragment.position, locale)
          : null;
        let context;
        if (window) {
          const { start, end } = window;
          try {
            context = { start, end, relation: await model.reviewRelation(confirmedClaim, window.text) };
          } catch {
            context = { start, end, relation: "unavailable" };
            analysis.warnings.push(`${sourceLabel}: ${localized(locale, "Context review unavailable.", "Проверка с контекстом недоступна.")}`);
          }
        }
        reviewMetadata.passageReview = {
          proposed, reviewed, originalExplanation: explanation, ...(context ? { context } : {}),
        };
        if (reviewed !== proposed) {
          relation = "INSUFFICIENT";
          explanation = reviewed === "unavailable"
            ? localized(locale, "Passage review unavailable. Treat the relation as unverified.", "Повторная проверка недоступна. Связь не подтверждена.")
            : localized(locale, `Passage-only review returned ${reviewed} instead of ${proposed}. Check the quotation manually.`, `По одной цитате получено ${reviewed} вместо ${proposed}. Проверьте связь вручную.`);
          fragment.explanation = explanation;
          analysis.warnings.push(`${sourceLabel}: ${explanation}`);
        }
      }

      analysis.fragments.push(fragment);
      analysis.nodes.push({ id: fragmentId, type: "EVIDENCE_FRAGMENT", label: fragment.exactText, createdBy: "automatic", confidence: 0.7, metadata: { sourceId, ...reviewMetadata, ...(classification.passageId ? { passageId: classification.passageId } : {}) } });
      analysis.edges.push({
        id: `edge:${id()}`,
        fromNodeId: fragmentId,
        toNodeId: sourceId,
        relationType: "QUOTES",
        explanation: localized(locale, "This exact fragment quotes the saved source snapshot.", "Точная цитата взята из сохранённого снимка источника."),
        confidence: 1,
        evidenceFragmentId: fragmentId,
        createdBy: "automatic",
        validationState: "valid",
        originalRelationType: null,
        note: null,
      });
      analysis.edges.push({
        id: `edge:${id()}`,
        fromNodeId: fragmentId,
        toNodeId: claimNodeId,
        relationType: relation,
        explanation,
        confidence: 0.7,
        evidenceFragmentId: fragmentId,
        createdBy: "automatic",
        validationState: "valid",
        originalRelationType: null,
        note: null,
      });
      recordStep("evidence", sourceLabel, "completed", validateStarted, sourceId, localized(locale, `Validated ${relation} fragment`, `Проверена цитата со связью ${relation}`), "quote_validated");
      emit({ type: "quote_validated", stage: "evidence", label: sourceLabel, domain: finalDomain, relation, detail: localized(locale, "Exact match ✓ verified in snapshot", "Точное совпадение ✓ проверено в снимке"), status: "ok", outcomeCode: "quote_validated" });
    }
  };

  try {
    const searchStarted = Date.now();
    const effectiveQuery = trimmedSearchQuery || confirmedClaim;
    let primaryCandidates: SearchResult[] = [];

    if (directSourceUrl) {
      primaryCandidates = await candidateSources(confirmedClaim, directSourceUrl, null);
      selectionNotes.push(localized(locale, "Direct article URL supplied; provider search skipped.", "Указана прямая ссылка на статью; поиск по провайдерам пропущен."));
      recordStep("fetch", localized(locale, "Use supplied public article", "Использовать указанную публичную статью"), "completed", searchStarted, null, directSourceUrl, "direct_url");
      emit({ type: "search_done", stage: "fetch", label: safeDomain(directSourceUrl), domain: safeDomain(directSourceUrl), detail: localized(locale, "Direct article selected", "Выбрана указанная статья"), status: "ok", outcomeCode: "direct_url" });
    } else {
      emit({
        type: "search_started",
        stage: "search",
        label: localized(locale, "Searching public sources", "Поиск публичных источников"),
        detail: effectiveQuery,
        status: "running",
      });

      if (search) {
        searchQueriesUsed.push(effectiveQuery);
        const providerLabel = search.identifier === "searxng" ? "SearXNG" : search.identifier === "tavily" ? "Tavily" : search.identifier;
        try {
          primaryCandidates = await candidateSources(confirmedClaim, null, search, trimmedSearchQuery);
          if (primaryCandidates.length) {
            recordStep("search", localized(locale, `Primary search (${providerLabel})`, `Основной поиск (${providerLabel})`), "completed", searchStarted, null, localized(locale, `${primaryCandidates.length} candidate URLs found`, `Найдено кандидатов URL: ${primaryCandidates.length}`), "search_ok");
            emit({ type: "search_done", stage: "search", label: providerLabel, detail: localized(locale, `${primaryCandidates.length} candidates returned`, `Найдено кандидатов: ${primaryCandidates.length}`), status: "ok", outcomeCode: "search_ok" });
          } else {
            recordStep("search", localized(locale, `Primary search (${providerLabel})`, `Основной поиск (${providerLabel})`), "skipped", searchStarted, null, localized(locale, "No candidate URLs returned", "Подходящих URL не найдено"), "search_empty");
          }
        } catch (primarySearchError) {
          const detail = localizedSourceError(primarySearchError instanceof Error ? primarySearchError.message : "Search failed.", locale);
          recordStep("search", localized(locale, `Primary search (${providerLabel})`, `Основной поиск (${providerLabel})`), "failed", searchStarted, null, detail, "search_failed");
          emit({ type: "search_done", stage: "search", label: providerLabel, detail, status: "error", outcomeCode: "search_failed" });
          if (!fallbackSearch) throw primarySearchError;
          const fallbackStarted = Date.now();
          usedFallbackSearch = true;
          const fallbackRaw = await fallbackSearch.search(confirmedClaim, { extraQuery: trimmedSearchQuery });
          if (!fallbackRaw.length) throw primarySearchError;
          primaryCandidates = fallbackRaw;
          activeSearchIdentifier = fallbackSearch.identifier;
          analysis.warnings.push(localized(locale, `${providerLabel} search failed (${detail}); switched transparently to open public-knowledge search (Wikipedia + Europe PMC).`, `Поиск через ${providerLabel} не сработал (${detail}); выполнен прозрачный переход на открытый поиск (Wikipedia + Europe PMC).`));
          recordStep("search", localized(locale, "Open-knowledge fallback (Wikipedia + Europe PMC)", "Резервный открытый поиск (Wikipedia + Europe PMC)"), "completed", fallbackStarted, null, localized(locale, `${primaryCandidates.length} candidate URLs found`, `Найдено кандидатов URL: ${primaryCandidates.length}`), "search_fallback");
          emit({ type: "search_done", stage: "search", label: "Wikipedia + Europe PMC", detail: localized(locale, `${primaryCandidates.length} fallback candidates`, `Резервных кандидатов: ${primaryCandidates.length}`), status: "ok", outcomeCode: "search_fallback" });
        }

        if (!primaryCandidates.length && !usedFallbackSearch && fallbackSearch) {
          const fallbackStarted = Date.now();
          usedFallbackSearch = true;
          const fallbackRaw = await fallbackSearch.search(confirmedClaim, { extraQuery: trimmedSearchQuery });
          primaryCandidates = fallbackRaw;
          if (primaryCandidates.length) {
            activeSearchIdentifier = fallbackSearch.identifier;
            analysis.warnings.push(localized(locale, `${providerLabel} returned no usable article links; used open public-knowledge search (Wikipedia + Europe PMC).`, `${providerLabel} не вернул подходящих статей; выполнен переход на открытый поиск (Wikipedia + Europe PMC).`));
            recordStep("search", localized(locale, "Open-knowledge fallback (Wikipedia + Europe PMC)", "Резервный открытый поиск (Wikipedia + Europe PMC)"), "completed", fallbackStarted, null, localized(locale, `${primaryCandidates.length} candidate URLs found`, `Найдено кандидатов URL: ${primaryCandidates.length}`), "search_fallback");
          }
        }
      } else if (fallbackSearch) {
        searchQueriesUsed.push(effectiveQuery);
        usedFallbackSearch = true;
        primaryCandidates = await fallbackSearch.search(confirmedClaim, { extraQuery: trimmedSearchQuery });
        activeSearchIdentifier = fallbackSearch.identifier;
        analysis.warnings.push(localized(locale, "Local SearXNG is not configured; used open public-knowledge search (Wikipedia + Europe PMC).", "Локальный SearXNG не настроен; использован открытый поиск (Wikipedia + Europe PMC)."));
        recordStep("search", localized(locale, "Open-knowledge search (Wikipedia + Europe PMC)", "Открытый поиск (Wikipedia + Europe PMC)"), primaryCandidates.length ? "completed" : "skipped", searchStarted, null, localized(locale, `${primaryCandidates.length} candidate URLs found`, `Найдено кандидатов URL: ${primaryCandidates.length}`), primaryCandidates.length ? "search_ok" : "search_empty");
      }

      // Bilingual Scientific Primary-Source Augmentation (Europe PMC Open Access)
      if (scientificSearch) {
        const hasLatin = /[A-Za-z]{4,}/.test(effectiveQuery);
        let englishScientificQuery: string | null = hasLatin ? effectiveQuery : null;
        if (!englishScientificQuery && model.suggestScientificQuery) {
          englishScientificQuery = await model.suggestScientificQuery(confirmedClaim).catch(() => null);
        }
        if (englishScientificQuery) {
          const pmcStarted = Date.now();
          const pmcResults = await scientificSearch(englishScientificQuery).catch(() => []);
          if (pmcResults.length > 0) {
            if (!searchQueriesUsed.includes(englishScientificQuery)) searchQueriesUsed.push(`Europe PMC: ${englishScientificQuery}`);
            // Blend top 2 peer-reviewed PMC open-access articles directly into candidate pool
            primaryCandidates = [...pmcResults.slice(0, 2), ...primaryCandidates];
            selectionNotes.push(localized(locale, `Added ${Math.min(2, pmcResults.length)} open-access peer-reviewed candidates from Europe PMC using "${englishScientificQuery}".`, `Добавлено ${Math.min(2, pmcResults.length)} рецензируемых статей из Europe PMC по запросу «${englishScientificQuery}» (русский тезис не изменён).`));
            recordStep("search", localized(locale, "Scientific primary search (Europe PMC)", "Поиск научных первоисточников (Europe PMC)"), "completed", pmcStarted, null, `${englishScientificQuery} (${pmcResults.length})`, "scientific_search");
            emit({ type: "scientific_search", stage: "search", label: "Europe PMC Open Access", domain: "pmc.ncbi.nlm.nih.gov", detail: `${englishScientificQuery} · ${pmcResults.length}`, status: "ok", outcomeCode: "scientific_search" });
          }
        }
      }

      if (primaryCandidates.length > 0) {
        primaryCandidates = rankAndDiversifyCandidates(effectiveQuery, primaryCandidates);
        selectionNotes.push(localized(locale, `Ranked ${primaryCandidates.length} candidates by keyword relevance, anti-SEO storefront demotion, and domain diversity.`, `Отранжировано ${primaryCandidates.length} кандидатов по релевантности, анти-SEO фильтру магазинов и разнообразию доменов.`));
      }
    }

    candidateCount = primaryCandidates.length;
    if (!primaryCandidates.length) {
      analysis.warnings.push(localized(locale, "The search provider returned no candidate public sources.", "Провайдер поиска не вернул подходящих публичных источников."));
    } else {
      analysis.events.push({ stage: "fetching", message: localized(locale, `Processing up to ${baseClassifications} articles from ${primaryCandidates.length} candidates`, `Обработка до ${baseClassifications} статей из ${primaryCandidates.length} кандидатов`), at: now() });
      await processCandidateQueue(primaryCandidates);

      if (!directSourceUrl && classifiedSources === 0 && !usedFallbackSearch && fallbackSearch && fetchAttempts < maxFetchAttempts) {
        const fallbackStarted = Date.now();
        usedFallbackSearch = true;
        try {
          const fallbackRaw = await fallbackSearch.search(confirmedClaim, { extraQuery: trimmedSearchQuery });
          const fallbackQueue = rankAndDiversifyCandidates(effectiveQuery, fallbackRaw);
          candidateCount += fallbackQueue.length;
          if (fallbackQueue.length) {
            activeSearchIdentifier = `${activeSearchIdentifier}+${fallbackSearch.identifier}`;
            analysis.warnings.push(localized(locale, "None of the primary search pages could be fetched as usable text; tried open public-knowledge search (Wikipedia + Europe PMC).", "Ни одну из страниц основного поиска не удалось загрузить как пригодный текст; выполнен переход на открытый поиск (Wikipedia + Europe PMC)."));
            recordStep("search", localized(locale, "Open-knowledge fallback after unusable pages", "Резервный открытый поиск после непригодных страниц"), "completed", fallbackStarted, null, localized(locale, `${fallbackQueue.length} fallback candidates queued`, `В очереди резервных кандидатов: ${fallbackQueue.length}`), "search_fallback");
            await processCandidateQueue(fallbackQueue);
          }
        } catch {
          recordStep("search", localized(locale, "Open-knowledge fallback", "Резервный открытый поиск"), "failed", fallbackStarted, null, localized(locale, "Fallback search failed", "Резервный поиск завершился ошибкой"), "search_failed");
        }
      }
    }

    analysis.status = analysis.sources.length > 0 && analysis.errors.length === 0 ? "completed" : "partial";
  } catch (error) {
    const detail = localizedSourceError(error instanceof Error ? error.message : "Live analysis failed.", locale);
    analysis.status = "failed";
    analysis.errors.push(detail);
    recordStep("search", localized(locale, "Search provider request", "Запрос к провайдеру поиска"), "failed", runStartedMs, null, detail, "search_failed");
  }

  if (!analysis.fragments.length) {
    const noSources = analysis.sources.length === 0;
    const gapLabel = noSources
      ? localized(locale, "No source could be retrieved", "Ни один источник не удалось загрузить")
      : localized(locale, "No exact quotation passed validation", "Ни одна точная цитата не прошла проверку");
    const noEvidence = noSources
      ? localized(locale, "No candidate source could be retrieved as a usable public article.", "Ни один найденный источник не удалось загрузить как доступную публичную статью.")
      : localized(locale, "No valid evidence fragment is available for this claim.", "Для этого утверждения нет проверенной точной цитаты.");
    ensureEvidenceGap(analysis, claimNodeId, gapLabel, noEvidence);
    if (!analysis.warnings.includes(noEvidence)) analysis.warnings.push(noEvidence);
  }

  analysis.events.push(
    { stage: "validating", message: localized(locale, "Validated graph invariants and evidence fragments", "Проверены инварианты графа и точные цитаты"), at: now() },
    {
      stage: analysis.status,
      message: analysis.status === "completed"
        ? localized(locale, "Analysis completed", "Анализ завершён")
        : analysis.status === "failed"
          ? localized(locale, "Analysis failed", "Анализ завершился ошибкой")
          : localized(locale, "Analysis completed with limitations", "Анализ завершён с ограничениями"),
      at: now(),
    },
  );
  analysis.updatedAt = now();
  emit({ type: "saving", stage: "persistence", label: localized(locale, "Validating graph & saving snapshot", "Проверка графа и сохранение снимка"), status: "running" });

  const priorVersions = dependencies?.latestVersionsForUrls && analysis.sources.length
    ? await dependencies.latestVersionsForUrls(analysis.sources.map((s) => s.canonicalUrl))
    : historyOrVersions;

  attachProvenance(analysis, priorVersions, { search: activeSearchIdentifier, model: model.identifier });
  addLineageEdges(analysis);
  analysis.runReport = {
    startedAt: createdAt,
    completedAt: analysis.updatedAt,
    durationMs: Date.now() - runStartedMs,
    searchProvider: activeSearchIdentifier,
    modelProvider: model.identifier,
    requestedSources: fetchAttempts,
    fetchedSources: analysis.sources.length,
    validatedFragments: analysis.fragments.length,
    steps: runSteps,
    searchQueries: searchQueriesUsed,
    candidateCount,
    fetchAttempts,
    classifiedSources,
    quoteMode: model.quoteMode ?? "indexed_passage",
    ...(selectionNotes.length ? { selectionNotes } : {}),
  };
  return validateGraph(analysis);
}
