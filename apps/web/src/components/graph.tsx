"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import type { Analysis, GraphNode } from "@claim/core";
import { RelationBadge } from "./status";
import { useLanguage } from "./i18n";

type Selection = { kind: "node"; id: string } | { kind: "edge"; id: string } | null;
type Props = { analysis: Analysis; selected: Selection; onSelect: (item: Selection) => void; filters: Set<string>; collapseDuplicates: boolean };
type Point = { x: number; y: number };
type NodeBox = Point & { width: number; height: number; lines: string[] };
type DragState = { pointerId: number; start: Point; origin: Point; latest: Point };

const sourceTypes = new Set(["PERSON", "ORGANIZATION", "PUBLICATION", "PRIMARY_SOURCE"]);
const nodeWidth = 256;
const lineHeight = 18;

function wrapText(value: string, limit = 30) {
  const words = value.trim().split(/\s+/).flatMap((word) => word.length > limit ? (word.match(new RegExp(`.{1,${limit}}`, "g")) ?? [word]) : [word]);
  const lines: string[] = [];
  for (const word of words) {
    const current = lines.at(-1);
    if (!current || `${current} ${word}`.length > limit) lines.push(word);
    else lines[lines.length - 1] = `${current} ${word}`;
  }
  return lines.length ? lines : [value];
}

function layoutColumn(items: GraphNode[], x: number, start = 104, gap = 30) {
  const boxes = new Map<string, NodeBox>();
  let cursor = start;
  for (const node of items) {
    const lines = wrapText(node.label);
    const height = 48 + lines.length * lineHeight;
    boxes.set(node.id, { x, y: cursor + height / 2, width: nodeWidth, height, lines });
    cursor += height + gap;
  }
  return { boxes, end: cursor };
}

function graphLayout(nodes: GraphNode[]) {
  const sources = nodes.filter((node) => sourceTypes.has(node.type));
  const claims = nodes.filter((node) => node.type === "CLAIM" || (!sourceTypes.has(node.type) && !["EVIDENCE_FRAGMENT", "MISSING_EVIDENCE", "COUNTERCLAIM"].includes(node.type)));
  const evidence = nodes.filter((node) => ["EVIDENCE_FRAGMENT", "MISSING_EVIDENCE", "COUNTERCLAIM"].includes(node.type));
  const left = layoutColumn(sources, 180);
  const center = layoutColumn(claims, 620, 210, 40);
  const right = layoutColumn(evidence, 1060);
  return { boxes: new Map([...left.boxes, ...center.boxes, ...right.boxes]), height: Math.max(620, left.end + 28, center.end + 28, right.end + 28) };
}

function edgePoints(from: NodeBox, to: NodeBox) {
  const horizontal = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) * .35;
  if (horizontal) {
    const direction = to.x >= from.x ? 1 : -1;
    return {
      from: { x: from.x + direction * from.width / 2, y: from.y },
      to: { x: to.x - direction * to.width / 2, y: to.y },
    };
  }
  const direction = to.y >= from.y ? 1 : -1;
  return {
    from: { x: from.x, y: from.y + direction * from.height / 2 },
    to: { x: to.x, y: to.y - direction * to.height / 2 },
  };
}

function edgePath(from: Point, to: Point) {
  if (Math.abs(to.x - from.x) < 40) {
    const bend = Math.max(54, Math.abs(to.y - from.y) * .42);
    const direction = to.y > from.y ? 1 : -1;
    return `M ${from.x} ${from.y} C ${from.x + 70} ${from.y + bend * direction}, ${to.x + 70} ${to.y - bend * direction}, ${to.x} ${to.y}`;
  }
  const direction = to.x > from.x ? 1 : -1;
  const bend = Math.max(74, Math.abs(to.x - from.x) * .38);
  return `M ${from.x} ${from.y} C ${from.x + bend * direction} ${from.y}, ${to.x - bend * direction} ${to.y}, ${to.x} ${to.y}`;
}

function graphTransform(offset: Point, scale: number) {
  return "translate3d(" + offset.x + "px, " + offset.y + "px, 0) scale(" + scale + ")";
}

