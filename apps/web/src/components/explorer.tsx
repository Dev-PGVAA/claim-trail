"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeSensitivity,
  calculateEvidenceSummary,
  canManuallyCorrectEdge,
  collectGroundedClaimArguments,
  evidenceRelations,
  resolveSourceClusters,
  simulateWithoutSourceGroup,
  simulateWithoutSourceGroups,
  type Analysis,
  type GraphEdge,
  type GraphNode,
  type RelationType,
} from "@claim/core";
import { demoCases, instructionalDemoCase, type DemoCase } from "@claim/fixtures";
import type { LiveProgressEvent } from "@/server/pipeline";
import type { AnalysisSummary } from "@/server/repository";
import { isApiErrorBody, RequestError, type ApiErrorField, type ApiErrorStage } from "@/lib/api-contract";
import { validateAnalyzeDraft, validateConfirmedClaim, type AnalyzeFieldErrors } from "@/lib/analyze-validation";
import {
  defaultFilterSet,
  formatVerdictNarrative,
  projectWorkspace,
  resolveSelection,
  type Selection,
} from "@/lib/workspace-projection";
import { ProvenanceGraph } from "./graph";
import { EvidenceMap } from "./evidence-map";
import { EvidenceTable } from "./table-view";
import { SnapshotModal } from "./snapshot-modal";
import { useLanguage } from "./i18n";
import { RelationBadge, StatusBadge } from "./status";
import { demoRu } from "./demo-copy";

type AnalyzeStage = "input" | "confirm" | "running" | "dossier";
type PendingAction = "normalize" | "analysis" | "batch" | "fixture" | null;
type ParagraphClaimResult = {
  claim: string;
  status: "pending" | "running" | "done" | "error";
  analysis?: Analysis;
  errorMessage?: string;
};
type AnalysisRequestBody = {
  originalInput: string;
  confirmedClaim: string;
  atomicClaims?: string[];
  locale: "en" | "ru";
  sourceUrl?: string;
  searchQuery?: string;
};
type Readiness = {
  publicDemoMode?: boolean;
  fixtures: { ready: true; count: number };
  storage: { ready: true; mode: "postgres" | "memory" };
  search: { ready: boolean; provider: string | null; fallback?: string; tavilyInactive?: boolean };
  model: { ready: boolean; provider: string | null };
};

const filterTypeKeys = [
  "PRIMARY_SOURCE", "PUBLICATION", "EVIDENCE_FRAGMENT", "MISSING_EVIDENCE",
  "QUOTES", "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "DERIVED_FROM", "DUPLICATES", "INSUFFICIENT",
] as const;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (isApiErrorBody(payload)) throw new RequestError(payload.error);
    throw new RequestError({ code: "INVALID_RESPONSE", message: "The request could not be completed safely.", stage: "unknown", retryable: true });
  }
  return payload;
}

