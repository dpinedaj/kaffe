import { useState } from "react";
import { Card } from "../../shared/components/ui";
import { useI18n } from "../../i18n/LocaleContext";
import { formatClock } from "../lib/curve";
import { parseKlog, type RoastLog } from "../lib/klog";
import { computeDeviationSummary, computePhases } from "../lib/overlay";
import { logMatchesRun, pickNewestLogAfter } from "../lib/liveMonitor/import";
import type { ListenSession } from "../lib/crackListen/session";
import type { RoastPlan } from "../lib/crackListen/plan";

interface DirHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterable<DirHandle | FileHandle>;
}
interface FileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}
type Picker = () => Promise<DirHandle>;

const MAX_DEPTH = 5;

async function collectKlogs(dir: DirHandle, depth = 0, out: FileHandle[] = []): Promise<FileHandle[]> {
  for await (const h of dir.values()) {
    if (h.kind === "file") {
      if (/\.klog$/i.test(h.name)) out.push(h);
    } else if (depth < MAX_DEPTH && !h.name.startsWith(".")) {
      await collectKlogs(h, depth + 1, out);
    }
  }
  return out;
}

const pct = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);

/** Post-roast: import the finished .klog (file or sync folder), match it to the run, compare plan vs actual. */
export function LiveImport({
  session,
  runStartMs,
  plan,
  onLog,
  onCompare,
}: {
  session: ListenSession;
  runStartMs: number;
  plan: RoastPlan | null;
  onLog: (log: RoastLog) => void;
  onCompare: (log: RoastLog) => void;
}) {
  const { t } = useI18n();
  const [log, setLog] = useState<RoastLog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picker = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;

  function take(text: string, name: string) {
    try {
      const l = parseKlog(text, name);
      if (l.rows.length === 0) throw new Error("empty");
      setLog(l);
      setError(null);
      onLog(l);
    } catch {
      setError(t("live.import.bad"));
    }
  }

  async function fromFolder() {
    if (!picker) return;
    try {
      const dir = await picker.call(window);
      const handles = await collectKlogs(dir);
      const files = await Promise.all(handles.map((h) => h.getFile()));
      const best = pickNewestLogAfter(files, runStartMs);
      if (!best) {
        setError(t("live.import.none"));
        return;
      }
      take(await best.text(), best.name);
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setError(t("live.import.bad"));
    }
  }

  const matched = log ? logMatchesRun(session, log) : false;
  const dev = log ? computeDeviationSummary(log) : null;
  const ph = log ? computePhases(log) : null;

  return (
    <Card className="space-y-3 p-4">
      <h3 className="text-[15px] font-semibold">{t("live.import.title")}</h3>
      <p className="text-[12px] text-muted">{t("live.import.blurb")}</p>
      <div className="flex flex-wrap gap-2">
        <label className="cursor-pointer rounded-lg bg-card2 px-3 py-2 text-[13px]">
          <input
            type="file"
            accept=".klog"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) take(await f.text(), f.name);
              e.target.value = "";
            }}
          />
          {t("live.import.file")}
        </label>
        {picker && (
          <button type="button" onClick={() => void fromFolder()} className="rounded-lg bg-card2 px-3 py-2 text-[13px]">
            {t("live.import.folder")}
          </button>
        )}
      </div>
      {error && <p className="text-[13px] text-orange">{error}</p>}
      {log && ph && dev && (
        <div className="space-y-2">
          <p className={`text-[13px] ${matched ? "text-green" : "text-orange"}`}>
            {log.fileName} · {matched ? t("live.import.matched") : t("live.import.unmatched")}
          </p>
          <dl className="space-y-1 text-[14px]">
            {(
              [
                [t("live.cmp.fc"), `${plan?.fcS != null ? formatClock(plan.fcS) : "—"} → ${log.firstCrack != null ? formatClock(log.firstCrack) : "—"}`],
                [t("live.cmp.end"), `${plan?.endS != null ? formatClock(plan.endS) : "—"} → ${formatClock(log.roastEnd)}`],
                [t("live.cmp.dtr"), `${pct(plan?.targetDtr ?? null)} → ${pct(ph.dtr)}`],
                [
                  t("live.cmp.atEnd"),
                  dev.atEnd != null ? `${dev.atEnd > 0 ? "+" : ""}${dev.atEnd.toFixed(1)} °C` : "—",
                ],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-muted">{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            onClick={() => onCompare(log)}
            className="min-h-12 w-full rounded-xl bg-blue px-4 text-[15px] font-semibold text-white"
          >
            {t("live.import.compare")}
          </button>
        </div>
      )}
    </Card>
  );
}
