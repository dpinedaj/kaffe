import { useEffect, useRef, useState } from "react";
import { scaleConnected, useScale } from "../hooks/useScale";
import { useI18n } from "../../i18n/LocaleContext";
import { Short } from "../../shared/components/Short";
import { Explain } from "../../shared/components/Explain";
import type { PourCoach, Retarget } from "../lib/scale/pourCoach";
import { MIN_DOSE_G, rescaleInRange, type DoseRescale } from "../lib/scale/doseRescale";

/** How long the "needs Web Bluetooth" note stays open on its own. */
const INFO_MS = 8000;

const fmt = (g: number) => (Math.abs(g) < 0.05 ? 0 : g).toFixed(1);

/** Connect / name + battery / disconnect. `row` fits the Kitchen card, `icon` the timer header. */
export function ScaleButton({ variant, dense = false }: { variant: "icon" | "row"; /** The dashboard card: hint behind the ⓘ, status line only when there is one. */ dense?: boolean }) {
  const { t } = useI18n();
  const s = useScale();
  const [info, setInfo] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // The "needs Web Bluetooth" note closes by itself: on a tap anywhere else, Escape, or after a few seconds.
  useEffect(() => {
    if (!info) return;
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setInfo(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setInfo(false);
    const timer = setTimeout(() => setInfo(false), INFO_MS);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", esc);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", esc);
    };
  }, [info]);
  const connected = scaleConnected(s);
  const busy = s.status === "connecting" || s.status === "reconnecting";
  const statusText =
    s.status === "connecting"
      ? t("scale.connecting")
      : s.status === "reconnecting"
        ? t("scale.reconnecting")
        : connected
          ? `${s.brand ? `${s.brand.brand} · ` : ""}${s.name ?? ""}${s.battery != null ? ` · ${t("scale.battery", { n: s.battery })}` : ""}`
          : "";

  function press() {
    if (!s.supported) setInfo((v) => !v);
    else if (connected) s.disconnect();
    else if (!busy) void s.connect();
  }
  const label = connected ? t("scale.disconnect") : t("scale.connect");

  const panel = info && !s.supported && (
    <p
      role="note"
      onClick={() => setInfo(false)}
      className="z-10 mt-2 cursor-pointer rounded-xl bg-card2 p-3 text-left text-[12px] leading-snug text-label sm:absolute sm:right-0 sm:top-full sm:w-64">
      {t("scale.unsupported")}
    </p>
  );
  const err = s.status === "error" && <p className="mt-1 text-[12px] text-orange">{t("scale.error")}</p>;

  if (variant === "icon") {
    return (
      <div ref={wrap} className="relative shrink-0">
        <button
          type="button"
          onClick={press}
          aria-label={label}
          title={connected ? `${label} (${statusText}${s.brand && !s.brand.confirmed ? `, ${t("scale.community")}` : ""})` : label}
          className={`flex h-9 items-center gap-1 rounded-full bg-card2 px-2.5 ${connected ? "text-green" : "text-fg"} ${s.supported ? "" : "opacity-60"}`}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 9l14 8-7 4.5V2.5L19 7 5 15" />
          </svg>
          {connected && s.battery != null && <span className="text-[11px] tabular-nums">{s.battery}%</span>}
        </button>
        {/* Below the timer header, which starts under the iPhone status bar (safe area). */}
        {info && !s.supported && <div className="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+3.5rem)] z-40 shadow-lg">{panel}</div>}
        {s.diag && connected && (
          <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+3.5rem)] z-10">
            <ScaleDebugPanel />
          </div>
        )}
      </div>
    );
  }
  return (
    <div ref={wrap} className={`relative px-4 ${dense ? "py-2" : "py-3"}`}>
      {/* Dense (narrow card): the label never shrinks under its ⓘ; the button wraps below instead. */}
      <div className={`flex items-center justify-between ${dense ? "flex-wrap gap-x-2 gap-y-1.5" : "gap-4"}`}>
        <div className={dense ? "shrink-0" : "min-w-0"}>
          <div className="flex items-center gap-1.5 text-[15px] text-fg">
            {t("scale.label")}
            {dense && s.supported && !statusText && (
              <Explain title={t("scale.label")}>
                <p>{t("scale.hint")}</p>
                <p className="mt-1">{t("scale.hintBrands")}</p>
              </Explain>
            )}
          </div>
          {(!dense || statusText || !s.supported) && <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] leading-snug text-muted">
            {s.supported ? (
              statusText || (
                <>
                  {t("scale.hint")}
                  <Explain title={t("scale.label")}>
                    <p>{t("scale.hintBrands")}</p>
                  </Explain>
                </>
              )
            ) : (
              t("scale.unsupportedShort")
            )}
            {connected && s.brand && !s.brand.confirmed && (
              <span className="ml-1.5 rounded-full bg-card2 px-1.5 py-0.5 align-middle text-[10px] text-label" data-testid="scale-community-tag">
                {t("scale.community")}
              </span>
            )}
          </div>}
        </div>
        <button
          type="button"
          onClick={press}
          className="shrink-0 rounded-lg bg-card2 px-3 py-1.5 text-[14px] font-medium text-accent-ink"
        >
          {label}
        </button>
      </div>
      {panel}
      {err}
      {connected && <ScaleDebugPanel />}
    </div>
  );
}