async function streamLiveAnalysis(
  body: AnalysisRequestBody,
  onProgress: (event: LiveProgressEvent) => void,
  signal?: AbortSignal,
): Promise<Analysis> {
  const response = await fetch("/api/analyses/stream", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (isApiErrorBody(payload)) throw new RequestError(payload.error);
    throw new RequestError({ code: "INVALID_RESPONSE", message: "The request could not be completed safely.", stage: "unknown", retryable: true });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    const payload = await response.json().catch(() => ({})) as { analysis?: Analysis };
    if (payload.analysis) return payload.analysis;
    const fallback = await api<{ analysis: Analysis }>("/api/analyses", {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    });
    return fallback.analysis;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed: Analysis | null = null;
  let streamError: RequestError | null = null;

  const processChunk = (rawChunk: string) => {
    const dataLines = rawChunk
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());
    if (!dataLines.length) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const msg = parsed as { event?: string; data?: LiveProgressEvent; analysis?: Analysis; error?: unknown };
    if (msg.event === "progress" && msg.data) {
      onProgress(msg.data);
    } else if (msg.event === "complete" && msg.analysis) {
      completed = msg.analysis;
    } else if (msg.event === "error") {
      const wrapped = { error: msg.error };
      if (isApiErrorBody(wrapped)) {
        streamError = new RequestError(wrapped.error);
      } else {
        streamError = new RequestError({
          code: "ANALYSIS_FAILED",
          message: "The evidence run could not be completed safely. Retry or open an offline demo.",
          stage: "unknown",
          retryable: true,
        });
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const chunk = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        processChunk(chunk);
        boundary = buffer.indexOf("\n\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) processChunk(buffer);
  } finally {
    reader.releaseLock();
  }

  if (streamError) throw streamError;
  if (!completed) {
    throw new RequestError({
      code: "INVALID_RESPONSE",
      message: "The evidence run could not be completed safely. Retry or open an offline demo.",
      stage: "unknown",
      retryable: true,
    });
  }
  return completed;
}

function detectCrossLingualQuote(claim: string, quote: string): "en" | "ru" | null {
  const claimIsRu = /\p{Script=Cyrillic}/u.test(claim);
  const quoteIsRu = /\p{Script=Cyrillic}/u.test(quote);
  const quoteHasLatin = /[A-Za-z]{4,}/.test(quote);
  if (claimIsRu && !quoteIsRu && quoteHasLatin) return "en";
  if (!claimIsRu && quoteIsRu) return "ru";
  return null;
}

function extractDistinctQuantifiers(claim: string, quote: string): string[] {
  const matches = quote.match(/\b\d+(?:[.,–-]\d+)*\s?%|\b\d+[.,]\d+|\b\d+\s?[–-]\s?\d+(?:\s?(?:%|мг|г|кг|сек|мин|ч|дн|лет|mg|g|kg|km|m|ms|s|min|days|years|weeks|months))?|\b[2-9]\d*\s?(?:мг|г|кг|см|м|км|сек|мин|ч|дн|лет|mg|g|kg|km|ms|min|days|years|weeks|months)\b/giu) ?? [];
  const lowerClaim = claim.toLowerCase();
  const seen = new Set<string>();
  const distinct: string[] = [];
  for (const raw of matches) {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const digitsOnly = clean.replace(/[^\d.,–-]/g, "");
    if (lowerClaim.includes(clean.toLowerCase()) || (digitsOnly.length >= 2 && lowerClaim.includes(digitsOnly))) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      distinct.push(clean);
    }
  }
  return distinct.slice(0, 4);
}

function formatDate(value: string, language: "en" | "ru") {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
}

function formatDuration(durationMs: number | undefined, mode: Analysis["mode"], language: "en" | "ru") {
  if (mode === "demo") return language === "ru" ? "офлайн-снимок" : "offline snapshot";
  if (durationMs === undefined || durationMs < 0) return "—";
  const seconds = (durationMs / 1000).toFixed(2);
  return language === "ru" ? `${seconds.replace(".", ",")} с` : `${seconds} s`;
}

function ruPlural(count: number, one: string, few: string, many: string) {
  const form = new Intl.PluralRules("ru-RU").select(count);
  return form === "one" ? one : form === "few" ? few : many;
}

export function AnalyzeFlow({
  initialClaim = "",
  initialOriginal = "",
  initialSourceUrl = "",
  initialAtomicClaims = [],
  initialAtomicIndex = 0,
  startAtConfirm = false,
  publicDemoMode = false,
}: {
  initialClaim?: string;
  initialOriginal?: string;
  initialSourceUrl?: string;
  initialAtomicClaims?: string[];
  initialAtomicIndex?: number;
  startAtConfirm?: boolean;
  publicDemoMode?: boolean;
}) {
  const router = useRouter();
  const { language, message: translateMessage, t } = useLanguage();
  const ru = language === "ru";
  const safeInitialIndex = initialAtomicClaims.length
    ? Math.min(initialAtomicClaims.length - 1, Math.max(0, initialAtomicIndex))
    : 0;
  const initialConfirmed = initialAtomicClaims[safeInitialIndex] ?? initialClaim.slice(0, 500);
  const [stage, setStage] = useState<AnalyzeStage>(startAtConfirm && initialConfirmed && !publicDemoMode ? "confirm" : "input");
  const [claim, setClaim] = useState((initialOriginal || initialClaim).slice(0, 500));
  const [sourceUrl, setSourceUrl] = useState(initialSourceUrl);
  const [normalized, setNormalized] = useState(initialConfirmed);
  const [atomicClaims, setAtomicClaims] = useState<string[]>(initialAtomicClaims.length ? initialAtomicClaims : (initialConfirmed ? [initialConfirmed] : []));
  const [selectedAtomicIndex, setSelectedAtomicIndex] = useState<number>(safeInitialIndex);
  const [searchQuery, setSearchQuery] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AnalyzeFieldErrors>({});
  const [issue, setIssue] = useState<RequestError | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [liveEvents, setLiveEvents] = useState<LiveProgressEvent[]>([]);
  const [batchResults, setBatchResults] = useState<ParagraphClaimResult[]>([]);
  const [batchActiveIndex, setBatchActiveIndex] = useState<number | null>(null);
  const claimRef = useRef<HTMLTextAreaElement>(null);
  const sourceRef = useRef<HTMLInputElement>(null);
  const confirmedRef = useRef<HTMLTextAreaElement>(null);
  const sseFeedRef = useRef<HTMLOListElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    if (stage !== "running") { setElapsedMs(0); return; }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsedMs(Date.now() - started), 100);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    const el = sseFeedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [liveEvents.length]);

  useEffect(() => {
    const controller = new AbortController();
    api<{ readiness: Readiness }>("/api/readiness", { signal: controller.signal })
      .then((response) => setReadiness(response.readiness))
      .catch(() => setReadiness(null));
    return () => { controller.abort(); controllerRef.current?.abort(); };
  }, []);

  const effectivePublicDemo = publicDemoMode || Boolean(readiness?.publicDemoMode);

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
    if (pending || effectivePublicDemo) return;
    setMessage(null); setIssue(null);
    const validation = validateAnalyzeDraft(claim, sourceUrl, language);
    setFieldErrors(validation);
    const firstField = validation.claim ? "claim" : validation.sourceUrl ? "sourceUrl" : null;
    if (firstField) { focusField(firstField); return; }
    const { controller, sequence } = startRequest("normalize");
    try {
      const response = await api<{ normalizedClaim: string; atomicClaims: string[]; warnings: string[] }>("/api/claims/normalize", { method: "POST", body: JSON.stringify({ claim, sourceUrl }), signal: controller.signal });
      if (requestSequence.current !== sequence) return;
      const items = response.atomicClaims.length ? response.atomicClaims : [response.normalizedClaim];
      setAtomicClaims(items);
      setSelectedAtomicIndex(0);
      setNormalized(items[0] ?? response.normalizedClaim);
      setMessage(response.warnings[0] ?? null);
      setStage("confirm");
    } catch (error) { if (requestSequence.current === sequence) showRequestError(error, t("validClaim")); }
    finally { finishRequest(sequence); }
  }

  const trimmedSourceUrl = sourceUrl.trim();
  const hasCyrillicOnlyClaim = /\p{Script=Cyrillic}/u.test(normalized) && !/[A-Za-z]{4,}/.test(normalized);

  async function createAnalysis() {
    if (pending || effectivePublicDemo) return;
    const validation = validateConfirmedClaim(normalized, language);
    setFieldErrors(validation);
    if (validation.confirmedClaim) { focusField("confirmedClaim"); return; }
    setIssue(null);
    setLiveEvents([]);
    setBatchResults([]);
    setBatchActiveIndex(null);
    const { controller, sequence } = startRequest("analysis");
    const updatedAtomics = atomicClaims.length
      ? atomicClaims.map((item, index) => (index === selectedAtomicIndex ? normalized.trim() : item))
      : [normalized.trim()];
    setStage("running");
    setMessage(t(trimmedSourceUrl ? "runningDirectMessage" : "runningMessage"));
    try {
      const analysis = await streamLiveAnalysis(
        {
          originalInput: claim || normalized,
          confirmedClaim: normalized,
          atomicClaims: updatedAtomics,
          locale: language,
          sourceUrl: trimmedSourceUrl || undefined,
          searchQuery: !trimmedSourceUrl && searchQuery.trim() ? searchQuery.trim() : undefined,
        },
        (event) => {
          if (requestSequence.current === sequence) {
            setLiveEvents((prev) => [...prev.slice(-24), event]);
          }
        },
        controller.signal,
      );
      if (requestSequence.current === sequence) router.push(`/analyses/${encodeURIComponent(analysis.id)}`);
    } catch (error) {
      if (requestSequence.current === sequence) {
        setStage("confirm");
        showRequestError(error, t("analysisFailed"));
      }
    } finally {
      finishRequest(sequence);
    }
  }

  async function runParagraphAudit() {
    if (pending || effectivePublicDemo || atomicClaims.length < 2) return;
    const updatedAtomics = atomicClaims.map((item, index) =>
      index === selectedAtomicIndex && normalized.trim() ? normalized.trim() : item.trim(),
    );
    const validation = validateConfirmedClaim(updatedAtomics[selectedAtomicIndex] ?? normalized, language);
    setFieldErrors(validation);
    if (validation.confirmedClaim) { focusField("confirmedClaim"); return; }
    setIssue(null);
    setLiveEvents([]);
    const { controller, sequence } = startRequest("batch");
    setBatchResults(updatedAtomics.map((text, index) => ({ claim: text, status: index === 0 ? "running" : "pending" })));
    setBatchActiveIndex(0);
    setStage("running");
    setMessage(ru
      ? `Последовательно проверяем ${updatedAtomics.length} ${ruPlural(updatedAtomics.length, "атомарный тезис", "атомарных тезиса", "атомарных тезисов")}…`
      : `Auditing ${updatedAtomics.length} atomic claims sequentially…`);

    try {
      for (let i = 0; i < updatedAtomics.length; i++) {
        if (requestSequence.current !== sequence || controller.signal.aborted) return;
        const targetClaim = updatedAtomics[i]!;
        setBatchActiveIndex(i);
        setLiveEvents([]);
        setBatchResults((prev) => prev.map((row, idx) => (idx === i ? { ...row, status: "running" } : row)));
        try {
          const analysis = await streamLiveAnalysis(
            {
              originalInput: claim || updatedAtomics.join(" "),
              confirmedClaim: targetClaim,
              atomicClaims: updatedAtomics,
              locale: language,
              sourceUrl: trimmedSourceUrl || undefined,
              searchQuery: !trimmedSourceUrl && searchQuery.trim() ? searchQuery.trim() : undefined,
            },
            (event) => {
              if (requestSequence.current === sequence) {
                setLiveEvents((prev) => [...prev.slice(-24), event]);
              }
            },
            controller.signal,
          );
          if (requestSequence.current !== sequence) return;
          setBatchResults((prev) => prev.map((row, idx) => (idx === i ? { ...row, status: "done", analysis } : row)));
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
          if (requestSequence.current !== sequence) return;
          const errMsg = error instanceof RequestError
            ? translateMessage(error.message)
            : t("analysisFailed");
          setBatchResults((prev) => prev.map((row, idx) => (idx === i ? { ...row, status: "error", errorMessage: errMsg } : row)));
        }
      }
      if (requestSequence.current === sequence) {
        setBatchActiveIndex(null);
        setStage("dossier");
      }
    } finally {
      finishRequest(sequence);
    }
  }

  function cancelRunning() {
    controllerRef.current?.abort();
    requestSequence.current += 1;
    setPending(null);
    setLiveEvents([]);
    setBatchActiveIndex(null);
    setStage(pending === "fixture" ? "input" : "confirm");
  }

  async function loadDemo(item: DemoCase) {
    if (pending) return;
    setIssue(null);
    if (effectivePublicDemo) {
      router.push(`/analyses/${encodeURIComponent(`demo:${item.id}`)}`);
      return;
    }
    const { controller, sequence } = startRequest("fixture");
    setStage("running");
    setMessage(t("loadingFixture", { title: language === "ru" ? demoRu[item.id]?.title ?? item.title : item.title }));
    try {
      const response = await api<{ analysis: Analysis }>(`/api/demo-cases/${encodeURIComponent(item.id)}/load`, { method: "POST", body: "{}", signal: controller.signal });
      if (requestSequence.current === sequence) router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`);
    } catch (error) {
      if (requestSequence.current === sequence) {
        setStage("input");
        showRequestError(error, t("fixtureFailed"));
      }
    } finally {
      finishRequest(sequence);
    }
  }

  return <div className="analyze-page">
    {stage === "input" && <>
      <section className="analyze-intro"><h1>{t("analyzeTitle")}</h1><p>{t("analyzeLede")}</p></section>
      <CapabilityLedger readiness={readiness} language={language}/>
      {effectivePublicDemo ? (
        <section className="public-demo-notice" role="status">
          <strong>{ru ? "Публичное демо работает в режиме только для чтения" : "Public demo is read-only"}</strong>
          <p>{ru ? "Внешние запросы к поисковикам, модели и изменение сохранённых записей отключены. Ниже можно открыть любой встроенный кейс или учебный сценарий «Без этого источника»." : "External search, model calls, and persistent edits are disabled in public demo mode. Open any built-in case or the interactive what-if example below."}</p>
        </section>
      ) : (
        <form onSubmit={normalize} className="claim-form" noValidate>
          <div className="input-meta"><label htmlFor="claim">{t("claimLabel")}</label><span>{t("characterLimit")}</span></div>
          <textarea ref={claimRef} id="claim" value={claim} onChange={(event) => { setClaim(event.target.value); setFieldErrors((current) => ({ ...current, claim: undefined })); }} maxLength={500} placeholder={t("claimExample")} required autoFocus aria-invalid={Boolean(fieldErrors.claim)} aria-describedby={fieldErrors.claim ? "claim-error" : undefined}/>
          {fieldErrors.claim && <FieldNote id="claim-error" message={fieldErrors.claim}/>}
          <div className="source-field">
            <div className="input-meta"><label htmlFor="source-url">{t("sourceUrlLabel")}</label><span>{t("sourceUrlOptional")}</span></div>
            <input ref={sourceRef} id="source-url" type="url" inputMode="url" value={sourceUrl} onChange={(event) => { setSourceUrl(event.target.value); setFieldErrors((current) => ({ ...current, sourceUrl: undefined })); }} placeholder={t("sourceUrlPlaceholder")} aria-invalid={Boolean(fieldErrors.sourceUrl)} aria-describedby={fieldErrors.sourceUrl ? "source-url-hint source-url-error" : "source-url-hint"}/>
            <p id="source-url-hint">{t("sourceUrlHint")}</p>
            {fieldErrors.sourceUrl && <FieldNote id="source-url-error" message={fieldErrors.sourceUrl}/>}
          </div>
          <div className="form-row">
            <span>{claim.trim().length}/500</span>
            <button type="submit" disabled={Boolean(pending)}>{pending === "normalize" ? (ru ? "Проверяем…" : "Checking…") : t("analyze")}<span aria-hidden="true">→</span></button>
          </div>
        </form>
      )}
      {issue && <IssueLedger issue={issue} language={language} message={translateMessage(issue.message)}/>}
      <DemoGallery language={language} onLoad={loadDemo} disabled={Boolean(pending)}/>
    </>}

    {stage === "confirm" && <section className="confirm-card">
      <span className="desk-kicker">02 · {ru ? "ПРОВЕРКА ФОРМУЛИРОВКИ" : "WORDING CHECK"}</span>
      <h1>{t("confirmTitle")}</h1>
      <p>{t("confirmLede")}</p>
      {trimmedSourceUrl && <div className="confirmed-source"><span>{t("suppliedSource")}</span><a href={trimmedSourceUrl} target="_blank" rel="noreferrer">{trimmedSourceUrl}</a></div>}
      {atomicClaims.length > 1 && <fieldset className="atomic-picker">
        <legend>{ru ? "Декомпозиция утверждения" : "Claim decomposition"}</legend>
        <p>{ru ? "Выберите один атомарный тезис. Все варианты сохранятся в отчёте; второй можно проверить после завершения первого." : "Choose one atomic claim. Every option stays in the audit record; you can check the next one afterwards."}</p>
        {atomicClaims.map((item, index) => (
          <label key={`atomic:${index}`}>
            <input
              type="radio"
              name="atomic-claim"
              checked={selectedAtomicIndex === index}
              onChange={() => {
                setSelectedAtomicIndex(index);
                setNormalized(item);
                setFieldErrors((current) => ({ ...current, confirmedClaim: undefined }));
              }}
            />
            <span><b>{String(index + 1).padStart(2, "0")}</b>{item}</span>
          </label>
        ))}
      </fieldset>}
      <label htmlFor="normalized">{t("normalizedClaim")}</label>
      <textarea
        ref={confirmedRef}
        id="normalized"
        value={normalized}
        onChange={(event) => {
          const nextValue = event.target.value;
          setNormalized(nextValue);
          if (atomicClaims.length > 1) {
            setAtomicClaims((prev) => prev.map((item, idx) => (idx === selectedAtomicIndex ? nextValue : item)));
          }
          setFieldErrors((current) => ({ ...current, confirmedClaim: undefined }));
        }}
        maxLength={500}
        aria-invalid={Boolean(fieldErrors.confirmedClaim)}
        aria-describedby={fieldErrors.confirmedClaim ? "confirmed-error" : undefined}
      />
      {fieldErrors.confirmedClaim && <FieldNote id="confirmed-error" message={fieldErrors.confirmedClaim}/>}

      {!trimmedSourceUrl && (
        <div className="search-refinement-box">
          <div className="input-meta">
            <label htmlFor="search-query">{ru ? "Уточнение поискового запроса (необязательно)" : "Search query refinement (optional)"}</label>
            <span>{ru ? "Тезис не изменяется" : "Claim stays unchanged"}</span>
          </div>
          <input
            id="search-query"
            type="text"
            value={searchQuery}
            maxLength={500}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={ru ? "Например: creatine systematic review primary study NIH" : "e.g., creatine systematic review primary study NIH"}
          />
          <p className="search-refinement-hint">
            {hasCyrillicOnlyClaim
              ? (ru ? "Для научных тем добавьте английские термины (например, systematic review, NIH, meta-analysis) — это откроет доступ к первичным обзорам Europe PMC, не меняя русский тезис." : "For scientific claims in Cyrillic, adding English keywords (e.g., systematic review, NIH) helps retrieve Europe PMC primary reviews without translating the claim.")
              : (ru ? "Помогает найти первичные работы и обзоры. Использованный запрос сохранится в отчёте выполнения." : "Helps retrieve primary studies and systematic reviews. The exact query is recorded in the run report.")}
          </p>
        </div>
      )}

      <p className="confirm-provider-note">
        {trimmedSourceUrl
          ? (ru ? "Будет загружена только указанная страница; ограниченный отрывок отправится в Groq для классификации." : "Only the supplied page will be fetched; a bounded excerpt will be sent to Groq for classification.")
          : (ru ? "Локальный SearXNG обращается к внешним поисковикам, а ограниченные отрывки найденных страниц отправляются в Groq для классификации." : "Local SearXNG queries external public search engines, and bounded excerpts from fetched pages are sent to Groq for classification.")}
      </p>

      {message && <p className="message" role="status">{translateMessage(message)}</p>}
      {issue && <IssueLedger issue={issue} language={language} message={translateMessage(issue.message)} onRetry={issue.retryable ? createAnalysis : undefined}/>}
      <div className="confirm-actions">
        <button className="quiet" disabled={Boolean(pending)} onClick={() => { setIssue(null); setStage("input"); }}>{t("cancel")}</button>
        {atomicClaims.length > 1 && (
          <button type="button" className="cobalt-action" disabled={Boolean(pending)} onClick={runParagraphAudit}>
            {pending === "batch"
              ? (ru ? "Проверяем абзац…" : "Auditing paragraph…")
              : (ru ? `Проверить весь абзац (${atomicClaims.length})` : `Audit entire paragraph (${atomicClaims.length})`)}
          </button>
        )}
        <button className="primary-action" disabled={Boolean(pending)} onClick={createAnalysis}>
          {pending === "analysis" ? (ru ? "Запускаем…" : "Starting…") : t("confirmAnalyze")}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>}

    {stage === "running" && <section className="progress-card sse-progress-card">
      <div className="progress-top">
        <span className="desk-kicker">
          03 · {batchResults.length > 1
            ? (ru ? `АУДИТ АБЗАЦА · ТЕЗИС ${(batchActiveIndex ?? 0) + 1} ИЗ ${batchResults.length}` : `PARAGRAPH AUDIT · CLAIM ${(batchActiveIndex ?? 0) + 1} OF ${batchResults.length}`)
            : (ru ? "ЖИВОЙ ЖУРНАЛ ПРОВЕРКИ" : "LIVE INVESTIGATION LOG")}
        </span>
        <div className="progress-top-right">
          <span className="progress-timer" aria-live="off">{(elapsedMs / 1000).toFixed(1)}s</span>
          <button type="button" className="quiet small-action" onClick={cancelRunning}>{t("cancel")}</button>
        </div>
      </div>

      {batchResults.length > 1 && (
        <ol className="batch-strip" aria-label={ru ? "Ход проверки абзаца" : "Paragraph audit progress"}>
          {batchResults.map((row, index) => (
            <li key={`batch:${index}`} className={`batch-pill is-${row.status}`}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <b>{row.claim}</b>
              <em>
                {row.status === "done" && row.analysis
                  ? <StatusBadge status={row.analysis.evidenceSummary?.status}/>
                  : row.status === "running"
                    ? (ru ? "проверяем…" : "running…")
                    : row.status === "error"
                      ? (ru ? "ошибка" : "error")
                      : (ru ? "в очереди" : "queued")}
              </em>
            </li>
          ))}
        </ol>
      )}

      <div aria-live="polite" className="sse-head">
        <h1>{t("runningTitle")}</h1>
        <p className="progress-truth">
          {liveEvents.length > 0
            ? (ru
                ? "Сервер передаёт реальные шаги поиска, загрузки, переходов по ссылкам и проверки цитат по мере выполнения — без вымышленных процентов."
                : "Real server steps—search, fetch, citation hops, and verbatim quote checks—stream live as they finish, with no simulated percentages.")
            : (ru
                ? "Соединяемся с конвейером проверки. Реальные события поиска, загрузки и валидации цитат появятся ниже."
                : "Connecting to the verification pipeline. Real search, fetch, and quote-validation events will stream below.")}
        </p>
      </div>

      {liveEvents.length > 0 ? (
        <ol ref={sseFeedRef} className="sse-feed" aria-label={ru ? "Журнал событий в реальном времени" : "Live event stream"}>
          {liveEvents.map((ev, index) => (
            <li key={`${ev.at}:${index}`} className={`sse-item is-${ev.status} type-${ev.type}`}>
              <i className={`sse-dot is-${ev.status}`} aria-hidden="true"/>
              <span className="sse-stage">
                {ev.type === "citation_hop"
                  ? (ru ? "ПЕРЕХОД ↗" : "HOP ↗")
                  : ev.type === "scientific_search"
                    ? "PMC"
                    : ru
                      ? ({ search: "ПОИСК", fetch: "ЗАГРУЗКА", classify: "МОДЕЛЬ", evidence: "ЦИТАТА", persistence: "СНИМОК" }[ev.stage] ?? ev.stage)
                      : ev.stage}
              </span>
              <div className="sse-body">
                <strong>
                  {ev.domain && <code className="sse-domain">{ev.domain}</code>}
                  {translateMessage(ev.label)}
                </strong>
                {ev.detail && <small>{translateMessage(ev.detail)}</small>}
              </div>
              {ev.type === "quote_validated" && ev.relation && (
                <RelationBadge relation={ev.relation as RelationType}/>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="sse-waiting">
          <div className="progress-orbit" aria-hidden="true"><span/><span/><span/></div>
          <p>{message}</p>
        </div>
      )}
    </section>}

    {stage === "dossier" && (
      <section className="paragraph-dossier" aria-label={ru ? "Сводка аудита абзаца" : "Paragraph audit dossier"}>
        <header className="dossier-batch-head">
          <div>
            <span className="desk-kicker">CT / {ru ? "АУДИТ АБЗАЦА · СВОДКА ПО ТЕЗИСАМ" : "PARAGRAPH AUDIT · CLAIM-BY-CLAIM DOSSIER"}</span>
            <h1>{ru ? `Проверено ${batchResults.length} ${ruPlural(batchResults.length, "тезис", "тезиса", "тезисов")} из исходного текста` : `Audited ${batchResults.length} atomic claims from the input`}</h1>
            <p className="dossier-batch-source">“{claim || batchResults.map((b) => b.claim).join(" ")}”</p>
          </div>
          <div className="dossier-batch-actions">
            <button type="button" className="quiet" onClick={() => setStage("confirm")}>{ru ? "К формулировкам" : "Back to wording"}</button>
            <button type="button" className="primary-action" onClick={() => { setBatchResults([]); setLiveEvents([]); setStage("input"); }}>
              {t("newClaim")}
            </button>
          </div>
        </header>

        <ol className="dossier-claim-list">
          {batchResults.map((row, index) => {
            const summary = row.analysis ? (row.analysis.evidenceSummary ?? calculateEvidenceSummary(row.analysis)) : null;
            const validFrag = row.analysis?.fragments.find((f) => f.validationState === "valid") ?? null;
            const fragSource = validFrag && row.analysis ? row.analysis.sources.find((s) => s.id === validFrag.sourceId) : null;
            const primaryCount = summary?.acceptedSourceRoles?.primary ?? 0;

            return (
              <li key={`dossier:${index}`} className={`dossier-claim-row status-${summary ? summary.status.toLowerCase() : "failed"}`}>
                <div className="dossier-claim-index">{String(index + 1).padStart(2, "0")}</div>
                <div className="dossier-claim-body">
                  <div className="dossier-claim-top">
                    {summary ? <StatusBadge status={summary.status}/> : <span className="excluded-outcome-pill">{ru ? "Ошибка" : "Error"}</span>}
                    {summary && (
                      <span className="dossier-claim-metrics">
                        {ru
                          ? `Групп с аргументами: ${summary.independentSourceCount} · Первоисточников: ${primaryCount}`
                          : `Argument groups: ${summary.independentSourceCount} · Primary sources: ${primaryCount}`}
                      </span>
                    )}
                  </div>
                  <h2>{row.claim}</h2>
                  {validFrag && fragSource ? (
                    <blockquote className="dossier-claim-quote">
                      “{validFrag.exactText}”
                      <footer>— {fragSource.title ?? fragSource.domain} ({fragSource.domain})</footer>
                    </blockquote>
                  ) : row.errorMessage ? (
                    <p className="dossier-claim-empty is-error">{row.errorMessage}</p>
                  ) : (
                    <p className="dossier-claim-empty">
                      {ru ? "Подтверждённых дословных цитат по этому тезису не найдено." : "No validated verbatim quotation was found for this claim."}
                    </p>
                  )}
                </div>
                <div className="dossier-claim-cta">
                  {row.analysis && (
                    <Link href={`/analyses/${encodeURIComponent(row.analysis.id)}`} className="cobalt-action">
                      {ru ? "Открыть маршрут →" : "Open route →"}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    )}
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
  return <section className="issue-ledger" role="alert" tabIndex={-1}>
    <div><span>{language === "ru" ? "ЭТАП" : "STAGE"}</span><b>{label}</b></div>
    <div className="issue-copy"><span>{issue.code}</span><p>{message}</p><small>{issue.retryable ? (language === "ru" ? "Повтор может помочь; введённые данные сохранены." : "Retry may help; your input is preserved.") : (language === "ru" ? "Исправьте отмеченное поле или выберите офлайн-демо." : "Correct the marked field or open an offline demo.")}</small></div>
    {onRetry && <button onClick={onRetry}>{language === "ru" ? "Повторить" : "Retry"}</button>}
  </section>;
}

function CapabilityLedger({ readiness, language }: { readiness: Readiness | null; language: "en" | "ru" }) {
  const ru = language === "ru";
  const rows = readiness ? [
    { label: ru ? "Офлайн-демо" : "Offline demos", ready: readiness.fixtures.ready, detail: ru ? `${readiness.fixtures.count} сценариев · без сети` : `${readiness.fixtures.count} cases · no network` },
    { label: ru ? "История" : "History", ready: readiness.storage.ready, detail: readiness.publicDemoMode ? (ru ? "только чтение (демо)" : "read-only demo") : readiness.storage.mode === "postgres" ? "PostgreSQL" : (ru ? "память процесса" : "process memory") },
    {
      label: ru ? "Поиск" : "Search",
      ready: readiness.search.ready,
      detail: readiness.search.provider
        ? (readiness.search.provider === "searxng" ? (ru ? "SearXNG (внешние движки)" : "SearXNG (external engines)") : readiness.search.provider)
        : (ru ? "резерв: Wikipedia + Europe PMC" : "fallback: Wikipedia + Europe PMC"),
    },
    { label: ru ? "Модель" : "Model", ready: readiness.model.ready, detail: readiness.model.provider ?? (ru ? "не настроена" : "not configured") },
  ] : [];
  return <section className="capability-ledger" aria-label={ru ? "Готовность возможностей" : "Capability readiness"}>
    <header>
      <span>CT / READINESS</span>
      <p>
        {readiness?.publicDemoMode
          ? (ru ? "Публичный режим: доступны только фиксированные примеры без внешних запросов и редактирования." : "Public demo mode: fixed read-only examples only, no external calls or edits.")
          : (ru ? "Офлайн-демо работает без сети. Поиск через локальный SearXNG обращается к внешним поисковикам, а классификация использует Groq." : "Offline demos need no network. Local SearXNG queries external search engines, and classification sends bounded excerpts to Groq.")}
        {readiness?.search.tavilyInactive && (ru ? " Ключ Tavily найден, но не используется без SEARCH_PROVIDER=tavily." : " TAVILY_API_KEY is present but inactive without SEARCH_PROVIDER=tavily.")}
      </p>
    </header>
    <div>
      {rows.length ? rows.map((row, index) => (
        <article key={row.label}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <b>{row.label}</b>
          <em className={row.ready ? "ready" : "optional"}>{row.ready ? (ru ? "ГОТОВО" : "READY") : (ru ? "ОПЦИОНАЛЬНО" : "OPTIONAL")}</em>
          <small>{row.detail}</small>
        </article>
      )) : (
        <article className="loading">
          <span>··</span>
          <b>{ru ? "Проверяем возможности" : "Checking capabilities"}</b>
          <em>{ru ? "ЛОКАЛЬНО" : "LOCAL"}</em>
          <small>{ru ? "без вызова провайдеров" : "without provider calls"}</small>
        </article>
      )}
    </div>
  </section>;
}

export function AnalysisLibrary({
  initialAnalyses,
  total: initialTotal,
  limit = 30,
  publicDemoMode = false,
}: {
  initialAnalyses: AnalysisSummary[];
  total?: number;
  limit?: number;
  publicDemoMode?: boolean;
}) {
  const { language, t } = useLanguage();
  const ru = language === "ru";
  const [analyses, setAnalyses] = useState(initialAnalyses);
  const [total, setTotal] = useState(initialTotal ?? initialAnalyses.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function remove(id: string) {
    if (publicDemoMode) return;
    if (pendingDelete !== id) { setPendingDelete(id); setMessage(null); return; }
    setDeleting(id); setMessage(null);
    try {
      const response = await fetch(`/api/analyses/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(t("deleteFailed"));
      setAnalyses((items) => items.filter((item) => item.id !== id));
      setTotal((value) => Math.max(0, value - 1));
      setPendingDelete(null);
    } catch { setMessage(t("deleteFailed")); }
    finally { setDeleting(null); }
  }

  async function loadMore() {
    if (loadingMore || analyses.length >= total) return;
    setLoadingMore(true); setMessage(null);
    try {
      const next = await api<{ analyses: AnalysisSummary[]; total: number }>(`/api/analyses?limit=${limit}&offset=${analyses.length}`);
      setAnalyses((current) => [...current, ...next.analyses]);
      setTotal(next.total);
    } catch {
      setMessage(t("requestFailed"));
    } finally {
      setLoadingMore(false);
    }
  }

  return <div className="library-page">
    <header className="page-heading">
      <h1>{t("libraryTitle")}</h1>
      <p>{publicDemoMode ? (ru ? "Показаны только встроенные демо-примеры (режим только для чтения)." : "Showing built-in demo records only (read-only public demo mode).") : t("libraryLede")}</p>
      {!publicDemoMode && <Link href="/analyze" className="primary-action">{t("newAnalysis")}<span aria-hidden="true">+</span></Link>}
    </header>
    {message && <p className="message" role="alert">{message}</p>}
    {analyses.length ? (
      <>
        <div className="analysis-list">
          {analyses.map((analysis) => (
            <AnalysisRow
              key={analysis.id}
              analysis={analysis}
              language={language}
              deletePending={pendingDelete === analysis.id}
              deleting={deleting === analysis.id}
              onCancelRemove={() => setPendingDelete(null)}
              onRemove={publicDemoMode ? undefined : () => remove(analysis.id)}
            />
          ))}
        </div>
        {analyses.length < total && (
          <div className="library-pagination">
            <span>{ru ? `Показано ${analyses.length} из ${total}` : `Showing ${analyses.length} of ${total}`}</span>
            <button type="button" className="quiet" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? (ru ? "Загружаем…" : "Loading…") : (ru ? "Показать ещё" : "Load more")}
            </button>
          </div>
        )}
      </>
    ) : (
      <div className="empty-state"><p>{t("recentEmpty")}</p><Link href="/analyze" className="primary-action">{t("homePrimary")}</Link></div>
    )}
  </div>;
}

