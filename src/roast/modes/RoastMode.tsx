import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { Info } from "../../shared/components/Info";
import { Short } from "../../shared/components/Short";
import { ProfilePicker } from "../components/ProfilePicker";
import { Phase } from "../../shared/components/Phase";
import { Button, Card } from "../../shared/components/ui";
import { useIsLg, useMediaQuery } from "../../shared/hooks/useMediaQuery";
import { ScrollFade } from "../../shared/components/ScrollFade";
import { isReplayEnabled, LiveMonitorPanel } from "../components/LiveMonitorPanel";
import { LiveImport } from "../components/LiveImport";
import { LiveChart } from "../components/LiveChart";
import { exportSessionJson } from "../lib/crackListen/session";
import { formatClock, levelToTemp } from "../lib/curve";
import { downloadText } from "../lib/generate";
import { NONE_ID, STUDIO_ID, useLiveSession, useLiveTick, type MicState } from "../lib/live/LiveSessionProvider";
import { bagFromSession } from "../lib/roastBag";
import type { RoastToBag } from "../../shared/lib/roastToBag";
import type { ModeSlots } from "./types";

/** My coffees, provided by the shell so Roast code never imports Brew. */
export interface CoffeesBridge {
  has: (roastId: string) => boolean;
  add: (r: RoastToBag) => void;
  open: () => void;
}

const pct = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);

const MIC_TEXT: Record<MicState, MessageKey> = {
  off: "live.chipOff",
  on: "live.chipOff",
  denied: "live.chipDenied",
  nomic: "live.chipNone",
  unsupported: "live.chipUnsupported",
  other: "live.chipOff",
};

