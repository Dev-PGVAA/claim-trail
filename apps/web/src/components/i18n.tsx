"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { EvidenceStatus } from "@claim/core";

export type Language = "en" | "ru";

const copy = {
  en: {
    productTitle: "Claim Trail", productSubtitle: "Evidence, with a route back", home: "Dashboard", newAnalysis: "New analysis", savedAnalyses: "Saved analyses", method: "Method", research: "Project",
    boundaryTitle: "Public evidence only", boundaryText: "Do not enter personal, secret, or non-public information. The tool maps available evidence; it does not establish absolute truth.",
    homeTitle: "Follow a claim to the source—not to another opinion.", homeLede: "Claim Trail turns a public factual claim into an inspectable map of sources, exact quotations, dependencies, and uncertainty.", homePrimary: "Trace a claim", homeSecondary: "Open saved analyses",
    systemReady: "Local research desk", systemReadyText: "Search, Groq classification, PostgreSQL history, exports and shareable graph routes live in one workflow.",
    routeTitle: "Every result has an address.", routeText: "Analysis pages preserve the full workspace. Graph pages provide a focused link you can bookmark or send to someone else.", exactTitle: "Summaries orient. Quotes prove.", exactText: "A concise article summary helps you scan. Only a validated, exact fragment can support or refute a claim.", auditTitle: "Uncertainty stays visible.", auditText: "Missing sources, dependency chains, corrections and model confidence remain part of the record.",
    recentTitle: "Recent analyses", recentEmpty: "No saved analyses yet.", viewAll: "View all", openAnalysis: "Open analysis", openGraph: "Open graph", created: "Created", delete: "Delete", confirmDelete: "Delete permanently?", cancelDelete: "Cancel", deleting: "Deleting…", deleteFailed: "The analysis could not be deleted.",
    analyzeTitle: "Start with one claim—and, if you have it, one article.", analyzeLede: "Write the claim in English or Russian. Add a public article URL to analyze that page directly, or leave it blank to search for sources. You will approve the wording before any provider is called.", claimLabel: "Public factual claim", characterLimit: "20–500 characters", claimExample: "Voyager 1 entered interstellar space in 2012.", sourceUrlLabel: "Article URL", sourceUrlOptional: "Optional", sourceUrlHint: "Public HTTP(S) page only. When supplied, Claim Trail skips search and analyzes this article.", sourceUrlPlaceholder: "https://example.org/article", suppliedSource: "Article selected for direct analysis", analyze: "Prepare analysis",
    demos: "Reproducible demo cases", demoHeading: "Test the complete flow without network calls.", demoLede: "Each fixture includes a saved source snapshot and a known evidence state.",
    confirmTitle: "Confirm the exact question.", confirmLede: "The original wording is retained. The evidence pipeline runs against the confirmed version below.", normalizedClaim: "Confirmed claim", cancel: "Back", editOriginal: "Edit original", confirmAnalyze: "Run analysis",
    runningTitle: "Building the evidence trail", runningMessage: "Normalize → Search → Fetch → Extract → Link → Validate → Build graph.", runningDirectMessage: "Normalize → Fetch supplied article → Extract → Link → Validate → Build graph.",
    libraryTitle: "Saved analyses", libraryLede: "Return to a full workspace, open its focused graph, or remove the local record.",
    offlineFixture: "Offline fixture", liveAnalysis: "Live analysis", supportRefute: "{support} support · {refute} refute", newClaim: "New claim", copyGraphLink: "Copy graph link", copied: "Link copied", retryingAnalysis: "Retrying…", retryFailed: "The analysis could not be retried.", actionFailed: "The change could not be saved.",
    limits: "Limits and warnings", viewControls: "Workspace view", graphView: "Graph", tableView: "Evidence table", primarySourcesOnly: "Primary sources only", collapseDuplicates: "Collapse duplicates", hideContext: "Hide context", showUncertain: "Show uncertain relations", typesRelations: "Types and relations",
    evidenceStatus: "Evidence state", primarySource: "Primary source", independentSources: "Publication groups with arguments", unresolvedConflicts: "Unresolved conflicts", summaryExplanation: "Grouped by canonical URL, content hash, and text similarity. Distinct articles may still retell one study.",
    inspect: "Inspector", inspectEmpty: "Select a node or relation", inspectLede: "Source context, exact quotation and classification details will appear here.", createdBy: "Created by", classificationConfidence: "Classification confidence", classificationNote: "classification confidence, not truth probability", relation: "Relation", confidence: "Confidence", validation: "Validation", automaticValue: "Automatic value", correction: "Correct relation", correctionNote: "Optional audit note", saveCorrection: "Save correction", revertCorrection: "Revert correction", removeHistory: "Remove {claim} from local history",
    source: "Source", retrieved: "Retrieved", openSource: "Read original", unknownSource: "Unknown source", unknownAuthor: "Unknown author", unknownDate: "Unknown date", articleSummary: "Article summary", summaryBoundary: "AI-generated orientation. The exact quotation—not this summary—is the evidence.", noSummary: "No article summary is available for this source.",
    graphTitle: "Evidence graph", graphPageTitle: "Shareable evidence graph", graphPageLede: "This focused route opens the same saved graph directly. Select any item to inspect its provenance.", graphHelp: "Drag the open canvas to pan. Select a node or relation to inspect it.", graphCounts: "{nodes} nodes · {edges} relations", zoomIn: "Zoom in", zoomOut: "Zoom out", fitGraph: "Reset view", sourcesZone: "Sources", claimZone: "Claim", evidenceZone: "Exact evidence", graphNoEvidenceTitle: "Sources found. Evidence still missing.", graphNoEvidenceText: "No exact quotation survived fetching, model output, and source-text validation. Check the warnings or retry after the provider limit resets.", retryAnalysis: "Retry this claim",
    tableTitle: "Evidence table", tableHelp: "A keyboard-first view of the same provenance data", role: "Role", independent: "Independence", fragment: "Exact evidence fragment", state: "State", derived: "Derived", potentiallyIndependent: "Potentially independent", noValidFragment: "No validated fragment",
    methodologyTitle: "Evidence first. Verdict never.", methodologyLede: "The product is designed to preserve provenance and uncertainty, not to manufacture certainty.", methodNormalize: "Normalize", methodNormalizeText: "The user approves one precise claim. The original input stays in the record.", methodSearch: "Search and fetch", methodSearchText: "The user may supply one public article or use configured search. Both paths apply the same fetch restrictions; logins, paywalls, CAPTCHA and robots restrictions are not bypassed.", methodExtract: "Summarize and extract", methodExtractText: "Groq returns a concise article summary and one candidate exact quotation. The summary is context only.", methodValidate: "Validate", methodValidateText: "A support or refute relation is allowed only when the exact quotation exists in the saved readable source text.", methodGraph: "Build provenance", methodGraphText: "Sources, fragments, claims and dependency relations become an auditable graph with downloadable JSON and Markdown.", methodologyOne: "Unknown data remains unknown. A derived publication is never counted as independent evidence.", methodologyTwo: "Offline fixtures keep the interface, validation rules and exports reproducible without network access.",
    notFound: "Analysis not found.", returnHome: "Return to overview", validClaim: "Enter a valid English or Russian claim.", requestFailed: "The request could not be completed.", analysisFailed: "The analysis failed. Check provider configuration and try again.", fixtureFailed: "The fixture could not be loaded.", loadingFixture: "Loading {title} without network or provider calls.", loading: "Loading analysis…", loadingWorkspace: "Loading evidence workspace…", loadingGraph: "Loading evidence graph…", errorRecovery: "Reload the page or open another saved analysis.",
    primaryNavigation: "Primary navigation", languageSelector: "Language", opensNewTab: "Opens in a new tab", snapshotExport: "Snapshot", exactRule: "Exact, contiguous, validated.", noSnapshot: "No snapshot", hashUnavailable: "Hash unavailable", analysisContentLanguage: "Saved content: {language}", englishLanguage: "English", russianLanguage: "Russian",
    signalSourceTitle: "Voyager mission archive", signalClaimLabel: "Claim", signalClaim: "Voyager 1 entered interstellar space in 2012.", signalQuoteLabel: "Exact quote",
  },
  ru: {
    productTitle: "Claim Trail", productSubtitle: "От утверждения — к первоисточнику", home: "Обзор", newAnalysis: "Новый анализ", savedAnalyses: "Сохранённые", method: "Метод", research: "Проект",
    boundaryTitle: "Только публичные данные", boundaryText: "Не вводите личную, секретную или непубличную информацию. Сервис показывает доступные свидетельства, но не устанавливает абсолютную истину.",
    homeTitle: "Проследите утверждение до источника, а не до чужого мнения.", homeLede: "Claim Trail превращает публичное фактическое утверждение в проверяемую карту источников, точных цитат, зависимостей и неопределённости.", homePrimary: "Проверить утверждение", homeSecondary: "Открыть сохранённые",
    systemReady: "Локальная исследовательская среда", systemReadyText: "Поиск, классификация через Groq, история в PostgreSQL, экспорт и отдельные ссылки на граф работают в одном процессе.",
    routeTitle: "У каждого результата есть адрес.", routeText: "Страница анализа сохраняет всю рабочую область. Отдельную страницу графа можно добавить в закладки или отправить другому человеку.", exactTitle: "Резюме помогает понять. Цитата доказывает.", exactText: "Краткое содержание статьи ускоряет просмотр. Подтверждать или опровергать утверждение может только проверенная точная цитата.", auditTitle: "Неопределённость не скрывается.", auditText: "Отсутствующие источники, цепочки зависимостей, ручные исправления и уверенность модели остаются в журнале.",
    recentTitle: "Недавние анализы", recentEmpty: "Сохранённых анализов пока нет.", viewAll: "Показать все", openAnalysis: "Открыть анализ", openGraph: "Открыть граф", created: "Создан", delete: "Удалить", confirmDelete: "Удалить навсегда?", cancelDelete: "Отмена", deleting: "Удаляем…", deleteFailed: "Не удалось удалить анализ.",
    analyzeTitle: "Начните с утверждения — и статьи, если она уже есть.", analyzeLede: "Сформулируйте утверждение на русском или английском. Добавьте ссылку на публичную статью, чтобы проверить именно её, либо оставьте поле пустым для поиска источников. Перед обращением к провайдерам вы подтвердите формулировку.", claimLabel: "Публичное фактическое утверждение", characterLimit: "20–500 символов", claimExample: "Земля совершает один оборот вокруг Солнца примерно за 365 дней.", sourceUrlLabel: "Ссылка на статью", sourceUrlOptional: "Необязательно", sourceUrlHint: "Только публичная HTTP(S)-страница. Если ссылка указана, Claim Trail пропустит поиск и проанализирует эту статью.", sourceUrlPlaceholder: "https://example.org/article", suppliedSource: "Статья для прямого анализа", analyze: "Подготовить анализ",
    demos: "Воспроизводимые демо-кейсы", demoHeading: "Проверьте весь сценарий без сети.", demoLede: "В каждой фикстуре сохранён снимок источника и заранее известен статус доказательств.",
    confirmTitle: "Подтвердите точную формулировку.", confirmLede: "Исходный текст сохранится. Анализ будет выполнен по подтверждённой версии ниже.", normalizedClaim: "Подтверждённое утверждение", cancel: "Назад", editOriginal: "Изменить исходный текст", confirmAnalyze: "Запустить анализ",
    runningTitle: "Строим цепочку доказательств", runningMessage: "Нормализация → Поиск → Загрузка → Извлечение → Связи → Проверка → Граф.", runningDirectMessage: "Нормализация → Загрузка указанной статьи → Извлечение → Связи → Проверка → Граф.",
    libraryTitle: "Сохранённые анализы", libraryLede: "Вернитесь в полную рабочую область, откройте отдельный граф или удалите локальную запись.",
    offlineFixture: "Офлайн-фикстура", liveAnalysis: "Анализ через провайдеры", supportRefute: "подтверждают: {support} · опровергают: {refute}", newClaim: "Новое утверждение", copyGraphLink: "Скопировать ссылку", copied: "Ссылка скопирована", retryingAnalysis: "Повторяем…", retryFailed: "Не удалось повторить анализ.", actionFailed: "Не удалось сохранить изменение.",
    limits: "Ограничения и предупреждения", viewControls: "Вид рабочей области", graphView: "Граф", tableView: "Таблица доказательств", primarySourcesOnly: "Только первичные источники", collapseDuplicates: "Свернуть дубликаты", hideContext: "Скрыть контекст", showUncertain: "Показывать неопределённые связи", typesRelations: "Типы и связи",
    evidenceStatus: "Состояние доказательств", primarySource: "Первоисточник", independentSources: "Группы публикаций с аргументами", unresolvedConflicts: "Неразрешённые противоречия", summaryExplanation: "Группы считаются по URL, хешу и сходству текста; разные статьи могут пересказывать одно исследование.",
    inspect: "Инспектор", inspectEmpty: "Выберите узел или связь", inspectLede: "Здесь появятся контекст источника, точная цитата и детали классификации.", createdBy: "Создано", classificationConfidence: "Уверенность классификации", classificationNote: "уверенность классификации, а не вероятность истинности", relation: "Связь", confidence: "Уверенность", validation: "Проверка", automaticValue: "Автоматическое значение", correction: "Исправить связь", correctionNote: "Необязательная заметка для аудита", saveCorrection: "Сохранить исправление", revertCorrection: "Отменить исправление", removeHistory: "Удалить «{claim}» из локальной истории",
    source: "Источник", retrieved: "Получено", openSource: "Читать оригинал", unknownSource: "Неизвестный источник", unknownAuthor: "Автор не указан", unknownDate: "Дата не указана", articleSummary: "Краткое содержание статьи", summaryBoundary: "Резюме создано ИИ для ориентации. Доказательством служит точная цитата, а не это резюме.", noSummary: "Для этого источника краткое содержание недоступно.",
    graphTitle: "Граф доказательств", graphPageTitle: "Граф с постоянной ссылкой", graphPageLede: "Эта страница открывает сохранённый граф напрямую. Выберите любой элемент, чтобы проверить его происхождение.", graphHelp: "Перетаскивайте свободную область для навигации. Выберите узел или связь, чтобы изучить детали.", graphCounts: "узлов: {nodes} · связей: {edges}", zoomIn: "Приблизить", zoomOut: "Отдалить", fitGraph: "Сбросить вид", sourcesZone: "Источники", claimZone: "Утверждение", evidenceZone: "Точные цитаты", graphNoEvidenceTitle: "Источники найдены, но доказательств пока нет.", graphNoEvidenceText: "Ни одна точная цитата не прошла загрузку, ответ модели и сверку с текстом источника. Проверьте предупреждения или повторите анализ после сброса лимита провайдера.", retryAnalysis: "Повторить анализ",
    tableTitle: "Таблица доказательств", tableHelp: "Доступное с клавиатуры представление тех же данных", role: "Роль", independent: "Независимость", fragment: "Точный фрагмент", state: "Состояние", derived: "Производный", potentiallyIndependent: "Возможно независимый", noValidFragment: "Проверенной цитаты нет",
    methodologyTitle: "Сначала доказательства. Не вердикт.", methodologyLede: "Продукт сохраняет происхождение данных и неопределённость, а не создаёт ложную уверенность.", methodNormalize: "Нормализация", methodNormalizeText: "Пользователь подтверждает одно точное утверждение. Исходный ввод остаётся в записи.", methodSearch: "Поиск и загрузка", methodSearchText: "Можно указать одну публичную статью или использовать настроенный поиск. В обоих режимах действуют одинаковые ограничения загрузки; авторизация, пейволлы, CAPTCHA и ограничения robots.txt не обходятся.", methodExtract: "Резюме и извлечение", methodExtractText: "Groq создаёт краткое содержание статьи и предлагает одну точную цитату. Резюме используется только как контекст.", methodValidate: "Проверка", methodValidateText: "Связь «подтверждает» или «опровергает» разрешена, только если точная цитата найдена в сохранённом тексте источника.", methodGraph: "Граф происхождения", methodGraphText: "Источники, цитаты, утверждения и зависимости образуют проверяемый граф с экспортом в JSON и Markdown.", methodologyOne: "Неизвестные данные остаются неизвестными. Производная публикация никогда не считается независимым доказательством.", methodologyTwo: "Офлайн-фикстуры позволяют воспроизводимо проверять интерфейс, правила валидации и экспорт без сети.",
    notFound: "Анализ не найден.", returnHome: "Вернуться к обзору", validClaim: "Введите корректное утверждение на русском или английском.", requestFailed: "Не удалось выполнить запрос.", analysisFailed: "Анализ завершился ошибкой. Проверьте настройки провайдеров и повторите попытку.", fixtureFailed: "Не удалось загрузить фикстуру.", loadingFixture: "Загружаем «{title}» без обращений к сети и провайдерам.", loading: "Загружаем анализ…", loadingWorkspace: "Загружаем рабочую область доказательств…", loadingGraph: "Загружаем граф доказательств…", errorRecovery: "Обновите страницу или откройте другой сохранённый анализ.",
    primaryNavigation: "Основная навигация", languageSelector: "Язык", opensNewTab: "Откроется в новой вкладке", snapshotExport: "Снимок", exactRule: "Точно, непрерывно, проверено.", noSnapshot: "Снимка нет", hashUnavailable: "Хеш недоступен", analysisContentLanguage: "Сохранённое содержимое: {language}", englishLanguage: "английский", russianLanguage: "русский",
    signalSourceTitle: "Архив миссии Voyager", signalClaimLabel: "Утверждение", signalClaim: "Voyager 1 вышел в межзвёздное пространство в 2012 году.", signalQuoteLabel: "Точная цитата",
  },
} as const;

