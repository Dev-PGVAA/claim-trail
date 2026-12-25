import { canonicalizeUrl, SCHEMA_VERSION, validateFragment, validateGraph, type Analysis, type RunStep, type Source } from "@claim/core";
import { configuredProviders, OpenKnowledgeSearchProvider, type SearchProvider, type SearchResult } from "./providers";
import { fetchPublicArticle } from "./fetcher";
import { addLineageEdges, attachProvenance } from "./provenance";

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const minimumReadableCharacters = 180;
const localized = (locale: "en" | "ru", english: string, russian: string) => locale === "ru" ? russian : english;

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

export function ensureEvidenceGap(analysis: Analysis, claimNodeId: string, label = "No exact quotation passed validation", explanation = "No valid evidence fragment is available for this claim.") {
  if (analysis.fragments.length || analysis.edges.length || analysis.nodes.some((node) => node.type === "MISSING_EVIDENCE")) return analysis;
  const missingNodeId = `missing:${analysis.id}`;
  analysis.nodes.push({ id: missingNodeId, type: "MISSING_EVIDENCE", label, createdBy: "automatic", confidence: 1, metadata: {} });
  analysis.edges.push({ id: `edge:${analysis.id}:insufficient`, fromNodeId: missingNodeId, toNodeId: claimNodeId, relationType: "INSUFFICIENT", explanation, confidence: 1, evidenceFragmentId: null, createdBy: "automatic", validationState: "not_applicable", originalRelationType: null, note: null });
  return analysis;
}

export async function candidateSources(claim: string, directSourceUrl: string | null, search: SearchProvider | null): Promise<SearchResult[]> {
  if (directSourceUrl) {
    return [{ url: directSourceUrl, title: new URL(directSourceUrl).hostname, rank: 1, snippet: "User-supplied public article" }];
  }
  return search ? search.search(claim) : [];
}

