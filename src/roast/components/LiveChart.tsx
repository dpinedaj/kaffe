import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { useElementWidth } from "../hooks/useElementWidth";
import { clockTick, timeTickAnchor, timeTicks } from "../lib/chart";
import { placeLabels } from "../lib/chartLabels";
import { chartTheme, isHighContrast, niceScale, paneLayout } from "../lib/chartTheme";
import { useTheme } from "../../shared/hooks/useTheme";
import { formatClock, sampleAtTime } from "../lib/curve";
import type { RoastPlan } from "../lib/crackListen/plan";
import type { MicSample } from "../lib/live/LiveSessionProvider";
import type { Point } from "../../shared/lib/kpro";

const TITLE_BAND = 18;
const GAP = 8;
/** A second row of planned labels, when one is not enough. */
const ROW_H = 13;
const PAD = { l: 48, r: 16, t: 10, b: 28 };
type Pane = { top: number; height: number };

let ruler: CanvasRenderingContext2D | null | undefined;
/** Width of an 11 px chart label in the chart's own font. */
function textWidth(text: string, weight: number, family: string): number {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return text.length * 6.5;
  ruler.font = `${weight} 11px ${family}`;
  return ruler.measureText(text).width;
}

/** Seconds of the planned axis: the end of the plan, the curve, or the clock, whichever is last (never under a minute). */
export function liveAxisMax(plan: RoastPlan | null, curve: Point[], nowS: number | null): number {
  return Math.max(60, plan?.endS ?? 0, curve.length ? curve[curve.length - 1].t : 0, (nowS ?? 0) + 5);
}

/**
 * The Roast mode chart: the planned bean curve (full strength for the part already roasted, half for what is left),
 * planned events dashed, your marks solid with their real time, a moving "now" line, and the Mic pane underneath on the
 * same time axis. There is no live temperature: Kaffe does not read the roaster.
 */
