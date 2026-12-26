"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import Link from "next/link";
import type { Analysis, GraphEdge, GraphNode } from "@claim/core";
import { focusedEvidenceTrail, type Selection } from "@/lib/workspace-projection";
import { RelationBadge } from "./status";
import { useLanguage } from "./i18n";

type Props = {
  analysis: Analysis;
  selected: Selection;
  onSelect: (item: Selection) => void;
  filters?: Set<string>;
  collapseDuplicates?: boolean;
  excludedSourceIds?: Set<string>;
};
type Point = { x: number; y: number };
type NodeBox = Point & { width: number; height: number; lines: string[]; footer: string | null; badge: string | null };
type DragState = { pointerId: number; start: Point; origin: Point; latest: Point };
type CurveGeometry = { d: string; mid: Point };

const sourceTypes = new Set(["PERSON", "ORGANIZATION", "PUBLICATION", "PRIMARY_SOURCE"]);
const evidenceTypes = new Set(["EVIDENCE_FRAGMENT", "MISSING_EVIDENCE", "COUNTERCLAIM"]);
const nodeWidth = 310;
const lineHeight = 20;
const maxNodeLines = 4;

function wrapText(value: string, limit = 29, maxLines = maxNodeLines) {
  const words = value.trim().split(/\s+/).flatMap((word) => word.length > limit ? (word.match(new RegExp(`.{1,${limit}}`, "g")) ?? [word]) : [word]);
  const lines: string[] = [];
  for (const word of words) {
    const current = lines.at(-1);
    if (!current || `${current} ${word}`.length > limit) {
      if (lines.length === maxLines) {
        lines[maxLines - 1] = `${lines[maxLines - 1]!.slice(0, Math.max(1, limit - 1)).trimEnd()}…`;
        break;
      }
      lines.push(word);
    } else {
      lines[lines.length - 1] = `${current} ${word}`;
    }
  }
  return lines.length ? lines : [value];
}

function nodeMeta(node: GraphNode, analysis: Analysis, language: "en" | "ru"): { footer: string | null; badge: string | null } {
  const ru = language === "ru";
  const sourceId = typeof node.metadata.sourceId === "string" ? node.metadata.sourceId : null;
  const source = sourceId ? analysis.sources.find((item) => item.id === sourceId) : null;
  if (node.type === "CLAIM") {
    const st = analysis.evidenceSummary?.status ?? "INSUFFICIENT";
    const total = (analysis.evidenceSummary?.supportingCount ?? 0) + (analysis.evidenceSummary?.refutingCount ?? 0);
    const localizedStatus = ru
      ? ({ SUPPORTED: "ПОДДЕРЖКА", REFUTED: "ОПРОВЕРЖЕНИЕ", MIXED: "РАСХОЖДЕНИЕ", INSUFFICIENT: "НЕТ ДАННЫХ" }[st] ?? st)
      : st;
    return {
      badge: localizedStatus,
      footer: ru ? `Проверено цитат: ${total}` : `${total} validated ${total === 1 ? "quote" : "quotes"}`,
    };
  }
  if (node.type === "PRIMARY_SOURCE" || node.type === "PUBLICATION") {
    const domain = source?.domain ?? (node.metadata.derived === true ? (ru ? "производная публикация" : "derived coverage") : null);
    const hasHash = Boolean(source?.contentHash);
    const lineage = (analysis.sourceLineage ?? []).find((entry) => entry.sourceId === node.id);
    const badge = lineage && (lineage.relation === "DUPLICATE" || lineage.relation === "REPRINT")
      ? (ru ? "КОПИЯ" : "COPY")
      : source?.sourceKind === "primary"
        ? (ru ? "ПЕРВИЧНЫЙ" : "PRIMARY")
        : source?.sourceKind === "secondary"
          ? (ru ? "ВТОРИЧНЫЙ" : "SECONDARY")
          : (ru ? "РОЛЬ НЕ ЯСНА" : "ROLE UNKNOWN");
    return {
      badge,
      footer: domain ? `${domain}${hasHash ? " · SHA-256" : ""}` : null,
    };
  }
  if (node.type === "EVIDENCE_FRAGMENT") {
    const frag = analysis.fragments.find((item) => item.id === node.id);
    const valid = frag?.validationState === "valid";
    return {
      badge: valid ? (ru ? "В СНИМКЕ" : "IN SNAPSHOT") : (ru ? "НЕ ПРОШЛА" : "INVALID"),
      footer: source?.domain ? `${source.domain} · ${frag?.position ? `${frag.position.start}–${frag.position.end}` : "snapshot"}` : null,
    };
  }
  if (node.type === "MISSING_EVIDENCE") {
    return {
      badge: ru ? "ПРОБЕЛ" : "GAP",
      footer: ru ? "Нет подтверждённой цитаты" : "No verified quote available",
    };
  }
  return { badge: ru ? "КОНТЕКСТ" : "CONTEXT", footer: null };
}