type CopyKey = keyof typeof copy.en;
type Labels = Record<string, string>;

const statusCopy: Record<Language, Record<EvidenceStatus, string>> = {
  en: { SUPPORTED: "Support found", REFUTED: "Refutation found", MIXED: "Sources conflict", INSUFFICIENT: "Insufficient evidence" },
  ru: { SUPPORTED: "Есть поддержка", REFUTED: "Есть опровержение", MIXED: "Источники расходятся", INSUFFICIENT: "Недостаточно данных" },
};

const labels: Record<Language, Labels> = {
  en: {
    CLAIM: "Claim", PERSON: "Person", ORGANIZATION: "Organization", PUBLICATION: "Publication", PRIMARY_SOURCE: "Primary source", EVIDENCE_FRAGMENT: "Exact fragment", COUNTERCLAIM: "Counterclaim", MISSING_EVIDENCE: "Missing evidence",
    SAID_BY: "Said by", PUBLISHED_IN: "Published in", CITES: "Cites", QUOTES: "Quotes", DERIVED_FROM: "Derived from", DUPLICATES: "Duplicates", SUPPORTS: "Supports", REFUTES: "Refutes", ADDS_CONTEXT: "Adds context", INSUFFICIENT: "Insufficient", CONTRADICTS: "Contradicts",
    primary: "Primary", secondary: "Secondary", unknown: "Unknown", available: "Available", unavailable: "Unavailable", skipped: "Skipped", timeout: "Timed out", valid: "Validated", invalid: "Invalid", not_applicable: "Not applicable", pre_event: "Published before event", post_event: "Published after event", same_time: "Published at event time", copy: "Copy cluster", syndicated: "Syndication chain", common_primary_source: "Shared primary source", citation_cycle: "Citation cycle", indirect_self_citation: "Indirect self-citation", automatic: "Automatic", manual: "Manual", fixture: "Fixture", found: "Found", not_found: "Not found", queued: "Queued", completed: "Completed", partial: "Partial", failed: "Failed", PRIMARY: "Primary", INDEPENDENT: "Independent", REPRINT: "Reprint", DUPLICATE: "Duplicate", initial: "Initial", unchanged: "Unchanged", changed: "Changed", observed: "Observed", not_observed: "Not observed", not_run: "Not run", "not-run": "Not run", Refuted: "Refuted", Supported: "Supported", "Not Enough Evidence": "Not enough evidence", broken_links: "Broken links", paywalls: "Paywalls", ambiguous_claims: "Ambiguous claims", incorrect_attribution: "Incorrect attribution", missing_primary_source: "Missing primary source", groq_errors: "Groq errors", tavily_errors: "Tavily errors", graph_no_help: "Graph does not help",
  },
  ru: {
    CLAIM: "Утверждение", PERSON: "Человек", ORGANIZATION: "Организация", PUBLICATION: "Публикация", PRIMARY_SOURCE: "Первоисточник", EVIDENCE_FRAGMENT: "Точная цитата", COUNTERCLAIM: "Контраргумент", MISSING_EVIDENCE: "Недостающие данные",
    SAID_BY: "Сказано", PUBLISHED_IN: "Опубликовано в", CITES: "Ссылается", QUOTES: "Цитирует", DERIVED_FROM: "Основано на", DUPLICATES: "Дублирует", SUPPORTS: "Подтверждает", REFUTES: "Опровергает", ADDS_CONTEXT: "Добавляет контекст", INSUFFICIENT: "Недостаточно данных", CONTRADICTS: "Противоречит",
    primary: "Первичный", secondary: "Вторичный", unknown: "Неизвестно", available: "Доступен", unavailable: "Недоступен", skipped: "Пропущен", timeout: "Время ожидания истекло", valid: "Проверено", invalid: "Не прошло проверку", not_applicable: "Не применимо", pre_event: "Опубликовано до события", post_event: "Опубликовано после события", same_time: "Опубликовано во время события", copy: "Кластер копий", syndicated: "Цепочка синдикации", common_primary_source: "Общий первоисточник", citation_cycle: "Цикл цитирования", indirect_self_citation: "Косвенное самоцитирование", automatic: "Автоматически", manual: "Вручную", fixture: "Фикстура", found: "Найден", not_found: "Не найден", queued: "В очереди", completed: "Завершён", partial: "Частичный результат", failed: "Ошибка", PRIMARY: "Первоисточник", INDEPENDENT: "Независимый", REPRINT: "Перепечатка", DUPLICATE: "Дубликат", initial: "Первая версия", unchanged: "Без изменений", changed: "Изменён", observed: "Наблюдалось", not_observed: "Не наблюдалось", not_run: "Не запускалось", "not-run": "Не запускалось", Refuted: "Опровергнуто", Supported: "Подтверждено", "Not Enough Evidence": "Недостаточно данных", broken_links: "Нерабочие ссылки", paywalls: "Пейволлы", ambiguous_claims: "Неоднозначные утверждения", incorrect_attribution: "Неверная атрибуция", missing_primary_source: "Нет первоисточника", groq_errors: "Ошибки Groq", tavily_errors: "Ошибки Tavily", graph_no_help: "Граф не помогает",
  },
};