export function LiveChart({
  plan,
  curve,
  nowS,
  ccS,
  fcS,
  micOn,
  micOffText,
  micHist,
  pops,
  armAtS,
}: {
  plan: RoastPlan | null;
  curve: Point[];
  /** Roast clock (seconds since Charge), null before Charge. */
  nowS: number | null;
  ccS: number | null;
  fcS: number | null;
  micOn: boolean;
  micOffText: string;
  micHist: readonly MicSample[];
  /** Pop times on the roast clock. */
  pops: readonly number[];
  /** When the detector arms, on the roast clock (shown until it has). */
  armAtS: number | null;
}) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const W = Math.round(Math.max(280, useElementWidth(boxRef, 720)));
  const [H, setH] = useState(420);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setH(Math.max(240, Math.round(e.contentRect.height))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [cursor, setCursor] = useState<number | null>(null);
  const { resolved: themeNow, style } = useTheme();
  const th = chartTheme(isHighContrast(), themeNow === "light", style);
  const hasCurve = curve.length > 1;
  const lastMic = micHist.length ? micHist[micHist.length - 1].t : 0;
  const tMax = liveAxisMax(plan, curve, Math.max(nowS ?? 0, lastMic) || null);
  const PLOT_W = W - PAD.l - PAD.r;
  const x = (s: number) => PAD.l + (Math.min(s, tMax) / tMax) * PLOT_W;
  const planned: [string, number | null][] = [
    [t("live.tl.cc"), plan?.yellowS ?? null],
    [t("live.tl.fc"), plan?.fcS ?? null],
    [t("live.tl.end"), plan?.endS ?? null],
  ];
  const marked: [string, number][] = [];
  if (ccS != null) marked.push([t("live.tl.cc"), ccS]);
  if (fcS != null) marked.push([t("live.tl.fc"), fcS]);

  // Labels of lines that are close together step aside (or down) so that none covers another.
  const family = boxRef.current ? getComputedStyle(boxRef.current).fontFamily : "sans-serif";
  const events = planned.flatMap(([label, s]) => (s == null ? [] : [{ label, x: x(s), width: textWidth(label, 400, family) }]));
  const eventAt = placeLabels(events, {
    min: 2,
    max: W - 2,
    rows: 2,
    sides: ["center", "left", "right"],
    taken: hasCurve ? [[PAD.l + 6, PAD.l + 6 + textWidth(t("curve.paneBean"), 600, family)]] : [],
  });
  const marks = marked.map(([label, s]) => {
    const text = `${label} ${formatClock(s)}`;
    return { label, text, x: x(s), width: textWidth(text, 600, family) };
  });
  const markAt = placeLabels(marks, { min: PAD.l + 2, max: W - 2, rows: 3, sides: ["right", "left"] });

  const extraRow = eventAt.some((p) => p.row > 0) ? ROW_H : 0;
  const [bean$, mic$] = paneLayout(PAD.t, H - PAD.t - PAD.b, GAP, [0.78, 0.22]).map((p) => ({
    top: p.top + TITLE_BAND,
    height: Math.max(20, p.height - TITLE_BAND),
  })) as [Pane, Pane];
  bean$.top += extraRow;
  bean$.height -= extraRow;
  const vs = curve.map((p) => p.v);
  const bS = niceScale(vs.length ? Math.min(...vs) : 40, vs.length ? Math.max(...vs) : 220, 5);
  const micMax = Math.max(0.02, ...micHist.map((s) => s.v));
  const yB = (v: number) => bean$.top + (1 - (v - bS.min) / (bS.max - bS.min)) * bean$.height;
  const yM = (v: number) => mic$.top + (1 - Math.min(1, v / micMax)) * mic$.height;
  const path = (pts: readonly { t: number; v: number }[], f: (v: number) => number) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${f(p.v).toFixed(1)}`).join(" ");
  const ticks = timeTicks(tMax, PLOT_W);
  const bottom = mic$.top + mic$.height;
  const nowX = nowS != null ? x(nowS) : null;

  return (
    <div ref={boxRef} className="relative min-h-0 w-full flex-1" data-testid="live-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={t("live.plan")}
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
          <clipPath id="live-bean">
            <rect x={PAD.l} y={bean$.top} width={PLOT_W} height={bean$.height} />
          </clipPath>
          <clipPath id="live-past">
            <rect x={PAD.l} y={bean$.top} width={Math.max(0, (nowX ?? PAD.l) - PAD.l)} height={bean$.height} />
          </clipPath>
          <clipPath id="live-future">
            <rect x={nowX ?? PAD.l} y={bean$.top} width={Math.max(0, W - PAD.r - (nowX ?? PAD.l))} height={bean$.height} />
          </clipPath>
          <clipPath id="live-mic">
            <rect x={PAD.l} y={mic$.top} width={PLOT_W} height={mic$.height} />
          </clipPath>
        </defs>
        {hasCurve && bS.ticks.map((v) => (
          <g key={`b-${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yB(v)} y2={yB(v)} stroke={th.grid} strokeWidth="1" />
            <text x={PAD.l - 8} y={yB(v) + 4} textAnchor="end" fill={th.muted} fontSize="11">
              {v}
            </text>
          </g>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={mic$.top} y2={mic$.top} stroke={th.grid} strokeWidth="1" />
        <line x1={PAD.l} x2={W - PAD.r} y1={bottom} y2={bottom} stroke={th.grid} strokeWidth="1" />
        {ticks.map((tk) => (
          <text key={tk} x={x(tk)} y={H - PAD.b + 18} textAnchor={timeTickAnchor(tk, tMax)} fill={th.muted} fontSize="11">
            {clockTick(tk)}
          </text>
        ))}
        {hasCurve ? (
          <text x={PAD.l + 6} y={bean$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
            {t("curve.paneBean")}
          </text>
        ) : (
          <text data-testid="live-no-plan" x={PAD.l + PLOT_W / 2} y={bean$.top + bean$.height / 2} textAnchor="middle" fill={th.muted} fontSize="13">
            {t("live.clockOnly")}
          </text>
        )}
        <text x={PAD.l + 6} y={mic$.top - 6} fill={th.muted} fontSize="11" fontWeight="600">
          {t("live.mic")}
        </text>

        {/* Planned events: dashed neutral hairlines across both panes, labelled in the title band. */}
        {events.map((e, i) => (
          <g key={`p-${e.label}`} pointerEvents="none" data-event="planned">
            <line x1={e.x} x2={e.x} y1={bean$.top} y2={bottom} stroke={th.event} strokeWidth="1" strokeDasharray="4 4" />
            <text x={eventAt[i].left} y={bean$.top - 6 - eventAt[i].row * ROW_H} fill={th.muted} fontSize="11">
              {e.label}
            </text>
          </g>
        ))}
        {/* Your marks: solid, with the time you pressed. */}
        {marks.map((m, i) => (
          <g key={`m-${m.label}`} pointerEvents="none" data-event="marked">
            <line x1={m.x} x2={m.x} y1={bean$.top} y2={bottom} stroke={th.label} strokeWidth="1.5" />
            <text x={markAt[i].left} y={bean$.top + 12 + markAt[i].row * 14} fill={th.label} fontSize="11" fontWeight="600">
              {m.text}
            </text>
          </g>
        ))}

        {curve.length > 1 &&
          (nowS == null ? (
            <path data-testid="live-plan" d={path(curve, yB)} fill="none" stroke={th.bean} strokeOpacity="0.85" strokeWidth={th.beanW} clipPath="url(#live-bean)" />
          ) : (
            <g data-testid="live-plan">
              <path d={path(curve, yB)} fill="none" stroke={th.bean} strokeWidth={th.beanW} clipPath="url(#live-past)" />
              <path d={path(curve, yB)} fill="none" stroke={th.bean} strokeOpacity="0.5" strokeWidth={th.beanW} clipPath="url(#live-future)" />
            </g>
          ))}
        {nowX != null && (
          <line data-testid="live-now" x1={nowX} x2={nowX} y1={bean$.top} y2={bottom} stroke={th.bean} strokeWidth="1.5" pointerEvents="none" />
        )}

        {/* Mic pane: level trace and crack-like pops on the roast clock. */}
        {micOn ? (
          <g clipPath="url(#live-mic)" pointerEvents="none">
            {micHist.length > 1 && <path d={path(micHist, yM)} fill="none" stroke={th.ror} strokeWidth="1.25" />}
            {pops.map((p) => (
              <line key={p} x1={x(p)} x2={x(p)} y1={mic$.top + 2} y2={mic$.top + mic$.height * 0.45} stroke={th.label} strokeWidth="1.5" />
            ))}
            {armAtS != null && (!nowS || armAtS > nowS) && armAtS <= tMax && (
              <g>
                <line x1={x(armAtS)} x2={x(armAtS)} y1={mic$.top} y2={bottom} stroke={th.event} strokeWidth="1" strokeDasharray="3 3" />
                <text x={x(armAtS) + 4} y={bottom - 4} fill={th.muted} fontSize="11">
                  {t("live.armsAt", { t: formatClock(armAtS) })}
                </text>
              </g>
            )}
          </g>
        ) : (
          <text x={PAD.l + 8} y={mic$.top + mic$.height / 2 + 4} fill={th.muted} fontSize="12">
            {micOffText}
          </text>
        )}
        {cursor != null && <line x1={x(cursor)} x2={x(cursor)} y1={bean$.top} y2={bottom} stroke={th.label} strokeWidth="1" pointerEvents="none" />}
      </svg>
      {cursor != null && curve.length > 1 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg bg-card2 px-2.5 py-1.5 text-[12px] leading-snug text-fg ring-1 ring-line"
          style={{ top: bean$.top + 22, ...(x(cursor) > W * 0.6 ? { right: W - x(cursor) + 10 } : { left: x(cursor) + 10 }) }}
        >
          <div className="font-semibold">{formatClock(cursor)}</div>
          <div>
            {t("live.plan")} {(sampleAtTime(curve, cursor) ?? 0).toFixed(1)} °C
          </div>
        </div>
      )}
    </div>
  );
}
