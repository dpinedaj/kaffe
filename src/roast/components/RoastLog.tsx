import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import { Segmented } from "../../shared/components/ui";
import type { RoastDevelopment } from "../../shared/lib/storage";
import type { LotRoast, NextRoast } from "../lib/roastDial";

/** Same colours as Brew's cup dots: under orange, right green, over purple, not judged a hollow ring. */
const DOT = { under: "bg-orange", right: "bg-green", over: "bg-purple" } as const;
const WORD: Record<RoastDevelopment, MessageKey> = { under: "rlog.under", right: "rlog.right", over: "rlog.over" };

/** The lot's last roasts, oldest first, as under / right / over dots (a ring while not judged). */
export function RoastDots({ roasts, size = "h-3.5 w-3.5" }: { roasts: readonly LotRoast[]; size?: string }) {
  const { t } = useI18n();
  const word = (r: LotRoast) => (r.development ? t(WORD[r.development]) : t("rlog.unjudged"));
  return (
    <div role="img" data-testid="roast-dots" aria-label={t(roasts.length === 1 ? "rlog.dotsOne" : "rlog.dots", { n: roasts.length, list: roasts.map(word).join(", ") })} className="flex items-center gap-2">
      {roasts.map((r) => (
        <span
          key={r.item.id}
          data-development={r.development ?? "none"}
          className={`${size} shrink-0 rounded-full ${r.development ? DOT[r.development] : "border border-muted"}`}
        />
      ))}
    </div>
  );
}

/** "Next: level 1.9 (from 1.6)" / "Next: keep level 1.6". */
export function useNextLine() {
  const { t } = useI18n();
  return (next: NextRoast): string =>
    next.kind === "keep" ? t("rlog.nextKeep", { to: next.level.toFixed(1) }) : t("rlog.next", { to: next.level.toFixed(1), from: next.from.toFixed(1) });
}

/** The card's body: big count, the dots, the next level with Use, or the prompt before the first verdict. */
export function RoastLogBody({ roasts, count, next, onUse, onAll }: { roasts: readonly LotRoast[]; /** All roasts of the lot (the card shows the last few). */ count: number; next?: NextRoast; onUse: () => void; onAll?: () => void }) {
  const { t } = useI18n();
  const nextLine = useNextLine();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="text-[34px] leading-none font-bold tracking-tight tabular-nums" data-testid="roast-log-count">
        {count === 1 ? t("rlog.countOne") : t("rlog.count", { n: count })}
      </div>
      {roasts.length > 0 ? (
        <>
          <div className="mt-2 text-[12px] text-muted">{t(roasts.length === 1 ? "rlog.lastOne" : "rlog.lastN", { n: roasts.length })}</div>
          <div className="mt-1.5">
            <RoastDots roasts={roasts} />
          </div>
        </>
      ) : (
        <p className="mt-2 text-[12px] leading-snug text-muted">{t("rlog.empty")}</p>
      )}
      {roasts.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="roast-log-next">
          {next ? (
            <>
              <span className="min-w-0 text-[13px] font-semibold text-fg">{nextLine(next)}</span>
              <button
                type="button"
                aria-label={t("rlog.useAria", { to: next.level.toFixed(1) })}
                onClick={onUse}
                className="min-h-7 rounded-lg bg-card2 px-3 py-1 text-[12px] font-semibold text-accent-ink"
              >
                {t("rlog.use")}
              </button>
            </>
          ) : (
            <span className="text-[12px] leading-snug text-muted">{t("rlog.prompt")}</span>
          )}
        </div>
      )}
      {onAll && (
        <button type="button" aria-haspopup="dialog" onClick={onAll} className="mt-auto min-h-6 self-start pt-2 text-[13px] font-semibold text-accent-ink">
          {t("rlog.all")} <span aria-hidden="true">›</span>
        </button>
      )}
    </div>
  );
}

const fmtDate = (iso: string) => iso.slice(0, 10);

/** Every roast of the lot, newest first, each with an Under / Right / Over verdict (tap the chosen one again to clear it). */
export function AllRoasts({ roasts, onJudge }: { roasts: readonly LotRoast[]; onJudge: (id: string, development: RoastDevelopment | undefined) => void }) {
  const { t } = useI18n();
  if (roasts.length === 0) return <p className="px-3 py-2 text-[13px] text-muted">{t("rlog.empty")}</p>;
  return (
    <ul className="space-y-2">
      {[...roasts].reverse().map(({ item, level, development }) => {
        const name = item.curveName || item.name;
        const dtr = [...(item.roasts ?? [])].reverse().find((r) => r.dtr != null)?.dtr;
        const meta = [fmtDate(item.roastedOn ?? item.createdAt), level != null ? t("rlog.level", { n: level.toFixed(1) }) : "", dtr != null ? t("rlog.dtr", { p: `${(dtr * 100).toFixed(1)}%` }) : ""].filter(Boolean).join(" · ");
        return (
          <li key={item.id} data-testid="all-roasts-row" className="rounded-xl bg-card2/60 p-3">
            <div className="truncate text-[14px] font-semibold text-fg">{name}</div>
            <div className="text-[12px] text-muted tabular-nums">{meta}</div>
            <div role="group" aria-label={t("rlog.judge", { name })} className="mt-2">
              <Segmented
                className="w-full"
                value={(development ?? "") as RoastDevelopment}
                options={[
                  ["under", t("rlog.under")],
                  ["right", t("rlog.right")],
                  ["over", t("rlog.over")],
                ] as const}
                onChange={(id) => onJudge(item.id, id === development ? undefined : id)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