const translatedMessages: Record<string, string> = {
  "Demo fixture: source snapshots are stored for reproducible validation.": "Демо-фикстура: снимки источников сохранены для воспроизводимой проверки.",
  "Primary source unavailable. The result is partial.": "Первоисточник недоступен. Результат остаётся частичным.",
  "Source unavailable: fixture simulates a public source that could not be retrieved.": "Источник недоступен: фикстура имитирует публичный источник, который не удалось загрузить.",
  "Live providers are not configured. Load an offline demo case or add server-side provider keys.": "Провайдеры не настроены. Откройте офлайн-демо или добавьте серверные ключи провайдеров.",
  "The stored fixture fragment is an exact match in the source snapshot.": "Сохранённая точная цитата полностью совпадает с текстом снимка источника.",
  "This exact fragment was extracted from the stored source snapshot.": "Точная цитата извлечена из сохранённого снимка источника.",
  "This context fragment was extracted from the stored source snapshot.": "Контекстный фрагмент извлечён из сохранённого снимка источника.",
  "This exact fragment quotes the stored source snapshot.": "Точная цитата взята из снимка источника.",
  "This context fragment quotes the stored source snapshot.": "Контекстный фрагмент взят из сохранённого снимка источника.",
  "The fixture records a conflicting or more precise source statement.": "Фикстура фиксирует противоречащее или уточняющее утверждение источника.",
  "This fixture publication is dependent on the source above and is not independent evidence.": "Эта публикация зависит от указанного выше источника и не считается независимым доказательством.",
  "The source provides historical or measurement context alongside conflicting evidence.": "Источник даёт исторический или измерительный контекст рядом с противоречивыми данными.",
  "Derived coverage explicitly cites the primary source in this fixture.": "Вторичная публикация в этой фикстуре явно ссылается на первоисточник.",
  "The duplicate publication is also recorded as derived from the primary source.": "Дублирующая публикация также отмечена как производная от первоисточника.",
  "The fixture supplies context but no valid fragment resolving the absolute claim.": "Фикстура добавляет контекст, но не содержит точной цитаты, разрешающей абсолютное утверждение.",
  "No valid evidence fragment is available for this claim.": "Для этого утверждения нет проверенной точной цитаты.",
  "Enter at least 20 characters.": "Введите не менее 20 символов.",
  "Keep the claim to 500 characters or fewer.": "Сократите утверждение до 500 символов.",
  "Enter a claim in English or Russian.": "Введите утверждение на русском или английском.",
  "Enter one complete, verifiable statement.": "Введите одно законченное проверяемое утверждение.",
  "Invalid claim.": "Некорректное утверждение.",
  "The source URL is invalid.": "Ссылка на статью некорректна.",
  "The source URL must be plain text.": "Ссылка на статью должна быть передана текстом.",
  "Only HTTP and HTTPS sources are allowed.": "Разрешены только публичные HTTP- и HTTPS-страницы.",
  "URLs with embedded credentials are not allowed.": "Ссылки со встроенным логином или паролем запрещены.",
  "Local, private, and metadata addresses are blocked.": "Локальные, приватные и служебные адреса заблокированы.",
  "Private network addresses are blocked.": "Адреса приватной сети заблокированы.",
  "The structured-model provider is not configured. The supplied article was not classified.": "Модель не настроена, поэтому указанная статья не была классифицирована.",
  "Using the supplied public article": "Используется указанная публичная статья",
  "If this includes independent facts, edit it to keep one atomic claim.": "Если здесь несколько независимых фактов, оставьте одно атомарное утверждение.",
  "The source host resolves to a blocked network address.": "Адрес источника ведёт в заблокированную сеть.",
  "Structured model provider timed out.": "Провайдер модели не ответил вовремя.",
  "Search provider timed out.": "Провайдер поиска не ответил вовремя.",
  "Search and deduplicate candidate URLs": "Найти и устранить дубликаты URL",
  "Primary search (SearXNG)": "Основной поиск (SearXNG)",
  "Primary search (Tavily)": "Основной поиск (Tavily)",
  "Primary search provider (Tavily)": "Основной провайдер поиска (Tavily)",
  "Open-knowledge fallback (Wikipedia + Europe PMC)": "Резервный открытый поиск (Wikipedia + Europe PMC)",
  "Local SearXNG is not configured; used open public-knowledge search (Wikipedia + Europe PMC).": "Локальный SearXNG не настроен; использован открытый поиск (Wikipedia + Europe PMC).",
  "Local SearXNG search timed out.": "Локальный SearXNG не ответил вовремя.",
  "Local SearXNG instance is unreachable.": "Локальный контейнер SearXNG недоступен (проверь Docker).",
  "TAVILY_API_KEY is not configured; used open public-knowledge search (Wikipedia + Europe PMC).": "TAVILY_API_KEY не настроен; использован открытый поиск (Wikipedia + Europe PMC).",
  "Use supplied public article": "Использовать указанную публичную статью",
  "This exact fragment quotes the saved source snapshot.": "Точная цитата взята из сохранённого снимка источника.",
  "No source could be retrieved": "Ни один источник не удалось загрузить",
  "No exact quotation passed validation": "Ни одна точная цитата не прошла проверку",
  "No candidate source could be retrieved as a usable public article.": "Ни один найденный источник не удалось загрузить как доступную публичную статью.",
  "Saved history is temporarily unavailable. Check storage and retry.": "Сохранённая история временно недоступна. Проверьте хранилище и повторите попытку.",
  "The analysis finished but could not be saved. Check storage and retry; no saved record was created.": "Анализ завершился, но не сохранился. Проверьте хранилище и повторите попытку; новая запись не создана.",
  "The saved analysis could not be read. Check storage and retry.": "Не удалось прочитать сохранённый анализ. Проверьте хранилище и повторите попытку.",
  "The saved analysis could not be deleted. Check storage and retry.": "Не удалось удалить сохранённый анализ. Проверьте хранилище и повторите попытку.",
  "The correction could not be saved. Retry without changing the current record.": "Не удалось сохранить исправление. Повторите попытку; текущая запись не изменена.",
  "The correction could not be reverted. The saved record was not changed.": "Не удалось отменить исправление. Сохранённая запись не изменена.",
  "The local analysis store is unavailable. Check DATABASE_URL and database readiness, then retry.": "Локальное хранилище анализов недоступно. Проверьте DATABASE_URL и работу базы данных, затем повторите.",
  "The request could not be completed safely. Try again.": "Запрос не удалось безопасно завершить. Повторите попытку.",
  "The evidence run could not be completed safely. Retry or open an offline demo.": "Запуск анализа не удалось безопасно завершить. Повторите попытку или откройте офлайн-демо.",
  "Analysis not found.": "Анализ не найден.",
  "Choose a valid relation type.": "Выберите допустимый тип связи.",
  "Only claim-evidence relations can be manually corrected.": "Вручную можно исправлять только доказательные связи с утверждением.",
  "A gap without a validated quotation cannot be changed to SUPPORTS or REFUTES.": "Пробел без подтверждённой цитаты нельзя перевести в «Подтверждает» или «Опровергает».",
  "This public demo instance is read-only: fixed examples can be inspected, while live runs, edits, and deletions are disabled.": "Публичное демо работает только для чтения: можно изучать встроенные примеры и сценарии «Без группы», а live-запуски, правки и удаление отключены.",
  "Instructional example: uses fictional publications to demonstrate source grouping and counterfactual removal.": "Учебный пример: использует вымышленные издания для показа группировки копий и сценария «Без этого источника».",
  "No relevant passage in this article": "Нет релевантной цитаты в статье",
  "No validated quotation found in this page": "На этой странице не найдена подтверждённая цитата",
  "Dependent or duplicate publication without separate validated quote": "Зависимая публикация или копия без отдельной подтверждённой цитаты",
  "Source unavailable": "Источник недоступен",
  "Source could not be fetched": "Не удалось загрузить страницу источника",
  "Duplicate final URL after redirect": "Дубликат конечного URL после перенаправления",
  "Readable source text was too short": "Извлечённый текст слишком короткий",
  "Candidate quotation failed exact-match validation": "Цитата не прошла проверку точного совпадения",
  "The secondary publication links directly to this underlying source in its text.": "Вторичная публикация напрямую ссылается на этот первоисточник в тексте статьи.",
  "Scientific primary search (Europe PMC)": "Поиск научных первоисточников (Europe PMC)",
  "Primary source unavailable": "Первоисточник недоступен",
  "Primary source not found": "Первоисточник не найден",
  "No verified fragment found": "Проверенная цитата не найдена",
  "The NASA mission record explicitly states that Mariner 4 was the first spacecraft to return close-up images of Mars.": "Архив миссии NASA прямо подтверждает, что Mariner 4 первым передал снимки Марса крупным планом.",
  "The NASA solar record directly identifies the Sun as a star rather than a planet.": "Запись NASA прямо определяет Солнце как звезду, а не планету.",
  "Under the 2006 IAU resolution, Pluto is classified as a dwarf planet rather than one of the eight major planets.": "По решению МАС 2006 года Плутон классифицирован как карликовая планета, а не одна из восьми больших планет.",
  "A competing geophysical definition advocated by some planetary scientists still classifies Pluto as a planet.": "Конкурирующее геофизическое определение, которого придерживается часть планетологов, по-прежнему относит Плутон к планетам.",
  "Historical context separates the 1930–2006 convention from the current classification debate.": "Исторический контекст отделяет традицию 1930–2006 годов от современной дискуссии о классификации.",
  "The 2020 joint Nepal–China survey reports 8,848.86 meters and supersedes the earlier 8,848-meter figure.": "Совместное измерение Непала и Китая 2020 года дало 8 848,86 м, уточнив прежнюю цифру 8 848 м.",
  "The widely cited 1954 Survey of India measurement established 8,848 meters as an official surveyed elevation.": "Широко цитируемое измерение Survey of India 1954 года закрепило отметку 8 848 метров.",
  "Rock height versus snow-cap measurement explains why official elevation surveys differ.": "Различие между высотой скальной породы и снежной шапки объясняет расхождение измерений.",
  "The original October 12 municipal announcement states that the bridge opens on Friday, October 16 at 09:00.": "Исходное объявление муниципалитета от 12 октября назначает открытие моста на пятницу, 16 октября в 09:00.",
  "This secondary wire article repeats the same October 12 Friday opening announcement verbatim (same publication group).": "Вторичная заметка дословно повторяет объявление от 12 октября (та же группа публикаций).",
  "The October 15 transit notice explicitly postpones the opening from Friday, October 16 to Monday, October 19 at 09:00.": "Уведомление транспортного управления от 15 октября прямо переносит открытие с пятницы 16 октября на понедельник 19 октября в 09:00.",
  "Rivermoor Daily Wire repeats the municipal bulletin announcement and is grouped into the same publication cluster.": "Rivermoor Daily Wire повторяет текст муниципального бюллетеня и объединяется с ним в одну группу публикаций.",
  "The NIH ODS consumer factsheet directly supports improved performance during repeated short bursts of intense activity.": "Справка NIH ODS прямо подтверждает рост результативности при повторных коротких интенсивных нагрузках.",
  "The NIH ODS summary reports little to no effect on strengthening, muscle-building, or aerobic performance.": "Справка NIH ODS отмечает слабый или отсутствующий эффект для силовых и аэробных нагрузок.",
  "The NIH ODS summary explicitly states that research is limited and mixed, so improvement is not established.": "Справка NIH ODS прямо указывает на ограниченность и противоречивость данных, поэтому эффект не доказан.",
  "The NASA mission record directly confirms the 1990 launch of the Hubble Space Telescope.": "Архив NASA прямо подтверждает запуск телескопа «Хаббл» в 1990 году.",
  "The official GPS program history confirms the first GPS satellite launched in 1978.": "Официальная история программы GPS подтверждает запуск первого спутника в 1978 году.",
  "The USGS chemistry reference states the exact atomic composition of a water molecule.": "Справочник USGS прямо приводит атомный состав молекулы воды.",
  "The NASA planetary factsheet confirms Mercury's orbital period is 88 days.": "Планетарная справка NASA подтверждает орбитальный период Меркурия — 88 суток.",
  "The NASA mission record directly confirms Voyager 1 entered interstellar space in 2012.": "Архив миссии NASA прямо подтверждает выход Voyager 1 в межзвёздное пространство в 2012 году.",
  "This secondary recap depends on the primary NASA mission record and is not independent evidence.": "Вторичный пересказ зависит от первоисточника NASA и не считается независимым аргументом.",
  "The secondary recap explicitly cites the primary NASA mission page.": "Вторичный пересказ явно ссылается на страницу миссии NASA.",
  "This publication repeats the primary text verbatim and belongs to the same source cluster.": "Публикация дословно повторяет первоисточник и относится к той же группе публикаций.",
  "The duplicate publication is derived from the primary GPS program record.": "Дублирующая публикация является производной от официальной хроники GPS.",
  "The source notes methodological variation but provides no verified fragment settling the absolute superlative.": "Источник указывает на различия методик измерения, но не даёт цитаты, разрешающей абсолютное утверждение.",
  "Pages share a canonical URL, content hash, or near-identical saved text and count as one source cluster.": "Страницы имеют общий канонический URL, хеш содержимого или почти идентичный текст и считаются одним кластером источников.",
  "Pages substantially overlap the same canonical publication and are treated as a syndication chain.": "Страницы существенно повторяют одну и ту же каноническую публикацию и считаются цепочкой синдикации.",
  "Multiple publications resolve to the same declared primary source and count as one independent confirmation.": "Несколько публикаций сводятся к одному заявленному первоисточнику и считаются одним независимым подтверждением.",
  "The citation/derivation path returns to its starting source, so it cannot provide independent corroboration.": "Цепочка цитирования возвращается к исходному источнику и не может считаться независимым подтверждением.",
  "A citation path returns to a source controlled by the same author, organization, or domain through intermediaries.": "Цепочка цитирования через посредников возвращается к источнику того же автора, организации или домена.",
  "The fixture preserves an unavailable primary-source failure instead of inventing evidence.": "Фикстура сохраняет сбой недоступного первоисточника и не выдумывает доказательство.",
  "Paywalls remain a documented retrieval limitation; no fixture claims a bypass.": "Пейволлы остаются задокументированным ограничением загрузки; ни одна фикстура не заявляет об обходе.",
  "Ambiguous or underdetermined claims remain INSUFFICIENT.": "Неоднозначные или недоопределённые утверждения остаются в состоянии «Недостаточно данных».",
  "The contract can store unknown attribution; an independently labelled attribution-error case is still needed.": "Контракт умеет хранить неизвестную атрибуцию; отдельный независимо размеченный кейс ошибки атрибуции ещё нужен.",
  "The graph records a missing primary source explicitly.": "Граф явно фиксирует отсутствие первоисточника.",
  "Only persisted live-run errors are counted; fixture runs do not simulate Groq performance.": "Учитываются только сохранённые ошибки реальных запусков; фикстуры не имитируют работу Groq.",
  "Only persisted live-run errors are counted; fixture runs do not simulate Tavily performance.": "Учитываются только сохранённые ошибки реальных запусков; фикстуры не имитируют работу Tavily.",
  "When no usable evidence exists, the graph exposes the gap but cannot resolve the claim.": "Если пригодных доказательств нет, граф показывает пробел, но не может разрешить утверждение.",
  "Version-controlled offline contract fixtures; not a population estimate or a live-model benchmark.": "Версионированные офлайн-фикстуры контрактов; не оценка всей совокупности и не тест реальной модели.",
};