/** `?scale=debug` only: raw packet, counters, parsed values and a tare that shows what was written. */
function ScaleDebugPanel() {
  const s = useScale();
  const d = s.diag;
  if (!d) return null;
  const st = d.stats;
  return (
    <div className="mt-2 rounded-xl bg-card2 p-3 text-left font-mono text-[11px] leading-snug text-label" data-testid="scale-debug">
      <div className="break-all">raw: {d.lastHex ?? "—"}</div>
      <div>
        ok {st.accepted} · rejected {st.rejected} (short {st.short}, header {st.header}, checksum {st.checksum})
      </div>
      <div>
        grams {s.reading?.grams ?? "—"} · flow {s.reading?.flowGps ?? "—"} · battery {s.reading?.battery ?? "—"} · timer {s.reading?.timerMs ?? "—"} ms
      </div>
      <button type="button" onClick={() => void s.sendTareDebug()} className="mt-1.5 rounded-lg bg-card px-2.5 py-1 text-[12px] font-semibold text-accent-ink">
        Send tare
      </button>
      {d.tare && (
        <div className={d.tare.ok ? "text-green" : "text-red"}>
          wrote: {d.tare.bytes} · {d.tare.ok ? "write resolved" : `write failed ${d.tare.error ?? ""}`}
        </div>
      )}
    </div>
  );
}

/** Always-visible live grams + Tare while a scale is connected. */
export function ScaleTareStrip() {
  const { t } = useI18n();
  const s = useScale();
  if (!scaleConnected(s)) return null;
  return (
    <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 pt-2">
      <span className="text-[13px] tabular-nums text-label" data-testid="scale-grams-strip">
        {s.status === "reconnecting" ? t("scale.reconnecting") : t("scale.grams", { g: fmt(s.reading?.grams ?? 0) })}
      </span>
      <button type="button" onClick={() => void s.tare()} className="rounded-full bg-card2 px-3.5 py-1 text-[13px] font-semibold text-fg">
        {t("scale.tare")}
      </button>
    </div>
  );
}

/** Prep: weigh the dose with live grams; "Use" rescales the pours to it, keeping the ratio. Renders nothing without a scale. */
export function PrepWeigh({
  doseG,
  rescale,
  onUse,
  onUndo,
  locked = false,
}: {
  doseG: number;
  rescale: DoseRescale | null;
  onUse: (g: number) => void;
  onUndo: () => void;
  /** The timer has started: the pours are in motion, so the dose can no longer be applied. */
  locked?: boolean;
}) {
  const { t } = useI18n();
  const s = useScale();
  if (!scaleConnected(s)) return null;
  const g = s.reading?.grams ?? 0;
  const outOfRange = g >= MIN_DOSE_G && !rescaleInRange(doseG, g);
  const changed = rescale != null && rescale.factor !== 1;
  return (
    <div className="mb-2 rounded-xl bg-accent-soft p-3" role="status">
      <div className="text-[15px] font-semibold text-fg">{t("scale.weigh", { dose: doseG })}</div>
      <div className="mt-1 text-[28px] font-semibold tabular-nums leading-none text-fg">{t("scale.grams", { g: fmt(g) })}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={g < MIN_DOSE_G || outOfRange || locked}
          onClick={() => onUse(g)}
          className="rounded-lg bg-card2 px-3 py-1.5 text-[13px] font-semibold text-accent-ink disabled:opacity-50"
          data-testid="use-dose"
        >
          {t("scale.useDose", { g: fmt(g) })}
        </button>
        {rescale && !locked && (
          <button type="button" onClick={onUndo} className="text-[13px] font-semibold text-muted">
            {t("scale.rescaledUndo", { from: doseG })}
          </button>
        )}
      </div>
      {outOfRange && !locked && (
        <div className="mt-2 text-[13px] leading-snug text-orange" data-testid="dose-range">
          <Short text={t("scale.doseRange", { from: doseG })} />
        </div>
      )}
      {changed && (
        <div className="mt-2 text-[13px] leading-snug text-label" data-testid="dose-rescaled">
          <div className="font-semibold text-fg">{t("scale.rescaled", { from: rescale.recipeDoseG, to: rescale.doseG, ratio: rescale.ratio })}</div>
          <div className="mt-0.5 text-muted"><Short text={t("scale.rescaledNote", { from: rescale.recipeDoseG, to: rescale.doseG })} /></div>
        </div>
      )}
      {rescale?.warn && (
        <div className="mt-2 text-[13px] leading-snug text-orange" data-testid="dose-warn">
          <Short text={t("scale.doseWarn", { pct: Math.round(rescale.differsBy * 100), from: rescale.recipeDoseG })} />
        </div>
      )}
    </div>
  );
}