function measureColumn(items: GraphNode[], analysis: Analysis, language: "en" | "ru", localize: (v: string) => string, gap = 24) {
  const measured = items.map((node) => {
    const displayLabel = (node.type === "MISSING_EVIDENCE" || node.type === "COUNTERCLAIM") ? localize(node.label) : node.label;
    const lines = wrapText(displayLabel);
    const { footer, badge } = nodeMeta(node, analysis, language);
    const height = 48 + lines.length * lineHeight + (footer ? 30 : 12);
    return { node, lines, height, footer, badge };
  });
  const totalHeight = measured.reduce((sum, item, idx) => sum + item.height + (idx > 0 ? gap : 0), 0);
  return { measured, totalHeight };
}

function placeColumn(measured: ReturnType<typeof measureColumn>["measured"], x: number, startY: number, gap = 24) {
  const boxes = new Map<string, NodeBox>();
  let cursor = startY;
  for (const item of measured) {
    boxes.set(item.node.id, {
      x,
      y: cursor + item.height / 2,
      width: nodeWidth,
      height: item.height,
      lines: item.lines,
      footer: item.footer,
      badge: item.badge,
    });
    cursor += item.height + gap;
  }
  return boxes;
}

/**
 * Reading order: Publication (left) | Fragment (middle) | Claim (right),
 * while preserving underlying data direction of QUOTES (fragment -> source).
 */
function graphLayout(nodes: GraphNode[], analysis: Analysis, language: "en" | "ru", localize: (v: string) => string) {
  const sources = nodes.filter((node) => sourceTypes.has(node.type));
  const evidence = nodes.filter((node) => evidenceTypes.has(node.type));
  const claims = nodes.filter((node) => node.type === "CLAIM" || (!sourceTypes.has(node.type) && !evidenceTypes.has(node.type)));

  // Align fragments in the same row order as their sources
  const sourceOrder = new Map(sources.map((s, idx) => [s.id, idx]));
  const orderedEvidence = [...evidence].sort((a, b) => {
    const aSrc = typeof a.metadata?.sourceId === "string" ? (sourceOrder.get(a.metadata.sourceId) ?? 999) : 999;
    const bSrc = typeof b.metadata?.sourceId === "string" ? (sourceOrder.get(b.metadata.sourceId) ?? 999) : 999;
    return aSrc - bSrc;
  });

  const leftM = measureColumn(sources, analysis, language, localize);
  const middleM = measureColumn(orderedEvidence, analysis, language, localize);
  const rightM = measureColumn(claims, analysis, language, localize, 32);

  const hasSources = sources.length > 0;
  const hasEvidence = orderedEvidence.length > 0;
  const onlyGapEvidence = hasEvidence && orderedEvidence.every((node) => node.type === "MISSING_EVIDENCE");
  const colGap = 212;
  const colStep = nodeWidth + colGap;

  let nextCol = 0;
  const xSources = hasSources ? nextCol++ * colStep + nodeWidth / 2 : 0;
  const xEvidence = hasEvidence ? nextCol++ * colStep + nodeWidth / 2 : 0;
  const xClaim = nextCol++ * colStep + nodeWidth / 2;

  const maxColHeight = Math.max(leftM.totalHeight, middleM.totalHeight, rightM.totalHeight, 170);
  const topPad = 64;
  const startFor = (colHeight: number) => topPad + Math.max(0, (maxColHeight - colHeight) / 2);

  const boxes = new Map<string, NodeBox>([
    ...placeColumn(leftM.measured, xSources, startFor(leftM.totalHeight)),
    ...placeColumn(middleM.measured, xEvidence, startFor(middleM.totalHeight)),
    ...placeColumn(rightM.measured, xClaim, startFor(rightM.totalHeight), 32),
  ]);

  const activeCols = Math.max(1, nextCol);
  const contentWidth = activeCols * nodeWidth + (activeCols - 1) * colGap;
  const padX = 36;
  const padBottom = 40;
  const viewWidth = Math.max(740, contentWidth + padX * 2);
  const offsetX = (viewWidth - contentWidth) / 2;
  for (const box of boxes.values()) box.x += offsetX;
  const viewHeight = Math.max(360, topPad + maxColHeight + padBottom);

  return {
    boxes,
    viewWidth,
    viewHeight,
    zones: {
      xSources: xSources + offsetX,
      xEvidence: xEvidence + offsetX,
      xClaim: xClaim + offsetX,
      hasSources,
      hasEvidence,
      onlyGapEvidence,
    },
  };
}

