import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { useElementWidth } from "../hooks/useElementWidth";
import { clockTick, timeTickAnchor, timeTicks } from "../lib/chart";
import { chartTheme, fanTickLabel, isHighContrast, niceScale, paneLayout } from "../lib/chartTheme";
import { useTheme } from "../../shared/hooks/useTheme";
import { formatClock, sampleAtTime } from "../lib/curve";
import { trackZones, type OverlayTrack } from "../lib/overlay";
import { overlaySeries } from "../lib/overlayPanes";
import type { Point } from "../../shared/lib/kpro";

const TITLE_BAND = 18;
const GAP = 8;
const PAD = { l: 48, r: 16, t: 10, b: 28 };
type Pane = { top: number; height: number };

/** Review chart in the same stacked panes as Plan: bean (design dashed, actual solid), RoR, fan. One crosshair. */
export function OverlayPanes({ tracks, ghost }: { tracks: OverlayTrack[]; ghost?: Point[] | null }) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const W = Math.round(Math.max(280, useElementWidth(boxRef, 720)));
  const [H, setH] = useState(420);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setH(Math.max(280, Math.round(e.contentRect.height))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [cursor, setCursor] = useState<number | null>(null);
  const { resolved: themeNow, style } = useTheme();
  const th = chartTheme(isHighContrast(), themeNow === "light", style);
  const { series, tMax } = overlaySeries(tracks);
  const PLOT_W = W - PAD.l - PAD.r;
  const [bean$, ror$, fan$] = paneLayout(PAD.t, H - PAD.t - PAD.b, GAP).map((p) => ({
    top: p.top + TITLE_BAND,
    height: Math.max(20, p.height - TITLE_BAND),
  }));
  const all = (pick: (s: (typeof series)[number]) => Point[][], from = -Infinity) =>
    series.flatMap((s) => pick(s).flatMap((a) => a.filter((p) => p.t >= from).map((p) => p.v)));
  const bv = all((s) => [s.design, s.actual]);
  const rv = all((s) => [s.rorDesign, s.rorActual], 30);
  const fv = all((s) => [s.fanDesign, s.fanActual]);
  const bS = niceScale(bv.length ? Math.min(...bv) : 40, bv.length ? Math.max(...bv) : 220, 5);
  const rS = niceScale(Math.min(0, ...(rv.length ? rv : [0])), rv.length ? Math.max(...rv) : 30, 3);
  const fS = niceScale(fv.length ? Math.min(...fv) : 12000, fv.length ? Math.max(...fv) : 16000, 2);
  const x = (s: number) => PAD.l + (s / tMax) * PLOT_W;
  const yOf = (pane: Pane, sc: { min: number; max: number }) => (v: number) =>
    pane.top + (1 - (v - sc.min) / (sc.max - sc.min)) * pane.height;
  const yB = yOf(bean$, bS);
  const yR = yOf(ror$, rS);
  const yF = yOf(fan$, fS);
  const path = (pts: Point[], f: (v: number) => number) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${f(p.v).toFixed(1)}`).join(" ");
  const ticks = timeTicks(tMax, PLOT_W);
  const clip = (id: string, pane: Pane) => (
    <clipPath id={`ovl-${id}`}>
      <rect x={PAD.l} y={pane.top} width={PLOT_W} height={pane.height} />
    </clipPath>
  );
  const grid = (sc: { ticks: number[] }, f: (v: number) => number, label: (v: number) => string, key: string) =>
    sc.ticks.map((v) => (
      <g key={`${key}-${v}`}>
        <line x1={PAD.l} x2={W - PAD.r} y1={f(v)} y2={f(v)} stroke={th.grid} strokeWidth="1" />
        <text x={PAD.l - 8} y={f(v) + 4} textAnchor="end" fill={th.muted} fontSize="11">
          {label(v)}
        </text>
      </g>
    ));
  const bottom = fan$.top + fan$.height;
  const dashed = { strokeOpacity: 0.6, strokeDasharray: "5 4", strokeWidth: 1.5 } as const;

  return (
    <div ref={boxRef} className="relative min-h-0 w-full flex-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={`${t("overlay.title")}: ${tracks.map((tr) => tr.name).join(", ")}`}
        className="absolute inset-0 block h-full w-full touch-pan-y"
        strokeLinecap="round"
        strokeLinejoin="round"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const sx = ((e.clientX - r.left) / r.width) * W;
          setCursor(Math.max(0, Math.min(tMax, ((sx - PAD.l) / PLOT_W) * tMax)));
        }}
        onPointerLeave={() => setCursor(null)}
      >
        <defs>
          <pattern id="ovl-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={th.zoneHatch} strokeWidth="1" />
          </pattern>
          {clip("bean", bean$)}
          {clip("ror", ror$)}
          {clip("fan", fan$)}
        </defs>
        {grid(bS, yB, String, "b")}
        {grid(rS, yR, String, "r")}
        {grid(fS, yF, fanTickLabel, "f")}
        {ticks.map((tk) => (
          <text key={tk} x={x(tk)} y={H - PAD.b + 18} textAnchor={timeTickAnchor(tk, tMax)} fill={th.muted} fontSize="11">
            {clockTick(tk)}
          </text>
        ))}
        <text x={PAD.l + 6} y={bean$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
          {t("curve.paneBean")}
        </text>
        <text x={PAD.l + 6} y={ror$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
          {t("curve.paneRor")}
        </text>
        <text x={PAD.l + 6} y={fan$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
          {t("curve.paneFan")}
        </text>
        {tracks.flatMap((track) =>
          trackZones(track).map((z) => {
            const x1 = x(z.start);
            const x2 = x(z.end);
            const brake = z.boost != null && z.boost < 0;
            const bot = ror$.top + ror$.height;
            return (
              <g key={`${track.id}-${z.key}`} pointerEvents="none">
                <rect x={x1} y={bean$.top} width={Math.max(2, x2 - x1)} height={bot - bean$.top} fill={brake ? "url(#ovl-hatch)" : th.zoneFill} />
                <line x1={x1} x2={x1} y1={bean$.top} y2={bot} stroke={th.zoneEdge} strokeWidth="1" />
                <line x1={x2} x2={x2} y1={bean$.top} y2={bot} stroke={th.zoneEdge} strokeWidth="1" />
              </g>
            );
          }),
        )}
        {tracks.map((track, i) => {
          const s = series[i];
          const c = track.color;
          return (
            <g key={track.id}>
              <path d={path(s.fanDesign, yF)} data-series="fan" fill="none" stroke={c} {...dashed} clipPath="url(#ovl-fan)" />
              {s.fanActual.length > 0 && <path d={path(s.fanActual, yF)} fill="none" stroke={c} strokeWidth={th.fanW} clipPath="url(#ovl-fan)" />}
              <path d={path(s.rorDesign, yR)} data-series="ror" fill="none" stroke={c} {...dashed} clipPath="url(#ovl-ror)" />
              {s.rorActual.length > 0 && <path d={path(s.rorActual, yR)} fill="none" stroke={c} strokeWidth={th.rorW} clipPath="url(#ovl-ror)" />}
              <path d={path(s.design, yB)} data-series="bean" fill="none" stroke={c} {...dashed} clipPath="url(#ovl-bean)" />
              {s.actual.length > 0 && <path d={path(s.actual, yB)} fill="none" stroke={c} strokeWidth={th.beanW} clipPath="url(#ovl-bean)" />}
            </g>
          );
        })}
        {ghost && ghost.length > 1 && (
          <path
            data-testid="ghost-curve"
            d={path(ghost, yB)}
            fill="none"
            stroke={th.bean}
            strokeOpacity="0.4"
            strokeDasharray="6 4"
            strokeWidth={th.beanW}
            clipPath="url(#ovl-bean)"
            pointerEvents="none"
          />
        )}
        {cursor != null && <line x1={x(cursor)} x2={x(cursor)} y1={bean$.top} y2={bottom} stroke={th.label} strokeWidth="1" pointerEvents="none" />}
      </svg>
      {cursor != null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg bg-card2 px-2.5 py-1.5 text-[12px] leading-snug text-fg ring-1 ring-line"
          style={{ top: bean$.top + 22, ...(x(cursor) > W * 0.6 ? { right: W - x(cursor) + 10 } : { left: x(cursor) + 10 }) }}
        >
          <div className="font-semibold">{formatClock(cursor)}</div>
          {tracks.map((track, i) => {
            const s = series[i];
            const v = sampleAtTime(s.actual.length ? s.actual : s.design, cursor);
            const r = sampleAtTime(s.rorActual.length ? s.rorActual : s.rorDesign, cursor);
            return (
              <div key={track.id} className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: track.color }} />
                <span className="max-w-[10rem] truncate">{track.name}</span>
                {v != null ? `${v.toFixed(1)} °C` : "—"}
                {r != null ? ` · ${r.toFixed(1)}` : ""}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