const HINT_TONE: Record<PourCoach["status"], string> = {
  behind: "text-orange",
  "on-track": "text-green",
  ahead: "text-orange",
  done: "text-red",
  over: "text-red",
};

/** Pour window: big grams, dual bar (scale vs expected) and the coach hint. */
export function PourScale({ coach, grams, toG }: { coach: PourCoach; grams: number; toG: number }) {
  const { t } = useI18n();
  const pct = (g: number) => `${Math.min(100, Math.max(0, (g / Math.max(1, toG)) * 100))}%`;
  const hint =
    coach.hint === "faster"
      ? t("scale.hint.faster")
      : coach.hint === "slower"
        ? t("scale.hint.slower")
        : coach.hint === "stop"
          ? t("scale.hint.stop")
          : coach.hint === "over"
            ? t("scale.hint.over", { g: fmt(grams - toG) })
            : t("scale.hint.onTrack");
  return (
    <div className="mt-2" data-testid="pour-scale">
      <div className="flex items-baseline gap-2">
        <span className="text-[34px] font-semibold tabular-nums leading-none text-fg" data-testid="scale-grams">
          {fmt(grams)} g
        </span>
        <span className="text-[13px] tabular-nums text-muted">{t("scale.expected", { g: Math.round(coach.expectedG), target: toG })}</span>
      </div>
      <div className="mt-2 space-y-1" aria-hidden="true">
        <div className="h-2 overflow-hidden rounded-full bg-card2">
          <div className="h-full bg-fg transition-[width] duration-150" style={{ width: pct(grams) }} />
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-card2">
          <div className="h-full bg-accent/70 transition-[width] duration-200" style={{ width: pct(coach.expectedG) }} />
        </div>
      </div>
      <div className={`mt-2 text-[16px] font-semibold ${HINT_TONE[coach.status]}`} data-testid="pour-hint">
        {hint}
      </div>
    </div>
  );
}

/** Wait window: where the scale ended up vs the pour target, and (a suggestion, never silent) how to re-aim the pours to come. */
export function WaitScale({
  grams,
  toG,
  retarget,
  shifted,
  onShift,
}: {
  grams: number;
  toG: number;
  retarget?: Retarget;
  shifted?: boolean;
  onShift?: (r: Retarget) => void;
}) {
  const { t } = useI18n();
  const r = retarget;
  const shiftable = r != null && (r.kind === "overshoot" || r.kind === "undershoot");
  return (
    <div className="mt-1 text-[14px] tabular-nums text-label" data-testid="wait-scale">
      {t("scale.final", { g: fmt(grams), target: toG })}
      {r && shiftable && (
        <div className="mt-2 text-[13px] leading-snug text-orange" data-testid="retarget">
          {shifted ? (
            <span className="text-green">{t("scale.retarget.done")}</span>
          ) : (
            <>
              <div>{t(r.kind === "overshoot" ? "scale.retarget.over" : "scale.retarget.under", { g: fmt(Math.abs(r.deltaG)), total: r.totalG })}</div>
              <button
                type="button"
                onClick={() => onShift?.(r)}
                className="mt-1.5 rounded-lg bg-card2 px-3 py-1.5 text-[13px] font-semibold text-accent-ink"
              >
                {t("scale.retarget.apply")}
              </button>
            </>
          )}
        </div>
      )}
      {r?.kind === "beyondTotal" && (
        <div className="mt-2 text-[13px] leading-snug text-orange" data-testid="retarget">
          {t("scale.retarget.beyond", { total: r.totalG })}
        </div>
      )}
    </div>
  );
}