function edgePoints(from: NodeBox, to: NodeBox) {
  const horizontal = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) * .35;
  if (horizontal) {
    const direction = to.x >= from.x ? 1 : -1;
    return {
      from: { x: from.x + direction * from.width / 2, y: from.y },
      to: { x: to.x - direction * to.width / 2, y: to.y },
      sameColumn: false,
    };
  }
  const direction = to.y >= from.y ? 1 : -1;
  return {
    from: { x: from.x, y: from.y + direction * from.height / 2 },
    to: { x: to.x, y: to.y - direction * to.height / 2 },
    sameColumn: true,
  };
}

function edgeCurve(from: Point, to: Point, sameColumn: boolean, offsetIndex = 0): CurveGeometry {
  if (sameColumn || Math.abs(to.x - from.x) < 40) {
    const bend = Math.max(48, Math.abs(to.y - from.y) * .38);
    const direction = to.y > from.y ? 1 : -1;
    const sweep = 72 + offsetIndex * 34;
    const cx1 = from.x - sweep; const cy1 = from.y + bend * direction;
    const cx2 = to.x - sweep; const cy2 = to.y - bend * direction;
    return {
      d: `M ${from.x} ${from.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${to.x} ${to.y}`,
      mid: { x: .125 * from.x + .375 * cx1 + .375 * cx2 + .125 * to.x, y: .125 * from.y + .375 * cy1 + .375 * cy2 + .125 * to.y },
    };
  }
  const direction = to.x > from.x ? 1 : -1;
  const bend = Math.max(46, Math.abs(to.x - from.x) * .42);
  const spreadY = offsetIndex === 0 ? 0 : (offsetIndex % 2 === 1 ? 1 : -1) * Math.ceil(offsetIndex / 2) * 30;
  const cx1 = from.x + bend * direction; const cy1 = from.y + spreadY;
  const cx2 = to.x - bend * direction; const cy2 = to.y + spreadY;
  return {
    d: `M ${from.x} ${from.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${to.x} ${to.y}`,
    mid: { x: .125 * from.x + .375 * cx1 + .375 * cx2 + .125 * to.x, y: .125 * from.y + .375 * cy1 + .375 * cy2 + .125 * to.y },
  };
}

function markerForRelation(relation: GraphEdge["relationType"]) {
  if (relation === "SUPPORTS") return "url(#arrow-supports)";
  if (relation === "REFUTES" || relation === "CONTRADICTS") return "url(#arrow-refutes)";
  if (relation === "QUOTES" || relation === "ADDS_CONTEXT") return "url(#arrow-cobalt)";
  if (relation === "INSUFFICIENT") return "url(#arrow-amber)";
  return "url(#arrow-neutral)";
}

