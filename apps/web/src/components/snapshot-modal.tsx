"use client";

import { useEffect, useRef } from "react";
import type { EvidenceFragment, Source } from "@claim/core";
import { useLanguage } from "./i18n";

type Props = {
  open: boolean;
  source: Source | null | undefined;
  fragment: EvidenceFragment | null | undefined;
  onClose: () => void;
};

export function SnapshotModal({ open, source, fragment, onClose }: Props) {
  const { language, label, t } = useLanguage();
  const ru = language === "ru";
  const closeRef = useRef<HTMLButtonElement>(null);
  const markRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      markRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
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
  const hasRange = Boolean(
    text && pos && pos.start >= 0 && pos.end > pos.start && pos.end <= text.length,
  );
  const before = hasRange ? text.slice(0, pos!.start) : "";
  const matched = hasRange ? text.slice(pos!.start, pos!.end) : "";
  const after = hasRange ? text.slice(pos!.end) : "";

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
          {!text ? (
            <div className="snapshot-missing">
              <strong>{ru ? "Текст снимка отсутствует" : "Saved snapshot text is unavailable"}</strong>
              <p>
                {ru
                  ? "Для этого источника сохранённый текст страницы недоступен (источник не загрузился или снимок был сохранён без полного текста)."
                  : "No saved readable text is stored for this source (either retrieval failed or this record was saved without snapshot text)."}
              </p>
            </div>
          ) : hasRange ? (
            <p className="snapshot-text">
              {before}
              <mark ref={markRef} className="snapshot-highlight">{matched}</mark>
              {after}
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