export async function runLiveAnalysis(originalInput: string, confirmedClaim: string, locale: "en" | "ru" = "en", history: Analysis[] = [], atomicClaimTexts: string[] = [confirmedClaim], directSourceUrl: string | null = null): Promise<Analysis> {
  const createdAt = now();
  const runStartedMs = Date.now();
  let requestedSources = 0;
  const runSteps: RunStep[] = [];
  const recordStep = (stage: string, label: string, status: RunStep["status"], startedMs: number, sourceId: string | null = null, detail: string | null = null) => {
    const completedAt = now();
    runSteps.push({ id: `step:${runSteps.length + 1}`, stage, label, status, startedAt: new Date(startedMs).toISOString(), completedAt, durationMs: Math.max(0, Date.now() - startedMs), sourceId, detail });
  };
  const claimNodeId = `claim:${id()}`;
  const sourceMode = directSourceUrl ? "user-supplied-url" : "provider-search";
  const analysis: Analysis = { id: id(), originalInput, confirmedClaim, status: "searching", mode: "live", locale, requestedSourceUrl: directSourceUrl, createdAt, updatedAt: createdAt, pipelineVersion: SCHEMA_VERSION, warnings: [], errors: [], evidenceSummary: null, nodes: [{ id: claimNodeId, type: "CLAIM", label: confirmedClaim, createdBy: "automatic", confidence: 1, metadata: {} }], edges: [], sources: [], fragments: [], events: [{ stage: "queued", message: localized(locale, "Analysis confirmed", "Анализ подтверждён"), at: createdAt }, { stage: "searching", message: directSourceUrl ? localized(locale, "Using the supplied public article", "Используется указанная публичная статья") : localized(locale, "Searching configured public-source provider", "Поиск через настроенный провайдер публичных источников"), at: now() }], atomicClaims: atomicClaimTexts.map((text, order) => ({ id: `atomic:${order + 1}`, text, order, selected: text === confirmedClaim })) };
  const { search, model } = configuredProviders();
  if (!model) {
    recordStep("configuration", localized(locale, "Check live provider readiness", "Проверить готовность live-провайдеров"), "skipped", runStartedMs, null, localized(locale, "Structured model provider is not configured", "Провайдер модели не настроен"));
    analysis.status = "partial";
    ensureEvidenceGap(analysis, claimNodeId, localized(locale, "Live providers are not configured", "Провайдеры анализа не настроены"), localized(locale, "A structured-model credential (GROQ_API_KEY) is required for live analysis. No sources were invented.", "Для live-анализа нужен серверный ключ модели (GROQ_API_KEY). Источники не были выдуманы."));
    analysis.warnings.push(directSourceUrl ? localized(locale, "The structured-model provider is not configured. The supplied article was not classified.", "Провайдер модели не настроен. Указанная статья не была классифицирована.") : localized(locale, "Live providers are not configured. Load an offline demo case or add server-side provider keys.", "Live-провайдеры не настроены. Откройте офлайн-демо или добавьте серверные ключи."));
    analysis.events.push({ stage: "partial", message: localized(locale, "Stopped without configured providers", "Анализ остановлен: провайдеры не настроены"), at: now() });
    analysis.updatedAt = now();
    attachProvenance(analysis, history, { search: directSourceUrl ? sourceMode : (search?.identifier ?? "unconfigured"), model: "unconfigured" });
    analysis.runReport = { startedAt: createdAt, completedAt: analysis.updatedAt, durationMs: Date.now() - runStartedMs, searchProvider: directSourceUrl ? sourceMode : (search?.identifier ?? "unconfigured"), modelProvider: "unconfigured", requestedSources: 0, fetchedSources: 0, validatedFragments: 0, steps: runSteps };
    return validateGraph(analysis);
  }
  let activeSearchIdentifier = directSourceUrl ? sourceMode : (search?.identifier ?? "open-knowledge:wikipedia+europepmc");
  try {
    const searchStarted = Date.now();
    let results: SearchResult[] = [];
    if (directSourceUrl) {
      results = await candidateSources(confirmedClaim, directSourceUrl, null);
    } else if (search) {
      const providerLabel = search.identifier === "searxng" ? "SearXNG" : "Tavily";
      try {
        results = await candidateSources(confirmedClaim, null, search);
        if (!results.length) {
          recordStep("search", localized(locale, `Primary search (${providerLabel})`, `Основной поиск (${providerLabel})`), "skipped", searchStarted, null, localized(locale, "No candidate URLs returned", "Подходящих URL не найдено"));
          const fallbackStarted = Date.now();
          const openProvider = new OpenKnowledgeSearchProvider();
          results = await openProvider.search(confirmedClaim);
          if (results.length) {
            activeSearchIdentifier = openProvider.identifier;
            analysis.warnings.push(localized(locale, `${providerLabel} returned no usable article links; used open public-knowledge search (Wikipedia + Europe PMC).`, `${providerLabel} не вернул подходящих статей; выполнен переход на открытый поиск (Wikipedia + Europe PMC).`));
            recordStep("search", localized(locale, "Open-knowledge fallback (Wikipedia + Europe PMC)", "Резервный открытый поиск (Wikipedia + Europe PMC)"), "completed", fallbackStarted, null, localized(locale, `${results.length} candidate URLs found`, `Найдено кандидатов URL: ${results.length}`));
          }
        }
      } catch (primarySearchError) {
        const detail = localizedSourceError(primarySearchError instanceof Error ? primarySearchError.message : "Search failed.", locale);
        recordStep("search", localized(locale, `Primary search (${providerLabel})`, `Основной поиск (${providerLabel})`), "failed", searchStarted, null, detail);
        const fallbackStarted = Date.now();
        const openProvider = new OpenKnowledgeSearchProvider();
        results = await openProvider.search(confirmedClaim);
        if (!results.length) throw primarySearchError;
        activeSearchIdentifier = openProvider.identifier;
        analysis.warnings.push(localized(locale, `${providerLabel} search failed (${detail}); switched transparently to open public-knowledge search (Wikipedia + Europe PMC).`, `Поиск через ${providerLabel} не сработал (${detail}); выполнен прозрачный переход на открытый поиск (Wikipedia + Europe PMC).`));
        recordStep("search", localized(locale, "Open-knowledge fallback (Wikipedia + Europe PMC)", "Резервный открытый поиск (Wikipedia + Europe PMC)"), "completed", fallbackStarted, null, localized(locale, `${results.length} candidate URLs found`, `Найдено кандидатов URL: ${results.length}`));
      }
    } else {
      const openProvider = new OpenKnowledgeSearchProvider();
      results = await openProvider.search(confirmedClaim);
      activeSearchIdentifier = openProvider.identifier;
      analysis.warnings.push(localized(locale, "Local SearXNG is not configured; used open public-knowledge search (Wikipedia + Europe PMC).", "Локальный SearXNG не настроен; использован открытый поиск (Wikipedia + Europe PMC)."));
    }
    const maximumSources = Math.min(6, Math.max(1, Number(process.env.MAX_LIVE_SOURCES ?? 4) || 4));
    const unique = [...new Map(results.map((result) => [canonicalizeUrl(result.url), result])).values()].slice(0, maximumSources);
    requestedSources = unique.length;
    recordStep(directSourceUrl ? "fetch" : "search", directSourceUrl ? localized(locale, "Use supplied public article", "Использовать указанную публичную статью") : localized(locale, "Search and deduplicate candidate URLs", "Найти и устранить дубликаты URL"), unique.length ? "completed" : "skipped", searchStarted, null, localized(locale, `${unique.length} unique sources selected`, `Выбрано уникальных источников: ${unique.length}`));
    if (!unique.length) analysis.warnings.push(localized(locale, "The search provider returned no candidate public sources.", "Провайдер поиска не вернул подходящих публичных источников."));
    analysis.events.push({ stage: "fetching", message: localized(locale, `Fetching ${unique.length} unique public sources`, `Загрузка публичных источников: ${unique.length}`), at: now() });
    for (const result of unique) {
      const sourceStarted = Date.now();
      let currentStage: "fetch" | "classify" = "fetch";
      let currentSourceId: string | null = null;
      let sourceLabel = result.title;
      try {
        const fetched = await fetchPublicArticle(result.url); const readableText = fetched.readableText;
        const sourceId = `source:${id()}`;
        currentSourceId = sourceId;
        sourceLabel = fetched.title ?? result.title;
        const source: Source = { id: sourceId, requestedUrl: result.url, finalUrl: fetched.finalUrl, canonicalUrl: fetched.finalUrl, domain: new URL(fetched.finalUrl).hostname, title: sourceLabel, author: fetched.author, organization: fetched.organization, publishedAt: fetched.publishedAt, retrievedAt: now(), contentType: fetched.contentType, httpStatus: fetched.httpStatus, contentHash: null, sourceKind: "unknown", availabilityState: "available", metadataConfidence: fetched.author || fetched.publishedAt ? 0.65 : 0.4, summary: null, readableText };
        analysis.sources.push(source); analysis.nodes.push({ id: sourceId, type: "PUBLICATION", label: sourceLabel, createdBy: "automatic", confidence: 0.4, metadata: { sourceId } });
        if (readableText.length < minimumReadableCharacters) {
          analysis.warnings.push(`${sourceLabel}: ${localized(locale, "skipped because the readable source text was too short to classify reliably.", "пропущено — извлечённый текст слишком короткий для надёжной классификации.")}`);
          recordStep("fetch", sourceLabel, "skipped", sourceStarted, sourceId, localized(locale, "Readable source text was too short", "Извлечённый текст слишком короткий"));
          continue;
        }
        currentStage = "classify";
        const classification = await model.classify(confirmedClaim, readableText, locale);
        if (!classification) { analysis.warnings.push(`${sourceLabel}: ${localized(locale, "the model did not return a schema-valid response in the selected language.", "модель не вернула ответ на выбранном языке, соответствующий схеме.")}`); recordStep("classify", sourceLabel, "skipped", sourceStarted, sourceId, localized(locale, "No schema-valid classification in the selected language", "Нет ответа на выбранном языке, соответствующего схеме")); continue; }
        source.summary = classification.summary;
        source.sourceKind = classification.sourceRole;
        source.roleExplanation = classification.sourceRoleExplanation;
        source.metadataConfidence = classification.sourceRole === "unknown" ? 0.4 : 0.65;
        const sourceNode = analysis.nodes.find((node) => node.id === sourceId);
        if (sourceNode) { sourceNode.type = classification.sourceRole === "primary" ? "PRIMARY_SOURCE" : "PUBLICATION"; sourceNode.confidence = source.metadataConfidence; sourceNode.metadata = { ...sourceNode.metadata, roleExplanation: classification.sourceRoleExplanation }; }
        const fragmentId = `${sourceId}:fragment`; const fragment = validateFragment({ id: fragmentId, sourceId, exactText: classification.exactText, prefix: "", suffix: "", validationState: "invalid", explanation: classification.explanation }, source);
        if (fragment.validationState !== "valid") { analysis.warnings.push(`${sourceLabel}: ${localized(locale, "the model quote was not an exact match in the saved source text, so no evidence relation was added.", "цитата модели не совпала с сохранённым текстом источника, поэтому доказательная связь не добавлена.")}`); recordStep("evidence", sourceLabel, "skipped", sourceStarted, sourceId, localized(locale, "Candidate quotation failed exact-match validation", "Цитата не прошла проверку точного совпадения")); continue; }
        analysis.fragments.push(fragment); analysis.nodes.push({ id: fragmentId, type: "EVIDENCE_FRAGMENT", label: fragment.exactText, createdBy: "automatic", confidence: 0.7, metadata: { sourceId } });
        analysis.edges.push({ id: `edge:${id()}`, fromNodeId: fragmentId, toNodeId: sourceId, relationType: "QUOTES", explanation: localized(locale, "This exact fragment quotes the saved source snapshot.", "Точная цитата взята из сохранённого снимка источника."), confidence: 1, evidenceFragmentId: fragmentId, createdBy: "automatic", validationState: "valid", originalRelationType: null, note: null });
        analysis.edges.push({ id: `edge:${id()}`, fromNodeId: fragmentId, toNodeId: claimNodeId, relationType: classification.relation, explanation: classification.explanation, confidence: 0.7, evidenceFragmentId: fragmentId, createdBy: "automatic", validationState: "valid", originalRelationType: null, note: null });
        recordStep("evidence", sourceLabel, "completed", sourceStarted, sourceId, localized(locale, `Validated ${classification.relation} fragment`, `Проверена цитата со связью ${classification.relation}`));
      } catch (error) { const detail = localizedSourceError(error instanceof Error ? error.message : "Source failed.", locale); analysis.errors.push(`${sourceLabel}: ${detail}`); recordStep(currentStage, sourceLabel, "failed", sourceStarted, currentSourceId, detail); }
    }
    analysis.status = analysis.sources.length && analysis.fragments.length && !analysis.errors.length ? "completed" : "partial";
  } catch (error) { const detail = localizedSourceError(error instanceof Error ? error.message : "Live analysis failed.", locale); analysis.status = "failed"; analysis.errors.push(detail); recordStep("search", localized(locale, "Search provider request", "Запрос к провайдеру поиска"), "failed", runStartedMs, null, detail); }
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
  analysis.events.push({ stage: "validating", message: localized(locale, "Validated graph invariants and evidence fragments", "Проверены инварианты графа и точные цитаты"), at: now() }, { stage: analysis.status, message: analysis.status === "completed" ? localized(locale, "Analysis completed", "Анализ завершён") : analysis.status === "failed" ? localized(locale, "Analysis failed", "Анализ завершился ошибкой") : localized(locale, "Analysis completed with limitations", "Анализ завершён с ограничениями"), at: now() });
  analysis.updatedAt = now();
  const searchIdentifier = activeSearchIdentifier;
  attachProvenance(analysis, history, { search: searchIdentifier, model: model.identifier });
  addLineageEdges(analysis);
  analysis.runReport = { startedAt: createdAt, completedAt: analysis.updatedAt, durationMs: Date.now() - runStartedMs, searchProvider: searchIdentifier, modelProvider: model.identifier, requestedSources, fetchedSources: analysis.sources.length, validatedFragments: analysis.fragments.length, steps: runSteps };
  return validateGraph(analysis);
}