function StripTile({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col justify-center rounded-2xl bg-card px-3 ${className}`}>
      <div className="text-[24px] leading-none font-semibold text-fg tabular-nums">{value}</div>
      <div className="mt-1 text-[11px] leading-tight text-muted">{label}</div>
    </div>
  );
}

/** What the strip, its phone note and the pinned clock show: all from the session plan, never from Plan's state. */
function useStripValues() {
  const { t } = useI18n();
  const s = useLiveSession();
  const k = useLiveTick();
  const { plan, stage, charged, summary } = s;
  const { roastS, markS, dev } = k;
  const done = stage === "done" && summary;
  const clock = done ? formatClock(summary.stopS) : charged ? formatClock(roastS) : "0:00";
  const phase = stage === "done" ? t("live.done") : t(k.phaseKey);
  const hasPlan = plan != null;
  // First-crack tile: countdown while waiting, your mark afterwards, the plan before the roast.
  let fc = { value: plan?.fcS != null ? formatClock(plan.fcS) : "—", label: t("live.tl.fc") };
  if (done) fc = { value: summary.markS != null ? formatClock(summary.markS) : "—", label: t("live.tl.fc") };
  else if (charged && markS == null && plan?.fcS != null)
    fc = { value: formatClock(Math.abs(plan.fcS - roastS)), label: roastS < plan.fcS ? t("live.stripFcIn") : t("live.stripFcPast") };
  else if (markS != null) fc = { value: formatClock(markS), label: t("live.tl.fc") };
  const dtr = done
    ? { value: pct(summary.dtr), label: t("live.sumDtr") }
    : dev
      ? { value: pct(dev.dtr), label: t("live.dtr") }
      : { value: pct(plan?.targetDtr ?? null), label: t("live.dtrTarget") };
  // Once done, the end is when the roast was stopped, not what the profile planned.
  const end = done
    ? { value: formatClock(summary.stopS), label: t("live.tl.end") }
    : dev?.endS != null
      ? { value: formatClock(dev.endS), label: t("live.endAbout") }
      : { value: plan?.endS != null ? formatClock(plan.endS) : "—", label: t("live.tl.end") };
  return { clock, phase, hasPlan, fc, dtr, end, showFc: hasPlan || markS != null || Boolean(done), showDtr: hasPlan || dev != null || Boolean(done) };
}

function RoastStrip() {
  const v = useStripValues();
  return (
    <div className="flex h-full gap-2" data-testid="roast-strip">
      <div className="flex min-w-0 flex-[2] flex-col items-start justify-center rounded-2xl bg-card px-4 md:pb-1.5" data-testid="roast-clock">
        <span className="text-[48px] leading-none font-bold tabular-nums md:text-[60px]" aria-live="off">
          {v.clock}
        </span>
        <span className="text-[12px] leading-tight font-semibold tracking-wide text-muted uppercase">{v.phase}</span>
      </div>
      {v.showFc && <StripTile value={v.fc.value} label={v.fc.label} />}
      {v.showDtr && <StripTile value={v.dtr.value} label={v.dtr.label} className="max-md:hidden" />}
      {v.hasPlan && <StripTile value={v.end.value} label={v.end.label} className="max-md:hidden" />}
    </div>
  );
}

/**
 * Desk clock card: the same numbers as the phone strip, in a card. The roomy spacing starts at 860px of window height:
 * on shorter windows the card (half the page) is too short for it, above all where a Spanish label takes two lines.
 * Below 760px the clock is smaller too: on a wide, short window it would be at its largest where the room is least.
 * At 1024px wide the card is so narrow that a two-digit clock needs a little less than 56px, and the rows stay tight
 * so that each label keeps to one line.
 */
function ClockCard() {
  const v = useStripValues();
  const stat = (value: string, label: string) => (
    <div className="flex items-baseline justify-between gap-1.5 rounded-lg bg-card2 px-1.5 py-0.5 [@media(min-height:860px)]:rounded-xl [@media(min-height:860px)]:px-3 [@media(min-height:860px)]:py-2">
      <span className="min-w-0 text-[11px] leading-tight text-muted">{label}</span>
      <span className="shrink-0 text-[18px] leading-none font-semibold text-fg tabular-nums">{value}</span>
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="roast-strip">
      <div data-testid="roast-clock">
        <div className="text-[clamp(44px,5vw,72px)] leading-none font-bold tracking-tight tabular-nums [@media(max-height:759px)]:text-[min(56px,5.2vw)]" aria-live="off">
          {v.clock}
        </div>
        <div className="text-[12px] leading-tight font-semibold tracking-wide text-muted uppercase">{v.phase}</div>
      </div>
      <div className="mt-1.5 flex flex-col gap-0.5 [@media(min-height:860px)]:mt-3 [@media(min-height:860px)]:gap-2">
        {v.showFc && stat(v.fc.value, v.fc.label)}
        {v.showDtr && stat(v.dtr.value, v.dtr.label)}
        {v.hasPlan && stat(v.end.value, v.end.label)}
      </div>
    </div>
  );
}

function StripNote() {
  const v = useStripValues();
  if (!v.hasPlan && !v.showDtr) return null;
  return <>{`${v.dtr.label} ${v.dtr.value}${v.hasPlan ? ` · ${v.end.label} ${v.end.value}` : ""}`}</>;
}

/** Phones: pinned under the header once the strip has scrolled away, so the clock is always in sight mid-roast. */
function MiniClock({ stageRef, active }: { stageRef: RefObject<HTMLElement | null>; active: boolean }) {
  const s = useLiveSession();
  const v = useStripValues();
  const [gone, setGone] = useState(false);
  const [top, setTop] = useState(56);
  useEffect(() => {
    const el = stageRef.current?.querySelector('[data-testid="studio-stats"]');
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setGone(!e.isIntersecting && e.boundingClientRect.top < 120), {
      rootMargin: "-100px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [stageRef, active]);
  useEffect(() => {
    // Not just "header": the desk rail is one too, first in the page and hidden on phones.
    const header = document.querySelector('[data-testid="phone-header"]');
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
  const visible = active && gone && s.running;
  return (
    <button
      type="button"
      data-testid="roast-mini-clock"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      style={{ top }}
      onClick={() => stageRef.current?.scrollIntoView({ block: "start" })}
      className={`fixed inset-x-0 z-10 flex items-center gap-3 border-b border-line bg-ink px-4 py-1.5 text-left transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[36px] leading-none font-bold tabular-nums text-fg">{v.clock}</span>
        <span className="text-[12px] leading-tight font-semibold tracking-wide text-muted uppercase">{v.phase}</span>
      </span>
      {v.showFc && (
        <span className="shrink-0 text-right text-[12px] text-muted">
          <span className="block text-[18px] leading-tight font-semibold text-fg tabular-nums">{v.fc.value}</span>
          {v.fc.label}
        </span>
      )}
    </button>
  );
}

