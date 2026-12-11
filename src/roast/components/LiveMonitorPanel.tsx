import { useEffect, useRef, useState } from "react";
import { Card } from "../../shared/components/ui";
import { useI18n } from "../../i18n/LocaleContext";
import { formatClock } from "../lib/curve";
import { downloadText } from "../lib/generate";
import { parseKlog, type RoastLog } from "../lib/klog";
import type { KproProfile } from "../../shared/lib/kpro";
import { createLiveMonitor, type LiveMonitor, type MonitorEvent, type MonitorSnapshot } from "../lib/liveMonitor/monitor";
import { replayLog, type ReplayHandle } from "../lib/liveMonitor/replay";

/** Dev/demo only (`?live=replay`): drive the live monitor from a chosen .klog. No roaster involved. */
export function isReplayEnabled(): boolean {
  return typeof location !== "undefined" && new URLSearchParams(location.search).get("live") === "replay";
}

const SPEEDS = [1, 10, 60, 0] as const;

export function LiveMonitorPanel({ profile }: { profile: KproProfile | null }) {
  const { t } = useI18n();
  const [log, setLog] = useState<RoastLog | null>(null);
  const [speed, setSpeed] = useState<number>(10);
  const [running, setRunning] = useState(false);
  const [snap, setSnap] = useState<MonitorSnapshot | null>(null);
  const [alerts, setAlerts] = useState<MonitorEvent[]>([]);
  const [fcAt, setFcAt] = useState<number | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);
  const handle = useRef<ReplayHandle | null>(null);
  const monitor = useRef<LiveMonitor | null>(null);

  useEffect(() => () => handle.current?.stop(), []);

  async function pick(file: File) {
    try {
      setLog(parseKlog(await file.text(), file.name));
      setSnap(null);
      setAlerts([]);
      setFcAt(null);
      setRecorded(null);
    } catch {
      setLog(null);
    }
  }

  function start() {
    if (!log) return;
    handle.current?.stop();
    const m = createLiveMonitor(profile ?? log.design);
    monitor.current = m;
    setAlerts([]);
    setFcAt(null);
    setRecorded(null);
    setRunning(true);
    const h = replayLog(
      log,
      (s) => {
        const ev = m.push(s);
        if (ev.length) setAlerts((a) => [...a, ...ev]);
        setSnap(m.snapshot());
      },
      (_k, ft) => {
        m.markFc(ft);
        setFcAt(ft);
      },
      speed === 0 ? { instant: true } : { speed },
    );
    handle.current = h;
    void h.done.then(() => {
      m.end(log.roastEnd);
      setRunning(false);
      setRecorded(m.toKlogText());
    });
  }

  const dev = snap?.deviation;
  return (
    <Card className="space-y-3 p-4">
      <h3 className="text-[15px] font-semibold">{t("live.replay.title")}</h3>
      <p className="text-[12px] text-muted">{t("live.replay.blurb")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="cursor-pointer rounded-lg bg-card2 px-3 py-2 text-[13px]">
          <input
            type="file"
            accept=".klog"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pick(f);
              e.target.value = "";
            }}
          />
          {log ? log.fileName : t("live.replay.pick")}
        </label>
        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="min-h-9 rounded-lg bg-card2 px-2 text-[13px] text-white"
          aria-label={t("live.replay.speed")}
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s === 0 ? t("live.replay.instant") : `${s}×`}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!log || running}
          onClick={start}
          className="min-h-9 rounded-lg bg-blue px-3 text-[13px] font-semibold text-white disabled:opacity-40"
        >
          {t("live.replay.start")}
        </button>
        {running && (
          <button type="button" onClick={() => handle.current?.stop()} className="min-h-9 rounded-lg px-3 text-[13px] text-muted">
            {t("live.stop")}
          </button>
        )}
      </div>
      {snap && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("live.mon.time")} value={formatClock(snap.t)} />
          <Stat label={t("live.mon.temp")} value={snap.meanTemp != null ? `${snap.meanTemp.toFixed(1)} °C` : "—"} />
          <Stat label={t("live.mon.ror")} value={snap.ror != null ? `${snap.ror.toFixed(1)} °C/min` : "—"} />
          <Stat
            label={t("live.mon.dev")}
            value={dev != null ? `${dev > 0 ? "+" : ""}${dev.toFixed(1)} °C` : "—"}
            tone={snap.state === "ok" ? undefined : "text-orange"}
          />
          <Stat
            label={t("live.mon.fcPred")}
            value={
              fcAt != null
                ? `${formatClock(fcAt)} ✓`
                : snap.fcPrediction
                  ? `${formatClock(snap.fcPrediction.atS)} (${t("live.mon.in", { t: formatClock(snap.fcPrediction.remainingS) })})`
                  : "—"
            }
          />
        </dl>
      )}
      {snap && snap.state !== "ok" && (
        <div role="alert" className="rounded-lg bg-orange px-3 py-2 text-[14px] font-semibold text-black">
          {t(snap.state === "above" ? "live.mon.above" : "live.mon.below", { c: String(Math.abs(Math.round((dev ?? 0) * 10) / 10)) })}
        </div>
      )}
      {alerts.length > 0 && (
        <ul className="space-y-1 text-[12px] text-label">
          {alerts.map((a, i) => (
            <li key={i}>
              {formatClock(a.t)} ·{" "}
              {a.type === "deviation"
                ? t(a.dir === "above" ? "live.mon.evAbove" : "live.mon.evBelow", { c: Math.abs(a.deviation).toFixed(1) })
                : a.type === "deviation-clear"
                  ? t("live.mon.evClear")
                  : t("live.mon.evFcTemp", { c: a.temp.toFixed(0) })}
            </li>
          ))}
        </ul>
      )}
      {recorded && (
        <button
          type="button"
          onClick={() => downloadText("kaffe-live-replay.klog", recorded)}
          className="min-h-9 rounded-lg bg-card2 px-3 text-[13px]"
        >
          {t("live.replay.download")}
        </button>
      )}
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className={`text-[18px] font-semibold tabular-nums ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
