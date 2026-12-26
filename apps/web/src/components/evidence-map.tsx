"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "@claim/core";
import {
  focusedEvidenceTrail,
  type ProjectedArgument,
  type Selection,
  type WorkspaceProjection,
} from "@/lib/workspace-projection";
import { RelationBadge, StatusBadge } from "./status";
import { useLanguage } from "./i18n";

type Connector = {
  id: string;
  edgeId: string;
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  relation: string;
  tone: "supports" | "refutes" | "context" | "neutral" | "quotes";
  active: boolean;
  dimmed: boolean;
  excluded: boolean;
};

type Props = {
  analysis: Analysis;
  projection: WorkspaceProjection;
  selected: Selection;
  onSelect: (item: Selection) => void;
  onResetFilters: () => void;
  excludedSourceIds: Set<string>;
  excludedClusterIds?: Set<string>;
  onToggleExcludeGroup?: (sourceId: string) => void;
};

function relationTone(relation: string): Connector["tone"] {
  if (relation === "SUPPORTS") return "supports";
  if (relation === "REFUTES" || relation === "CONTRADICTS") return "refutes";
  if (relation === "ADDS_CONTEXT") return "context";
  if (relation === "QUOTES") return "quotes";
  return "neutral";
}

function cubicPath(x1: number, y1: number, x2: number, y2: number) {
  const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function detectCrossLingual(claim: string, quote: string): "en" | "ru" | null {
  const claimIsRu = /\p{Script=Cyrillic}/u.test(claim);
  const quoteIsRu = /\p{Script=Cyrillic}/u.test(quote);
  const quoteHasLatin = /[A-Za-z]{4,}/.test(quote);
  if (claimIsRu && !quoteIsRu && quoteHasLatin) return "en";
  if (!claimIsRu && quoteIsRu) return "ru";
  return null;
}

export function EvidenceMap({
  analysis,
  projection,
  selected,
  onSelect,
  onResetFilters,
  excludedSourceIds,
  excludedClusterIds,
  onToggleExcludeGroup,
}: Props) {
  const { label, language, message, t } = useLanguage();
  const ru = language === "ru";
  const [hovered, setHovered] = useState<Selection>(null);
  const [excludedOpen, setExcludedOpen] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const claimRef = useRef<HTMLButtonElement>(null);
  const sourceRefs = useRef<Map<string, HTMLElement>>(new Map());
  const fragmentRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [connectors, setConnectors] = useState<Connector[]>([]);

  const claimNode = useMemo(
    () => projection.visibleNodes.find((n) => n.type === "CLAIM") ?? analysis.nodes.find((n) => n.type === "CLAIM") ?? null,
    [projection.visibleNodes, analysis.nodes],
  );
  const missingNode = useMemo(
    () => projection.visibleNodes.find((n) => n.type === "MISSING_EVIDENCE") ?? null,
    [projection.visibleNodes],
  );
  const missingEdge = useMemo(
    () => missingNode ? projection.visibleEdges.find((e) => e.fromNodeId === missingNode.id) ?? null : null,
    [missingNode, projection.visibleEdges],
  );
  const citedBySourceMap = useMemo(() => {
    const sourcesById = new Map(analysis.sources.map((s) => [s.id, s]));
    const map = new Map<string, { id: string; domain: string; title: string }>();
    for (const edge of analysis.edges) {
      if (edge.relationType === "CITES") {
        const citing = sourcesById.get(edge.fromNodeId);
        if (citing && !map.has(edge.toNodeId)) {
          map.set(edge.toNodeId, { id: citing.id, domain: citing.domain, title: citing.title ?? citing.domain });
        }
      }
    }
    for (const node of analysis.nodes) {
      if (node.metadata?.discoveredViaCitationHop === true && typeof node.metadata?.citedBySourceId === "string" && !map.has(node.id)) {
        const citing = sourcesById.get(node.metadata.citedBySourceId);
        if (citing) {
          map.set(node.id, { id: citing.id, domain: citing.domain, title: citing.title ?? citing.domain });
        }
      }
    }
    return map;
  }, [analysis.nodes, analysis.edges, analysis.sources]);
  const citedSourceIds = useMemo(
    () => new Set([
      ...analysis.nodes.filter((n) => n.metadata?.discoveredViaCitationHop === true).map((n) => n.id),
      ...analysis.edges.filter((e) => e.relationType === "CITES").map((e) => e.toNodeId),
    ]),
    [analysis.nodes, analysis.edges],
  );

  const focus = hovered ?? selected;
  const trail = useMemo(
    () => focusedEvidenceTrail(focus, projection.visibleNodes, projection.visibleEdges),
    [focus, projection.visibleNodes, projection.visibleEdges],
  );

  const measureConnectors = useMemo(
    () => () => {
      const stage = stageRef.current;
      const claimEl = claimRef.current;
      if (!stage || !claimEl) {
        setConnectors([]);
        return;
      }
      const stageRect = stage.getBoundingClientRect();
      if (stageRect.width < 680) {
        setSvgSize({ width: 0, height: 0 });
        setConnectors([]);
        return;
      }
      const claimRect = claimEl.getBoundingClientRect();
      const claimLeftX = claimRect.left - stageRect.left;
      const claimCenterY = claimRect.top - stageRect.top + claimRect.height / 2;

      const next: Connector[] = [];
      const rows = projection.visibleArguments;
      const spreadStep = rows.length > 1 ? Math.min(24, (claimRect.height * 0.58) / Math.max(1, rows.length - 1)) : 0;

      rows.forEach((arg, idx) => {
        const srcEl = sourceRefs.current.get(arg.edge.id);
        const fragEl = fragmentRefs.current.get(arg.edge.id);
        if (!srcEl || !fragEl) return;
        const srcRect = srcEl.getBoundingClientRect();
        const fragRect = fragEl.getBoundingClientRect();

        const sx = srcRect.right - stageRect.left;
        const sy = srcRect.top - stageRect.top + srcRect.height / 2;
        const fxLeft = fragRect.left - stageRect.left;
        const fxRight = fragRect.right - stageRect.left;
        const fy = fragRect.top - stageRect.top + fragRect.height / 2;
        const targetY = claimCenterY + (idx - (rows.length - 1) / 2) * spreadStep;

        const isExcluded = excludedSourceIds.has(arg.source.id);
        const quoteActive = Boolean(
          arg.quotesEdge && (selected?.kind === "edge" && selected.id === arg.quotesEdge.id || trail?.activeEdges.has(arg.quotesEdge.id)),
        );
        const argActive = selected?.kind === "edge" && selected.id === arg.edge.id || Boolean(trail?.activeEdges.has(arg.edge.id));
        const argDimmed = Boolean(trail && !trail.activeEdges.has(arg.edge.id));
        const quoteDimmed = Boolean(trail && arg.quotesEdge && !trail.activeEdges.has(arg.quotesEdge.id));

        if (arg.quotesEdge) {
          next.push({
            id: `conn:quote:${arg.edge.id}`,
            edgeId: arg.quotesEdge.id,
            d: cubicPath(sx, sy, fxLeft, fy),
            x1: sx, y1: sy, x2: fxLeft, y2: fy,
            relation: "QUOTES",
            tone: "quotes",
            active: quoteActive,
            dimmed: quoteDimmed,
            excluded: isExcluded,
          });
        }
        next.push({
          id: `conn:arg:${arg.edge.id}`,
          edgeId: arg.edge.id,
          d: cubicPath(fxRight, fy, claimLeftX, targetY),
          x1: fxRight, y1: fy, x2: claimLeftX, y2: targetY,
          relation: arg.edge.relationType,
          tone: relationTone(arg.edge.relationType),
          active: argActive,
          dimmed: argDimmed,
          excluded: isExcluded,
        });
      });

      setSvgSize({ width: stageRect.width, height: stageRect.height });
      setConnectors(next);
    },
    [projection.visibleArguments, selected, trail, excludedSourceIds],
  );

  useLayoutEffect(() => {
    measureConnectors();
  }, [measureConnectors]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureConnectors());
    observer.observe(stage);
    window.addEventListener("resize", measureConnectors);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureConnectors);
    };
  }, [measureConnectors]);

  const isRowHighlighted = (arg: ProjectedArgument) => {
    if (!trail) return false;
    return trail.activeEdges.has(arg.edge.id) || trail.activeNodes.has(arg.fragment.id) || trail.activeNodes.has(arg.source.id);
  };
  const isRowDimmed = (arg: ProjectedArgument) => {
    if (!trail) return false;
    return !trail.activeEdges.has(arg.edge.id) && !trail.activeNodes.has(arg.fragment.id) && !trail.activeNodes.has(arg.source.id);
  };

  return (
    <section className="route-map-panel" aria-label={ru ? "Маршрут доказательств" : "Evidence route map"}>
      <div className="route-map-head">
        <div>
          <strong>{ru ? "Маршрут доказательств" : "Evidence route"}</strong>
          <span>
            {ru
              ? `Показано аргументов: ${projection.visibleArguments.length} · исключено страниц: ${projection.excludedPages.length}`
              : `${projection.visibleArguments.length} visible ${projection.visibleArguments.length === 1 ? "argument" : "arguments"} · ${projection.excludedPages.length} excluded`}
          </span>
        </div>
        <div className="route-map-columns-hint" aria-hidden="true">
          <span>{ru ? "01 ПУБЛИКАЦИЯ" : "01 PUBLICATION"}</span>
          <span>{ru ? "02 ФРАГМЕНТ" : "02 FRAGMENT"}</span>
          <span>{ru ? "03 ТЕЗИС" : "03 CLAIM"}</span>
        </div>
      </div>

      {projection.emptyBecauseOfFilters ? (
        <div className="route-empty-filter" role="status">
          <strong>{ru ? "Текущие фильтры скрыли все аргументы" : "Current filters hide every argument"}</strong>
          <p>
            {ru
              ? "В сохранённом анализе есть проверенные цитаты, но выбранное сочетание фильтров их не показывает. Общая сводка анализа остаётся неизменной."
              : "Validated quotations exist in this analysis, but the active filter combination hides them. The full analysis summary remains unchanged."}
          </p>
          <button type="button" onClick={onResetFilters}>
            {ru ? "Сбросить фильтры" : "Reset filters"}
          </button>
        </div>
      ) : projection.visibleArguments.length === 0 ? (
        <div className="route-gap-stage">
          <div className="route-gap-card">
            <span className="drawer-label">{ru ? "ДОКАЗАТЕЛЬНЫЙ ПРОБЕЛ" : "EVIDENCE GAP"}</span>
            <strong>{missingNode ? message(missingNode.label) : t("graphNoEvidenceTitle")}</strong>
            <p>{missingEdge ? message(missingEdge.explanation) : t("graphNoEvidenceText")}</p>
          </div>
          {claimNode && (
            <button
              type="button"
              className={`route-claim-card ${selected?.kind === "node" && selected.id === claimNode.id ? "is-selected" : ""}`}
              onClick={() => onSelect({ kind: "node", id: claimNode.id })}
            >
              <span className="route-card-kicker">{t("claimZone")}</span>
              <strong lang={analysis.locale}>{claimNode.label}</strong>
              <StatusBadge status={analysis.evidenceSummary?.status} />
            </button>
          )}
        </div>
      ) : (
        <div className="route-stage" ref={stageRef}>
          {svgSize.width > 0 && svgSize.height > 0 && (
            <svg
              className="route-connectors"
              width={svgSize.width}
              height={svgSize.height}
              viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
              aria-hidden="true"
            >
              {connectors.map((conn) => (
                <g key={conn.id} className={`route-conn-group tone-${conn.tone} ${conn.active ? "is-active" : ""} ${conn.dimmed ? "is-dimmed" : ""} ${conn.excluded ? "is-excluded" : ""}`}>
                  <path d={conn.d} className={`route-conn tone-${conn.tone} ${conn.active ? "is-active" : ""} ${conn.dimmed ? "is-dimmed" : ""} ${conn.excluded ? "is-excluded" : ""}`} />
                  <circle cx={conn.x1} cy={conn.y1} r={conn.active ? 3.5 : 2.5} className="route-conn-dot" />
                  <circle cx={conn.x2} cy={conn.y2} r={conn.active ? 4 : 2.8} className="route-conn-dot" />
                </g>
              ))}
            </svg>
          )}

          <div className="route-rows">
            {projection.visibleArguments.map((arg) => {
              const isSelectedEdge = selected?.kind === "edge" && selected.id === arg.edge.id;
              const isSelectedSource = selected?.kind === "node" && selected.id === arg.source.id;
              const isSelectedFragment = selected?.kind === "node" && selected.id === arg.fragment.id;
              const rowActive = isRowHighlighted(arg);
              const rowDimmed = isRowDimmed(arg);
              const isExcluded = excludedSourceIds.has(arg.source.id);
              const isGroupExcluded = Boolean(excludedClusterIds?.has(arg.clusterId));
              const isCitedHop = citedSourceIds.has(arg.source.id);
              const citedBy = citedBySourceMap.get(arg.source.id) ?? null;
              const crossLang = detectCrossLingual(analysis.confirmedClaim, arg.fragment.exactText);

              return (
                <div
                  key={arg.edge.id}
                  className={`route-pair ${rowActive ? "is-trail" : ""} ${rowDimmed ? "is-dimmed" : ""} ${isExcluded ? "is-scenario-excluded" : ""}`}
                >
                  {/* Column 1: Publication */}
                  <button
                    ref={(el) => {
                      if (el) sourceRefs.current.set(arg.edge.id, el);
                      else sourceRefs.current.delete(arg.edge.id);
                    }}
                    type="button"
                    className={`route-node route-node-source kind-${arg.source.sourceKind} ${isSelectedSource ? "is-selected" : ""}`}
                    onMouseEnter={() => setHovered({ kind: "node", id: arg.source.id })}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onSelect({ kind: "node", id: arg.source.id })}
                  >
                    <div className="route-node-top">
                      <span className={`route-node-kicker ${arg.source.sourceKind === "primary" ? "is-primary" : ""}`}>
                        {String(arg.index).padStart(2, "0")} · {label(arg.source.sourceKind)}
                      </span>
                      {isCitedHop && (
                        <span className="route-hop-tag" title={citedBy ? (ru ? `Найден по ссылке из ${citedBy.title}` : `Followed from ${citedBy.title}`) : undefined}>
                          {citedBy
                            ? (ru ? `ИЗ ${citedBy.domain} ↗` : `FROM ${citedBy.domain} ↗`)
                            : (ru ? "ПО ССЫЛКЕ ↗" : "CITED ↗")}
                        </span>
                      )}
                      {arg.isDuplicateCopy && (
                        <span className="route-copy-tag">{ru ? "КОПИЯ В ГРУППЕ" : "GROUP COPY"}</span>
                      )}
                      {isExcluded && (
                        <span className="route-excluded-tag">{ru ? "ИСКЛЮЧЕНО" : "EXCLUDED"}</span>
                      )}
                    </div>
                    <strong className="route-node-title">{arg.source.title ?? arg.source.domain}</strong>
                    <span className="route-node-meta">
                      {arg.source.domain}
                      {arg.clusterSize > 1 ? ` · ${ru ? `группа: ${arg.clusterSize}` : `group: ${arg.clusterSize}`}` : ""}
                    </span>
                  </button>

                  {/* Column 2: Verified Fragment + Relation (valid non-nested button markup) */}
                  <article
                    ref={(el) => {
                      if (el) fragmentRefs.current.set(arg.edge.id, el);
                      else fragmentRefs.current.delete(arg.edge.id);
                    }}
                    className={`route-node route-node-fragment rel-${arg.edge.relationType.toLowerCase()} ${isSelectedEdge || isSelectedFragment ? "is-selected" : ""}`}
                    onMouseEnter={() => setHovered({ kind: "edge", id: arg.edge.id })}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <button
                      type="button"
                      className="route-node-body"
                      aria-pressed={isSelectedEdge || isSelectedFragment}
                      onClick={() => onSelect({ kind: "edge", id: arg.edge.id })}
                    >
                      <div className="route-node-top">
                        <RelationBadge relation={arg.edge.relationType} manual={arg.edge.createdBy === "manual"} />
                        <span className="route-verified-tag">
                          {crossLang
                            ? (ru ? `Оригинал (${crossLang.toUpperCase()}) · в снимке` : `Original (${crossLang.toUpperCase()}) · exact`)
                            : arg.fragment.matchMethod === "normalized_whitespace_case"
                              ? (ru ? "В снимке (пробелы/регистр)" : "In snapshot (ws/case)")
                              : (ru ? "В снимке дословно" : "Verbatim in snapshot")}
                        </span>
                      </div>
                      <p className="route-fragment-text">“{arg.fragment.exactText}”</p>
                    </button>
                    <div className="route-node-foot">
                      <span>{arg.source.domain}</span>
                      {onToggleExcludeGroup && (
                        <button
                          type="button"
                          className={`route-inline-whatif ${isGroupExcluded ? "is-excluded" : ""}`}
                          aria-pressed={isGroupExcluded}
                          onClick={() => onToggleExcludeGroup(arg.source.id)}
                        >
                          {isGroupExcluded
                            ? (ru ? "✓ Вернуть группу" : "✓ Restore group")
                            : (ru ? "Без этого источника" : "Without this source")}
                        </button>
                      )}
                    </div>
                  </article>
                </div>
              );
            })}
          </div>

          {/* Column 3: Checked Claim */}
          {claimNode && (
            <div className="route-claim-col">
              <button
                ref={claimRef}
                type="button"
                className={`route-claim-card ${selected?.kind === "node" && selected.id === claimNode.id ? "is-selected" : ""}`}
                onMouseEnter={() => setHovered({ kind: "node", id: claimNode.id })}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelect({ kind: "node", id: claimNode.id })}
              >
                <span className="route-card-kicker">{ru ? "ПРОВЕРЯЕМЫЙ ТЕЗИС" : "CHECKED CLAIM"}</span>
                <strong lang={analysis.locale}>{claimNode.label}</strong>
                <div className="route-claim-foot">
                  <StatusBadge status={analysis.evidenceSummary?.status} />
                  <small>{ru ? "Клик — обзор всех связей" : "Click for overview"}</small>
                </div>
              </button>
            </div>
          )}
        </div>
      )}

      {projection.excludedPages.length > 0 && (
        <div className="route-excluded-drawer">
          <button
            type="button"
            className="route-excluded-toggle"
            aria-expanded={excludedOpen}
            onClick={() => setExcludedOpen((value) => !value)}
          >
            <span>
              {ru ? `Исключены (${projection.excludedPages.length})` : `Excluded (${projection.excludedPages.length})`}
            </span>
            <small>
              {ru
                ? "Страницы без подтверждённой цитаты не влияют на сводку"
                : "Pages without a validated quote do not enter the summary"}
            </small>
            <b>{excludedOpen ? "▲" : "▼"}</b>
          </button>
          {excludedOpen && (
            <ul className="route-excluded-list">
              {projection.excludedPages.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    {item.domain && <span>{item.domain}</span>}
                  </div>
                  <p>{message(item.reason)}</p>
                  {item.url && (
                    <a href={item.url} target="_blank" rel="noreferrer">
                      {ru ? "Открыть" : "Open"} ↗
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
