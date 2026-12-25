"use client";

import { resolveSourceClusters, type Analysis } from "@claim/core";
import type { Selection } from "@/lib/workspace-projection";
import { RelationBadge } from "./status";
import { useLanguage } from "./i18n";

type Props = {
  analysis: Analysis;
  selected?: Selection;
  onSelect: (edgeId: string) => void;
  emptyBecauseOfFilters?: boolean;
  onResetFilters?: () => void;
  excludedSourceIds?: Set<string>;
};

export function EvidenceTable({
  analysis,
  selected,
  onSelect,
  emptyBecauseOfFilters = false,
  onResetFilters,
  excludedSourceIds,
}: Props) {
  const { t, label, language } = useLanguage();
  const ru = language === "ru";
  const fragment = new Map(analysis.fragments.map((item) => [item.id, item]));
  const sources = new Map(analysis.sources.map((item) => [item.id, item]));
  const { clusterBySourceId, sourceIdsByCluster } = resolveSourceClusters(analysis);

  return (
    <section className="table-panel" aria-label={t("tableTitle")}>
      <div className="table-heading">
        <strong>{t("tableTitle")}</strong>
        <span>{t("tableHelp")}</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t("source")}</th>
              <th>{t("role")}</th>
              <th>{t("relation")}</th>
              <th>{ru ? "Группа публикаций" : "Publication group"}</th>
              <th>{t("fragment")}</th>
              <th>{ru ? "Проверка и авторство" : "Verification & origin"}</th>
            </tr>
          </thead>
          <tbody>
            {analysis.edges.length === 0 ? (
              <tr>
                <td className="table-empty" colSpan={6}>
                  {emptyBecauseOfFilters ? (
                    <div className="table-empty-filter">
                      <p>{ru ? "Активные фильтры скрыли все связи." : "Active filters hide all visible relations."}</p>
                      {onResetFilters && (
                        <button type="button" onClick={onResetFilters}>
                          {ru ? "Сбросить фильтры" : "Reset filters"}
                        </button>
                      )}
                    </div>
                  ) : (
                    t("graphNoEvidenceText")
                  )}
                </td>
              </tr>
            ) : (
              analysis.edges.map((edge) => {
                const current = fragment.get(edge.evidenceFragmentId ?? "");
                const source = sources.get(current?.sourceId ?? "") ?? sources.get(edge.fromNodeId) ?? sources.get(edge.toNodeId);
                const isSelected = selected?.kind === "edge" && selected.id === edge.id;
                const isExcluded = Boolean(source && excludedSourceIds?.has(source.id));
                const clusterId = source ? clusterBySourceId.get(source.id) : undefined;
                const clusterSize = clusterId ? (sourceIdsByCluster.get(clusterId)?.length ?? 1) : 1;
                const groupLabel = edge.relationType === "DERIVED_FROM" || edge.relationType === "DUPLICATES"
                  ? t("derived")
                  : clusterSize > 1
                    ? (ru ? `Общая группа (${clusterSize})` : `Shared group (${clusterSize})`)
                    : (ru ? "Отдельная группа" : "Distinct group");

                const originSignal = edge.createdBy === "manual"
                  ? (ru ? "Исправлено вручную" : "Manually corrected")
                  : edge.createdBy === "fixture"
                    ? (ru ? "Из фикстуры" : "From fixture")
                    : (ru ? "Предложено моделью" : "Suggested by model");
                const quoteSignal = current?.validationState === "valid"
                  ? (ru ? "Цитата найдена в снимке" : "Quote found in snapshot")
                  : (ru ? "Без подтверждённой цитаты" : "No verified quote");

                return (
                  <tr
                    key={edge.id}
                    tabIndex={0}
                    aria-selected={isSelected}
                    className={`${isSelected ? "is-selected" : ""} ${isExcluded ? "is-scenario-excluded" : ""}`}
                    onClick={() => onSelect(edge.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(edge.id);
                      }
                    }}
                  >
                    <td>
                      {source?.canonicalUrl ? (
                        <a href={source.canonicalUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
                          {source.title ?? t("unknownSource")}
                          <span className="external" aria-label={t("opensNewTab")}>↗</span>
                        </a>
                      ) : (
                        <span>{source?.title ?? t("unknownSource")}</span>
                      )}
                      {isExcluded && <span className="table-excluded-pill">{ru ? "Исключено в сценарии" : "Excluded in scenario"}</span>}
                    </td>
                    <td>{label(source?.sourceKind)}</td>
                    <td><RelationBadge relation={edge.relationType} manual={edge.createdBy === "manual"} /></td>
                    <td>{groupLabel}</td>
                    <td>{current?.exactText ?? t("noValidFragment")}</td>
                    <td>
                      <span className="table-verify-line">{quoteSignal}</span>
                      <small className="table-origin-line">{originSignal}</small>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
