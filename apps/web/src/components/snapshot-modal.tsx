"use client";

import { useEffect, useRef } from "react";
import type { EvidenceFragment, Source } from "@claim/core";
import { z } from "zod";
import { useLanguage } from "./i18n";

type Props = {
  open: boolean;
  source: Source | null | undefined;
  fragment: EvidenceFragment | null | undefined;
  passageReview?: unknown;
  onClose: () => void;
};

const reviewRelation = z.enum(["SUPPORTS", "REFUTES", "ADDS_CONTEXT", "INSUFFICIENT", "unavailable"]);
const contextReview = z.object({
  reviewed: reviewRelation,
  context: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive(), relation: reviewRelation }),
});

export function SnapshotModal({ open, source, fragment, passageReview, onClose }: Props) {
  const { language, label, t } = useLanguage();
  const ru = language === "ru";
  const closeRef = useRef<HTMLButtonElement>(null);
  const markRef = useRef<HTMLElement>(null);
  const contextRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      if (contextRef.current) {
        contextRef.current.scrollIntoView({ block: "start", behavior: "auto" });
      } else {
        markRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
      }
      closeRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const text = source?.readableText ?? "";
  const pos = fragment?.position ?? null;
  const range = pos && Number.isInteger(pos.start) && Number.isInteger(pos.end)
    && pos.start >= 0 && pos.end > pos.start && pos.end <= text.length ? pos : null;
  const matched = range ? text.slice(range.start, range.end) : "";
  const parsedReview = contextReview.safeParse(passageReview);
  const review = parsedReview.success ? parsedReview.data : null;
  const checkedContext = review && range && fragment && source?.id === fragment.sourceId && matched === fragment.exactText
    && review.context.start <= range.start && review.context.end >= range.end && review.context.end <= text.length
    ? review.context : null;

  const reviewLabel = (relation: z.infer<typeof reviewRelation>) => relation === "unavailable"
    ? (ru ? "Проверка недоступна" : "Check unavailable")
    : label(relation);

  const matchBadge = fragment?.matchMethod === "indexed_passage"
    ? (ru ? "Выбран пронумерованный отрывок" : "Indexed passage match")
    : fragment?.matchMethod === "normalized_whitespace_case"
      ? (ru ? "Совпадение с нормализацией пробелов и регистра" : "Whitespace/case normalized match")
      : (ru ? "Буквальное совпадение в снимке" : "Literal snapshot match");

  return (
    <div
      className="snapshot-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="snapshot-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="snapshot-dialog-title"
      >
        <header className="snapshot-dialog-head">
          <div>
            <span className="drawer-label">{ru ? "СОХРАНЁННЫЙ СНИМОК СТРАНИЦЫ · БЕЗ СЕТЕВОГО ЗАПРОСА" : "SAVED PAGE SNAPSHOT · NO NETWORK FETCH"}</span>
            <h2 id="snapshot-dialog-title">{source?.title ?? t("unknownSource")}</h2>
            <div className="snapshot-meta-row">
              {source?.domain && <span>{source.domain}</span>}
              {source?.sourceKind && <span>{label(source.sourceKind)}</span>}
              {pos && <code>{pos.start}–{pos.end} · {ru ? "строки" : "lines"} {pos.startLine}–{pos.endLine}</code>}
              {source?.contentHash && <code className="hash-chip">sha256:{source.contentHash.slice(0, 16)}</code>}
            </div>
          </div>
          <button ref={closeRef} type="button" className="quiet" onClick={onClose}>
            {ru ? "Закрыть (Esc)" : "Close (Esc)"}
          </button>
        </header>

        <div className="snapshot-dialog-subbar">
          <span className="signal-pill is-verified">{matchBadge}</span>
          {source?.canonicalUrl && (
            <a href={source.canonicalUrl} target="_blank" rel="noreferrer">
              {t("openSource")} ↗
            </a>
          )}
        </div>

        <div className="snapshot-body" tabIndex={0}>
          {checkedContext && range && review && (
            <section ref={contextRef} className="snapshot-context" aria-labelledby="snapshot-context-title">
              <h3 id="snapshot-context-title">{ru ? "Проверка контекста" : "Context check"}</h3>
              <dl className="snapshot-context-ratings">
                <div><dt>{ru ? "Цитата отдельно" : "Quotation alone"}</dt><dd>{reviewLabel(review.reviewed)}</dd></div>
                <div><dt>{ru ? "Цитата с контекстом" : "Quotation in context"}</dt><dd>{reviewLabel(checkedContext.relation)}</dd></div>
              </dl>
              <p className="snapshot-context-note">
                {ru
                  ? "Оценка контекста показана для справки. Вердикт рассчитывается по доказательным связям."
                  : "The context assessment is for reference. The verdict is based on the evidence relations."}
              </p>
              <code className="snapshot-context-range">{checkedContext.start}–{checkedContext.end} · UTF-16</code>
              <p className="snapshot-text">
                {text.slice(checkedContext.start, range.start)}
                <mark className="snapshot-highlight">{matched}</mark>
                {text.slice(range.end, checkedContext.end)}
              </p>
            </section>
          )}
          {!text ? (
            <div className="snapshot-missing">
              <strong>{ru ? "Текст снимка отсутствует" : "Saved snapshot text is unavailable"}</strong>
              <p>
                {ru
                  ? "Для этого источника сохранённый текст страницы недоступен (источник не загрузился или снимок был сохранён без полного текста)."
                  : "No saved readable text is stored for this source (either retrieval failed or this record was saved without snapshot text)."}
              </p>
            </div>
          ) : range ? (
            <p className="snapshot-text">
              {text.slice(0, range.start)}
              <mark ref={markRef} className="snapshot-highlight">{matched}</mark>
              {text.slice(range.end)}
            </p>
          ) : (
            <>
              <p className="snapshot-notice">
                {ru
                  ? "Точные координаты фрагмента в этом снимке не заданы. Ниже показан полный сохранённый текст."
                  : "Exact character coordinates are not recorded for this fragment. The full saved text is shown below."}
              </p>
              <p className="snapshot-text">{text}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
