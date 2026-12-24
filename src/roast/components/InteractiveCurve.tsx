import { useEffect, useId, useRef, useState } from "react";
import { useElementWidth } from "../hooks/useElementWidth";
import { useI18n } from "../../i18n/LocaleContext";
import { clockTick, timeTickAnchor, timeTicks } from "../lib/chart";
import { chartTheme, fanTickLabel, isHighContrast, niceScale, paneLayout, placeChips, type NiceScale } from "../lib/chartTheme";
import { useTheme } from "../../shared/hooks/useTheme";
import { deleteAnchor, formatClock, insertAnchor, sampleAtTime, smoothAnchors } from "../lib/curve";
import type { ActiveZone, Point } from "../../shared/lib/kpro";
import { Info } from "../../shared/components/Info";
import { Button } from "../../shared/components/ui";

/** Height of the title band at the top of each pane; no series draws in it. */
const TITLE_BAND = 18;
const ROR_SKIP_S = 30;
const PANE_GAP = 8;
const MIN_GAP = 8;


export function InteractiveCurve({
  poly,
  anchors,
  ror = [],
  fan = [],
  yellowTime,
  fcTime,
  endTime,
  zones = [],
  canReset = false,
  fill = false,
  readOnly = false,
  ghost,
  onAnchorsChange: onAnchorsChangeProp,
  onReset,
}: {
  poly: Point[];
  anchors: Point[];
  ror?: Point[];
  fan?: Point[];
  yellowTime?: number;
  fcTime?: number;
  endTime?: number;
  zones?: ActiveZone[];
  canReset?: boolean;
  /** Fill the height of the parent (desktop hero) instead of using a fixed chart height. */
  fill?: boolean;
  /** No toolbar, handles or editing: the curve is only shown (Library detail). */
  readOnly?: boolean;
  /** A curve to compare against while browsing (Library hover): bean colour, dashed, 40%. */
  ghost?: Point[] | null;
  onAnchorsChange?: (next: Point[]) => void;
  onReset?: () => void;
}) {
  const { t } = useI18n();
  const onAnchorsChange = onAnchorsChangeProp ?? (() => {});
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  /** Draw at the real width so labels stay readable on a phone instead of shrinking a 720-wide canvas. */
  const W = Math.round(Math.max(280, Math.min(1100, useElementWidth(boxRef, 720))));
  const compact = W < 520;
  const plotRef = useRef<HTMLDivElement>(null);
  const [fillH, setFillH] = useState(420);
  useEffect(() => {
    const el = plotRef.current;
    if (!fill || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setFillH(Math.round(e.contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill]);
  const H = fill ? Math.max(260, fillH) : compact ? Math.round(W * 0.75) + 20 : W >= 760 ? 560 : 470;
  const PAD = compact ? { l: 40, r: 12, t: 24, b: 28 } : { l: 52, r: 20, t: 26, b: 28 };
  const PLOT_W = W - PAD.l - PAD.r;
  const [drag, setDrag] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [walkT, setWalkT] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [hover, setHover] = useState(false);
  const [hoverHandle, setHoverHandle] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");
  const { resolved: themeNow, style } = useTheme();
  const high = isHighContrast();
  const th = chartTheme(high, themeNow === "light", style);
  const [bean$, ror$, fan$] = paneLayout(PAD.t, H - PAD.t - PAD.b, PANE_GAP).map((p) => ({
    top: p.top + TITLE_BAND,
    height: Math.max(20, p.height - TITLE_BAND),
  }));
  // Domains follow the data; frozen while dragging so the scale does not move under the pointer.
  const scales = useRef<{ bean: NiceScale; ror: NiceScale; fan: NiceScale } | null>(null);
  if (drag == null || !scales.current) {
    const vals = (pts: Point[], from = -Infinity) => pts.filter((p) => p.t >= from).map((p) => p.v);
    const bv = vals(poly);
    const rv = vals(ror, ROR_SKIP_S);
    const fv = vals(fan);
    scales.current = {
      bean: niceScale(bv.length ? Math.min(...bv) : 40, bv.length ? Math.max(...bv) : 220, 5),
      ror: niceScale(Math.min(0, ...(rv.length ? rv : [0])), rv.length ? Math.max(...rv) : 30, 3),
      fan: niceScale(fv.length ? Math.min(...fv) : 12000, fv.length ? Math.max(...fv) : 16000, 2),
    };
  }
  const { bean: bScale, ror: rScale, fan: fScale } = scales.current;
  const showHandles = !readOnly && (editing || hover || drag != null);
  const tMax = Math.max(poly[poly.length - 1]?.t ?? 540, 360);
  const tMin = poly[0]?.t ?? 0;
  const x = (t: number) => PAD.l + (t / tMax) * PLOT_W;
  const y = (v: number) => bean$.top + (1 - (v - bScale.min) / (bScale.max - bScale.min)) * bean$.height;
  const yRor = (v: number) => ror$.top + (1 - (v - rScale.min) / (rScale.max - rScale.min)) * ror$.height;
  const yFan = (v: number) => fan$.top + (1 - (v - fScale.min) / (fScale.max - fScale.min)) * fan$.height;

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditing(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  function fromClient(clientX: number, clientY: number): Point {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    const t = ((sx - PAD.l) / PLOT_W) * tMax;
    const v = bScale.min + (1 - (sy - bean$.top) / bean$.height) * (bScale.max - bScale.min);
    return { t, v };
  }

  function clampWalk(t: number) {
    return Math.max(tMin, Math.min(tMax, t));
  }

  function move(index: number, raw: Point) {
    const end = index === 0 || index === anchors.length - 1;
    const prev = anchors[index - 1];
    const next = anchors[index + 1];
    const minT = prev ? prev.t + 8 : 1;
    const maxT = next ? next.t - 8 : tMax;
    const t = end ? anchors[index].t : Math.max(minT, Math.min(maxT, raw.t));
    const v = Math.max(25, Math.min(228, raw.v));
    setWalkT(t);
    onAnchorsChange(anchors.map((p, i) => (i === index ? { t, v } : p)));
  }

  function addAtWalk() {
    const t = clampWalk(walkT ?? (tMin + tMax) / 2);
    const v = sampleAtTime(poly, t) ?? 150;
    const next = insertAnchor(anchors, { t, v });
    if (next.length === anchors.length) return;
    const idx = next.findIndex((p) => Math.abs(p.t - t) < 0.51);
    setSelected(idx >= 0 ? idx : null);
    setWalkT(t);
    onAnchorsChange(next);
  }

  /** Right-click in the bean pane: add a point on the curve at the cursor time, or select a neighbour that is too close. */
  function addAtCursor(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sy = ((clientY - rect.top) / rect.height) * H;
    const sx = ((clientX - rect.left) / rect.width) * W;
    if (sy < bean$.top || sy > bean$.top + bean$.height || sx < PAD.l || sx > W - PAD.r) return;
    const t = clampWalk(fromClient(clientX, clientY).t);
    const v = sampleAtTime(poly, t) ?? 150;
    setEditing(true);
    setWalkT(t);
    const next = insertAnchor(anchors, { t, v });
    if (next.length === anchors.length) {
      let best = -1;
      anchors.forEach((a, i) => {
        if (Math.abs(a.t - t) < MIN_GAP && (best < 0 || Math.abs(a.t - t) < Math.abs(anchors[best].t - t))) best = i;
      });
      if (best >= 0) setSelected(best);
      return;
    }
    const idx = next.findIndex((q) => Math.abs(q.t - t) < 0.51);
    setSelected(idx >= 0 ? idx : null);
    onAnchorsChange(next);
  }

  function removeAt(i: number) {
    if (i === 0 || i === anchors.length - 1 || anchors.length <= 3) return;
    const next = deleteAnchor(anchors, i);
    if (next.length !== anchors.length) {
      setSelected(null);
      onAnchorsChange(next);
    }
  }

  function removeSelected() {
    if (selected == null) return;
    if (selected === 0 || selected === anchors.length - 1) return;
    const next = deleteAnchor(anchors, selected);
    if (next.length !== anchors.length) {
      setSelected(null);
      onAnchorsChange(next);
    }
  }

  const ticks = timeTicks(tMax, PLOT_W);
  const line = (pts: Point[], f: (v: number) => number) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${f(p.v).toFixed(1)}`).join(" ");
  const path = line(poly, y);
  const rorPath = line(ror, yRor);
  const fanPath = line(fan, yFan);
  const areaPath = poly.length
    ? `${path} L ${x(poly[poly.length - 1].t).toFixed(1)} ${bean$.top + bean$.height} L ${x(poly[0].t).toFixed(1)} ${bean$.top + bean$.height} Z`
    : "";
  const canDelete = selected != null && selected > 0 && selected < anchors.length - 1 && anchors.length > 3;
  const addPreviewT = walkT ?? (tMin + tMax) / 2;
  const canAdd = insertAnchor(anchors, { t: addPreviewT, v: sampleAtTime(poly, addPreviewT) ?? 150 }).length > anchors.length;

  const activeT = drag != null ? anchors[drag].t : walkT;
  const bean =
    drag != null ? anchors[drag].v : activeT != null ? sampleAtTime(poly, activeT) : null;
  const rorNow = activeT != null ? sampleAtTime(ror, activeT) : null;
  const fanNow = activeT != null && fan.length ? sampleAtTime(fan, activeT) : null;
  const walkBean = activeT != null ? sampleAtTime(poly, activeT) : null;

  const events = [
    yellowTime != null && yellowTime > 0 ? { key: "cc", t: yellowTime, label: t("curve.evCc") } : null,
    fcTime != null && fcTime > 0 ? { key: "fc", t: fcTime, label: t("curve.evFc") } : null,
    endTime != null && endTime > 0 ? { key: "drop", t: endTime, label: t("curve.evDrop") } : null,
  ].filter((e): e is { key: string; t: number; label: string } => e != null);
  const closeToNext = (i: number) => i + 1 < events.length && Math.abs(x(events[i + 1].t) - x(events[i].t)) < 34;
  const closeToPrev = (i: number) => i > 0 && Math.abs(x(events[i].t) - x(events[i - 1].t)) < 34;
  const summary = [
    [t("curve.bean") + " 0:00", poly[0] ? `${poly[0].v.toFixed(0)} °C` : "—"],
    ...events.map((e) => [e.label, `${formatClock(e.t)} · ${(sampleAtTime(poly, e.t) ?? 0).toFixed(0)} °C`]),
  ];
  const ariaLabel = `${t("studio.curvePreview")}: ${summary.map(([k, v]) => `${k} ${v}`).join(", ")}`;
  const boostText = (b: number | null) => (b == null ? "" : `${b > 0 ? "+" : b < 0 ? "−" : ""}${Math.abs(b)}`);
  const chips = (() => {
    const obstacles = [
      { x0: PAD.l, x1: PAD.l + 60 },
      ...events.map((e) => ({ x0: x(e.t) - 14, x1: x(e.t) + 14 })),
    ];
    const placed = placeChips(
      zones.map((z) => ({ x: x(z.start), full: `${boostText(z.boost)} ${z.label}`.trim(), short: boostText(z.boost) || z.label })),
      obstacles,
      { minX: PAD.l, maxX: W - PAD.r, withName: !compact },
    );
    return placed.map((c, i) => ({ ...c, key: `${zones[i]?.key ?? i}-${c.x}` }));
  })();
  const zoneAtCursor = activeT != null ? zones.find((z) => activeT >= z.start && activeT <= z.end) : undefined;
  const tipRight = activeT != null && x(activeT) > W * 0.6;

  return (
    <div ref={boxRef} className={fill ? "flex min-h-0 w-full flex-1 flex-col" : "w-full"}>
      <div className={readOnly ? "hidden" : "mb-2 flex flex-wrap items-center gap-1.5"}>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canAdd}
          className="!min-h-0"
          onClick={() => {
            setEditing(true);
            addAtWalk();
          }}
        >
          {t("curve.addPoint")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canDelete}
          className="!min-h-0"
          onClick={() => {
            setEditing(true);
            removeSelected();
          }}
        >
          {t("curve.deletePoint")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="!min-h-0"
          onClick={() => {
            setEditing(true);
            setSelected(null);
            onAnchorsChange(smoothAnchors(anchors));
          }}
        >
          {t("curve.smooth")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canReset}
          className="!min-h-0"
          onClick={() => {
            setSelected(null);
            setWalkT(null);
            setEditing(false);
            onReset?.();
          }}
        >
          {t("curve.reset")}
        </Button>
        <Info title={t("studio.curvePreview")}>{t("curve.hint")}</Info>
      </div>

      <div ref={plotRef} className={fill ? "relative min-h-0 flex-1" : "relative"}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label={ariaLabel}
          className={`block w-full touch-pan-y ${fill ? "absolute inset-0 h-full" : "h-auto"}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          onContextMenu={(e) => {
            if (readOnly) return;
            const r = svgRef.current?.getBoundingClientRect();
            if (!r) return;
            const sy = ((e.clientY - r.top) / r.height) * H;
            const sx = ((e.clientX - r.left) / r.width) * W;
            if (sy < bean$.top || sy > bean$.top + bean$.height || sx < PAD.l || sx > W - PAD.r) return;
            e.preventDefault();
            addAtCursor(e.clientX, e.clientY);
          }}
          onPointerEnter={(e) => setHover(e.pointerType === "mouse")}
          onPointerMove={(e) => {
            if (drag != null) {
              move(drag, fromClient(e.clientX, e.clientY));
              return;
            }
            setWalkT(clampWalk(fromClient(e.clientX, e.clientY).t));
          }}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => {
            setDrag(null);
            setHover(false);
          }}
        >
          <defs>
            <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={th.bean} stopOpacity="0.14" />
              <stop offset="1" stopColor={th.bean} stopOpacity="0" />
            </linearGradient>
            <pattern id={`${uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke={th.zoneHatch} strokeWidth="1" />
            </pattern>
            <clipPath id={`${uid}-bean`}>
              <rect x={PAD.l} y={bean$.top} width={PLOT_W} height={bean$.height} />
            </clipPath>
            <clipPath id={`${uid}-fan`}>
              <rect x={PAD.l} y={fan$.top} width={PLOT_W} height={fan$.height} />
            </clipPath>
            <clipPath id={`${uid}-ror`}>
              <rect x={PAD.l} y={ror$.top} width={PLOT_W} height={ror$.height} />
            </clipPath>
          </defs>

          {/* Horizontal gridlines and left axes, one per pane. */}
          {bScale.ticks.map((v) => (
            <g key={`b-${v}`}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={th.grid} strokeWidth="1" />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fill={th.muted} fontSize="11">
                {v}
              </text>
            </g>
          ))}
          {(ror$.height < 80 ? rScale.ticks.filter((_, i) => i % 2 === 0) : rScale.ticks).map((v) => (
            <g key={`r-${v}`}>
              <line x1={PAD.l} x2={W - PAD.r} y1={yRor(v)} y2={yRor(v)} stroke={th.grid} strokeWidth="1" />
              <text x={PAD.l - 8} y={yRor(v) + 4} textAnchor="end" fill={th.muted} fontSize="11">
                {v}
              </text>
            </g>
          ))}
          {fScale.ticks.map((v) => (
            <g key={`f-${v}`}>
              <line x1={PAD.l} x2={W - PAD.r} y1={yFan(v)} y2={yFan(v)} stroke={th.grid} strokeWidth="1" />
              <text x={PAD.l - 8} y={yFan(v) + 4} textAnchor="end" fill={th.muted} fontSize="11">
                {fanTickLabel(v)}
              </text>
            </g>
          ))}
          {/* Time ticks only under the last pane. */}
          {ticks.map((tk) => (
            <text
              key={`x-${tk}`}
              x={x(tk)}
              y={H - PAD.b + 18}
              textAnchor={timeTickAnchor(tk, tMax)}
              fill={th.muted}
              fontSize="11"
            >
              {clockTick(tk)}
            </text>
          ))}

          {/* Pane titles, direct labels. */}
          <text x={PAD.l + 6} y={bean$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
            {t("curve.paneBean")}
          </text>
          <text x={PAD.l + 6} y={ror$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
            {t("curve.paneRor")}
          </text>
          <text x={PAD.l + 6} y={fan$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
            {t("curve.paneFan")}
          </text>

          {/* Boost zones: a band behind the bean and RoR panes with edge lines; a brake (negative) is hatched. */}
          {zones.map((z) => {
            const x1 = x(z.start);
            const x2 = x(z.end);
            const bottom2 = ror$.top + ror$.height;
            const brake = z.boost != null && z.boost < 0;
            return (
              <g key={z.key} data-testid="zone-band" pointerEvents="none">
                <rect
                  data-zone={z.key}
                  x={x1}
                  y={bean$.top}
                  width={Math.max(2, x2 - x1)}
                  height={bottom2 - bean$.top}
                  fill={brake ? `url(#${uid}-hatch)` : th.zoneFill}
                />
                <line x1={x1} x2={x1} y1={bean$.top} y2={bottom2} stroke={th.zoneEdge} strokeWidth="1" />
                <line x1={x2} x2={x2} y1={bean$.top} y2={bottom2} stroke={th.zoneEdge} strokeWidth="1" />
              </g>
            );
          })}
          {areaPath && <path d={areaPath} fill={`url(#${uid}-fill)`} stroke="none" clipPath={`url(#${uid}-bean)`} />}
          {rorPath && <path d={rorPath} data-series="ror" fill="none" stroke={th.ror} strokeWidth={th.rorW} clipPath={`url(#${uid}-ror)`} />}
          {fanPath && <path d={fanPath} data-series="fan" fill="none" stroke={th.fan} strokeWidth={th.fanW} clipPath={`url(#${uid}-fan)`} />}
          {ghost && ghost.length > 1 && (
            <path
              data-testid="ghost-curve"
              d={ghost.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ")}
              fill="none"
              stroke={th.bean}
              strokeOpacity="0.4"
              strokeDasharray="6 4"
              strokeWidth={th.beanW}
              clipPath={`url(#${uid}-bean)`}
              pointerEvents="none"
            />
          )}
          <path d={path} data-series="bean" fill="none" stroke={th.bean} strokeWidth={th.beanW} clipPath={`url(#${uid}-bean)`} />

          {/* Events: neutral hairline through every pane, label above the bean pane, small marker on the curve. */}
          {events.map((e, i) => {
            const vv = sampleAtTime(poly, e.t);
            return (
              <g key={e.key} pointerEvents="none">
                <line x1={x(e.t)} x2={x(e.t)} y1={bean$.top} y2={fan$.top + fan$.height} stroke={th.event} strokeWidth="1" />
                <text
                  x={x(e.t) + (closeToNext(i) ? -4 : closeToPrev(i) ? 4 : 0)}
                  y={bean$.top - 8}
                  textAnchor={closeToNext(i) ? "end" : closeToPrev(i) ? "start" : "middle"}
                  fill={th.label}
                  fontSize="11"
                >
                  {e.label}
                </text>
                {vv != null && <circle cx={x(e.t)} cy={y(vv)} r="3" fill={th.bean} />}
              </g>
            );
          })}

          {chips.map((c) => (
            <g key={c.key} data-testid="zone-chip" pointerEvents="none">
              <rect x={c.x} y={bean$.top - TITLE_BAND + 2} width={c.w} height={14} rx="4" fill={th.grid} />
              <text x={c.x + c.w / 2} y={bean$.top - TITLE_BAND + 13} textAnchor="middle" fill={th.label} fontSize="11">
                {c.text}
              </text>
            </g>
          ))}

          {activeT != null && walkBean != null && (
            <g pointerEvents="none">
              <line x1={x(activeT)} x2={x(activeT)} y1={bean$.top} y2={fan$.top + fan$.height} stroke={th.label} strokeWidth="1" />
              <circle cx={x(activeT)} cy={y(walkBean)} r="4" fill={th.bean} stroke={th.surface} strokeWidth="1.5" />
              {rorNow != null && rorNow <= rScale.max && rorNow >= rScale.min && <circle cx={x(activeT)} cy={yRor(rorNow)} r="3.5" fill={th.ror} stroke={th.surface} strokeWidth="1.5" />}
              {fanNow != null && <circle cx={x(activeT)} cy={yFan(fanNow)} r="3.5" fill={th.fan} stroke={th.surface} strokeWidth="1.5" />}
            </g>
          )}

          {showHandles &&
            anchors.map((p, i) => (
              <g
                key={`${i}-${p.t}`}
                data-testid="curve-handle"
                style={{ touchAction: "none" }}
                className={i === 0 || i === anchors.length - 1 ? "cursor-ns-resize" : "cursor-grab"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag(i);
                  setSelected(i);
                  setWalkT(p.t);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  removeAt(i);
                }}
                onPointerEnter={() => setHoverHandle(i)}
                onPointerLeave={() => setHoverHandle((h) => (h === i ? null : h))}
                onDoubleClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (i === 0 || i === anchors.length - 1) return;
                  const next = deleteAnchor(anchors, i);
                  if (next.length !== anchors.length) {
                    setSelected(null);
                    onAnchorsChange(next);
                  }
                }}
                onPointerMove={(e) => {
                  if (drag !== i) return;
                  move(i, fromClient(e.clientX, e.clientY));
                }}
                onPointerUp={() => setDrag(null)}
              >
                {/* A finger-sized hit area around the small visible handle. */}
                <circle cx={x(p.t)} cy={y(p.v)} r="20" fill="transparent" />
                <circle
                  cx={x(p.t)}
                  cy={y(p.v)}
                  r={hoverHandle === i ? 5.5 : 4}
                  fill={selected === i || drag === i ? th.bean : hoverHandle === i ? th.label : th.surface}
                  stroke={th.bean}
                  strokeWidth="2"
                />
              </g>
            ))}
        </svg>

        {activeT != null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute rounded-lg bg-card2 px-2.5 py-1.5 text-[12px] leading-snug text-fg shadow-none ring-1 ring-line"
            style={{
              top: bean$.top + 22,
              ...(tipRight ? { right: W - x(activeT) + 10 } : { left: x(activeT) + 10 }),
            }}
          >
            <div className="font-semibold">{formatClock(activeT)}</div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: th.bean }} />
              {t("curve.bean")} {bean != null ? `${bean.toFixed(1)} °C` : "—"}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: th.ror }} />
              RoR {rorNow != null ? `${rorNow.toFixed(1)} °C/min` : "—"}
            </div>
            {zoneAtCursor && (
              <div className="text-label">
                {t("curve.boost", { v: boostText(zoneAtCursor.boost) || "0", name: zoneAtCursor.label })}
              </div>
            )}
            {fanNow != null && (
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: th.fan }} />
                Fan {Math.round(fanNow).toLocaleString()} RPM
              </div>
            )}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>{t("studio.curvePreview")}</caption>
        <tbody>
          {summary.map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <label className={readOnly ? "hidden" : "mt-2 block"}>
        <div className="mb-1 flex justify-between text-[11px] text-muted">
          <span>{t("curve.walk")}</span>
          <span>{activeT != null ? formatClock(activeT) : t("curve.walkHint")}</span>
        </div>
        <input
          type="range"
          min={tMin}
          max={tMax}
          step={0.5}
          value={activeT ?? tMin}
          className="w-full"
          onChange={(e) => setWalkT(Number(e.target.value))}
        />
      </label>
    </div>
  );
}
