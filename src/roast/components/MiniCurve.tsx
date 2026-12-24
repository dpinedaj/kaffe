import { useEffect, useRef, useState } from "react";
import { useElementWidth } from "../hooks/useElementWidth";
import { chartTheme, isHighContrast, niceScale } from "../lib/chartTheme";
import { useTheme } from "../../shared/hooks/useTheme";
import type { Point } from "../../shared/lib/kpro";

const H = 84;

/**
 * Pinned under the app header once the full chart card has scrolled away (phones and tablets). Bean curve and event
 * hairlines only; a tap scrolls back to the full chart. Fades in and out; never edits.
 */
export function MiniCurve({
  poly,
  events,
  stats,
  visible,
  ghost,
  onOpen,
}: {
  poly: Point[];
  events: number[];
  stats: string[];
  visible: boolean;
  /** Library hover preview: dashed, 40%. */
  ghost?: Point[] | null;
  onOpen: () => void;
}) {
  const boxRef = useRef<HTMLButtonElement>(null);
  const W = Math.round(Math.max(200, useElementWidth(boxRef, 360)));
  const { resolved: themeNow, style } = useTheme();
  const th = chartTheme(isHighContrast(), themeNow === "light", style);
  const [top, setTop] = useState(56);

  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTop(Math.max(0, Math.round(header.getBoundingClientRect().bottom))));
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(header);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, []);

  const tMax = Math.max(poly[poly.length - 1]?.t ?? 540, 360);
  const vals = poly.map((p) => p.v);
  const sc = niceScale(vals.length ? Math.min(...vals) : 40, vals.length ? Math.max(...vals) : 220, 3);
  const padX = 10;
  const x = (t: number) => padX + (t / tMax) * (W - padX * 2);
  const y = (v: number) => 8 + (1 - (v - sc.min) / (sc.max - sc.min)) * (H - 16);
  const d = poly.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ");

  return (
    <button
      ref={boxRef}
      type="button"
      data-testid="studio-mini"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={onOpen}
      style={{ top }}
      className={`fixed inset-x-0 z-10 block border-b border-line bg-ink px-4 pt-1.5 pb-1 text-left transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
      }`}
    >
      <div className="flex items-baseline gap-3 text-[13px] font-semibold text-fg">
        {stats.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="mt-0.5 block" strokeLinecap="round" strokeLinejoin="round">
        {events.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={4} y2={H - 4} stroke={th.event} strokeWidth="1" />
        ))}
        {ghost && ghost.length > 1 && (
          <path
            d={ghost.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ")}
            fill="none"
            stroke={th.bean}
            strokeOpacity="0.4"
            strokeDasharray="6 4"
            strokeWidth={th.beanW}
          />
        )}
        {d && <path d={d} fill="none" stroke={th.bean} strokeWidth={th.beanW} />}
      </svg>
    </button>
  );
}
