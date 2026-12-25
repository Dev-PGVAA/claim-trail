"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Analysis, GraphEdge, GraphNode, RelationType } from "@claim/core";
import { evidenceRelations } from "@claim/core";
import { demoCases, type DemoCase } from "@claim/fixtures";
import { isApiErrorBody, RequestError, type ApiErrorField, type ApiErrorStage } from "@/lib/api-contract";
import { validateAnalyzeDraft, validateConfirmedClaim, type AnalyzeFieldErrors } from "@/lib/analyze-validation";
import { ProvenanceGraph } from "./graph";
import { EvidenceTable } from "./table-view";
import { useLanguage } from "./i18n";
import { RelationBadge, StatusBadge } from "./status";
import { demoRu } from "./demo-copy";

type Selected = { kind: "node"; id: string } | { kind: "edge"; id: string } | null;
type AnalyzeStage = "input" | "confirm" | "running";
type PendingAction = "normalize" | "analysis" | "fixture" | null;
type Readiness = {
  fixtures: { ready: true; count: number };
  storage: { ready: true; mode: "postgres" | "memory" };
  search: { ready: boolean; provider: string | null };
  model: { ready: boolean; provider: string | null };
};
const filterValues = ["CLAIM", "PERSON", "ORGANIZATION", "PUBLICATION", "PRIMARY_SOURCE", "EVIDENCE_FRAGMENT", "COUNTERCLAIM", "MISSING_EVIDENCE", "SAID_BY", "PUBLISHED_IN", "CITES", "QUOTES", "DERIVED_FROM", "DUPLICATES", "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "CONTRADICTS"];
const allFilters = new Set(filterValues);

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (isApiErrorBody(payload)) throw new RequestError(payload.error);
    throw new RequestError({ code: "INVALID_RESPONSE", message: "The request could not be completed safely.", stage: "unknown", retryable: true });
  }
  return payload;
}

function formatDate(value: string, language: "en" | "ru") {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
}