function AnalysisRow({
  analysis,
  language,
  onRemove,
  onCancelRemove,
  deletePending = false,
  deleting = false,
}: {
  analysis: AnalysisSummary;
  language: "en" | "ru";
  onRemove?: () => void;
  onCancelRemove?: () => void;
  deletePending?: boolean;
  deleting?: boolean;
}) {
  const { t } = useLanguage();
  const ru = language === "ru";
  const encodedId = encodeURIComponent(analysis.id);
  return <article className="analysis-row">
    <StatusBadge status={analysis.evidenceSummary?.status}/>
    <div className="analysis-row-copy">
      <h3>{analysis.confirmedClaim}</h3>
      <span>
        {t("created")}: {formatDate(analysis.createdAt, language)} · {t("supportRefute", { support: analysis.evidenceSummary?.supportingCount ?? 0, refute: analysis.evidenceSummary?.refutingCount ?? 0 })}
        {" · "}
        {ru ? `групп: ${analysis.evidenceSummary?.independentSourceCount ?? 0}` : `groups: ${analysis.evidenceSummary?.independentSourceCount ?? 0}`}
        {analysis.hasCorrections && (ru ? " · исправлено вручную" : " · manually corrected")}
      </span>
    </div>
    <div className="analysis-row-actions">
      <Link href={`/analyses/${encodedId}`}>{t("openAnalysis")}</Link>
      <Link href={`/graphs/${encodedId}`}>{t("openGraph")}</Link>
      {onRemove && <button className={`danger-link${deletePending ? " confirming" : ""}`} disabled={deleting} onClick={onRemove}>{deleting ? t("deleting") : deletePending ? t("confirmDelete") : t("delete")}</button>}
      {deletePending && onCancelRemove && <button onClick={onCancelRemove}>{t("cancelDelete")}</button>}
    </div>
  </article>;
}

