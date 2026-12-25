"use client";
import type { EvidenceStatus } from "@claim/core";
import { useLanguage } from "./i18n";

export function StatusBadge({ status }: { status: EvidenceStatus | null | undefined }) {
  const value = status ?? "INSUFFICIENT";
  const { status: label } = useLanguage();
  return <span className={`status status-${value.toLowerCase()}`}><span aria-hidden="true">●</span> {label(value)}</span>;
}

export function RelationBadge({ relation, manual = false }: { relation: string; manual?: boolean }) {
  const { label, language } = useLanguage();
  return <span className={`relation relation-${relation.toLowerCase()}`}>{label(relation)}{manual ? language === "ru" ? " · ВРУЧНУЮ" : " · MANUAL" : ""}</span>;
}