export function AnalyzeFlow({ initialClaim = "" }: { initialClaim?: string }) {
  const router = useRouter();
  const { language, message: translateMessage, t } = useLanguage();
  const [stage, setStage] = useState<AnalyzeStage>("input");
  const [claim, setClaim] = useState(initialClaim.slice(0, 500));
  const [sourceUrl, setSourceUrl] = useState("");
  const [normalized, setNormalized] = useState("");
  const [atomicClaims, setAtomicClaims] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AnalyzeFieldErrors>({});
  const [issue, setIssue] = useState<RequestError | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const claimRef = useRef<HTMLTextAreaElement>(null);
  const sourceRef = useRef<HTMLInputElement>(null);
  const confirmedRef = useRef<HTMLTextAreaElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    if (stage !== "running") { setElapsedMs(0); return; }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsedMs(Date.now() - started), 100);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    const controller = new AbortController();
    api<{ readiness: Readiness }>("/api/readiness", { signal: controller.signal })
      .then((response) => setReadiness(response.readiness))
      .catch(() => setReadiness(null));
    return () => { controller.abort(); controllerRef.current?.abort(); };
  }, []);

  function focusField(field: ApiErrorField | keyof AnalyzeFieldErrors) {
    window.requestAnimationFrame(() => {
      if (field === "claim") claimRef.current?.focus();
      else if (field === "sourceUrl") sourceRef.current?.focus();
      else confirmedRef.current?.focus();
    });
  }

  function showRequestError(error: unknown, fallback: string) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    if (error instanceof RequestError) {
      if (error.field) {
        setFieldErrors((current) => ({ ...current, [error.field!]: translateMessage(error.message) }));
        focusField(error.field);
      } else setIssue(error);
      return;
    }
    setIssue(new RequestError({ code: "UNKNOWN_ERROR", message: fallback, stage: "unknown", retryable: true }));
  }

  function startRequest(action: Exclude<PendingAction, null>) {
    controllerRef.current?.abort();
    controllerRef.current = new AbortController();
    const sequence = ++requestSequence.current;
    setPending(action);
    return { controller: controllerRef.current, sequence };
  }

  function finishRequest(sequence: number) {
    if (requestSequence.current === sequence) setPending(null);
  }

  async function normalize(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setMessage(null); setIssue(null);
    const validation = validateAnalyzeDraft(claim, sourceUrl, language);
    setFieldErrors(validation);
    const firstField = validation.claim ? "claim" : validation.sourceUrl ? "sourceUrl" : null;
    if (firstField) { focusField(firstField); return; }
    const { controller, sequence } = startRequest("normalize");
    try {
      const response = await api<{ normalizedClaim: string; atomicClaims: string[]; warnings: string[] }>("/api/claims/normalize", { method: "POST", body: JSON.stringify({ claim, sourceUrl }), signal: controller.signal });
      if (requestSequence.current !== sequence) return;
      setAtomicClaims(response.atomicClaims); setNormalized(response.atomicClaims[0] ?? response.normalizedClaim); setMessage(response.warnings[0] ?? null); setStage("confirm");
    } catch (error) { if (requestSequence.current === sequence) showRequestError(error, t("validClaim")); }
    finally { finishRequest(sequence); }
  }

  const trimmedSourceUrl = sourceUrl.trim();

  async function createAnalysis() {
    if (pending) return;
    const validation = validateConfirmedClaim(normalized, language);
    setFieldErrors(validation);
    if (validation.confirmedClaim) { focusField("confirmedClaim"); return; }
    setIssue(null);
    const { controller, sequence } = startRequest("analysis");
    setStage("running"); setMessage(t(trimmedSourceUrl ? "runningDirectMessage" : "runningMessage"));
    try {
      const response = await api<{ analysis: Analysis }>("/api/analyses", { method: "POST", body: JSON.stringify({ originalInput: claim, confirmedClaim: normalized, atomicClaims, locale: language, sourceUrl: trimmedSourceUrl }), signal: controller.signal });
      if (requestSequence.current !== sequence) return;
      router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`);
    } catch (error) { if (requestSequence.current === sequence) { setStage("confirm"); showRequestError(error, t("analysisFailed")); } }
    finally { finishRequest(sequence); }
  }

  async function loadDemo(item: DemoCase) {
    if (pending) return;
    setIssue(null);
    const { controller, sequence } = startRequest("fixture");
    setStage("running"); setMessage(t("loadingFixture", { title: language === "ru" ? demoRu[item.id]?.title ?? item.title : item.title }));
    try { const response = await api<{ analysis: Analysis }>(`/api/demo-cases/${encodeURIComponent(item.id)}/load`, { method: "POST", body: "{}", signal: controller.signal }); if (requestSequence.current === sequence) router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`); }
    catch (error) { if (requestSequence.current === sequence) { setStage("input"); showRequestError(error, t("fixtureFailed")); } }
    finally { finishRequest(sequence); }
  }

  return <div className="analyze-page">
    {stage === "input" && <><section className="analyze-intro"><h1>{t("analyzeTitle")}</h1><p>{t("analyzeLede")}</p></section><CapabilityLedger readiness={readiness} language={language}/><form onSubmit={normalize} className="claim-form" noValidate><div className="input-meta"><label htmlFor="claim">{t("claimLabel")}</label><span>{t("characterLimit")}</span></div><textarea ref={claimRef} id="claim" value={claim} onChange={(event) => { setClaim(event.target.value); setFieldErrors((current) => ({ ...current, claim: undefined })); }} maxLength={500} placeholder={t("claimExample")} required autoFocus aria-invalid={Boolean(fieldErrors.claim)} aria-describedby={fieldErrors.claim ? "claim-error" : undefined}/>{fieldErrors.claim && <FieldNote id="claim-error" message={fieldErrors.claim}/>}<div className="source-field"><div className="input-meta"><label htmlFor="source-url">{t("sourceUrlLabel")}</label><span>{t("sourceUrlOptional")}</span></div><input ref={sourceRef} id="source-url" type="url" inputMode="url" value={sourceUrl} onChange={(event) => { setSourceUrl(event.target.value); setFieldErrors((current) => ({ ...current, sourceUrl: undefined })); }} placeholder={t("sourceUrlPlaceholder")} aria-invalid={Boolean(fieldErrors.sourceUrl)} aria-describedby={fieldErrors.sourceUrl ? "source-url-hint source-url-error" : "source-url-hint"}/><p id="source-url-hint">{t("sourceUrlHint")}</p>{fieldErrors.sourceUrl && <FieldNote id="source-url-error" message={fieldErrors.sourceUrl}/>}</div><div className="form-row"><span>{claim.trim().length}/500</span><button type="submit" disabled={Boolean(pending)}>{pending === "normalize" ? (language === "ru" ? "Проверяем…" : "Checking…") : t("analyze")}<span aria-hidden="true">→</span></button></div></form>{issue && <IssueLedger issue={issue} language={language} message={translateMessage(issue.message)}/>}<DemoGallery language={language} onLoad={loadDemo} disabled={Boolean(pending)}/></>}
    {stage === "confirm" && <section className="confirm-card"><span className="desk-kicker">02 · {language === "ru" ? "ПРОВЕРКА ФОРМУЛИРОВКИ" : "WORDING CHECK"}</span><h1>{t("confirmTitle")}</h1><p>{t("confirmLede")}</p>{trimmedSourceUrl && <div className="confirmed-source"><span>{t("suppliedSource")}</span><a href={trimmedSourceUrl} target="_blank" rel="noreferrer">{trimmedSourceUrl}</a></div>}{atomicClaims.length > 1 && <fieldset className="atomic-picker"><legend>{language === "ru" ? "Декомпозиция утверждения" : "Claim decomposition"}</legend><p>{language === "ru" ? "Выберите один атомарный тезис. Все варианты сохранятся в отчёте." : "Choose one atomic claim. Every option stays in the audit record."}</p>{atomicClaims.map((item, index) => <label key={`${item}:${index}`}><input type="radio" name="atomic-claim" checked={normalized === item} onChange={() => { setNormalized(item); setFieldErrors((current) => ({ ...current, confirmedClaim: undefined })); }}/><span><b>{String(index + 1).padStart(2, "0")}</b>{item}</span></label>)}</fieldset>}<label htmlFor="normalized">{t("normalizedClaim")}</label><textarea ref={confirmedRef} id="normalized" value={normalized} onChange={(event) => { setNormalized(event.target.value); setFieldErrors((current) => ({ ...current, confirmedClaim: undefined })); }} maxLength={500} aria-invalid={Boolean(fieldErrors.confirmedClaim)} aria-describedby={fieldErrors.confirmedClaim ? "confirmed-error" : undefined}/>{fieldErrors.confirmedClaim && <FieldNote id="confirmed-error" message={fieldErrors.confirmedClaim}/>} {message && <p className="message" role="status">{translateMessage(message)}</p>}{issue && <IssueLedger issue={issue} language={language} message={translateMessage(issue.message)} onRetry={issue.retryable ? createAnalysis : undefined}/>}<div className="confirm-actions"><button className="quiet" disabled={Boolean(pending)} onClick={() => { setIssue(null); setStage("input"); }}>{t("cancel")}</button><button disabled={Boolean(pending)} onClick={createAnalysis}>{pending === "analysis" ? (language === "ru" ? "Запускаем…" : "Starting…") : t("confirmAnalyze")}<span aria-hidden="true">→</span></button></div></section>}
    {stage === "running" && <section className="progress-card" aria-live="polite"><div className="progress-top"><span className="desk-kicker">03 · {language === "ru" ? "ЗАПУСК" : "RUN"}</span><span className="progress-timer">{(elapsedMs / 1000).toFixed(1)}s</span></div><div className="progress-orbit"><span/><span/><span/></div><h1>{t("runningTitle")}</h1><p className="progress-truth">{language === "ru" ? "Запрос отправлен. Точный статус каждого шага появится в сохранённом отчёте после ответа сервера — проценты здесь не симулируются." : "Request sent. Exact step results will appear in the saved run report after the server responds—no percentages are simulated here."}</p><ol>{(language === "ru" ? trimmedSourceUrl ? ["Нормализация", "Статья", "Загрузка", "Извлечение", "Связи", "Проверка", "Граф"] : ["Нормализация", "Поиск", "Загрузка", "Извлечение", "Связи", "Проверка", "Граф"] : trimmedSourceUrl ? ["Normalize", "Article", "Fetch", "Extract", "Link", "Validate", "Graph"] : ["Normalize", "Search", "Fetch", "Extract", "Link", "Validate", "Graph"]).map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span>{item}</li>)}</ol><p>{message}</p></section>}
  </div>;
}