const runtimePatterns: Array<[string, string]> = [
    [": skipped because the readable source text was too short to classify reliably.", ": пропущено — извлечённый текст слишком короткий для надёжной классификации."],
    [": no schema-valid model classification was returned.", ": модель не вернула ответ, соответствующий схеме."],
    [": the model quote was not an exact match in the saved source text, so no evidence relation was added.", ": цитата модели не совпала с сохранённым текстом источника, поэтому доказательная связь не добавлена."],
    [": Structured model provider returned 429.", ": лимит Groq временно исчерпан; повторите анализ после его сброса."],
    [": The source response exceeds the configured size limit.", ": страница источника превышает безопасный лимит загрузки."],
    [": Source failed.", ": источник не удалось обработать."],
    [": The source returned an access or anti-bot page instead of the requested article.", ": источник вернул страницу ограничения доступа или антибот-проверки вместо запрошенной статьи."],
    [": The source returned HTTP 403.", ": источник вернул HTTP 403."],
    [": The source returned HTTP 429.", ": источник вернул HTTP 429."],
    [": the model did not return a schema-valid response in the selected language.", ": модель не вернула ответ на выбранном языке, соответствующий схеме."],
];

export function localizeRuntimeMessage(value: string, language: Language) {
  const pairs = Object.entries(translatedMessages);
  const direct = language === "ru" ? translatedMessages[value] : pairs.find(([, russian]) => russian === value)?.[0];
  if (direct) return direct;
  for (const [english, russian] of pairs) {
    const source = language === "ru" ? english : russian;
    const replacement = language === "ru" ? russian : english;
    if (value.endsWith(source)) return `${value.slice(0, -source.length)}${replacement}`;
  }
  for (const [english, russian] of runtimePatterns) {
    const source = language === "ru" ? english : russian;
    const replacement = language === "ru" ? russian : english;
    if (value.endsWith(source)) return `${value.slice(0, -source.length)}${replacement}`;
  }
  const http = language === "ru"
    ? value.match(/^(.*)The source returned HTTP (\d+)\.$/)
    : value.match(/^(.*)Источник вернул HTTP (\d+)\.$/);
  if (http) return language === "ru" ? `${http[1]}Источник вернул HTTP ${http[2]}.` : `${http[1]}The source returned HTTP ${http[2]}.`;
  return value;
}

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: CopyKey, values?: Record<string, string | number>) => string;
  status: (value: EvidenceStatus | null | undefined) => string;
  label: (value: string | null | undefined) => string;
  message: (value: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children, initialLanguage = "ru" }: { children: React.ReactNode; initialLanguage?: Language }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("claim-trail-language");
      if ((saved === "ru" || saved === "en") && saved !== initialLanguage) {
        setLanguageState(saved);
        document.cookie = `claim-trail-language=${saved}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch { /* ignore storage access restrictions */ }
  }, [initialLanguage]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem("claim-trail-language", next);
      document.cookie = `claim-trail-language=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch { /* ignore storage access restrictions */ }
  }, []);
  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (key, values) => {
      let result: string = copy[language][key];
      for (const [name, replacement] of Object.entries(values ?? {})) result = result.replace(`{${name}}`, String(replacement));
      return result;
    },
    status: (value) => statusCopy[language][value ?? "INSUFFICIENT"],
    label: (value) => value ? (labels[language][value] ?? value.replaceAll("_", " ")) : "—",
    message: (value) => localizeRuntimeMessage(value, language),
  }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider.");
  return context;
}

export function LanguageSwitch() {
  const { language, setLanguage, t } = useLanguage();
  return <div className="language-switch" aria-label={t("languageSelector")}><button className={language === "ru" ? "active" : ""} onClick={() => setLanguage("ru")} aria-pressed={language === "ru"}>RU</button><button className={language === "en" ? "active" : ""} onClick={() => setLanguage("en")} aria-pressed={language === "en"}>EN</button></div>;
}

export function LocalizedRouteLoading({ kind }: { kind: "workspace" | "graph" }) {
  const { t } = useLanguage();
  return <div className="route-loading"><span/><p>{t(kind === "workspace" ? "loadingWorkspace" : "loadingGraph")}</p></div>;
}