export function ProvenanceGraph({ analysis, selected, onSelect, filters, collapseDuplicates }: Props) {
  const { label, message, t } = useLanguage();
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);
  const dragRef = useRef<DragState | null>(null);
  const panFrameRef = useRef<number | null>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 720px)").matches) {
      const initialOffset = { x: -300, y: 0 };
      offsetRef.current = initialOffset;
      setOffset(initialOffset);
    }
    return () => {
      if (panFrameRef.current !== null) cancelAnimationFrame(panFrameRef.current);
    };
  }, []);
  const derivedNodeIds = useMemo(() => new Set([
    ...analysis.nodes.filter((node) => node.metadata.derived === true).map((node) => node.id),
    ...(analysis.sourceLineage ?? []).filter((entry) => entry.relation === "DUPLICATE" || entry.relation === "REPRINT").map((entry) => entry.sourceId),
  ]), [analysis.nodes, analysis.sourceLineage]);
  const nodes = useMemo(() => analysis.nodes.filter((node) => filters.has(node.type) && !(collapseDuplicates && derivedNodeIds.has(node.id))), [analysis.nodes, filters, collapseDuplicates, derivedNodeIds]);
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = analysis.edges.filter((edge) => nodeIds.has(edge.fromNodeId) && nodeIds.has(edge.toNodeId) && filters.has(edge.relationType));
  const { boxes, height } = graphLayout(nodes);
  const canvasHeight = Math.max(620, height);
  const hasUnexplainedGap = analysis.fragments.length === 0 && analysis.edges.length === 0;

  function changeScale(delta: number) {
    setScale((value) => {
      const next = Math.min(1.65, Math.max(.55, value + delta));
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

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as Element).closest(".graph-node, .edge")) return;
    event.preventDefault();
    const origin = offsetRef.current;
    dragRef.current = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin,
      latest: origin,
    };
    event.currentTarget.classList.add("is-panning");
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.latest = {
      x: drag.origin.x + event.clientX - drag.start.x,
      y: drag.origin.y + event.clientY - drag.start.y,
    };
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
    if (panFrameRef.current !== null) {
      cancelAnimationFrame(panFrameRef.current);
      panFrameRef.current = null;
    }
    offsetRef.current = drag.latest;
    if (svgRef.current) svgRef.current.style.transform = graphTransform(drag.latest, scaleRef.current);
    event.currentTarget.classList.remove("is-panning");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setOffset(drag.latest);
  }

  return <section className="graph-panel" aria-label={t("graphTitle")}>
    <div className="graph-toolbar"><div><strong>{t("graphTitle")}</strong><span>{t("graphCounts", { nodes: nodes.length, edges: edges.length })}</span></div><div className="toolbar-actions"><button aria-label={t("zoomIn")} onClick={() => changeScale(.15)}>+</button><button aria-label={t("zoomOut")} onClick={() => changeScale(-.15)}>−</button><button onClick={resetView}>{t("fitGraph")}</button></div></div>
    <div className="graph-canvas" style={{ height: canvasHeight }} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan}>
      {hasUnexplainedGap && <div className="graph-empty-state" role="status" onPointerDown={(event) => event.stopPropagation()}><strong>{t("graphNoEvidenceTitle")}</strong><p>{t("graphNoEvidenceText")}</p><Link href={`/analyze?claim=${encodeURIComponent(analysis.confirmedClaim)}`}>{t("retryAnalysis")}<span aria-hidden="true">→</span></Link></div>}
      <svg ref={svgRef} viewBox={`0 0 1240 ${height}`} role="img" aria-label={t("graphHelp")} style={{ transform: graphTransform(offset, scale) }}>
        <defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker><filter id="node-shadow" x="-15%" y="-25%" width="130%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="9" floodOpacity=".12"/></filter></defs>
        <text className="graph-zone" x="52" y="46">{t("sourcesZone")}</text><text className="graph-zone" x="492" y="46">{t("claimZone")}</text><text className="graph-zone" x="932" y="46">{t("evidenceZone")}</text>
        {edges.map((edge) => {
          const fromBox = boxes.get(edge.fromNodeId); const toBox = boxes.get(edge.toNodeId);
          if (!fromBox || !toBox) return null;
          const points = edgePoints(fromBox, toBox); const active = selected?.kind === "edge" && selected.id === edge.id;
          const labelX = (points.from.x + points.to.x) / 2 + (Math.abs(points.to.x - points.from.x) < 40 ? 54 : 0);
          return <g key={edge.id} className={`edge edge-${edge.relationType.toLowerCase()} ${active ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`${label(edge.relationType)}: ${message(edge.explanation)}`} onClick={() => onSelect({ kind: "edge", id: edge.id })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect({ kind: "edge", id: edge.id }); } }}><path d={edgePath(points.from, points.to)} markerEnd="url(#arrow)"/><text x={labelX} y={(points.from.y + points.to.y) / 2 - 9}>{label(edge.relationType)}</text></g>;
        })}
        {nodes.map((node) => {
          const box = boxes.get(node.id); if (!box) return null;
          const active = selected?.kind === "node" && selected.id === node.id;
          const labelTop = box.y - box.height / 2 + 24;
          return <g key={node.id} className={`graph-node node-${node.type.toLowerCase()} ${active ? "is-selected" : ""}`} role="button" tabIndex={0} aria-label={`${label(node.type)}: ${node.label}`} onClick={() => onSelect({ kind: "node", id: node.id })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect({ kind: "node", id: node.id }); } }} filter="url(#node-shadow)"><rect x={box.x - box.width / 2} y={box.y - box.height / 2} width={box.width} height={box.height} rx="12"/><text x={box.x - box.width / 2 + 18} y={labelTop} className="node-type">{label(node.type)}</text><text x={box.x - box.width / 2 + 18} y={labelTop + 26} className="node-label">{box.lines.map((line, index) => <tspan key={`${node.id}:${index}`} x={box.x - box.width / 2 + 18} dy={index === 0 ? 0 : lineHeight}>{line}</tspan>)}</text></g>;
        })}
      </svg>
    </div>
    <p className="sr-only">{t("graphHelp")}</p><div className="graph-legend"><RelationBadge relation="QUOTES"/><RelationBadge relation="SUPPORTS"/><RelationBadge relation="REFUTES"/><RelationBadge relation="ADDS_CONTEXT"/><RelationBadge relation="DERIVED_FROM"/><RelationBadge relation="INSUFFICIENT"/></div>
  </section>;
}