function FieldNote({ id, message }: { id: string; message: string }) {
  return <p className="field-note" id={id} role="alert"><span aria-hidden="true">!</span>{message}</p>;
}

function IssueLedger({ issue, language, message, onRetry }: { issue: RequestError; language: "en" | "ru"; message: string; onRetry?: () => void }) {
  const stage: Record<ApiErrorStage, [string, string]> = {
    request: ["Request", "Запрос"], validation: ["Validation", "Проверка"], configuration: ["Configuration", "Настройка"], search: ["Search", "Поиск"], fetch: ["Source retrieval", "Загрузка источника"], classify: ["Classification", "Классификация"], evidence: ["Exact evidence", "Точная цитата"], persistence: ["Saved record", "Сохранение"], action: ["Workspace action", "Действие"], unknown: ["Unexpected stage", "Неизвестный этап"],
  };
  const label = stage[issue.stage][language === "ru" ? 1 : 0];
  return <section className="issue-ledger" role="alert" tabIndex={-1}><div><span>{language === "ru" ? "ЭТАП" : "STAGE"}</span><b>{label}</b></div><div className="issue-copy"><span>{issue.code}</span><p>{message}</p><small>{issue.retryable ? (language === "ru" ? "Повтор может помочь; введённые данные сохранены." : "Retry may help; your input is preserved.") : (language === "ru" ? "Исправьте отмеченное поле или выберите офлайн-демо." : "Correct the marked field or open an offline demo.")}</small></div>{onRetry && <button onClick={onRetry}>{language === "ru" ? "Повторить" : "Retry"}</button>}</section>;
}

function CapabilityLedger({ readiness, language }: { readiness: Readiness | null; language: "en" | "ru" }) {
  const rows = readiness ? [
    { label: language === "ru" ? "Офлайн-демо" : "Offline demos", ready: readiness.fixtures.ready, detail: language === "ru" ? `${readiness.fixtures.count} сценариев · без сети` : `${readiness.fixtures.count} cases · no network` },
    { label: language === "ru" ? "История" : "History", ready: readiness.storage.ready, detail: readiness.storage.mode === "postgres" ? "PostgreSQL" : language === "ru" ? "память процесса" : "process memory" },
    { label: language === "ru" ? "Поиск" : "Search", ready: readiness.search.ready, detail: readiness.search.provider ?? (language === "ru" ? "не настроен" : "not configured") },
    { label: language === "ru" ? "Модель" : "Model", ready: readiness.model.ready, detail: readiness.model.provider ?? (language === "ru" ? "не настроена" : "not configured") },
  ] : [];
  return <section className="capability-ledger" aria-label={language === "ru" ? "Готовность возможностей" : "Capability readiness"}><header><span>CT / READINESS</span><p>{language === "ru" ? "Демо всегда доступно. Для поиска нужны и поиск, и модель; для указанной статьи — только модель." : "Demos are always available. Search needs both providers; a supplied article needs only the model."}</p></header><div>{rows.length ? rows.map((row, index) => <article key={row.label}><span>{String(index + 1).padStart(2, "0")}</span><b>{row.label}</b><em className={row.ready ? "ready" : "optional"}>{row.ready ? (language === "ru" ? "ГОТОВО" : "READY") : (language === "ru" ? "ОПЦИОНАЛЬНО" : "OPTIONAL")}</em><small>{row.detail}</small></article>) : <article className="loading"><span>··</span><b>{language === "ru" ? "Проверяем возможности" : "Checking capabilities"}</b><em>{language === "ru" ? "ЛОКАЛЬНО" : "LOCAL"}</em><small>{language === "ru" ? "без вызова провайдеров" : "without provider calls"}</small></article>}</div></section>;
}