export function AnalysisWorkspace({
  initialAnalysis,
  publicDemoMode = false,
}: {
  initialAnalysis: Analysis;
  publicDemoMode?: boolean;
}) {
  const router = useRouter();
  const { language, label, message: translateMessage, status, t } = useLanguage();
  const ru = language === "ru";
  const [analysis, setAnalysis] = useState(initialAnalysis);
  const [view, setView] = useState<"route" | "table" | "graph">(initialAnalysis.sources.length > 6 ? "graph" : "route");
  const [filters, setFilters] = useState<Set<string>>(() => defaultFilterSet());
  const [primaryOnly, setPrimaryOnly] = useState(false);
  const [collapseDuplicates, setCollapseDuplicates] = useState(false);
  const [hideContext, setHideContext] = useState(false);
  const [showUncertain, setShowUncertain] = useState(true);
  const [typesOpen, setTypesOpen] = useState(false);
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [excludedClusterIds, setExcludedClusterIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [mutatingEdge, setMutatingEdge] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const projection = useMemo(
    () => projectWorkspace(analysis, { primaryOnly, collapseDuplicates, hideContext, showUncertain, enabledTypes: filters }),
    [analysis, primaryOnly, collapseDuplicates, hideContext, showUncertain, filters],
  );

  const [rawSelected, setSelected] = useState<Selection>(() => resolveSelection(null, projection));
  const selected = useMemo(() => resolveSelection(rawSelected, projection), [rawSelected, projection]);

  const simulation = useMemo(
    () => excludedClusterIds.length ? simulateWithoutSourceGroups(analysis, excludedClusterIds) : null,
    [analysis, excludedClusterIds],
  );
  const excludedClusterSet = useMemo(
    () => new Set(simulation?.clusterIds ?? []),
    [simulation],
  );
  const excludedSourceIds = useMemo(
    () => new Set(simulation?.excludedSourceIds ?? []),
    [simulation],
  );
  const sensitivity = useMemo(() => analyzeSensitivity(analysis), [analysis]);

  useEffect(() => {
    if (!exportOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setExportOpen(false); };
    const onClick = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) setExportOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, [exportOpen]);

  const selectedNode = selected?.kind === "node" ? analysis.nodes.find((node) => node.id === selected.id) : null;
  const selectedEdge = selected?.kind === "edge" ? analysis.edges.find((edge) => edge.id === selected.id) : null;
  const selectedFragment = useMemo(() => {
    if (selectedEdge?.evidenceFragmentId) return analysis.fragments.find((f) => f.id === selectedEdge.evidenceFragmentId) ?? null;
    if (selectedNode?.type === "EVIDENCE_FRAGMENT") return analysis.fragments.find((f) => f.id === selectedNode.id) ?? null;
    if (selectedNode && typeof selectedNode.metadata?.sourceId === "string") {
      return analysis.fragments.find((f) => f.sourceId === selectedNode.metadata.sourceId && f.validationState === "valid") ?? null;
    }
    return projection.visibleArguments[0]?.fragment ?? null;
  }, [selectedEdge, selectedNode, analysis.fragments, projection.visibleArguments]);

  const selectedSource = useMemo(() => {
    if (selectedFragment) return analysis.sources.find((s) => s.id === selectedFragment.sourceId) ?? null;
    if (selectedNode && typeof selectedNode.metadata?.sourceId === "string") {
      return analysis.sources.find((s) => s.id === selectedNode.metadata.sourceId) ?? null;
    }
    return null;
  }, [selectedFragment, selectedNode, analysis.sources]);

  const toggleType = (value: string) => setFilters((previous) => {
    const next = new Set(previous);
    next.has(value) ? next.delete(value) : next.add(value);
    return next;
  });

  function resetFilters() {
    setPrimaryOnly(false);
    setCollapseDuplicates(false);
    setHideContext(false);
    setShowUncertain(true);
    setFilters(defaultFilterSet());
  }

  function toggleExcludeGroup(sourceIdOrClusterId: string) {
    const preview = simulateWithoutSourceGroup(analysis, sourceIdOrClusterId);
    if (!preview) return;
    setExcludedClusterIds((current) =>
      current.includes(preview.clusterId)
        ? current.filter((cid) => cid !== preview.clusterId)
        : [...current, preview.clusterId],
    );
  }

  function excludeSecondaryGroups() {
    if (!sensitivity.secondaryClusterIds.length) return;
    const allExcluded = sensitivity.secondaryClusterIds.every((cid) => excludedClusterSet.has(cid));
    setExcludedClusterIds(allExcluded ? [] : [...sensitivity.secondaryClusterIds]);
  }

  function applyFragileTest() {
    const first = sensitivity.flippingClusters[0];
    if (!first) return;
    setExcludedClusterIds([first.clusterId]);
  }

  async function correct(relationType: RelationType, note: string) {
    if (!selectedEdge || mutatingEdge || simulation || publicDemoMode) return;
    setMutatingEdge(true); setActionMessage(null);
    try {
      const response = await api<{ analysis: Analysis }>(`/api/analyses/${encodeURIComponent(analysis.id)}/edges/${encodeURIComponent(selectedEdge.id)}`, { method: "PATCH", body: JSON.stringify({ relationType, note }) });
      setAnalysis(response.analysis); router.refresh();
    } catch (error) { setActionMessage(error instanceof Error ? `${t("actionFailed")} ${translateMessage(error.message)}` : t("actionFailed")); }
    finally { setMutatingEdge(false); }
  }

  async function revert() {
    if (!selectedEdge || mutatingEdge || simulation || publicDemoMode) return;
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
        const didCopy = document.execCommand("copy"); field.remove();
        if (!didCopy) throw new Error("Copy command failed");
      } catch {
        setActionMessage(ru ? "Не удалось скопировать ссылку. Откройте граф и скопируйте адрес из браузера." : "The link could not be copied. Open the graph and copy its browser address.");
        return;
      }
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 1800);
  }

  async function retryAnalysis() {
    if (publicDemoMode) return;
    setRetrying(true); setActionMessage(null);
    try {
      const sourceUrl = analysis.requestedSourceUrl ?? (analysis.runReport?.searchProvider === "user-supplied-url" ? analysis.sources[0]?.requestedUrl : undefined);
      const response = await api<{ analysis: Analysis }>("/api/analyses", {
        method: "POST",
        body: JSON.stringify({
          originalInput: analysis.originalInput,
          confirmedClaim: analysis.confirmedClaim,
          atomicClaims: analysis.atomicClaims?.map((item) => item.text),
          locale: language,
          sourceUrl,
          searchQuery: analysis.searchQuery ?? undefined,
        }),
      });
      router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`);
    } catch (error) {
      setActionMessage(`${t("retryFailed")} ${error instanceof Error ? translateMessage(error.message) : ""}`.trim());
    } finally {
      setRetrying(false);
    }
  }

  async function resetOrCopyDemo(mode: "reset" | "copy") {
    if (publicDemoMode || !analysis.id.startsWith("demo:")) return;
    const slug = analysis.id.slice("demo:".length);
    setActionMessage(null);
    try {
      const response = await api<{ analysis: Analysis }>(`/api/demo-cases/${encodeURIComponent(slug)}/load`, {
        method: "POST",
        body: JSON.stringify(mode === "copy" ? { copy: true } : { reset: true }),
      });
      if (mode === "copy") {
        router.push(`/analyses/${encodeURIComponent(response.analysis.id)}`);
      } else {
        setAnalysis(response.analysis);
        setExcludedClusterIds([]);
        router.refresh();
      }
    } catch (error) {
      setActionMessage(error instanceof Error ? translateMessage(error.message) : t("actionFailed"));
    }
  }

  const encodedId = encodeURIComponent(analysis.id);
  const summary = useMemo(() => analysis.evidenceSummary ?? calculateEvidenceSummary(analysis), [analysis]);
  const displayedSummary = simulation ? simulation.withoutGroup : summary;
  const narrative = useMemo(() => formatVerdictNarrative(displayedSummary, analysis, language), [displayedSummary, analysis, language]);
  const supportCount = displayedSummary.supportingCount;
  const refuteCount = displayedSummary.refutingCount;
  const totalPolar = supportCount + refuteCount;
  const loadedCount = summary.fetchedSourceCount ?? analysis.sources.filter((s) => s.availabilityState === "available").length;
  const failedFetchCount = projection.excludedPages.filter((page) => !page.sourceId).length;
  const checkedPagesCount = analysis.sources.length + failedFetchCount;
  const validFragmentCount = summary.validatedFragmentCount ?? analysis.fragments.filter((fragment) => fragment.validationState === "valid").length;
  const rejectedCount = projection.excludedPages.length;
  const verdictStatus = displayedSummary.status.toLowerCase();
  const { clusterBySourceId, sourceIdsByCluster } = useMemo(() => resolveSourceClusters(analysis), [analysis]);
  const selectedSourceClusterId = selectedSource ? clusterBySourceId.get(selectedSource.id) ?? null : null;
  const isSelectedGroupExcluded = Boolean(selectedSourceClusterId && excludedClusterSet.has(selectedSourceClusterId));
  const argumentGroups = useMemo(() => {
    const groups = new Map<string, {
      clusterId: string;
      domain: string;
      title: string;
      sourceCount: number;
      hasPrimary: boolean;
      supports: number;
      refutes: number;
    }>();
    const sourcesById = new Map(analysis.sources.map((s) => [s.id, s]));
    const grounded = collectGroundedClaimArguments(analysis);
    for (const item of grounded) {
      const source = sourcesById.get(item.sourceId);
      if (!source) continue;
      const existing = groups.get(item.clusterId);
      if (existing) {
        if (item.edge.relationType === "SUPPORTS") existing.supports += 1;
        else existing.refutes += 1;
        if (source.sourceKind === "primary") existing.hasPrimary = true;
      } else {
        const memberIds = sourceIdsByCluster.get(item.clusterId) ?? [source.id];
        const members = memberIds.map((sid) => sourcesById.get(sid)).filter((s): s is Analysis["sources"][number] => Boolean(s));
        const lead = members.find((s) => s.sourceKind === "primary") ?? source;
        groups.set(item.clusterId, {
          clusterId: item.clusterId,
          domain: lead.domain,
          title: lead.title ?? lead.domain,
          sourceCount: members.length || 1,
          hasPrimary: members.some((s) => s.sourceKind === "primary"),
          supports: item.edge.relationType === "SUPPORTS" ? 1 : 0,
          refutes: item.edge.relationType === "REFUTES" ? 1 : 0,
        });
      }
    }
    return [...groups.values()];
  }, [analysis, sourceIdsByCluster]);
  const citedSourceIds = useMemo(
    () => new Set([
      ...analysis.nodes.filter((n) => n.metadata?.discoveredViaCitationHop === true).map((n) => n.id),
      ...analysis.edges.filter((e) => e.relationType === "CITES").map((e) => e.toNodeId),
    ]),
    [analysis.nodes, analysis.edges],
  );
  const isInstructional = Boolean(analysis.nodes.some((n) => n.metadata?.instructional === true) || analysis.id === "demo:bridge-opening-what-if");
  const contentLanguage = analysis.locale && analysis.locale !== language ? t("analysisContentLanguage", { language: t(analysis.locale === "ru" ? "russianLanguage" : "englishLanguage") }) : null;
  const activeTypeCount = filterTypeKeys.filter((value) => filters.has(value)).length;
  const canOpenSnapshot = Boolean(selectedSource && selectedFragment);
  const isFailedRun = analysis.status === "failed";
  const hasManualEdits = analysis.edges.some((edge) => Boolean(edge.originalRelationType));

  // Multi-claim next-step link preserving original wording, atomic claims, and direct URL without calling model
  const atomicList = analysis.atomicClaims ?? [];
  const currentAtomicIdx = Math.max(0, atomicList.findIndex((item) => item.selected));
  const nextAtomicIdx = atomicList.length > 1 ? (currentAtomicIdx + 1) % atomicList.length : -1;
  const nextClaimHref = useMemo(() => {
    if (nextAtomicIdx < 0) return null;
    const params = new URLSearchParams();
    params.set("claim", atomicList[nextAtomicIdx]!.text);
    params.set("original", analysis.originalInput);
    params.set("index", String(nextAtomicIdx));
    params.set("confirm", "1");
    if (analysis.requestedSourceUrl) params.set("sourceUrl", analysis.requestedSourceUrl);
    for (const item of atomicList) params.append("atomic", item.text);
    return `/analyze?${params.toString()}`;
  }, [atomicList, nextAtomicIdx, analysis.originalInput, analysis.requestedSourceUrl]);

  return <div className="workspace-page">
    <section className={`dossier-hero verdict-${verdictStatus}`}>
      <div className="dossier-hero-main">
        <div>
          <div className="workspace-kicker-row">
            <span className="mode-label is-accent">CT / DOSSIER</span>
            {isInstructional && <span className="mode-label is-instructional">{ru ? "УЧЕБНЫЙ ПРИМЕР" : "INSTRUCTIONAL EXAMPLE"}</span>}
            <span className="mode-label">{analysis.mode === "demo" ? t("offlineFixture") : t("liveAnalysis")}</span>
            <span className="mode-label">{formatDate(analysis.createdAt, language)}</span>
            {contentLanguage && <span className="mode-label">{contentLanguage}</span>}
          </div>

          {atomicList.length > 1 && nextClaimHref && !publicDemoMode && (
            <div className="atomic-nav-bar">
              <span>{ru ? `Тезис ${currentAtomicIdx + 1} из ${atomicList.length}` : `Claim ${currentAtomicIdx + 1} of ${atomicList.length}`}</span>
              <Link href={nextClaimHref}>
                {ru ? `Проверить тезис ${nextAtomicIdx + 1}` : `Check claim ${nextAtomicIdx + 1}`} →
              </Link>
            </div>
          )}

          <h1 lang={analysis.locale}>{analysis.confirmedClaim}</h1>

          <div className="dossier-telemetry-line">
            <span>
              {checkedPagesCount !== loadedCount
                ? (ru
                    ? `Проверено ${checkedPagesCount} ${ruPlural(checkedPagesCount, "страница", "страницы", "страниц")} (загружено ${loadedCount}) · ${validFragmentCount} ${ruPlural(validFragmentCount, "цитата принята", "цитаты приняты", "цитат приняты")}${rejectedCount > 0 ? ` · ${rejectedCount} ${ruPlural(rejectedCount, "исключена", "исключены", "исключены")}` : ""}`
                    : `Checked ${checkedPagesCount} ${checkedPagesCount === 1 ? "page" : "pages"} (${loadedCount} loaded) · ${validFragmentCount} verified ${validFragmentCount === 1 ? "quote" : "quotes"}${rejectedCount > 0 ? ` · ${rejectedCount} excluded` : ""}`)
                : (ru
                    ? `Загружено ${loadedCount} ${ruPlural(loadedCount, "страница", "страницы", "страниц")} · ${validFragmentCount} ${ruPlural(validFragmentCount, "цитата принята", "цитаты приняты", "цитат приняты")}${rejectedCount > 0 ? ` · ${rejectedCount} ${ruPlural(rejectedCount, "исключена", "исключены", "исключены")}` : ""}`
                    : `Loaded ${loadedCount} ${loadedCount === 1 ? "page" : "pages"} · ${validFragmentCount} verified ${validFragmentCount === 1 ? "quote" : "quotes"}${rejectedCount > 0 ? ` · ${rejectedCount} excluded` : ""}`)}
            </span>
            {(analysis.warnings.length > 0 || analysis.errors.length > 0 || rejectedCount > 0) && (
              <button
                type="button"
                className="inline-link-btn"
                aria-expanded={reasonsOpen}
                onClick={() => setReasonsOpen((value) => !value)}
              >
                {reasonsOpen ? (ru ? "Скрыть причины" : "Hide reasons") : (ru ? "Показать причины" : "Show reasons")}
              </button>
            )}
          </div>
        </div>

        <div className="workspace-actions">
          {canOpenSnapshot && !isFailedRun ? (
            <button type="button" className="primary-action" onClick={() => setSnapshotOpen(true)}>
              {ru ? "Показать в снимке" : "View in snapshot"}
            </button>
          ) : analysis.mode === "live" && !publicDemoMode ? (
            <button type="button" className="primary-action" onClick={retryAnalysis} disabled={retrying}>
              {retrying ? t("retryingAnalysis") : t("retryAnalysis")}
            </button>
          ) : null}

          {selectedSource && (
            <button
              type="button"
              className={isSelectedGroupExcluded ? "whatif-trigger is-active" : "whatif-trigger"}
              aria-pressed={isSelectedGroupExcluded}
              onClick={() => toggleExcludeGroup(selectedSource.id)}
            >
              {isSelectedGroupExcluded
                ? (ru ? "Вернуть эту группу" : "Restore this group")
                : (ru ? "Проверить без этого источника" : "Test without this source")}
            </button>
          )}

          {simulation && (
            <button
              type="button"
              className="cobalt-action is-solid"
              onClick={() => setExcludedClusterIds([])}
            >
              {ru ? `Вернуть всё (${simulation.clusterIds.length})` : `Restore all (${simulation.clusterIds.length})`}
            </button>
          )}

          {analysis.mode === "live" && canOpenSnapshot && !isFailedRun && !publicDemoMode && (
            <button type="button" onClick={retryAnalysis} disabled={retrying}>
              {retrying ? t("retryingAnalysis") : t("retryAnalysis")}
            </button>
          )}

          <button type="button" onClick={copyGraphLink}>{copied ? t("copied") : t("copyGraphLink")}</button>
          <Link href={`/graphs/${encodedId}`}>{t("openGraph")}</Link>

          <div className="export-dropdown" ref={exportMenuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((value) => !value)}
            >
              {ru ? "Экспорт ▾" : "Export ▾"}
            </button>
            {exportOpen && (
              <div className="export-menu" role="menu">
                <a role="menuitem" href={`/api/analyses/${encodedId}/export.json`} onClick={() => setExportOpen(false)}>JSON</a>
                <a role="menuitem" href={`/api/analyses/${encodedId}/report.md`} onClick={() => setExportOpen(false)}>Markdown</a>
                <a role="menuitem" href={`/api/analyses/${encodedId}/prov.json`} onClick={() => setExportOpen(false)}>PROV JSON-LD</a>
                <a role="menuitem" href={`/api/analyses/${encodedId}/snapshot.json`} onClick={() => setExportOpen(false)}>{t("snapshotExport")}</a>
              </div>
            )}
          </div>
        </div>
      </div>

      <aside className={`hero-verdict-card verdict-${verdictStatus} ${simulation ? "is-simulating" : ""}`} aria-label={t("evidenceStatus")}>
        <div className="hero-verdict-head">
          <span>{simulation ? (ru ? "СЦЕНАРИЙ «БЕЗ ГРУПП»" : "WHAT-IF PREVIEW") : t("evidenceStatus")}</span>
          <div className="hero-verdict-badges">
            <span className={`hero-exec-pill exec-${analysis.status}`}>{label(analysis.status)}</span>
            <b className="hero-verdict-stamp">{displayedSummary.status}</b>
          </div>
        </div>
        <strong>{narrative.headline}</strong>
        <p className="hero-verdict-basis">{narrative.basis}</p>

        {simulation ? (
          <div className="hero-whatif-delta" role="status">
            <span>
              {ru
                ? `ВРЕМЕННО ИСКЛЮЧЕНО ГРУПП: ${simulation.clusterIds.length} (ПУБЛИКАЦИЙ: ${simulation.excludedSources.length})`
                : `TEMPORARILY EXCLUDING ${simulation.clusterIds.length} ${simulation.clusterIds.length === 1 ? "GROUP" : "GROUPS"} (${simulation.excludedSources.length} ${simulation.excludedSources.length === 1 ? "PAGE" : "PAGES"})`}
            </span>
            <strong>
              {status(simulation.baseline.status)} → {status(simulation.withoutGroup.status)}
            </strong>
            <small>
              {ru
                ? `Группы с аргументами: ${simulation.baseline.independentSourceCount} → ${simulation.withoutGroup.independentSourceCount}`
                : `Argument groups: ${simulation.baseline.independentSourceCount} → ${simulation.withoutGroup.independentSourceCount}`}
            </small>
          </div>
        ) : sensitivity.argumentClusterCount > 0 ? (
          sensitivity.fragile ? (
            <div className="hero-sensitivity-strip is-fragile">
              <div>
                <span>{ru ? "ДИАГНОЗ УСТОЙЧИВОСТИ" : "SENSITIVITY DIAGNOSIS"}</span>
                <p>{ru ? "Хрупкий вывод: исключение 1 группы меняет статус" : "Fragile state: excluding 1 group flips the status"}</p>
              </div>
              <button type="button" onClick={applyFragileTest}>{ru ? "Проверить" : "Test"} →</button>
            </div>
          ) : sensitivity.secondaryOnly ? (
            <div className="hero-sensitivity-strip is-secondary">
              <div>
                <span>{ru ? "ДИАГНОЗ УСТОЙЧИВОСТИ" : "SENSITIVITY DIAGNOSIS"}</span>
                <p>{ru ? "Уязвимость: 0 первоисточников — опора только на вторичные статьи" : "Vulnerability: 0 primary sources — relies only on secondary articles"}</p>
              </div>
              <button type="button" onClick={excludeSecondaryGroups}>{ru ? "Без вторичных" : "No secondary"}</button>
            </div>
          ) : (
            <div className="hero-sensitivity-strip is-resilient">
              <div>
                <span>{ru ? "ДИАГНОЗ УСТОЙЧИВОСТИ" : "SENSITIVITY DIAGNOSIS"}</span>
                <p>
                  {ru
                    ? `Нужно исключить ${sensitivity.minFlipCount} ${ruPlural(sensitivity.minFlipCount, "группу", "группы", "групп")}, чтобы изменить статус`
                    : `Requires excluding ${sensitivity.minFlipCount} ${sensitivity.minFlipCount === 1 ? "group" : "groups"} to change status`}
                </p>
              </div>
              {sensitivity.secondaryClusterIds.length > 0 && (
                <button type="button" onClick={excludeSecondaryGroups}>
                  {ru ? `Без вторичных (${sensitivity.secondaryClusterIds.length})` : `No secondary (${sensitivity.secondaryClusterIds.length})`}
                </button>
              )}
            </div>
          )
        ) : null}

        <div className="hero-verdict-bar" aria-label={t("supportRefute", { support: supportCount, refute: refuteCount })}>
          <div className="hero-verdict-track">
            {totalPolar > 0 ? <>
              <i className="meter-support" style={{ width: `${(supportCount / totalPolar) * 100}%` }}/>
              <i className="meter-refute" style={{ width: `${(refuteCount / totalPolar) * 100}%` }}/>
            </> : <i className="meter-empty" style={{ width: "100%" }}/>}
          </div>
          <div className="hero-verdict-counts">
            <span className="is-support">{ru ? `Подтверждают: ${supportCount}` : `Support: ${supportCount}`}</span>
            <span className="is-refute">{ru ? `Опровергают: ${refuteCount}` : `Refute: ${refuteCount}`}</span>
          </div>
        </div>

        <dl className="hero-verdict-kpis">
          <div>
            <dt>{ru ? "Загружено" : "Loaded"}</dt>
            <dd>
              {simulation
                ? <>{loadedCount}<span className="kpi-delta"> → {displayedSummary.fetchedSourceCount ?? loadedCount}</span></>
                : loadedCount}
            </dd>
          </div>
          <div>
            <dt>{ru ? "Цитаты" : "Quotes"}</dt>
            <dd>
              {simulation
                ? <>{validFragmentCount}<span className="kpi-delta"> → {displayedSummary.validatedFragmentCount ?? validFragmentCount}</span></>
                : validFragmentCount}
            </dd>
          </div>
          <div>
            <dt title={t("summaryExplanation")}>{ru ? "Группы с аргументами" : "Argument groups"}</dt>
            <dd>
              {simulation
                ? <>{summary.independentSourceCount}<span className="kpi-delta"> → {displayedSummary.independentSourceCount}</span></>
                : summary.independentSourceCount}
            </dd>
          </div>
        </dl>
        <p className="hero-grouping-note">{t("summaryExplanation")}</p>
      </aside>
    </section>

    {actionMessage && <p className="message action-error" role="alert">{actionMessage}</p>}

    {/* Critical run failures stay visible immediately; non-fatal limits expand on demand */}
    {isFailedRun && analysis.errors.length > 0 && (
      <section className="warnings error-ledger" role="alert">
        <span className="ledger-tag">{ru ? "КРИТИЧЕСКАЯ ОШИБКА" : "CRITICAL ERROR"}</span>
        <div>{analysis.errors.map((item, index) => <p key={`${item}:${index}`}>{translateMessage(item)}</p>)}</div>
      </section>
    )}

    {reasonsOpen && (
      <section className="reasons-panel" aria-label={ru ? "Причины исключений и ограничения" : "Exclusion reasons and limits"}>
        {projection.excludedPages.length > 0 && (
          <div className="reasons-block">
            <strong>{ru ? `Исключённые страницы (${projection.excludedPages.length})` : `Excluded pages (${projection.excludedPages.length})`}</strong>
            <ul>
              {projection.excludedPages.map((item) => (
                <li key={item.id}>
                  <b>{item.title}</b>{item.domain ? ` (${item.domain})` : ""}: {translateMessage(item.reason)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!isFailedRun && analysis.errors.length > 0 && (
          <div className="reasons-block is-error">
            <strong>{ru ? "Ошибки загрузки / модели" : "Retrieval / model errors"}</strong>
            <ul>{analysis.errors.map((item, index) => <li key={`${item}:${index}`}>{translateMessage(item)}</li>)}</ul>
          </div>
        )}
        {analysis.warnings.length > 0 && (
          <div className="reasons-block">
            <strong>{ru ? "Замечания запуска" : "Run notes"}</strong>
            <ul>{analysis.warnings.map((item, index) => <li key={`${item}:${index}`}>{translateMessage(item)}</li>)}</ul>
          </div>
        )}
      </section>
    )}

    {/* Section C: Active What-If Counterfactual Banner (supports multi-group exclusion) */}
    {simulation && (
      <section className="whatif-banner" role="region" aria-label={ru ? "Сценарий без выбранных групп источников" : "Counterfactual scenario"}>
        <div className="whatif-banner-main">
          <div className="whatif-kicker-row">
            <span className="whatif-pill">
              {ru
                ? `СЦЕНАРИЙ «БЕЗ ГРУПП» · ${simulation.clusterIds.length}`
                : `WHAT-IF SCENARIO · ${simulation.clusterIds.length} ${simulation.clusterIds.length === 1 ? "GROUP" : "GROUPS"}`}
            </span>
            <small>{ru ? "Временный пересчёт в браузере · сохранённый снимок, БД и экспорт не изменены · редактирование отключено" : "Temporary in-browser recalculation · saved snapshot, DB, and exports unchanged · editing disabled"}</small>
          </div>
          <div className="whatif-transition">
            <div>
              <span>{ru ? "Было" : "Baseline"}</span>
              <StatusBadge status={simulation.baseline.status}/>
              <em>{ru ? `групп с аргументами: ${simulation.baseline.independentSourceCount}` : `argument groups: ${simulation.baseline.independentSourceCount}`}</em>
            </div>
            <span className="whatif-arrow" aria-hidden="true">→</span>
            <div>
              <span>{ru ? "Без выбранных" : "Without selected"}</span>
              <StatusBadge status={simulation.withoutGroup.status}/>
              <em>{ru ? `групп с аргументами: ${simulation.withoutGroup.independentSourceCount}` : `argument groups: ${simulation.withoutGroup.independentSourceCount}`}</em>
            </div>
          </div>
          <div className="whatif-group-matrix" role="group" aria-label={ru ? "Переключение групп источников" : "Toggle publication groups"}>
            <span className="whatif-matrix-label">
              {ru ? "Группы с аргументами (нажмите, чтобы исключить или вернуть):" : "Argument groups (click to exclude or restore):"}
            </span>
            <div className="whatif-chip-row">
              {(argumentGroups.length > 0 ? argumentGroups : simulation.clusterIds.map((cid) => {
                const single = simulateWithoutSourceGroup(analysis, cid);
                const lead = single?.excludedSources[0];
                return {
                  clusterId: cid,
                  domain: lead?.domain ?? cid,
                  title: lead?.title ?? lead?.domain ?? cid,
                  sourceCount: single?.excludedSources.length ?? 1,
                  hasPrimary: Boolean(single?.excludedSources.some((s) => s.sourceKind === "primary")),
                  supports: 0,
                  refutes: 0,
                };
              })).map((group) => {
                const isExcluded = excludedClusterSet.has(group.clusterId);
                const tone = group.supports > 0 && group.refutes > 0 ? "mixed" : group.supports > 0 ? "supports" : group.refutes > 0 ? "refutes" : "neutral";
                return (
                  <button
                    key={group.clusterId}
                    type="button"
                    className={`whatif-chip ${isExcluded ? "is-excluded" : "is-included"}`}
                    aria-pressed={isExcluded}
                    onClick={() => toggleExcludeGroup(group.clusterId)}
                    title={isExcluded
                      ? (ru ? `Вернуть группу: ${group.title}` : `Restore group: ${group.title}`)
                      : (ru ? `Исключить группу: ${group.title}` : `Exclude group: ${group.title}`)}
                  >
                    <i className={`whatif-tone-dot tone-${tone}`} aria-hidden="true"/>
                    <span>{group.domain}{group.sourceCount > 1 ? ` (×${group.sourceCount})` : ""}</span>
                    {group.hasPrimary && <em className="whatif-primary-dot">{ru ? "перв." : "prim."}</em>}
                    <b aria-hidden="true">{isExcluded ? "+" : "×"}</b>
                  </button>
                );
              })}
              {sensitivity.secondaryClusterIds.length > 0 && !sensitivity.secondaryClusterIds.every((cid) => excludedClusterSet.has(cid)) && (
                <button type="button" className="whatif-chip is-preset" onClick={excludeSecondaryGroups}>
                  {ru ? "+ Исключить все вторичные" : "+ Exclude all secondary"}
                </button>
              )}
            </div>
          </div>
          <p className="whatif-impact">
            {ru
              ? `Временно исключено публикаций: ${simulation.excludedSources.length} (${simulation.excludedSources.map((s) => s.title ?? s.domain).join(", ")}) и аргументов: ${simulation.excludedArgumentEdgeIds.length}. `
              : `Temporarily excluding ${simulation.excludedSources.length} ${simulation.excludedSources.length === 1 ? "publication" : "publications"} (${simulation.excludedSources.map((s) => s.title ?? s.domain).join(", ")}) and ${simulation.excludedArgumentEdgeIds.length} ${simulation.excludedArgumentEdgeIds.length === 1 ? "argument" : "arguments"}. `}
            {simulation.remainingArguments.length > 0
              ? (ru
                  ? `Остаются аргументы: ${simulation.remainingArguments.map((a) => `${a.sourceTitle ?? a.sourceDomain} (${label(a.relationType)})`).join("; ")}.`
                  : `Remaining argument(s): ${simulation.remainingArguments.map((a) => `${a.sourceTitle ?? a.sourceDomain} (${label(a.relationType)})`).join("; ")}.`)
              : (ru
                  ? "После исключения выбранных групп не остаётся ни одной подтверждённой цитаты — статус переходит в «Недостаточно данных»."
                  : "No validated quotations remain without the excluded groups—the evidence state becomes Insufficient.")}
          </p>
        </div>
        <button type="button" className="cobalt-action is-solid" onClick={() => setExcludedClusterIds([])}>
          {ru ? "Вернуть всё" : "Restore all"}
        </button>
      </section>
    )}

    {/* Section B: Compact Switcher Ribbon (domain + relation only, no quote repetition) */}
    {projection.visibleArguments.length > 0 && (
      <nav className="argument-switcher" aria-label={ru ? "Выбор аргумента" : "Switch argument"}>
        {projection.visibleArguments.map((arg) => {
          const isSelected = selected?.kind === "edge" && selected.id === arg.edge.id;
          const isExcluded = excludedSourceIds.has(arg.source.id);
          return (
            <button
              key={arg.edge.id}
              type="button"
              className={`switcher-chip ${isSelected ? "is-selected" : ""} ${isExcluded ? "is-scenario-excluded" : ""}`}
              aria-pressed={isSelected}
              onClick={() => setSelected({ kind: "edge", id: arg.edge.id })}
            >
              <span className="switcher-idx">{String(arg.index).padStart(2, "0")}</span>
              <strong>{arg.source.domain}</strong>
              <RelationBadge relation={arg.edge.relationType} manual={arg.edge.createdBy === "manual"}/>
              {arg.isDuplicateCopy && <small className="switcher-copy">{ru ? "копия" : "copy"}</small>}
            </button>
          );
        })}
      </nav>
    )}

    <div className="studio-grid">
      <div className="studio-main">
        <div className="studio-bar">
          <div className="segmented" role="tablist" aria-label={t("viewControls")}>
            <button role="tab" aria-selected={view === "route"} className={view === "route" ? "selected" : ""} onClick={() => setView("route")}>{ru ? "Маршрут" : "Route"}</button>
            <button role="tab" aria-selected={view === "table"} className={view === "table" ? "selected" : ""} onClick={() => setView("table")}>{t("tableView")}</button>
            <button role="tab" aria-selected={view === "graph"} className={view === "graph" ? "selected" : ""} onClick={() => setView("graph")}>{t("graphView")}</button>
          </div>
          <div className="studio-chips">
            <button type="button" className={`filter-chip ${primaryOnly ? "active" : ""}`} aria-pressed={primaryOnly} onClick={() => setPrimaryOnly((value) => !value)}>{t("primarySourcesOnly")}</button>
            <button type="button" className={`filter-chip ${collapseDuplicates ? "active" : ""}`} aria-pressed={collapseDuplicates} onClick={() => setCollapseDuplicates((value) => !value)}>{t("collapseDuplicates")}</button>
            <button type="button" className={`filter-chip ${hideContext ? "active" : ""}`} aria-pressed={hideContext} onClick={() => setHideContext((value) => !value)}>{t("hideContext")}</button>
            <button type="button" className={`filter-chip ${showUncertain ? "active" : ""}`} aria-pressed={showUncertain} onClick={() => setShowUncertain((value) => !value)}>{t("showUncertain")}</button>
            <button type="button" className={`filter-chip ${typesOpen ? "active" : ""}`} aria-expanded={typesOpen} onClick={() => setTypesOpen((value) => !value)}>{t("typesRelations")} ({activeTypeCount}/{filterTypeKeys.length})</button>
            {projection.isFiltered && (
              <button type="button" className="filter-chip is-reset" onClick={resetFilters}>{ru ? "Сбросить" : "Reset"}</button>
            )}
          </div>
        </div>

        {typesOpen && (
          <div className="type-drawer">
            {filterTypeKeys.map((value) => (
              <label className="check" key={value}>
                <input type="checkbox" checked={filters.has(value)} onChange={() => toggleType(value)}/>
                <span>{label(value)}</span>
              </label>
            ))}
          </div>
        )}

        {view === "route" ? (
          <EvidenceMap
            analysis={analysis}
            projection={projection}
            selected={selected}
            onSelect={setSelected}
            onResetFilters={resetFilters}
            excludedSourceIds={excludedSourceIds}
            excludedClusterIds={excludedClusterSet}
            onToggleExcludeGroup={toggleExcludeGroup}
          />
        ) : view === "table" ? (
          <EvidenceTable
            analysis={projection.visibleAnalysis}
            selected={selected}
            onSelect={(id) => setSelected({ kind: "edge", id })}
            emptyBecauseOfFilters={projection.emptyBecauseOfFilters}
            onResetFilters={resetFilters}
            excludedSourceIds={excludedSourceIds}
          />
        ) : (
          <ProvenanceGraph
            analysis={projection.visibleAnalysis}
            selected={selected}
            onSelect={setSelected}
            excludedSourceIds={excludedSourceIds}
          />
        )}
      </div>

      <DetailDrawer
        analysis={analysis}
        visibleArguments={projection.visibleArguments}
        node={selectedNode}
        edge={selectedEdge}
        onSelect={setSelected}
        onOpenSnapshot={canOpenSnapshot ? () => setSnapshotOpen(true) : undefined}
        onToggleExcludeGroup={toggleExcludeGroup}
        excludedClusterIds={excludedClusterSet}
        citedSourceIds={citedSourceIds}
        whatIfActive={Boolean(simulation)}
        publicDemoMode={publicDemoMode}
        onCorrect={correct}
        onRevert={revert}
        busy={mutatingEdge}
      />
    </div>

    <CompactSourcesList
      analysis={analysis}
      excludedPages={projection.excludedPages}
      excludedSourceIds={excludedSourceIds}
      excludedClusterIds={excludedClusterSet}
      citedSourceIds={citedSourceIds}
      onSelectEdge={(edgeId) => setSelected({ kind: "edge", id: edgeId })}
      onToggleExcludeGroup={toggleExcludeGroup}
    />

    <CollapsibleRunReport
      analysis={analysis}
      hasManualEdits={hasManualEdits}
      publicDemoMode={publicDemoMode}
      onResetDemo={analysis.id.startsWith("demo:") && !publicDemoMode ? () => resetOrCopyDemo("reset") : undefined}
      onCopyDemo={analysis.id.startsWith("demo:") && !publicDemoMode ? () => resetOrCopyDemo("copy") : undefined}
    />

    <SnapshotModal
      open={snapshotOpen}
      source={selectedSource}
      fragment={selectedFragment}
      passageReview={analysis.nodes.find((node) => node.type === "EVIDENCE_FRAGMENT" && node.id === selectedFragment?.id)?.metadata.passageReview}
      onClose={() => setSnapshotOpen(false)}
    />
  </div>;
}

export function GraphShareView({ analysis, publicDemoMode = false }: { analysis: Analysis; publicDemoMode?: boolean }) {
  const { language, status, t } = useLanguage();
  const ru = language === "ru";
  const projection = useMemo(
    () => projectWorkspace(analysis, { primaryOnly: false, collapseDuplicates: false, hideContext: false, showUncertain: true, enabledTypes: defaultFilterSet() }),
    [analysis],
  );
  const [selected, setSelected] = useState<Selection>(() => resolveSelection(null, projection));
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [excludedClusterIds, setExcludedClusterIds] = useState<string[]>([]);
  const simulation = useMemo(
    () => excludedClusterIds.length ? simulateWithoutSourceGroups(analysis, excludedClusterIds) : null,
    [analysis, excludedClusterIds],
  );
  const excludedClusterSet = useMemo(() => new Set(simulation?.clusterIds ?? []), [simulation]);
  const excludedSourceIds = useMemo(() => new Set(simulation?.excludedSourceIds ?? []), [simulation]);
  const citedSourceIds = useMemo(
    () => new Set([
      ...analysis.nodes.filter((n) => n.metadata?.discoveredViaCitationHop === true).map((n) => n.id),
      ...analysis.edges.filter((e) => e.relationType === "CITES").map((e) => e.toNodeId),
    ]),
    [analysis.nodes, analysis.edges],
  );
  const toggleExcludeGroup = (sourceIdOrClusterId: string) => {
    const preview = simulateWithoutSourceGroup(analysis, sourceIdOrClusterId);
    if (!preview) return;
    setExcludedClusterIds((current) =>
      current.includes(preview.clusterId)
        ? current.filter((cid) => cid !== preview.clusterId)
        : [...current, preview.clusterId],
    );
  };
  const selectedNode = selected?.kind === "node" ? analysis.nodes.find((node) => node.id === selected.id) : null;
  const selectedEdge = selected?.kind === "edge" ? analysis.edges.find((edge) => edge.id === selected.id) : null;
  const selectedFragment = selectedEdge?.evidenceFragmentId
    ? analysis.fragments.find((f) => f.id === selectedEdge.evidenceFragmentId) ?? null
    : selectedNode?.type === "EVIDENCE_FRAGMENT"
      ? analysis.fragments.find((f) => f.id === selectedNode.id) ?? null
      : null;
  const selectedSource = selectedFragment ? analysis.sources.find((s) => s.id === selectedFragment.sourceId) ?? null : null;

  return <div className="graph-page">
    <header className="page-heading graph-page-heading">
      <div><h1>{t("graphPageTitle")}</h1><p>{t("graphPageLede")}</p></div>
      <div><StatusBadge status={simulation ? simulation.withoutGroup.status : analysis.evidenceSummary?.status}/><Link href={`/analyses/${encodeURIComponent(analysis.id)}`}>{t("openAnalysis")} →</Link></div>
    </header>
    <section className="graph-claim"><span>{t("claimZone")}</span><h2>{analysis.confirmedClaim}</h2></section>
    {simulation && (
      <section className="whatif-banner" role="region" aria-label={ru ? "Сценарий без выбранных групп источников" : "Counterfactual scenario"}>
        <div className="whatif-banner-main">
          <div className="whatif-kicker-row">
            <span className="whatif-pill">{ru ? `СЦЕНАРИЙ «БЕЗ ГРУПП» · ${simulation.clusterIds.length}` : `WHAT-IF SCENARIO · ${simulation.clusterIds.length}`}</span>
            <small>{status(simulation.baseline.status)} → {status(simulation.withoutGroup.status)}</small>
          </div>
        </div>
        <button type="button" className="cobalt-action is-solid" onClick={() => setExcludedClusterIds([])}>
          {ru ? "Вернуть всё" : "Restore all"}
        </button>
      </section>
    )}
    <div className="graph-share-grid">
      <ProvenanceGraph analysis={analysis} selected={selected} onSelect={setSelected} excludedSourceIds={excludedSourceIds}/>
      <DetailDrawer
        analysis={analysis}
        visibleArguments={projection.visibleArguments}
        node={selectedNode}
        edge={selectedEdge}
        onSelect={setSelected}
        onOpenSnapshot={selectedSource && selectedFragment ? () => setSnapshotOpen(true) : undefined}
        onToggleExcludeGroup={toggleExcludeGroup}
        excludedClusterIds={excludedClusterSet}
        citedSourceIds={citedSourceIds}
        whatIfActive={Boolean(simulation)}
        publicDemoMode={publicDemoMode}
      />
    </div>
    <CompactSourcesList
      analysis={analysis}
      excludedPages={projection.excludedPages}
      excludedSourceIds={excludedSourceIds}
      excludedClusterIds={excludedClusterSet}
      citedSourceIds={citedSourceIds}
      onSelectEdge={(id) => setSelected({ kind: "edge", id })}
      onToggleExcludeGroup={toggleExcludeGroup}
    />
    <SnapshotModal
      open={snapshotOpen}
      source={selectedSource}
      fragment={selectedFragment}
      passageReview={analysis.nodes.find((node) => node.type === "EVIDENCE_FRAGMENT" && node.id === selectedFragment?.id)?.metadata.passageReview}
      onClose={() => setSnapshotOpen(false)}
    />
  </div>;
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
  const ru = language === "ru";
  const featured = instructionalDemoCase;
  const featuredRu = demoRu[featured.id];
  return <section className="demo-gallery">
    <div className="section-heading"><div><h2>{t("demoHeading")}</h2><p>{t("demoLede")}</p></div><span>{t("demos")}</span></div>
    <button className="featured-instructional-card" disabled={disabled} onClick={() => onLoad(featured)}>
      <div>
        <span className="featured-tag">{ru ? "УЧЕБНЫЙ ПРИМЕР · «БЕЗ ЭТОГО ИСТОЧНИКА»" : "INSTRUCTIONAL EXAMPLE · WHAT-IF DEMO"}</span>
        <strong>{ru ? (featuredRu?.title ?? featured.title) : featured.title}</strong>
        <p>
          {ru
            ? "3 вымышленные публикации → 2 группы → расхождение. Исключите группу из двух копий одним кликом и посмотрите, как перестраивается вывод."
            : "3 fictional notices → 2 groups → conflicting evidence. Exclude the 2-copy group in one click to see how the state recalculates."}
        </p>
      </div>
      <StatusBadge status={featured.status}/>
    </button>
    <div className="case-grid">
      {demoCases.map((item) => {
        const localized = language === "ru" ? demoRu[item.id] : null;
        return <button className="case-card" key={item.id} disabled={disabled} onClick={() => onLoad(item)}>
          <span>{localized?.category ?? item.category}</span>
          <strong>{localized?.title ?? item.title}</strong>
          <StatusBadge status={item.status}/>
        </button>;
      })}
    </div>
  </section>;
}

function FragmentExcerpt({
  fragment,
  claim,
  language,
}: {
  fragment: Analysis["fragments"][number];
  claim?: string;
  language: "en" | "ru";
}) {
  const ru = language === "ru";
  const prefix = fragment.prefix.trim();
  const suffix = fragment.suffix.trim();
  const crossLang = claim ? detectCrossLingualQuote(claim, fragment.exactText) : null;
  const distinctQuantifiers = claim ? extractDistinctQuantifiers(claim, fragment.exactText) : [];

  return <figure className="quote-microfilm">
    <figcaption>
      <span>
        {ru ? "ТОЧНАЯ ЦИТАТА В КОНТЕКСТЕ" : "EXACT QUOTE IN CONTEXT"}
        {crossLang && (
          <em className="quote-lang-chip">
            {ru ? `Оригинал (${crossLang.toUpperCase()})` : `Original (${crossLang.toUpperCase()})`}
          </em>
        )}
      </span>
      {fragment.position && <b>{fragment.position.start}–{fragment.position.end}</b>}
    </figcaption>
    <blockquote>
      {prefix && <span className="quote-context">…{prefix} </span>}
      <mark>{fragment.exactText}</mark>
      {suffix && <span className="quote-context"> {suffix}…</span>}
    </blockquote>
    {distinctQuantifiers.length > 0 && (
      <p className="quote-precision-note">
        {ru
          ? `Уточнение: числа (${distinctQuantifiers.join(", ")}) относятся к этому фрагменту и требуют отдельной сверки с общим тезисом.`
          : `Precision note: figures (${distinctQuantifiers.join(", ")}) belong to this excerpt rather than the general claim wording.`}
      </p>
    )}
  </figure>;
}

function DetailDrawer({
  analysis,
  visibleArguments,
  node,
  edge,
  onSelect,
  onOpenSnapshot,
  onToggleExcludeGroup,
  excludedClusterIds,
  citedSourceIds,
  whatIfActive = false,
  publicDemoMode = false,
  onCorrect,
  onRevert,
  busy = false,
}: {
  analysis: Analysis;
  visibleArguments: ReturnType<typeof projectWorkspace>["visibleArguments"];
  node: GraphNode | null | undefined;
  edge: GraphEdge | null | undefined;
  onSelect?: (item: Selection) => void;
  onOpenSnapshot?: () => void;
  onToggleExcludeGroup?: (sourceId: string) => void;
  excludedClusterIds?: Set<string>;
  citedSourceIds?: Set<string>;
  whatIfActive?: boolean;
  publicDemoMode?: boolean;
  onCorrect?: (relation: RelationType, note: string) => void;
  onRevert?: () => void;
  busy?: boolean;
}) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  const [relation, setRelation] = useState<RelationType>("SUPPORTS");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!edge) return;
    setRelation(evidenceRelations.includes(edge.relationType) ? edge.relationType : "SUPPORTS");
    setNote(edge.note ?? "");
  }, [edge?.id, edge?.relationType, edge?.note]);

  const fragment = edge?.evidenceFragmentId
    ? analysis.fragments.find((item) => item.id === edge.evidenceFragmentId)
    : node?.type === "EVIDENCE_FRAGMENT"
      ? analysis.fragments.find((item) => item.id === node.id)
      : null;
  const source = fragment
    ? analysis.sources.find((item) => item.id === fragment.sourceId)
    : typeof node?.metadata.sourceId === "string"
      ? analysis.sources.find((item) => item.id === node.metadata.sourceId)
      : null;

  const whatIfPreview = useMemo(
    () => source ? simulateWithoutSourceGroup(analysis, source.id) : null,
    [analysis, source],
  );
  const isThisGroupExcluded = Boolean(whatIfPreview && excludedClusterIds?.has(whatIfPreview.clusterId));
  const isCitedHop = Boolean(source && citedSourceIds?.has(source.id));
  const citationNeighbors = useMemo(() => {
    if (!source) return { citedBy: [] as Analysis["sources"], cites: [] as Analysis["sources"] };
    const sourcesById = new Map(analysis.sources.map((s) => [s.id, s]));
    const citedByIds = new Set<string>();
    const citesIds = new Set<string>();
    for (const e of analysis.edges) {
      if (e.relationType === "CITES") {
        if (e.toNodeId === source.id && sourcesById.has(e.fromNodeId)) citedByIds.add(e.fromNodeId);
        if (e.fromNodeId === source.id && sourcesById.has(e.toNodeId)) citesIds.add(e.toNodeId);
      }
    }
    return {
      citedBy: [...citedByIds].map((sid) => sourcesById.get(sid)!),
      cites: [...citesIds].map((sid) => sourcesById.get(sid)!),
    };
  }, [analysis.edges, analysis.sources, source]);

  const renderCitationLinks = (citationNeighbors.citedBy.length > 0 || citationNeighbors.cites.length > 0) && onSelect ? (
    <div className="drawer-lineage-links" aria-label={ru ? "Цепочка цитирования" : "Citation trail"}>
      <span>{ru ? "ЦЕПОЧКА ЦИТИРОВАНИЯ" : "CITATION TRAIL"}</span>
      {citationNeighbors.citedBy.map((parent) => (
        <button key={`from:${parent.id}`} type="button" className="lineage-jump-btn" onClick={() => onSelect({ kind: "node", id: parent.id })}>
          ← {ru ? "Найден по ссылке из:" : "Cited inside:"} <b>{parent.title ?? parent.domain}</b>
        </button>
      ))}
      {citationNeighbors.cites.map((target) => (
        <button key={`to:${target.id}`} type="button" className="lineage-jump-btn" onClick={() => onSelect({ kind: "node", id: target.id })}>
          → {ru ? "Ссылается на первоисточник:" : "Cites underlying source:"} <b>{target.title ?? target.domain}</b>
        </button>
      ))}
    </div>
  ) : null;

  const quickJump = onSelect && visibleArguments.length > 1 ? (
    <div className="drawer-jump" aria-label={ru ? "Быстрый переход по аргументам" : "Quick jump between visible arguments"}>
      {visibleArguments.map((item) => (
        <button
          key={item.edge.id}
          type="button"
          className={edge?.id === item.edge.id ? "active" : ""}
          onClick={() => onSelect({ kind: "edge", id: item.edge.id })}
        >
          <span>{String(item.index).padStart(2, "0")}</span>
          {label(item.edge.relationType)}
        </button>
      ))}
    </div>
  ) : null;

  if (!node && !edge) {
    return <aside className="detail-drawer empty"><span className="drawer-label">{t("inspect")}</span><h2>{t("inspectEmpty")}</h2><p>{t("inspectLede")}</p>{quickJump}</aside>;
  }

  const renderWhatIfControl = source && onToggleExcludeGroup && whatIfPreview && (
    <div className="drawer-whatif-box">
      <button
        type="button"
        className={isThisGroupExcluded ? "whatif-trigger is-active" : "whatif-trigger"}
        onClick={() => onToggleExcludeGroup(source.id)}
      >
        {isThisGroupExcluded
          ? (ru ? "Вернуть эту группу источников" : "Restore this source group")
          : (ru ? "Проверить без этого источника" : "Test without this source")}
      </button>
      <small>
        {ru
          ? `Исключит ${whatIfPreview.excludedSources.length} ${ruPlural(whatIfPreview.excludedSources.length, "публикацию", "публикации", "публикаций")} и ${whatIfPreview.excludedArgumentEdgeIds.length} ${ruPlural(whatIfPreview.excludedArgumentEdgeIds.length, "аргумент", "аргумента", "аргументов")}${whatIfPreview.excludedSources.length > 1 ? " (включая копии)" : ""}.`
          : `Excludes ${whatIfPreview.excludedSources.length} ${whatIfPreview.excludedSources.length === 1 ? "publication" : "publications"} and ${whatIfPreview.excludedArgumentEdgeIds.length} ${whatIfPreview.excludedArgumentEdgeIds.length === 1 ? "argument" : "arguments"}${whatIfPreview.excludedSources.length > 1 ? " (including copies)" : ""}.`}
      </small>
    </div>
  );

  if (node) {
    const provenanceSignals = [
      node.createdBy === "fixture" ? (ru ? "Запись из фикстуры" : "Fixture record") : node.createdBy === "manual" ? (ru ? "Исправлено вручную" : "Manually edited") : (ru ? "Извлечено автоматически" : "Automatically extracted"),
      ...(source ? [source.sourceKind === "unknown" ? (ru ? "Роль источника не установлена" : "Source role unknown") : (analysis.mode === "demo" ? (ru ? `Роль из фикстуры: ${label(source.sourceKind)}` : `Fixture role: ${label(source.sourceKind)}`) : (ru ? `Роль предложена моделью: ${label(source.sourceKind)}` : `Role suggested by model: ${label(source.sourceKind)}`))] : []),
      ...(isCitedHop ? [ru ? "Найден по ссылке из статьи ↗" : "Followed from article citation ↗"] : []),
      ...(fragment?.validationState === "valid" ? [ru ? "Цитата найдена в снимке" : "Quote found in snapshot"] : []),
    ];
    const displayNodeLabel = (node.type === "MISSING_EVIDENCE" || node.type === "COUNTERCLAIM")
      ? message(node.label)
      : node.label;
    return <aside className="detail-drawer">
      <div className="drawer-top"><span className="drawer-label">{label(node.type)}</span>{quickJump}</div>
      <h2>{displayNodeLabel}</h2>
      <ul className="signal-list">{provenanceSignals.map((sig) => <li key={sig} className="signal-pill">{sig}</li>)}</ul>
      {fragment && <FragmentExcerpt fragment={fragment} claim={analysis.confirmedClaim} language={language}/>}
      <div className="drawer-primary-actions">
        {onOpenSnapshot && fragment && <button type="button" className="cobalt-action is-solid" onClick={onOpenSnapshot}>{ru ? "Показать в снимке" : "View in snapshot"}</button>}
        {source && <a href={source.canonicalUrl} target="_blank" rel="noreferrer">{t("openSource")} ↗</a>}
      </div>
      {renderCitationLinks}
      {renderWhatIfControl}
      {source && <SourceMetaCompact source={source}/>}
    </aside>;
  }

  const proof = edge!.proof;
  const isManual = edge!.createdBy === "manual";
  const editPermission = canManuallyCorrectEdge(analysis, edge!);
  const canCorrect = Boolean(onCorrect && editPermission.allowed && !publicDemoMode);
  const allowedOptions = evidenceRelations.filter((rel) => canManuallyCorrectEdge(analysis, edge!, rel).allowed);

  const signals: Array<{ text: string; tone: "verified" | "neutral" | "manual" }> = [];
  if (fragment?.validationState === "valid") {
    const methodSuffix = fragment.matchMethod === "normalized_whitespace_case"
      ? (ru ? " (пробелы/регистр)" : " (ws/case)")
      : "";
    signals.push({ text: `${ru ? "Цитата найдена в снимке" : "Quote found in snapshot"}${methodSuffix}`, tone: "verified" });
  } else {
    signals.push({ text: ru ? "Без подтверждённой цитаты" : "No verified quote", tone: "neutral" });
  }
  if (source) {
    signals.push({
      text: analysis.mode === "demo"
        ? (ru ? `Роль из фикстуры: ${label(source.sourceKind)}` : `Fixture role: ${label(source.sourceKind)}`)
        : (ru ? `Роль предложена моделью: ${label(source.sourceKind)}` : `Role suggested by model: ${label(source.sourceKind)}`),
      tone: "neutral",
    });
  }
  if (isCitedHop) {
    signals.push({
      text: ru ? "Найден по ссылке из статьи ↗" : "Followed from article citation ↗",
      tone: "manual",
    });
  }
  const fromNode = analysis.nodes.find((item) => item.id === edge!.fromNodeId);
  const isSystemGap = !edge!.evidenceFragmentId && (edge!.relationType === "INSUFFICIENT" || fromNode?.type === "MISSING_EVIDENCE");
  signals.push({
    text: isManual
      ? (ru ? "Связь исправлена вручную" : "Relation corrected manually")
      : edge!.createdBy === "fixture"
        ? (ru ? "Связь задана в фикстуре" : "Relation from fixture")
        : isSystemGap
          ? (ru ? "Системная фиксация пробела" : "System gap record")
          : (ru ? "Связь предложена моделью" : "Relation suggested by model"),
    tone: isManual ? "manual" : "neutral",
  });

  return <aside className="detail-drawer">
    <div className="drawer-top"><span className="drawer-label">{t("relation")}</span>{quickJump}</div>
    <h2><RelationBadge relation={edge!.relationType} manual={isManual}/></h2>

    {isManual ? (
      <div className="manual-explanation-block">
        {edge!.note ? (
          <p className="manual-note-copy"><strong>{ru ? "Заметка правки:" : "Manual note:"}</strong> {edge!.note}</p>
        ) : (
          <p className="manual-note-copy">{ru ? "Связь изменена вручную без дополнительной заметки." : "Relation was manually overridden without an added note."}</p>
        )}
        {edge!.originalExplanation && (
          <p className="original-explanation-muted">
            <span>{ru ? `Исходное пояснение (${label(edge!.originalRelationType)}):` : `Original explanation (${label(edge!.originalRelationType)}):`}</span>{" "}
            {message(edge!.originalExplanation)}
          </p>
        )}
      </div>
    ) : (
      <p className="drawer-explanation">{message(edge!.explanation)}</p>
    )}

    {fragment && <FragmentExcerpt fragment={fragment} claim={analysis.confirmedClaim} language={language}/>}

    <ul className="signal-list">
      {signals.map((sig) => <li key={sig.text} className={`signal-pill is-${sig.tone}`}>{sig.text}</li>)}
    </ul>

    <div className="drawer-primary-actions">
      {onOpenSnapshot && fragment && (
        <button type="button" className="cobalt-action is-solid" onClick={onOpenSnapshot}>
          {ru ? "Показать в снимке" : "View in snapshot"}
        </button>
      )}
      {source && (
        <a href={source.canonicalUrl} target="_blank" rel="noreferrer">{t("openSource")} ↗</a>
      )}
    </div>

    {renderCitationLinks}

    {renderWhatIfControl}

    {source && <SourceMetaCompact source={source}/>}

    {proof?.temporalStatus === "post_event" && (
      <p className="warning-item">{ru ? "Ретроспективное доказательство: публикация вышла после проверяемого события." : "Retrospective evidence: published after the event being checked."}</p>
    )}

    <details className="drawer-details">
      <summary>{ru ? "Технические детали (хеш, координаты, версия)" : "Technical details (hash, offsets, version)"}</summary>
      <dl>
        <dt>{t("validation")}</dt><dd>{label(edge!.validationState)}</dd>
        {proof && <>
          <dt>{ru ? "Позиция в снимке" : "Snapshot offsets"}</dt>
          <dd>{proof.position.start}–{proof.position.end} · {ru ? "строки" : "lines"} {proof.position.startLine}–{proof.position.endLine}</dd>
          <dt>{ru ? "Временная корректность" : "Temporal status"}</dt>
          <dd>{proof.temporalStatus === "post_event" ? (ru ? "Опубликовано после события" : "Published after the event") : label(proof.temporalStatus)}</dd>
        </>}
        {source?.contentHash && <><dt>SHA-256</dt><dd><code className="hash-chip">{source.contentHash.slice(0, 24)}</code></dd></>}
        <dt>{ru ? "Версия конвейера" : "Pipeline version"}</dt><dd>{analysis.pipelineVersion}</dd>
        {edge!.originalRelationType && <><dt>{t("automaticValue")}</dt><dd>{label(edge!.originalRelationType)} ({label(edge!.originalCreatedBy ?? (analysis.mode === "demo" ? "fixture" : "automatic"))})</dd></>}
      </dl>
    </details>

    {canCorrect && (
      <details className="drawer-details" open={isManual}>
        <summary>{t("correction")}</summary>
        {whatIfActive ? (
          <p className="drawer-disabled-note">
            {ru ? "Редактирование отключено, пока активен сценарий «Без группы». Нажмите «Вернуть всё», чтобы внести правку." : "Manual editing is disabled while the what-if scenario is active. Restore all sources to edit."}
          </p>
        ) : (
          <div className="correction">
            <label htmlFor="relation">{t("correction")}</label>
            <select id="relation" value={relation} disabled={busy} onChange={(event) => setRelation(event.target.value as RelationType)}>
              {allowedOptions.map((item) => <option value={item} key={item}>{label(item)}</option>)}
            </select>
            <textarea aria-label={t("correctionNote")} placeholder={t("correctionNote")} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)}/>
            <div className="correction-actions">
              <button disabled={busy} onClick={() => onCorrect!(relation, note)}>{t("saveCorrection")}</button>
              {edge!.originalRelationType && onRevert && <button className="quiet" disabled={busy} onClick={onRevert}>{t("revertCorrection")}</button>}
            </div>
          </div>
        )}
      </details>
    )}
  </aside>;
}

function SourceMetaCompact({ source }: { source: Analysis["sources"][number] }) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  return <div className="source-detail">
    <span className="drawer-label">{t("source")}</span>
    <h3>{source.title ?? t("unknownSource")}</h3>
    <p>{source.domain} · {source.author ?? source.organization ?? t("unknownAuthor")} · {source.publishedAt ? formatDate(source.publishedAt, language) : t("unknownDate")}</p>
    {source.roleExplanation && <p className="source-role-inline"><strong>{label(source.sourceKind)}:</strong> {message(source.roleExplanation)}</p>}
    {source.summary && (
      <details className="source-summary-fold">
        <summary>{ru ? "Краткое содержание статьи (ориентир, не доказательство)" : "Article summary (orientation, not proof)"}</summary>
        <p>{source.summary}</p>
      </details>
    )}
  </div>;
}

function CompactSourcesList({
  analysis,
  excludedPages,
  excludedSourceIds,
  excludedClusterIds,
  citedSourceIds,
  onSelectEdge,
  onToggleExcludeGroup,
}: {
  analysis: Analysis;
  excludedPages: ReturnType<typeof projectWorkspace>["excludedPages"];
  excludedSourceIds: Set<string>;
  excludedClusterIds?: Set<string>;
  citedSourceIds?: Set<string>;
  onSelectEdge: (edgeId: string) => void;
  onToggleExcludeGroup?: (sourceId: string) => void;
}) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  if (!analysis.sources.length) return null;
  const excludedBySourceId = new Map(excludedPages.filter((p) => p.sourceId).map((p) => [p.sourceId!, p]));
  const { clusterBySourceId } = resolveSourceClusters(analysis);

  return <section className="compact-sources" aria-label={ru ? "Источники" : "Sources"}>
    <div className="section-heading">
      <div>
        <h2>{ru ? `Источники · ${analysis.sources.length}` : `Sources · ${analysis.sources.length}`}</h2>
        <p>{t("summaryBoundary")}</p>
      </div>
    </div>
    <ul className="compact-source-list">
      {analysis.sources.map((source, index) => {
        const fragment = analysis.fragments.find((item) => item.sourceId === source.id && item.validationState === "valid");
        const edge = fragment
          ? analysis.edges.find((item) => item.evidenceFragmentId === fragment.id && evidenceRelations.includes(item.relationType))
          : null;
        const excludedInfo = excludedBySourceId.get(source.id);
        const lineage = (analysis.sourceLineage ?? []).find((entry) => entry.sourceId === source.id);
        const clusterId = clusterBySourceId.get(source.id);
        const isScenarioExcluded = excludedSourceIds.has(source.id);
        const isGroupExcluded = Boolean(clusterId && excludedClusterIds?.has(clusterId));
        const isCitedHop = Boolean(citedSourceIds?.has(source.id));

        return <li key={source.id} className={`compact-source-row ${isScenarioExcluded ? "is-scenario-excluded" : ""}`}>
          <div className="compact-source-main">
            <span className="compact-source-idx">{String(index + 1).padStart(2, "0")}</span>
            <div className="compact-source-info">
              <div className="compact-source-meta">
                <span>{source.domain}</span>
                <span className={source.sourceKind === "primary" ? "is-primary-meta" : ""}>{label(source.sourceKind)}</span>
                {isCitedHop && <span className="route-hop-tag">{ru ? "ПО ССЫЛКЕ ↗" : "CITED ↗"}</span>}
                {lineage && (lineage.relation === "DUPLICATE" || lineage.relation === "REPRINT") && (
                  <span className="route-copy-tag">{label(lineage.relation)}</span>
                )}
              </div>
              <strong>{source.title ?? t("unknownSource")}</strong>
            </div>
            <div className="compact-source-outcome">
              {edge ? (
                <button type="button" className="outcome-select-btn" onClick={() => onSelectEdge(edge.id)}>
                  <RelationBadge relation={edge.relationType} manual={edge.createdBy === "manual"}/>
                </button>
              ) : (
                <span className="excluded-outcome-pill">
                  {excludedInfo ? message(excludedInfo.reason) : (ru ? "Без подтверждённой цитаты" : "No validated quote")}
                </span>
              )}
              {onToggleExcludeGroup && edge && (
                <button type="button" className="quiet small-action" onClick={() => onToggleExcludeGroup(source.id)}>
                  {isGroupExcluded ? (ru ? "Вернуть" : "Restore") : (ru ? "Без источника" : "Without")}
                </button>
              )}
              <a className="small-link" href={source.canonicalUrl} target="_blank" rel="noreferrer">{t("openSource")} ↗</a>
            </div>
          </div>
          {source.summary && (
            <details className="compact-source-summary">
              <summary>{ru ? "Показать краткое резюме статьи" : "Show article summary"}</summary>
              <p>{source.summary}</p>
            </details>
          )}
        </li>;
      })}
    </ul>
  </section>;
}

function CollapsibleRunReport({
  analysis,
  hasManualEdits,
  publicDemoMode,
  onResetDemo,
  onCopyDemo,
}: {
  analysis: Analysis;
  hasManualEdits: boolean;
  publicDemoMode: boolean;
  onResetDemo?: () => void;
  onCopyDemo?: () => void;
}) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  const versions = analysis.sourceVersions ?? [];
  const lineage = analysis.sourceLineage ?? [];
  const independence = analysis.independenceFindings ?? [];
  const report = analysis.runReport;
  const atomicCount = analysis.atomicClaims?.length ?? 1;
  const availableSourceIds = new Set(analysis.sources.filter((source) => source.availabilityState === "available").map((source) => source.id));
  const availableClusters = new Set(lineage.filter((item) => availableSourceIds.has(item.sourceId)).map((item) => item.clusterId)).size;
  const steps = report?.steps ?? analysis.events.map((event, index) => ({
    id: `legacy:${index}`, stage: event.stage, label: event.message, status: event.stage === "failed" ? "failed" as const : "completed" as const, durationMs: 0, detail: null, outcomeCode: undefined,
  }));
  const maxStepMs = Math.max(1, ...steps.map((step) => step.durationMs));
  const durationLabel = formatDuration(report?.durationMs, analysis.mode, language);

  return <details className="collapsible-audit">
    <summary className="collapsible-audit-summary">
      <div>
        <strong>{ru ? `Как прошла проверка · ${durationLabel}` : `How this run worked · ${durationLabel}`}</strong>
        <span>
          {report
            ? `${report.searchProvider} · ${report.modelProvider} · ${label(analysis.status)}`
            : label(analysis.status)}
        </span>
      </div>
      <span className="audit-chevron">{ru ? "Развернуть отчёт" : "Expand report"}</span>
    </summary>

    <div className="collapsible-audit-body">
      <div className="audit-meta-strip">
        <code>{analysis.reproducibility?.snapshotId ?? `analysis:${analysis.id}`}</code>
        {report?.searchQueries && report.searchQueries.length > 0 && (
          <span>{ru ? "Запрос:" : "Query:"} <b>{report.searchQueries.join(" | ")}</b></span>
        )}
        {report?.quoteMode && <span>{ru ? "Режим цитат:" : "Quote mode:"} <b>{label(report.quoteMode)}</b></span>}
        {!publicDemoMode && (onResetDemo || onCopyDemo) && (
          <div className="demo-audit-actions">
            {onCopyDemo && <button type="button" className="quiet small-action" onClick={onCopyDemo}>{ru ? "Копия для правок" : "Duplicate for editing"}</button>}
            {onResetDemo && hasManualEdits && <button type="button" className="quiet small-action" onClick={onResetDemo}>{ru ? "Сбросить правки демо" : "Reset demo edits"}</button>}
          </div>
        )}
      </div>

      <div className="audit-grid">
        <article>
          <span className="drawer-label">{ru ? "ДЕКОМПОЗИЦИЯ" : "DECOMPOSITION"}</span>
          <h3>{atomicCount} {ru ? ruPlural(atomicCount, "атомарный тезис", "атомарных тезиса", "атомарных тезисов") : atomicCount === 1 ? "atomic claim" : "atomic claims"}</h3>
          <ol>
            {(analysis.atomicClaims?.length ? analysis.atomicClaims : [{ id: "legacy", text: analysis.confirmedClaim, order: 0, selected: true }]).map((item) => (
              <li className={item.selected ? "selected" : ""} key={item.id}>
                <span>{String(item.order + 1).padStart(2, "0")}</span>
                <p>{item.text}</p>
                {item.selected && <b>{ru ? "выбран" : "selected"}</b>}
              </li>
            ))}
          </ol>
        </article>

        <article>
          <span className="drawer-label">{ru ? "ЭТАПЫ ЗАПУСКА" : "EXECUTION STEPS"}</span>
          <h3 className="run-heading">
            {report ? `${report.durationMs} ms` : (ru ? "Историческая запись" : "Legacy record")}
            <span className={`run-final status-${analysis.status}`}>{label(analysis.status)}</span>
          </h3>
          {report && (
            <dl>
              <div><dt>{ru ? "Поиск" : "Search"}</dt><dd>{report.searchProvider}</dd></div>
              <div><dt>{ru ? "Модель" : "Model"}</dt><dd>{report.modelProvider}</dd></div>
              <div><dt>{ru ? "Загружено / попыток" : "Fetched / attempts"}</dt><dd>{report.fetchedSources}/{report.fetchAttempts ?? report.requestedSources}</dd></div>
              <div><dt>{ru ? "Цитат подтверждено" : "Quotes validated"}</dt><dd>{report.validatedFragments}</dd></div>
            </dl>
          )}
          {report?.selectionNotes && report.selectionNotes.length > 0 && (
            <p className="audit-selection-note">{report.selectionNotes.map((note) => message(note)).join(" ")}</p>
          )}
          <ol className="run-steps">
            {steps.map((step) => (
              <li key={step.id}>
                <i className={`step-${step.status}`}/>
                <div className="step-copy">
                  <div>
                    {step.stage && <em className="step-stage">{label(step.stage)}</em>}
                    {step.outcomeCode && <code className="step-code">{label(step.outcomeCode)}</code>}
                    <span>{message(step.label)}</span>
                  </div>
                  {step.detail && <small>{message(step.detail)}</small>}
                  {step.durationMs > 0 && <div className="step-bar" aria-hidden="true"><span style={{ width: `${Math.max(4, (step.durationMs / maxStepMs) * 100)}%` }}/></div>}
                </div>
                <b>{step.durationMs} ms</b>
              </li>
            ))}
          </ol>
        </article>

        <article>
          <span className="drawer-label">{ru ? "ВЕРСИИ И ГРУППЫ" : "VERSIONS & GROUPS"}</span>
          <h3>
            {availableClusters} {ru ? ruPlural(availableClusters, "группа публикаций", "группы публикаций", "групп публикаций") : availableClusters === 1 ? "publication group" : "publication groups"}
          </h3>
          <p className="audit-cluster-caption">
            {ru
              ? `Всего загружено групп: ${availableClusters}; с аргументами «за/против»: ${analysis.evidenceSummary?.independentSourceCount ?? 0}.`
              : `Total loaded groups: ${availableClusters}; with support/refute arguments: ${analysis.evidenceSummary?.independentSourceCount ?? 0}.`}
          </p>
          <div className="version-list">
            {analysis.sources.map((source) => {
              const version = versions.find((item) => item.sourceId === source.id);
              const origin = lineage.find((item) => item.sourceId === source.id);
              return <div key={source.id}>
                <strong>{source.title ?? source.domain}</strong>
                <span>{label(origin?.relation ?? source.sourceKind)} · {version ? label(version.changeState) : t("noSnapshot")}</span>
                <code>{version?.contentHash.slice(0, 16) ?? t("hashUnavailable")}</code>
              </div>;
            })}
            {independence.map((finding, index) => (
              <div key={`${finding.type}:${index}`}>
                <strong>{label(finding.type)}</strong>
                <span>{finding.sourceIds.length} {ru ? ruPlural(finding.sourceIds.length, "источник в цепочке", "источника в цепочке", "источников в цепочке") : finding.sourceIds.length === 1 ? "source in chain" : "sources in chain"}</span>
                <p>{message(finding.explanation)}</p>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>
  </details>;
}
