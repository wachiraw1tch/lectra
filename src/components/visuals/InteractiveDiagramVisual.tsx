"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MousePointerClick } from "lucide-react";
import type { InteractiveDiagramVisualSpec } from "@/types/lesson";
import { cleanMathText, InlineRich } from "@/components/ui/RichText";

type Edge = { from: string; to: string; label: string };
type Rect = { x: number; y: number; w: number; h: number };

const LAYERS = ["top", "middle", "bottom"] as const;

/**
 * Defensively sanitizes diagram lane/layer labels so degenerate LLM output can never
 * turn a tier header into a wall of text:
 * - Hides the label completely if raw output exceeds 60 chars (degenerate runaway text).
 * - Strips anything after ":" or repeated dashes ("--", " - ").
 * - Truncates cleanly if still longer than 36 chars.
 */
function sanitizeLaneLabel(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = cleanMathText(raw).trim();
  if (!trimmed || trimmed.length > 60) return null;
  const cleaned = trimmed
    .split(/[:\n]|--|- -|\s-\s/)[0]
    .replace(/[-–—]+$/, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > 36 ? `${cleaned.slice(0, 35).trimEnd()}…` : cleaned;
}

function computeEdgeGeometry(a: Rect, b: Rect) {
  const ax = a.x + a.w / 2;
  const bx = b.x + b.w / 2;
  const sameRow = Math.abs(b.y + b.h / 2 - (a.y + a.h / 2)) < Math.max(a.h, b.h) * 0.6;

  if (sameRow) {
    const goingLeft = bx < ax;
    const x1 = goingLeft ? a.x : a.x + a.w;
    const x2 = goingLeft ? b.x + b.w : b.x;
    const y = a.y + a.h / 2;
    const gap = Math.abs(x2 - x1);
    const mx = (x1 + x2) / 2;

    if (gap >= 110) {
      return {
        d: `M ${x1} ${y} L ${x2} ${y}`,
        lx: mx,
        ly: y - 18,
      };
    }

    const topY = Math.min(a.y, b.y);
    const controlY = Math.max(18, topY - 34);
    return {
      d: `M ${ax} ${a.y} Q ${mx} ${controlY}, ${bx} ${b.y}`,
      lx: mx,
      ly: Math.max(14, (topY + controlY) / 2 - 4),
    };
  }

  const goingDown = b.y > a.y;
  const y1 = goingDown ? a.y + a.h : a.y;
  const y2 = goingDown ? b.y : b.y + b.h;
  const my = (y1 + y2) / 2;
  return {
    d: `M ${ax} ${y1} C ${ax} ${my}, ${bx} ${my}, ${bx} ${y2}`,
    lx: (ax + bx) / 2,
    ly: my,
  };
}

export function InteractiveDiagramVisual({ spec }: { spec: InteractiveDiagramVisualSpec }) {
  const [selected, setSelected] = useState<string>(spec.nodes[0].id);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });

  const edges: Edge[] = useMemo(
    () =>
      spec.nodes.flatMap((n) =>
        n.connectsTo.map((c) => ({ from: n.id, to: c.targetId, label: c.relationLabel })),
      ),
    [spec.nodes],
  );

  const measure = useCallback(() => {
    const c = containerRef.current;
    if (!c) return;
    const cb = c.getBoundingClientRect();
    const next: Record<string, Rect> = {};
    for (const [id, el] of Object.entries(nodeRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      next[id] = { x: r.left - cb.left, y: r.top - cb.top, w: r.width, h: r.height };
    }
    setRects(next);
    setSize({ w: cb.width, h: cb.height });
  }, []);

  useLayoutEffect(() => {
    measure();
    const c = containerRef.current;
    if (!c) return;
    const ro = new ResizeObserver(measure);
    ro.observe(c);
    return () => ro.disconnect();
  }, [measure]);

  const node = spec.nodes.find((n) => n.id === selected) ?? spec.nodes[0];
  const related = new Set<string>([node.id]);
  edges.forEach((e) => {
    if (e.from === node.id) related.add(e.to);
    if (e.to === node.id) related.add(e.from);
  });
  const incoming = edges.filter((e) => e.to === node.id);
  const labelOf = (id: string) => cleanMathText(spec.nodes.find((n) => n.id === id)?.label ?? id);

  const edgeRenderData = useMemo(() => {
    const list: {
      key: string;
      d: string;
      lx: number;
      ly: number;
      label: string;
      hot: boolean;
    }[] = [];

    edges.forEach((e, i) => {
      const a = rects[e.from];
      const b = rects[e.to];
      if (!a || !b) return;
      const geom = computeEdgeGeometry(a, b);
      const hot = e.from === node.id || e.to === node.id;
      list.push({
        key: `${e.from}-${e.to}-${i}`,
        d: geom.d,
        lx: geom.lx,
        ly: geom.ly,
        label: cleanMathText(e.label),
        hot,
      });
    });

    // De-collide nearby active edge label pills so arrows never overlap each other's text.
    const placed: { x: number; y: number }[] = [];
    for (const item of list) {
      if (!item.hot || !item.label) continue;
      for (const prev of placed) {
        if (Math.abs(item.lx - prev.x) < 108 && Math.abs(item.ly - prev.y) < 32) {
          item.ly = prev.y + 32;
        }
      }
      placed.push({ x: item.lx, y: item.ly });
    }

    return list;
  }, [edges, rects, node.id]);

  return (
    <div className="space-y-5">
      <div
        ref={containerRef}
        className="lectra-stage-grid relative space-y-16 overflow-hidden rounded-2xl border border-[var(--border-subtle)] px-6 py-9"
      >
        {/* Subtle top-right interaction hint */}
        <div className="lectra-no-print pointer-events-none absolute right-4 top-3.5 z-10 hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] print:hidden sm:inline-flex">
          <MousePointerClick size={12} style={{ color: "var(--accent)" }} />
          Click any node to inspect
        </div>

        {/* Arrow layer sits cleanly behind node boxes */}
        <svg className="pointer-events-none absolute inset-0 z-0" width={size.w} height={size.h}>
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
            </marker>
          </defs>
          {edgeRenderData.map((e) => (
            <g
              key={e.key}
              style={{
                color: e.hot ? "var(--diagram-edge-hot)" : "var(--diagram-edge-idle)",
                transition: "color .2s",
              }}
            >
              <motion.path
                d={e.d}
                fill="none"
                stroke="currentColor"
                strokeWidth={e.hot ? 2.2 : 1.3}
                strokeDasharray={e.hot ? "0" : "4 4"}
                markerEnd="url(#arrow)"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.65 }}
              />
            </g>
          ))}
        </svg>

        {/* Active edge pills float cleanly above arrows with opaque theme-aware backdrop */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {edgeRenderData.map(
            (e) =>
              e.hot &&
              e.label && (
                <span
                  key={`lbl-${e.key}`}
                  style={{
                    left: e.lx,
                    top: e.ly,
                    backgroundColor: "var(--diagram-pill-bg)",
                    borderColor: "var(--diagram-pill-border)",
                    color: "var(--diagram-pill-text)",
                    boxShadow: "var(--diagram-pill-shadow)",
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-3 py-0.5 font-mono text-sm font-medium backdrop-blur-sm"
                >
                  {e.label}
                </span>
              ),
          )}
        </div>

        {LAYERS.map((layer) => {
          const nodes = spec.nodes.filter((n) => n.layer === layer);
          if (!nodes.length) return null;
          const laneLabel = sanitizeLaneLabel(spec.layerLabels?.[layer]);
          return (
            <div key={layer}>
              {laneLabel && (
                <div
                  title={laneLabel}
                  className="mb-3 max-w-[240px] truncate whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]"
                >
                  {laneLabel}
                </div>
              )}
              <div className="relative z-10 flex flex-wrap justify-center gap-x-12 gap-y-8">
                {nodes.map((n) => {
                  const isSel = n.id === node.id;
                  const dim = !related.has(n.id);
                  return (
                    <motion.button
                      key={n.id}
                      type="button"
                      ref={(el) => {
                        nodeRefs.current[n.id] = el;
                      }}
                      onClick={() => setSelected(n.id)}
                      animate={{
                        scale: isSel ? 1.04 : 1,
                      }}
                      whileHover={{ scale: 1.04 }}
                      transition={{ type: "spring", stiffness: 360, damping: 26 }}
                      style={{
                        ...(isSel
                          ? {
                              background: "var(--diagram-node-sel-bg)",
                              borderColor: "var(--diagram-node-sel-border)",
                              boxShadow: "var(--diagram-node-sel-shadow)",
                            }
                          : {
                              backgroundColor: "var(--bg-card)",
                              borderColor: "var(--border-strong)",
                              boxShadow: "var(--shadow-card)",
                            }),
                        opacity: dim ? "var(--diagram-node-dim-opacity, 0.62)" : 1,
                      }}
                      className="min-w-[160px] rounded-2xl border-[1.5px] px-4 py-3.5 text-left transition-[opacity,background-color,border-color,box-shadow] duration-200"
                    >
                      <div className="study-node-label font-semibold text-[var(--text-primary)]">
                        {cleanMathText(n.label)}
                      </div>
                      <div className="study-node-sublabel mt-0.5 text-[var(--text-secondary)]">
                        {cleanMathText(n.summary)}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Component Inspector Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={node.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="lectra-inset relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] p-5 pl-6 lg:p-6 lg:pl-7"
        >
          <span
            aria-hidden
            className="absolute bottom-0 left-0 top-0 w-1"
            style={{ background: "var(--accent)" }}
          />
          <h4 className="study-heading font-semibold text-[var(--text-primary)]">
            {cleanMathText(node.label)}
          </h4>
          <p className="study-prose mt-2 text-[var(--text-primary)]">
            <InlineRich text={node.detail} />
          </p>
          {(node.connectsTo.length > 0 || incoming.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {node.connectsTo.map((c) => (
                <button
                  key={`o-${c.targetId}`}
                  type="button"
                  onClick={() => setSelected(c.targetId)}
                  style={{
                    borderColor: "var(--accent-border)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent-ink)",
                  }}
                  className="study-badge rounded-full border px-3.5 py-1.5 font-medium transition hover:brightness-97"
                >
                  → {labelOf(c.targetId)}{" "}
                  <span className="opacity-75">({cleanMathText(c.relationLabel)})</span>
                </button>
              ))}
              {incoming.map((e) => (
                <button
                  key={`i-${e.from}`}
                  type="button"
                  onClick={() => setSelected(e.from)}
                  className="study-badge rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  ← {labelOf(e.from)}{" "}
                  <span className="text-[var(--text-muted)]">({cleanMathText(e.label)})</span>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