export function AnalysisLibrary({ initialAnalyses }: { initialAnalyses: Analysis[] }) {
  const { language, t } = useLanguage();
  const [analyses, setAnalyses] = useState(initialAnalyses);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function remove(id: string) {
    if (pendingDelete !== id) { setPendingDelete(id); setMessage(null); return; }
    setDeleting(id); setMessage(null);
    try {
      const response = await fetch(`/api/analyses/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(t("deleteFailed"));
      setAnalyses((items) => items.filter((item) => item.id !== id)); setPendingDelete(null);
    } catch { setMessage(t("deleteFailed")); }
    finally { setDeleting(null); }
  }
  return <div className="library-page"><header className="page-heading"><h1>{t("libraryTitle")}</h1><p>{t("libraryLede")}</p><Link href="/analyze" className="primary-action">{t("newAnalysis")}<span aria-hidden="true">+</span></Link></header>{message && <p className="message" role="alert">{message}</p>}{analyses.length ? <div className="analysis-list">{analyses.map((analysis) => <AnalysisRow key={analysis.id} analysis={analysis} language={language} deletePending={pendingDelete === analysis.id} deleting={deleting === analysis.id} onCancelRemove={() => setPendingDelete(null)} onRemove={() => remove(analysis.id)}/>)}</div> : <div className="empty-state"><p>{t("recentEmpty")}</p><Link href="/analyze" className="primary-action">{t("homePrimary")}</Link></div>}</div>;
}

function AnalysisRow({ analysis, language, onRemove, onCancelRemove, deletePending = false, deleting = false }: { analysis: Analysis; language: "en" | "ru"; onRemove?: () => void; onCancelRemove?: () => void; deletePending?: boolean; deleting?: boolean }) {
  const { t } = useLanguage();
  const encodedId = encodeURIComponent(analysis.id);
  return <article className="analysis-row"><StatusBadge status={analysis.evidenceSummary?.status}/><div className="analysis-row-copy"><h3>{analysis.confirmedClaim}</h3><span>{t("created")}: {formatDate(analysis.createdAt, language)} · {t("supportRefute", { support: analysis.evidenceSummary?.supportingCount ?? 0, refute: analysis.evidenceSummary?.refutingCount ?? 0 })}</span></div><div className="analysis-row-actions"><Link href={`/analyses/${encodedId}`}>{t("openAnalysis")}</Link><Link href={`/graphs/${encodedId}`}>{t("openGraph")}</Link>{onRemove && <button className={`danger-link${deletePending ? " confirming" : ""}`} disabled={deleting} onClick={onRemove}>{deleting ? t("deleting") : deletePending ? t("confirmDelete") : t("delete")}</button>}{deletePending && onCancelRemove && <button onClick={onCancelRemove}>{t("cancelDelete")}</button>}</div></article>;
}

function initialSelection(analysis: Analysis): Selected {
  const priorityEdge =
    analysis.edges.find((edge) => edge.validationState === "valid" && (edge.relationType === "SUPPORTS" || edge.relationType === "REFUTES"))
    ?? analysis.edges.find((edge) => evidenceRelations.includes(edge.relationType))
    ?? analysis.edges[0];
  if (priorityEdge) return { kind: "edge", id: priorityEdge.id };
  const firstNode = analysis.nodes[0];
  return firstNode ? { kind: "node", id: firstNode.id } : null;
}

export function AnalysisWorkspace({ initialAnalysis }: { initialAnalysis: Analysis }) {
  const router = useRouter();
  const { language, label, message: translateMessage, status, t } = useLanguage();
  const [analysis, setAnalysis] = useState(initialAnalysis);
  const [view, setView] = useState<"graph" | "table">("graph");
  const [selected, setSelected] = useState<Selected>(() => initialSelection(initialAnalysis));
  const [filters, setFilters] = useState(new Set(allFilters));
  const [primaryOnly, setPrimaryOnly] = useState(false);
  const [collapseDuplicates, setCollapseDuplicates] = useState(false);
  const [hideContext, setHideContext] = useState(false);
  const [showUncertain, setShowUncertain] = useState(true);
  const [typesOpen, setTypesOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [mutatingEdge, setMutatingEdge] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const primarySourceIds = useMemo(() => new Set(analysis.sources.filter((source) => source.sourceKind === "primary").map((source) => source.id)), [analysis.sources]);
  const active = useMemo(() => ({
    ...analysis,
    nodes: primaryOnly ? analysis.nodes.filter((node) => {
      if (node.type === "PUBLICATION") return false;
      if (node.type === "EVIDENCE_FRAGMENT") {
        const sourceId = typeof node.metadata.sourceId === "string" ? node.metadata.sourceId : null;
        return !sourceId || primarySourceIds.has(sourceId);
      }
      return true;
    }) : analysis.nodes,
    edges: analysis.edges.filter((edge) => (!hideContext || edge.relationType !== "ADDS_CONTEXT") && (showUncertain || edge.validationState === "valid")),
  }), [analysis, primaryOnly, primarySourceIds, hideContext, showUncertain]);
  const selectedNode = selected?.kind === "node" ? analysis.nodes.find((node) => node.id === selected.id) : null;
  const selectedEdge = selected?.kind === "edge" ? analysis.edges.find((edge) => edge.id === selected.id) : null;
  const toggle = (value: string) => setFilters((previous) => { const next = new Set(previous); next.has(value) ? next.delete(value) : next.add(value); return next; });

  async function correct(relationType: RelationType, note: string) {
    if (!selectedEdge || mutatingEdge) return;
    setMutatingEdge(true); setActionMessage(null);
    try {
      const response = await api<{ analysis: Analysis }>(`/api/analyses/${encodeURIComponent(analysis.id)}/edges/${encodeURIComponent(selectedEdge.id)}`, { method: "PATCH", body: JSON.stringify({ relationType, note }) });
      setAnalysis(response.analysis); router.refresh();
    } catch (error) { setActionMessage(error instanceof Error ? `${t("actionFailed")} ${translateMessage(error.message)}` : t("actionFailed")); }
    finally { setMutatingEdge(false); }
  }
  async function revert() {
    if (!selectedEdge || mutatingEdge) return;
    setMutatingEdge(true); setActionMessage(null);
    try {
      const response = await api<{ analysis: Analysis }>(`/api/analyses/${encodeURIComponent(analysis.id)}/corrections/${encodeURIComponent(selectedEdge.id)}/revert`, { method: "POST", body: "{}" });
      setAnalysis(response.analysis); router.refresh();
    } catch (error) { setActionMessage(error instanceof Error ? `${t("actionFailed")} ${translateMessage(error.message)}` : t("actionFailed")); }
    finally { setMutatingEdge(false); }
  }
  async function copyGraphLink() {
    const value = `${window.location.origin}/graphs/${encodeURIComponent(analysis.id)}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(value);
    } catch {
      try {
        const field = document.createElement("textarea");
        field.value = value; field.setAttribute("readonly", ""); field.style.position = "fixed"; field.style.opacity = "0";
        document.body.appendChild(field); field.select();
        const copied = document.execCommand("copy"); field.remove();
        if (!copied) throw new Error("Copy command failed");
      } catch {
        setActionMessage(language === "ru" ? "Не удалось скопировать ссылку. Откройте граф и скопируйте адрес из браузера." : "The link could not be copied. Open the graph and copy its browser address.");
        return;
      }
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 1800);
  }

  async function retryAnalysis() {
    setRetrying(true); setActionMessage(null);
    try {
      const sourceUrl = analysis.requestedSourceUrl ?? (analysis.runReport?.searchProvider === "user-supplied-url" ? analysis.sources[0]?.requestedUrl : undefined);
      const response = await api<{ analysis: Analysis }>("/api/analyses", { method: "POST", body: JSON.stringify({ originalInput: analysis.originalInput, confirmedClaim: analysis.confirmedClaim, atomicClaims: analysis.atomicClaims?.map((item) => item.text), locale: language, sourceUrl }) });
      router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`);
    } catch (error) {
      setActionMessage(`${t("retryFailed")} ${error instanceof Error ? translateMessage(error.message) : ""}`.trim());
    } finally {
      setRetrying(false);
    }
  }

  const encodedId = encodeURIComponent(analysis.id);
  const ru = language === "ru";
  const summary = analysis.evidenceSummary;
  const supportCount = summary?.supportingCount ?? 0;
  const refuteCount = summary?.refutingCount ?? 0;
  const totalPolar = supportCount + refuteCount;
  const validFragmentCount = analysis.fragments.filter((fragment) => fragment.validationState === "valid").length;
  const verdictStatus = (summary?.status ?? "INSUFFICIENT").toLowerCase();
  const searchEngine = analysis.runReport?.searchProvider;
  const contentLanguage = analysis.locale && analysis.locale !== language ? t("analysisContentLanguage", { language: t(analysis.locale === "ru" ? "russianLanguage" : "englishLanguage") }) : null;
  const proofCards = useMemo(() => analysis.edges
    .filter((edge) => edge.validationState === "valid" && evidenceRelations.includes(edge.relationType) && edge.evidenceFragmentId)
    .map((edge) => {
      const fragment = analysis.fragments.find((item) => item.id === edge.evidenceFragmentId);
      const source = fragment ? analysis.sources.find((item) => item.id === fragment.sourceId) : undefined;
      return fragment ? { edge, fragment, source } : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item)), [analysis.edges, analysis.fragments, analysis.sources]);
  const filterTypeKeys = ["PRIMARY_SOURCE", "PUBLICATION", "EVIDENCE_FRAGMENT", "MISSING_EVIDENCE", "QUOTES", "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "DERIVED_FROM", "INSUFFICIENT"] as const;
  const activeTypeCount = filterTypeKeys.filter((value) => filters.has(value)).length;

  return <div className="workspace-page">
    <section className={`dossier-hero verdict-${verdictStatus}`}>
      <div className="dossier-hero-main">
        <div className="workspace-kicker-row">
          <span className="mode-label is-accent">CT / DOSSIER</span>
          <span className="mode-label">{analysis.mode === "demo" ? t("offlineFixture") : t("liveAnalysis")}</span>
          {searchEngine && <span className="mode-label">{searchEngine}</span>}
          <span className="mode-label">{formatDate(analysis.createdAt, language)}</span>
          {contentLanguage && <span className="mode-label">{contentLanguage}</span>}
        </div>
        <h1 lang={analysis.locale}>{analysis.confirmedClaim}</h1>
        <div className="workspace-actions">
          {analysis.mode === "live" && <button className="primary-action" onClick={retryAnalysis} disabled={retrying}>{retrying ? t("retryingAnalysis") : t("retryAnalysis")}</button>}
          <Link href={`/graphs/${encodedId}`}>{t("openGraph")}</Link>
          <button onClick={copyGraphLink}>{copied ? t("copied") : t("copyGraphLink")}</button>
          <a href={`/api/analyses/${encodedId}/export.json`}>JSON</a>
          <a href={`/api/analyses/${encodedId}/report.md`}>Markdown</a>
          <a href={`/api/analyses/${encodedId}/prov.json`}>PROV JSON-LD</a>
          <a href={`/api/analyses/${encodedId}/snapshot.json`}>{t("snapshotExport")}</a>
        </div>
      </div>
      <aside className={`hero-verdict-card verdict-${verdictStatus}`} aria-label={t("evidenceStatus")}>
        <div className="hero-verdict-head">
          <span>{t("evidenceStatus")}</span>
          <b className="hero-verdict-stamp">{summary?.status ?? "INSUFFICIENT"}</b>
        </div>
        <strong>{status(summary?.status)}</strong>
        <p>{t("summaryExplanation")}</p>
        <div className="hero-verdict-bar" aria-label={t("supportRefute", { support: supportCount, refute: refuteCount })}>
          <div className="hero-verdict-track">
            {totalPolar > 0 ? <>
              <i className="meter-support" style={{ width: `${(supportCount / totalPolar) * 100}%` }}/>
              <i className="meter-refute" style={{ width: `${(refuteCount / totalPolar) * 100}%` }}/>
            </> : <i className="meter-empty" style={{ width: "100%" }}/>}
          </div>
          <div className="hero-verdict-counts">
            <span className="is-support">{ru ? `За: ${supportCount}` : `Support: ${supportCount}`}</span>
            <span className="is-refute">{ru ? `Против: ${refuteCount}` : `Refute: ${refuteCount}`}</span>
          </div>
        </div>
        <dl className="hero-verdict-kpis">
          <div><dt>{ru ? "Источники" : "Sources"}</dt><dd>{analysis.sources.length}</dd></div>
          <div><dt>{ru ? "Цитаты" : "Quotes"}</dt><dd>{validFragmentCount}</dd></div>
          <div><dt>{ru ? "Независимые" : "Independent"}</dt><dd>{summary?.independentSourceCount ?? 0}</dd></div>
        </dl>
      </aside>
    </section>

    {actionMessage && <p className="message action-error" role="alert">{actionMessage}</p>}
    {analysis.errors.length > 0 && <section className="warnings error-ledger"><span className="ledger-tag">{ru ? "ОШИБКИ ЗАПУСКА" : "RUN ERRORS"}</span><div>{analysis.errors.map((item, index) => <p key={`${item}:${index}`}>{translateMessage(item)}</p>)}</div></section>}
    {analysis.warnings.length > 0 && <section className="warnings limit-ledger"><span className="ledger-tag">{ru ? "ГРАНИЦЫ И ЗАМЕЧАНИЯ" : "LIMITS & NOTES"}</span><div>{analysis.warnings.map((item, index) => <p key={`${item}:${index}`}>{translateMessage(item)}</p>)}</div></section>}

    {proofCards.length > 0 && <section className="proof-ribbon" aria-label={ru ? "Проверенные доказательства" : "Validated evidence trail"}>
      {proofCards.map(({ edge, fragment, source }, index) => {
        const isSelected = selected?.kind === "edge" && selected.id === edge.id;
        return <button key={edge.id} type="button" className={`proof-card ${isSelected ? "is-selected" : ""}`} onClick={() => setSelected({ kind: "edge", id: edge.id })}>
          <div className="proof-card-top">
            <span className="proof-index">{String(index + 1).padStart(2, "0")}</span>
            <RelationBadge relation={edge.relationType} manual={edge.createdBy === "manual"}/>
            {source && <small>{source.domain}</small>}
          </div>
          <p>“{fragment.exactText}”</p>
          <div className="proof-card-foot">
            <span>{source?.title ?? t("unknownSource")}</span>
            {fragment.position && <code>{fragment.position.start}–{fragment.position.end}</code>}
          </div>
        </button>;
      })}
    </section>}

    <div className="studio-grid">
      <div className="studio-main">
        <div className="studio-bar">
          <div className="segmented">
            <button className={view === "graph" ? "selected" : ""} onClick={() => setView("graph")}>{t("graphView")}</button>
            <button className={view === "table" ? "selected" : ""} onClick={() => setView("table")}>{t("tableView")}</button>
          </div>
          <div className="studio-chips">
            <button type="button" className={`filter-chip ${primaryOnly ? "active" : ""}`} aria-pressed={primaryOnly} onClick={() => setPrimaryOnly((value) => !value)}>{t("primarySourcesOnly")}</button>
            <button type="button" className={`filter-chip ${collapseDuplicates ? "active" : ""}`} aria-pressed={collapseDuplicates} onClick={() => setCollapseDuplicates((value) => !value)}>{t("collapseDuplicates")}</button>
            <button type="button" className={`filter-chip ${hideContext ? "active" : ""}`} aria-pressed={hideContext} onClick={() => setHideContext((value) => !value)}>{t("hideContext")}</button>
            <button type="button" className={`filter-chip ${showUncertain ? "active" : ""}`} aria-pressed={showUncertain} onClick={() => setShowUncertain((value) => !value)}>{t("showUncertain")}</button>
            <button type="button" className={`filter-chip ${typesOpen ? "active" : ""}`} aria-expanded={typesOpen} onClick={() => setTypesOpen((value) => !value)}>{t("typesRelations")} ({activeTypeCount}/{filterTypeKeys.length})</button>
          </div>
        </div>
        {typesOpen && <div className="type-drawer">{filterTypeKeys.map((value) => <label className="check" key={value}><input type="checkbox" checked={filters.has(value)} onChange={() => toggle(value)}/><span>{label(value)}</span></label>)}</div>}
        {view === "graph" ? <ProvenanceGraph analysis={active} selected={selected} onSelect={setSelected} filters={filters} collapseDuplicates={collapseDuplicates}/> : <EvidenceTable analysis={active} onSelect={(id) => setSelected({ kind: "edge", id })}/>}
      </div>
      <DetailDrawer analysis={analysis} node={selectedNode} edge={selectedEdge} onSelect={setSelected} onCorrect={correct} onRevert={revert} busy={mutatingEdge}/>
    </div>
    <AnalysisAudit analysis={analysis}/><SourceSummaries analysis={analysis}/>
  </div>;
}

export function GraphShareView({ analysis }: { analysis: Analysis }) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<Selected>(() => initialSelection(analysis));
  const selectedNode = selected?.kind === "node" ? analysis.nodes.find((node) => node.id === selected.id) : null;
  const selectedEdge = selected?.kind === "edge" ? analysis.edges.find((edge) => edge.id === selected.id) : null;
  return <div className="graph-page"><header className="page-heading graph-page-heading"><div><h1>{t("graphPageTitle")}</h1><p>{t("graphPageLede")}</p></div><div><StatusBadge status={analysis.evidenceSummary?.status}/><Link href={`/analyses/${encodeURIComponent(analysis.id)}`}>{t("openAnalysis")} →</Link></div></header><section className="graph-claim"><span>{t("claimZone")}</span><h2>{analysis.confirmedClaim}</h2></section><div className="graph-share-grid"><ProvenanceGraph analysis={analysis} selected={selected} onSelect={setSelected} filters={allFilters} collapseDuplicates={false}/><DetailDrawer analysis={analysis} node={selectedNode} edge={selectedEdge} onSelect={setSelected}/></div><SourceSummaries analysis={analysis}/></div>;
}

export function MethodologyPage() {
  const { t } = useLanguage();
  const steps = [["methodNormalize", "methodNormalizeText"], ["methodSearch", "methodSearchText"], ["methodExtract", "methodExtractText"], ["methodValidate", "methodValidateText"], ["methodGraph", "methodGraphText"]] as const;
  return <div className="method-page"><header className="page-heading"><h1>{t("methodologyTitle")}</h1><p>{t("methodologyLede")}</p></header><div className="method-sequence">{steps.map(([title, text], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><h2>{t(title)}</h2><p>{t(text)}</p></div></article>)}</div><section className="method-boundary"><p>{t("methodologyOne")}</p><p>{t("methodologyTwo")}</p></section></div>;
}

export function NotFoundPage() {
  const { t } = useLanguage();
  return <div className="not-found-page"><section className="confirm-card"><h1>{t("notFound")}</h1><p>{t("errorRecovery")}</p><Link className="not-found-link" href="/">{t("returnHome")}</Link></section></div>;
}

function DemoGallery({ language, onLoad, disabled = false }: { language: "en" | "ru"; onLoad: (item: DemoCase) => void; disabled?: boolean }) {
  const { t } = useLanguage();
  return <section className="demo-gallery"><div className="section-heading"><div><h2>{t("demoHeading")}</h2><p>{t("demoLede")}</p></div><span>{t("demos")}</span></div><div className="case-grid">{demoCases.map((item) => { const localized = language === "ru" ? demoRu[item.id] : null; return <button className="case-card" key={item.id} disabled={disabled} onClick={() => onLoad(item)}><span>{localized?.category ?? item.category}</span><strong>{localized?.title ?? item.title}</strong><StatusBadge status={item.status}/></button>; })}</div></section>;
}

function FragmentExcerpt({ fragment, language }: { fragment: Analysis["fragments"][number]; language: "en" | "ru" }) {
  const ru = language === "ru";
  const prefix = fragment.prefix.trim();
  const suffix = fragment.suffix.trim();
  return <figure className="quote-microfilm">
    <figcaption>
      <span>{ru ? "ТОЧНАЯ ЦИТАТА В КОНТЕКСТЕ" : "EXACT QUOTE IN CONTEXT"}</span>
      {fragment.position && <b>{fragment.position.start}–{fragment.position.end}</b>}
    </figcaption>
    <blockquote>
      {prefix && <span className="quote-context">…{prefix} </span>}
      <mark>{fragment.exactText}</mark>
      {suffix && <span className="quote-context"> {suffix}…</span>}
    </blockquote>
  </figure>;
}

function DetailDrawer({ analysis, node, edge, onSelect, onCorrect, onRevert, busy = false }: { analysis: Analysis; node: GraphNode | null | undefined; edge: GraphEdge | null | undefined; onSelect?: (item: Selected) => void; onCorrect?: (relation: RelationType, note: string) => void; onRevert?: () => void; busy?: boolean }) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  const [relation, setRelation] = useState<RelationType>("SUPPORTS"); const [note, setNote] = useState("");
  useEffect(() => {
    if (!edge) return;
    setRelation(evidenceRelations.includes(edge.relationType) ? edge.relationType : "SUPPORTS");
    setNote(edge.note ?? "");
  }, [edge?.id, edge?.relationType, edge?.note]);
  const quickEdges = analysis.edges.filter((item) => evidenceRelations.includes(item.relationType));
  const fragment = edge?.evidenceFragmentId ? analysis.fragments.find((item) => item.id === edge.evidenceFragmentId) : null;
  const source = fragment ? analysis.sources.find((item) => item.id === fragment.sourceId) : null;
  const nodeSourceId = typeof node?.metadata.sourceId === "string" ? node.metadata.sourceId : null;
  const quickJump = onSelect && quickEdges.length > 1 ? <div className="drawer-jump" aria-label={ru ? "Быстрый переход по связям" : "Quick jump to evidence relations"}>{quickEdges.map((item, idx) => <button key={item.id} type="button" className={edge?.id === item.id ? "active" : ""} onClick={() => onSelect({ kind: "edge", id: item.id })}><span>{String(idx + 1).padStart(2, "0")}</span>{label(item.relationType)}</button>)}</div> : null;
  if (!node && !edge) return <aside className="detail-drawer empty"><span className="drawer-label">{t("inspect")}</span><h2>{t("inspectEmpty")}</h2><p>{t("inspectLede")}</p>{quickJump}</aside>;
  if (node) return <aside className="detail-drawer"><div className="drawer-top"><span className="drawer-label">{label(node.type)}</span>{quickJump}</div><h2>{node.label}</h2><dl><dt>{t("createdBy")}</dt><dd>{label(node.createdBy)}</dd><dt>{t("classificationConfidence")}</dt><dd>{Math.round(node.confidence * 100)}%</dd></dl>{nodeSourceId && <SourceDetail source={analysis.sources.find((item) => item.id === nodeSourceId)}/>}</aside>;
  const proof = edge!.proof;
  const canCorrect = Boolean(onCorrect && evidenceRelations.includes(edge!.originalRelationType ?? edge!.relationType));
  return <aside className="detail-drawer"><div className="drawer-top"><span className="drawer-label">{t("relation")}</span>{quickJump}</div><h2><RelationBadge relation={edge!.relationType} manual={edge!.createdBy === "manual"}/></h2><p>{message(edge!.explanation)}</p>{fragment && <FragmentExcerpt fragment={fragment} language={language}/>}<dl><dt>{t("confidence")}</dt><dd>{Math.round(edge!.confidence * 100)}% <small>{t("classificationNote")}</small></dd><dt>{t("validation")}</dt><dd>{label(edge!.validationState)}</dd>{proof && <><dt>{ru ? "Позиция" : "Document position"}</dt><dd>{proof.position.start}–{proof.position.end} · {ru ? "строки" : "lines"} {proof.position.startLine}–{proof.position.endLine}</dd><dt>{ru ? "Временная корректность" : "Temporal status"}</dt><dd>{proof.temporalStatus === "post_event" ? (ru ? "Опубликовано после события" : "Published after the event") : label(proof.temporalStatus)}</dd></>}{edge!.originalRelationType && <><dt>{t("automaticValue")}</dt><dd>{label(edge!.originalRelationType)}</dd></>}{edge!.note && <><dt>{t("correctionNote")}</dt><dd>{edge!.note}</dd></>}</dl>{proof?.temporalStatus === "post_event" && <p className="warning-item">{ru ? "Это ретроспективное доказательство: публикация появилась после проверяемого события." : "This is retrospective evidence: the publication appeared after the event being checked."}</p>}{source && <SourceDetail source={source}/>} {canCorrect && <div className="correction"><label htmlFor="relation">{t("correction")}</label><select id="relation" value={relation} disabled={busy} onChange={(event) => setRelation(event.target.value as RelationType)}>{evidenceRelations.map((item) => <option value={item} key={item}>{label(item)}</option>)}</select><textarea aria-label={t("correctionNote")} placeholder={t("correctionNote")} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)}/><button disabled={busy} onClick={() => onCorrect!(relation, note)}>{t("saveCorrection")}</button>{edge!.originalRelationType && onRevert && <button className="quiet" disabled={busy} onClick={onRevert}>{t("revertCorrection")}</button>}</div>}</aside>;
}

function SourceDetail({ source }: { source: Analysis["sources"][number] | undefined }) {
  const { label, language, t } = useLanguage();
  if (!source) return null;
  return <div className="source-detail"><span className="drawer-label">{t("source")}</span><h3>{source.title ?? t("unknownSource")}</h3><p>{source.author ?? source.organization ?? t("unknownAuthor")} · {source.publishedAt ? formatDate(source.publishedAt, language) : t("unknownDate")}</p><p>{t("retrieved")} {formatDate(source.retrievedAt, language)} · {label(source.availabilityState)}</p>{source.contentHash && <code className="hash-chip">sha256:{source.contentHash.slice(0, 16)}</code>}{source.roleExplanation && <div className="source-role"><strong>{language === "ru" ? "Роль источника" : "Source role"}: {label(source.sourceKind)}</strong><p>{source.roleExplanation}</p></div>}{source.summary && <div className="source-mini-summary"><strong>{t("articleSummary")}</strong><p>{source.summary}</p></div>}<a href={source.canonicalUrl} target="_blank" rel="noreferrer">{t("openSource")}<span aria-hidden="true">↗</span></a></div>;
}

function SourceSummaries({ analysis }: { analysis: Analysis }) {
  const { label, language, t } = useLanguage();
  if (!analysis.sources.length) return null;
  return <section className="source-summaries"><div className="section-heading"><div><h2>{t("articleSummary")}</h2><p>{t("summaryBoundary")}</p></div><span>{analysis.sources.length}</span></div><div className="summary-feed">{analysis.sources.map((source, index) => { const fragment = analysis.fragments.find((item) => item.sourceId === source.id); const edge = fragment ? analysis.edges.find((item) => item.evidenceFragmentId === fragment.id && evidenceRelations.includes(item.relationType)) ?? analysis.edges.find((item) => item.evidenceFragmentId === fragment.id) : null; return <article key={source.id} className="summary-article"><div className="summary-index">{String(index + 1).padStart(2, "0")}</div><div className="summary-body"><div className="summary-meta"><span>{source.domain}</span><span>{label(source.sourceKind)}</span>{source.contentHash && <code className="hash-chip">sha256:{source.contentHash.slice(0, 12)}</code>}{edge && <RelationBadge relation={edge.relationType}/>}</div><h3>{source.title ?? t("unknownSource")}</h3><p>{source.summary ?? t("noSummary")}</p>{fragment && <FragmentExcerpt fragment={fragment} language={language}/>}<a href={source.canonicalUrl} target="_blank" rel="noreferrer">{t("openSource")}<span aria-hidden="true">↗</span></a></div></article>; })}</div></section>;
}

function AnalysisAudit({ analysis }: { analysis: Analysis }) {
  const { label, language, message, t } = useLanguage(); const ru = language === "ru";
  const versions = analysis.sourceVersions ?? []; const lineage = analysis.sourceLineage ?? []; const independence = analysis.independenceFindings ?? [];
  const report = analysis.runReport;
  const atomicCount = analysis.atomicClaims?.length ?? 1;
  const availableSourceIds = new Set(analysis.sources.filter((source) => source.availabilityState === "available").map((source) => source.id));
  const clusterCount = new Set(lineage.filter((item) => availableSourceIds.has(item.sourceId) && (item.relation === "PRIMARY" || item.relation === "INDEPENDENT")).map((item) => item.clusterId)).size;
  const russianNoun = (count: number, one: string, few: string, many: string) => ({ one, few, many }[new Intl.PluralRules("ru-RU").select(count) as "one" | "few" | "many"] ?? many);
  const steps = report?.steps ?? analysis.events.map((event, index) => ({ id: `legacy:${index}`, stage: event.stage, label: event.message, status: event.stage === "failed" ? "failed" as const : "completed" as const, durationMs: 0, detail: null }));
  const maxStepMs = Math.max(1, ...steps.map((step) => step.durationMs));
  return <section className="analysis-audit"><div className="section-heading"><div><h2>{ru ? "Отчёт выполнения" : "Analysis run report"}</h2><p>{ru ? "Декомпозиция, шаги, независимость и версии страниц входят в сохранённую запись." : "Decomposition, execution steps, independence, and page versions are part of the saved record."}</p></div><span>{analysis.reproducibility?.snapshotId ?? `analysis:${analysis.id}`}</span></div>
    <div className="audit-grid"><article><span className="drawer-label">{ru ? "ДЕКОМПОЗИЦИЯ" : "DECOMPOSITION"}</span><h3>{atomicCount} {ru ? russianNoun(atomicCount, "атомарный тезис", "атомарных тезиса", "атомарных тезисов") : atomicCount === 1 ? "atomic claim" : "atomic claims"}</h3><ol>{(analysis.atomicClaims?.length ? analysis.atomicClaims : [{ id: "legacy", text: analysis.confirmedClaim, order: 0, selected: true }]).map((item) => <li className={item.selected ? "selected" : ""} key={item.id}><span>{String(item.order + 1).padStart(2, "0")}</span><p>{item.text}</p>{item.selected && <b>{ru ? "выбран" : "selected"}</b>}</li>)}</ol></article>
      <article><span className="drawer-label">{ru ? "ЗАПУСК" : "EXECUTION"}</span><h3 className="run-heading">{report ? `${report.durationMs} ms` : ru ? "Историческая запись" : "Legacy record"}<span className={`run-final status-${analysis.status}`}>{label(analysis.status)}</span></h3>{report && <dl><div><dt>{ru ? "Поиск" : "Search"}</dt><dd>{report.searchProvider}</dd></div><div><dt>{ru ? "Модель" : "Model"}</dt><dd>{report.modelProvider}</dd></div><div><dt>{ru ? "Источники" : "Sources"}</dt><dd>{report.fetchedSources}/{report.requestedSources}</dd></div><div><dt>{ru ? "Цитаты" : "Quotes"}</dt><dd>{report.validatedFragments}</dd></div></dl>}<ol className="run-steps">{steps.map((step) => <li key={step.id}><i className={`step-${step.status}`}/><div className="step-copy"><div>{step.stage && <em className="step-stage">{step.stage}</em>}<span>{message(step.label)}</span></div>{step.detail && <small>{message(step.detail)}</small>}{step.durationMs > 0 && <div className="step-bar" aria-hidden="true"><span style={{ width: `${Math.max(4, (step.durationMs / maxStepMs) * 100)}%` }}/></div>}</div><b>{step.durationMs} ms</b></li>)}</ol></article>
      <article><span className="drawer-label">{ru ? "ВЕРСИИ И НЕЗАВИСИМОСТЬ" : "VERSIONS & INDEPENDENCE"}</span><h3>{clusterCount} {ru ? russianNoun(clusterCount, "независимый кластер", "независимых кластера", "независимых кластеров") : clusterCount === 1 ? "independent cluster" : "independent clusters"}</h3><div className="version-list">{analysis.sources.map((source) => { const version = versions.find((item) => item.sourceId === source.id); const origin = lineage.find((item) => item.sourceId === source.id); return <div key={source.id}><strong>{source.title ?? source.domain}</strong><span>{label(origin?.relation ?? source.sourceKind)} · {version ? label(version.changeState) : t("noSnapshot")}</span><code>{version?.contentHash.slice(0, 16) ?? t("hashUnavailable")}</code></div>; })}{independence.map((finding, index) => <div key={`${finding.type}:${index}`}><strong>{label(finding.type)}</strong><span>{finding.sourceIds.length} {ru ? russianNoun(finding.sourceIds.length, "источник в цепочке", "источника в цепочке", "источников в цепочке") : finding.sourceIds.length === 1 ? "source in chain" : "sources in chain"}</span><p>{message(finding.explanation)}</p></div>)}</div></article></div>
  </section>;
}