/** Text for the "● 5:12" pill on the Roast tab. */
export function RoastPillText() {
  const s = useLiveSession();
  const k = useLiveTick();
  return <>{s.charged ? `● ${formatClock(k.roastS)}` : "●"}</>;
}

/** `primary`: just the step button (the desktop banner); `rest`: the secondary marks (the Marks card); `all`: both (phones). */
function RunControls({ part = "all" }: { part?: "all" | "primary" | "rest" }) {
  const { t } = useI18n();
  const s = useLiveSession();
  const k = useLiveTick();
  const { stage, charged } = s;
  if (stage === "done") return null;
  const primary = { idle: ["live.start", s.start], started: ["live.charge", s.charge], charged: ["live.markFc", () => s.mark("manual")], marked: ["live.done", s.finish] } as const;
  const [label, action] = primary[stage];
  const main = (
    <Button
      type="button"
      onClick={action}
      className={part === "primary" ? "min-h-12 rounded-full bg-warm! px-8 text-[16px] font-bold text-on-warm!" : "min-h-16 w-full rounded-2xl bg-warm! text-[22px] font-bold text-on-warm!"}
      data-testid="roast-primary"
    >
      {t(label)}
    </Button>
  );
  if (part === "primary") return main;
  return (
    <div className={part === "rest" ? "space-y-2" : "space-y-2 max-lg:sticky max-lg:bottom-[calc(0.25rem+env(safe-area-inset-bottom))] max-lg:z-[15] max-lg:rounded-[14px] max-lg:bg-(--lg-solid) max-lg:py-2 max-lg:shadow-[0_0_0_6px_var(--lg-solid),0_0_0_7px_var(--lg-rim),0_14px_30px_4px_rgb(0_0_0/0.25)] max-lg:pr-[4.5rem]"}>
      {part === "all" && main}
      {charged && k.ccS == null && stage === "charged" && (
        <Button type="button" variant="secondary" onClick={s.markCc} className="w-full">
          {t("live.markCc")}
        </Button>
      )}
      {stage === "charged" && (
        <Button type="button" variant="secondary" onClick={s.finish} className="w-full">
          {t("live.done")}
        </Button>
      )}
      {charged && k.ccS != null && (
        <p className="px-1 text-[13px] text-muted">{t("live.sumCc", { t: formatClock(k.ccS) })}</p>
      )}
      {stage !== "idle" && (
        <div className="flex justify-end">
          <Button variant="ghost" onClick={s.abort} className="text-red! ring-1 ring-red/60">
            {t("live.stopListening")}
          </Button>
        </div>
      )}
    </div>
  );
}

function DevWarning() {
  const { t } = useI18n();
  const s = useLiveSession();
  const k = useLiveTick();
  if (!s.charged || k.shortDev == null) return null;
  return (
    <div role="alert" className="flex items-start gap-2 text-[13px] font-semibold text-orange">
      <span aria-hidden="true">⚠</span>
      <Short text={t("live.shortDev", { s: Math.round(k.shortDev) })} title={t("live.dev")} />
    </div>
  );
}

function MicStatus() {
  const { t } = useI18n();
  const s = useLiveSession();
  const { det, clockOffset } = useLiveTick();
  const b = det?.baseline ? det.baseline.toExponential(1) : "—";
  const status = !det
    ? t("live.statusWarm")
    : det.stopped
      ? t("live.statusStopped")
      : det.armAt == null
        ? t("live.statusAlways", { b })
        : det.armed
          ? t("live.statusArmed", { t: formatClock(Math.max(0, det.armAt - clockOffset)), b })
          : t("live.statusWaiting", { t: formatClock(Math.max(0, det.armAt - clockOffset)) });
  return (
    <div className="flex items-center gap-2 text-[13px] text-muted">
      {t("live.mic")}
      <span className="min-w-0 truncate rounded-full bg-card2 px-2 py-0.5 text-[12px] text-label" data-testid="mic-chip">
        {s.running && s.mic === "on" ? status : t(MIC_TEXT[s.mic])}
      </span>
      <Info title={t("live.mic")}>
        <p>{t("live.tip")}</p>
      </Info>
    </div>
  );
}