function graphTransform(offset: Point, scale: number) {
  return `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`;
}

export function ProvenanceGraph({ analysis, selected, onSelect, filters, collapseDuplicates = false, excludedSourceIds }: Props) {
  const { label, language, message, t } = useLanguage();
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState<Selection>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  const dragRef = useRef<DragState | null>(null);
  const panFrameRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (panFrameRef.current !== null) cancelAnimationFrame(panFrameRef.current);
  }, []);

  const derivedNodeIds = useMemo(() => new Set([
    ...analysis.nodes.filter((node) => node.metadata.derived === true).map((node) => node.id),
    ...(analysis.sourceLineage ?? []).filter((entry) => entry.relation === "DUPLICATE" || entry.relation === "REPRINT").map((entry) => entry.sourceId),
  ]), [analysis.nodes, analysis.sourceLineage]);

  const nodes = useMemo(() => {
    if (!filters && !collapseDuplicates) return analysis.nodes;
    return analysis.nodes.filter((node) => {
      if (filters && !filters.has(node.type)) return false;
      if (collapseDuplicates) {
        if (derivedNodeIds.has(node.id)) return false;
        if (node.type === "EVIDENCE_FRAGMENT") {
          const sid = typeof node.metadata?.sourceId === "string" ? node.metadata.sourceId : null;
          if (sid && derivedNodeIds.has(sid)) return false;
        }
      }
      return true;
    });
  }, [analysis.nodes, filters, collapseDuplicates, derivedNodeIds]);

  const nodeIds = useMemo(() => new Set(nodes.map((node) => node.id)), [nodes]);
  const edges = useMemo(() => analysis.edges.filter((edge) => nodeIds.has(edge.fromNodeId) && nodeIds.has(edge.toNodeId) && (!filters || filters.has(edge.relationType))), [analysis.edges, nodeIds, filters]);
  const { boxes, viewWidth, viewHeight, zones } = useMemo(() => graphLayout(nodes, analysis, language, message), [nodes, analysis, language, message]);
  const canvasHeight = Math.min(700, Math.max(460, viewHeight + 36));
  const hasUnexplainedGap = analysis.fragments.length === 0 && analysis.edges.length === 0;
  const focus = hovered ?? selected;
  const trail = useMemo(() => focusedEvidenceTrail(focus, nodes, edges), [focus, nodes, edges]);

  const edgeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const edge of edges) counts.set(edge.relationType, (counts.get(edge.relationType) ?? 0) + 1);
    return counts;
  }, [edges]);

  const parallelIndexByEdge = useMemo(() => {
    const pairCount = new Map<string, number>();
    const map = new Map<string, number>();
    for (const edge of edges) {
      const pairKey = [edge.fromNodeId, edge.toNodeId].sort().join("::");
      const index = pairCount.get(pairKey) ?? 0;
      pairCount.set(pairKey, index + 1);
      map.set(edge.id, index);
    }
    return map;
  }, [edges]);

  function changeScale(delta: number) {
    setScale((value) => {
      const next = Math.round(Math.min(1.8, Math.max(.75, value + delta)) * 100) / 100;
      scaleRef.current = next;
      return next;
    });
  }

  function resetView() {
    const nextOffset = { x: 0, y: 0 };
    scaleRef.current = 1;
    offsetRef.current = nextOffset;
    setScale(1);
    setOffset(nextOffset);
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    changeScale(event.deltaY < 0 ? .12 : -.12);
  }

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as Element).closest(".graph-node, .edge")) return;
    event.preventDefault();
    const origin = offsetRef.current;
    dragRef.current = { pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin, latest: origin };
    event.currentTarget.classList.add("is-panning");
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.latest = { x: drag.origin.x + event.clientX - drag.start.x, y: drag.origin.y + event.clientY - drag.start.y };
    if (panFrameRef.current !== null) return;
    panFrameRef.current = requestAnimationFrame(() => {
      panFrameRef.current = null;
      const activeDrag = dragRef.current;
      if (!activeDrag || !svgRef.current) return;
      offsetRef.current = activeDrag.latest;
      svgRef.current.style.transform = graphTransform(activeDrag.latest, scaleRef.current);
    });
  }

  function stopPan(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (panFrameRef.current !== null) { cancelAnimationFrame(panFrameRef.current); panFrameRef.current = null; }
    offsetRef.current = drag.latest;
    if (svgRef.current) svgRef.current.style.transform = graphTransform(drag.latest, scaleRef.current);
    event.currentTarget.classList.remove("is-panning");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setOffset(drag.latest);
  }

  return <section className="graph-panel" aria-label={t("graphTitle")}>
    <div className="graph-toolbar">
      <div className="graph-toolbar-title">
        <strong>{t("graphTitle")}</strong>
        <span>{t("graphCounts", { nodes: nodes.length, edges: edges.length })}</span>
      </div>
      <div className="toolbar-actions">
        <button aria-label={t("zoomOut")} onClick={() => changeScale(-.15)}>−</button>
        <span className="zoom-readout">{Math.round(scale * 100)}%</span>
        <button aria-label={t("zoomIn")} onClick={() => changeScale(.15)}>+</button>
        <button onClick={resetView}>{t("fitGraph")}</button>
      </div>
    </div>
    <div className="graph-canvas" style={{ height: canvasHeight }} onWheel={handleWheel} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan}>
      <span className="canvas-watermark" aria-hidden="true">{language === "ru" ? "ПЕРЕТАСКИВАНИЕ · CTRL+КОЛЕСО · КЛИК ПО УЗЛУ" : "DRAG TO PAN · CTRL+WHEEL · CLICK ANY NODE"}</span>
      {hasUnexplainedGap && <div className="graph-empty-state" role="status" onPointerDown={(event) => event.stopPropagation()}><strong>{t("graphNoEvidenceTitle")}</strong><p>{t("graphNoEvidenceText")}</p><Link href={`/analyze?claim=${encodeURIComponent(analysis.confirmedClaim)}`}>{t("retryAnalysis")}<span aria-hidden="true">→</span></Link></div>}
      <svg ref={svgRef} viewBox={`0 0 ${viewWidth} ${viewHeight}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={t("graphHelp")} style={{ transform: graphTransform(offset, scale) }}>
        <defs>
          <marker id="arrow-supports" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#347452"/></marker>
          <marker id="arrow-refutes" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#9e3d3e"/></marker>
          <marker id="arrow-cobalt" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#2f63ac"/></marker>
          <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#80641d"/></marker>
          <marker id="arrow-neutral" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#6f6b61"/></marker>
          <filter id="node-shadow" x="-12%" y="-18%" width="124%" height="148%"><feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#181914" floodOpacity=".11"/></filter>
        </defs>
        {zones.hasSources && <text className="graph-zone" x={zones.xSources - nodeWidth / 2} y="34">{t("sourcesZone")}</text>}
        {zones.hasEvidence && <text className="graph-zone" x={zones.xEvidence - nodeWidth / 2} y="34">{zones.onlyGapEvidence ? (language === "ru" ? "ПРОБЕЛ В ДАННЫХ" : "EVIDENCE GAP") : t("evidenceZone")}</text>}
        <text className="graph-zone" x={zones.xClaim - nodeWidth / 2} y="34">{t("claimZone")}</text>
        {edges.map((edge) => {
          const fromBox = boxes.get(edge.fromNodeId); const toBox = boxes.get(edge.toNodeId);
          if (!fromBox || !toBox) return null;
          const points = edgePoints(fromBox, toBox);
          const curve = edgeCurve(points.from, points.to, points.sameColumn, parallelIndexByEdge.get(edge.id) ?? 0);
          const active = selected?.kind === "edge" && selected.id === edge.id;
          const inTrail = !trail || trail.activeEdges.has(edge.id);
          const textLabel = label(edge.relationType);
          const pillWidth = Math.max(82, Math.min(190, textLabel.length * 7.8 + 24));
          return <g
            key={edge.id}
            className={`edge edge-${edge.relationType.toLowerCase()} ${active ? "is-selected" : ""} ${trail && inTrail ? "is-trail" : ""} ${!inTrail ? "is-dimmed" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={`${textLabel}: ${message(edge.explanation)}`}
            onMouseEnter={() => setHovered({ kind: "edge", id: edge.id })}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelect({ kind: "edge", id: edge.id })}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect({ kind: "edge", id: edge.id }); } }}
          >
            <path className="edge-hit" d={curve.d}/>
            <path className="edge-line" d={curve.d} markerEnd={markerForRelation(edge.relationType)}/>
            <rect className="edge-pill" x={curve.mid.x - pillWidth / 2} y={curve.mid.y - 12} width={pillWidth} height="24" rx="2"/>
            <text x={curve.mid.x} y={curve.mid.y + 4} textAnchor="middle">{textLabel}</text>
          </g>;
        })}
        {nodes.map((node) => {
          const box = boxes.get(node.id); if (!box) return null;
          const left = box.x - box.width / 2;
          const top = box.y - box.height / 2;
          const active = selected?.kind === "node" && selected.id === node.id;
          const inTrail = !trail || trail.activeNodes.has(node.id);
          const nodeSourceId = typeof node.metadata?.sourceId === "string" ? node.metadata.sourceId : node.id;
          const scenarioExcluded = Boolean(excludedSourceIds?.has(nodeSourceId));
          const footerY = top + box.height - 12;
          return <g
            key={node.id}
            className={`graph-node node-${node.type.toLowerCase()} ${active ? "is-selected" : ""} ${trail && inTrail ? "is-trail" : ""} ${!inTrail || scenarioExcluded ? "is-dimmed" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={`${label(node.type)}: ${node.label}`}
            onMouseEnter={() => setHovered({ kind: "node", id: node.id })}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelect({ kind: "node", id: node.id })}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect({ kind: "node", id: node.id }); } }}
            filter="url(#node-shadow)"
          >
            {active && <rect className="node-halo" x={left - 5} y={top - 5} width={box.width + 10} height={box.height + 10} rx="6"/>}
            <rect className="node-card" x={left} y={top} width={box.width} height={box.height} rx="4"/>
            <rect className="node-accent" x={left} y={top} width="5" height={box.height} rx="1"/>
            <text x={left + 18} y={top + 22} className="node-type">{label(node.type)}</text>
            {box.badge && <text x={left + box.width - 14} y={top + 22} textAnchor="end" className="node-badge">{box.badge}</text>}
            <text x={left + 18} y={top + 48} className="node-label">{box.lines.map((line, index) => <tspan key={`${node.id}:${index}`} x={left + 18} dy={index === 0 ? 0 : lineHeight}>{line}</tspan>)}</text>
            {box.footer && <>
              <line className="node-divider" x1={left + 18} y1={footerY - 15} x2={left + box.width - 14} y2={footerY - 15}/>
              <text x={left + 18} y={footerY} className="node-footer">{box.footer.length > 36 ? `${box.footer.slice(0, 35)}…` : box.footer}</text>
            </>}
          </g>;
        })}
      </svg>
    </div>
    <p className="sr-only">{t("graphHelp")}</p>
    <div className="graph-legend">
      {(["QUOTES", "SUPPORTS", "REFUTES", "ADDS_CONTEXT", "DERIVED_FROM", "DUPLICATES", "INSUFFICIENT"] as const).map((rel) => {
        const count = edgeCounts.get(rel) ?? 0;
        return <span key={rel} className={`legend-item ${count === 0 ? "is-zero" : ""}`}><RelationBadge relation={rel}/>{count > 0 && <b>{count}</b>}</span>;
      })}
    </div>
  </section>;
}