function RoastChartCard({ lg }: { lg: boolean }) {
  const { t } = useI18n();
  const s = useLiveSession();
  const k = useLiveTick();
  const { plan, curve } = s;
  return (
    <Card className={`flex flex-col p-3 ${lg ? "min-h-0 flex-1" : ""}`}>
      <div className={lg ? "flex min-h-0 flex-1 flex-col" : "flex h-[360px] flex-col"}>
        <LiveChart
          plan={plan}
          curve={curve}
          nowS={s.charged ? k.roastS : null}
          ccS={k.ccS}
          fcS={k.markS}
          micOn={(s.mic === "on" && s.running) || (s.stage === "done" && k.micHist.length > 1)}
          micOffText={t(MIC_TEXT[s.mic])}
          micHist={k.micHist}
          pops={k.pops}
          armAtS={k.det?.armAt != null ? k.det.armAt - k.clockOffset : null}
        />
      </div>
    </Card>
  );
}

/**
 * Roast mode: a slot provider like Plan and Review, reading the live session (which lives above, in the provider, so it
 * survives mode switches). It subscribes only to the stable session context; the parts that show the clock are small
 * components reading the tick context, so the workspace does not re-render four times a second mid-roast.
 */
export function useRoastMode({
  stageRef,
  active,
  coffees,
}: {
  stageRef: RefObject<HTMLElement | null>;
  active: boolean;
  coffees: CoffeesBridge;
}): ModeSlots {
  const { t } = useI18n();
  const lg = useIsLg();
  const s = useLiveSession();
  const [setupOpen, setSetupOpen] = useState(true);
  // Setup folds away once the roast starts and comes back for the next one.
  useEffect(() => {
    setSetupOpen(!s.running);
  }, [s.running]);

  const { plan, stage } = s;
  const idleLike = stage === "idle" || stage === "done";

  const profileBlock = (
    <>
      <ProfilePicker
        label={t("live.profile")}
        value={s.profileId}
        noneId={NONE_ID}
        noneLabel={t("live.noProfile")}
        extra={s.preset ? { id: STUDIO_ID, label: t("live.fromStudio", { name: s.preset.name }) } : undefined}
        library={s.library}
        disabled={s.running}
        onPick={s.setProfileId}
      />
      {plan?.fcS != null && (
        <p className="text-[13px] text-label" data-testid="live-expected">
          {t("live.expected", { t: formatClock(plan.fcS), c: plan.fcTemp?.toFixed(0) ?? "—" })}
          {plan.endS != null && ` · ${t("live.planEnd", { t: formatClock(plan.endS) })}`}
          {plan.targetDtr != null && ` · ${t("live.targetDtr", { p: (plan.targetDtr * 100).toFixed(0) })}`}
        </p>
      )}
      {s.profile && plan?.fcS == null && <p className="text-[13px] text-orange">{t("live.noFcPlan")}</p>}
    </>
  );
  const listenBlock = (
    <>
      <MicStatus />
      {s.aiConfigured && (
        <label className="flex items-start gap-2 text-[13px] text-label">
          <input type="checkbox" className="mt-1" checked={s.commentaryOn} onChange={(e) => s.setCommentaryOn(e.target.checked)} />
          <span>
            {t("live.ai.toggle")}
            <span className="block text-[12px] text-muted"><Short text={t("live.ai.hint")} title={t("live.ai.toggle")} /></span>
          </span>
        </label>
      )}
      {stage === "idle" && isReplayEnabled() && <LiveMonitorPanel profile={s.profile} />}
    </>
  );
  const setup = (
    <Phase
      tone="orange"
      fixed={lg && !s.running}
      title={t("live.phaseSetup")}
      summary={s.profile ? s.profileName : t("live.noProfile")}
      explain={{ title: t("live.title"), body: t("live.blurb") }}
      open={(lg && !s.running) || setupOpen}
      onToggle={() => setSetupOpen((o) => !o)}
    >
      <div className="space-y-3">
        {profileBlock}
        {listenBlock}
      </div>
    </Phase>
  );

  const summary =
    stage === "done" && s.summary ? (
      <Card className="space-y-3 p-4">
        <h2 className="text-[17px] font-semibold">{t("live.summary")}</h2>
        {s.summary.saveFailed && <p role="alert" className="text-[13px] text-red">{t("live.saveFailed")}</p>}
        <dl className="space-y-2 text-[15px]">
          {(
            [
              ["live.sumMark", s.summary.markS != null ? formatClock(s.summary.markS) : "—"],
              ["live.sumAlert", s.summary.alertS != null ? formatClock(s.summary.alertS) : "—"],
              ["live.sumStop", formatClock(s.summary.stopS)],
              ["live.sumDtr", pct(s.summary.dtr)],
            ] as [MessageKey, string][]
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-muted">{t(k)}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {s.summary.ccS != null && <p className="text-[13px] text-muted">{t("live.sumCc", { t: formatClock(s.summary.ccS) })}</p>}
        <Button type="button" variant="secondary" className="w-full" onClick={s.onOpenReview}>
          {t("live.openOverlay")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() =>
            downloadText(`kaffe-live-${s.summary!.session.startedAt.slice(0, 16)}.json`, exportSessionJson(s.summary!.session), "application/json")
          }
        >
          {t("live.export")}
        </Button>
        {(() => {
          const sum = s.summary!;
          const bag = bagFromSession(sum.session, s.profileName, s.library.find((p) => p.id === sum.libraryId));
          return coffees.has(bag.roastId) ? (
            <div className="flex items-center justify-center gap-1 text-[13px] text-green">
              {t("coffees.inMine")} ·
              <Button type="button" variant="ghost" size="sm" onClick={coffees.open}>
                {t("coffees.open")}
              </Button>
            </div>
          ) : (
            <Button type="button" variant="secondary" className="w-full" onClick={() => coffees.add(bag)}>
              {t("library.addCoffee")}
            </Button>
          );
        })()}
        {s.continueInCoach && (
          <Button type="button" variant="secondary" className="w-full" onClick={s.continueInCoach}>
            {t("coach.continueLive")}
          </Button>
        )}
        <Button type="button" variant="ghost" className="w-full text-muted" onClick={s.newRoast}>
          {t("live.newRoast")}
        </Button>
      </Card>
    ) : null;

  const panel: ReactNode = (
    <div className="space-y-4">
      <RunControls />
      <DevWarning />
      {stage === "started" && <p className="text-[14px] text-label">{t("live.hint.started")}</p>}
      {s.note && (
        <Card className="px-4 py-3">
          <div className="text-[12px] text-muted">
            {t("live.ai.title")} · {t(`live.ai.event.${s.note.event}` as MessageKey)}
          </div>
          <p className="mt-1 text-[14px] text-label">{s.note.text}</p>
        </Card>
      )}
      {summary}
      {!idleLike || stage === "idle" ? setup : null}
      {stage === "done" && s.summary && (
        <LiveImport
          session={s.summary.session}
          runStartMs={s.summary.runStartMs}
          plan={plan}
          onLog={(log) => {
            const sum = s.summary!;
            if (sum.libraryId) s.onRecordRoast(sum.libraryId, { ...sum.record, logName: log.fileName, logFcS: log.firstCrack ?? undefined });
          }}
          onCompare={(log) => s.onCompare(s.profile, log)}
        />
      )}
      {s.aiConfigured && s.running && (
        <Button type="button" variant="secondary" className="w-full" onClick={s.openCoachPanel}>
          {t("coach.open")}
        </Button>
      )}
      <div className="px-1 text-[12px] text-muted"><Short text={t("live.privacy")} title={t("live.mic")} /></div>
    </div>
  );

  const tall = useMediaQuery("(min-height: 720px)");
  const fit = lg && tall;
  const level = Number(s.profile?.raw.recommended_level);
  const dropC = s.profile && Number.isFinite(level) ? levelToTemp(s.profile.roastLevels, level) : null;
  const bannerSummary =
    plan?.fcS != null
      ? [t("live.followLead"), t("live.fcDue", { t: formatClock(plan.fcS) }), dropC ? t("plan.sumDrop", { c: Math.round(dropC) }) : ""].filter(Boolean).join(" · ")
      : t("live.noPlanLine");

  if (lg) {
    const card = `flex min-w-0 flex-col p-4 ${fit ? "min-h-0" : ""}`;
    const head = (title: string, info?: ReactNode) => (
      <div className="mb-2 flex items-center gap-1.5">
        <h3 className="text-[17px] font-semibold text-fg">{title}</h3>
        {info}
      </div>
    );
    const body = (children: ReactNode) => (
      <ScrollFade inner={fit} className="-mx-4 px-4">
        {children}
      </ScrollFade>
    );
    const desk = (
      <div data-testid="live-cards" className={`grid min-w-0 grid-cols-3 gap-3.5 ${fit ? "h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
        <Card className={card}>
          {head(t("live.cardPlan"), <Info title={t("live.title")}>{t("live.blurb")}</Info>)}
          {body(<div className="space-y-3">{profileBlock}</div>)}
        </Card>
        <Card className={card}>
          {head(t("live.cardClock"))}
          {body(<ClockCard />)}
        </Card>
        <Card className={card}>
          {head(t("live.cardMarks"))}
          {body(
            <div className="space-y-3">
              <RunControls part="rest" />
              <DevWarning />
              {stage === "started" && <p className="text-[13px] text-label">{t("live.hint.started")}</p>}
              {stage === "idle" && <p className="text-[12px] text-muted">{t("live.marksIdle")}</p>}
              {s.note && (
                <div>
                  <div className="text-[12px] text-muted">
                    {t("live.ai.title")} · {t(`live.ai.event.${s.note.event}` as MessageKey)}
                  </div>
                  <p className="mt-1 text-[14px] text-label">{s.note.text}</p>
                </div>
              )}
            </div>,
          )}
        </Card>
        <Card className={card}>
          {head(t("live.cardListen"))}
          {body(
            <div className="space-y-3">
              {listenBlock}
              <div className="text-[12px] text-muted">
                <Short text={t("live.privacy")} title={t("live.mic")} />
              </div>
            </div>,
          )}
        </Card>
        {stage === "done" && s.summary ? (
          <div className={`col-span-2 min-w-0 space-y-3 ${fit ? "min-h-0 overflow-y-auto" : ""}`}>
            {summary}
            <LiveImport
              session={s.summary.session}
              runStartMs={s.summary.runStartMs}
              plan={plan}
              onLog={(log) => {
                const sum = s.summary!;
                if (sum.libraryId) s.onRecordRoast(sum.libraryId, { ...sum.record, logName: log.fileName, logFcS: log.firstCrack ?? undefined });
              }}
              onCompare={(log) => s.onCompare(s.profile, log)}
            />
          </div>
        ) : (
          <Card className={`${card} col-span-2`}>
            {head(t("live.cardAfter"))}
            {body(
              <div className="space-y-3">
                <p className="text-[12px] text-muted">{t("live.afterHint")}</p>
                {s.aiConfigured && s.running && (
                  <Button type="button" variant="secondary" onClick={s.openCoachPanel}>
                    {t("coach.open")}
                  </Button>
                )}
              </div>,
            )}
          </Card>
        )}
      </div>
    );
    return {
      panel: desk,
      tiles: [],
      strip: <RoastStrip />,
      note: <StripNote />,
      summary: bannerSummary,
      bannerAction: <RunControls part="primary" />,
      chart: <RoastChartCard lg={lg} />,
    };
  }

  return {
    panel,
    tiles: [],
    strip: <RoastStrip />,
    note: <StripNote />,
    chart: <RoastChartCard lg={lg} />,
    extras: lg ? undefined : <MiniClock stageRef={stageRef} active={active} />,
  };
}
