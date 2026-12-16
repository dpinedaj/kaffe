import { CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "../../i18n/LocaleContext";
import { grindLabel as grindWord } from "../../i18n/labels";
import type { MessageKey } from "../../i18n/en";
import { grindStepValue, niceDomain, type NextDial } from "../lib/dialIn";
import type { DialPoint } from "../lib/journal";
import { TasteSummary, useBrewHeadline } from "./DialInParts";

const TASTE_COLOR = { sour: "var(--color-orange)", balanced: "var(--color-green)", bitter: "var(--color-purple)" } as const;
const NO_TASTE = "var(--color-muted)";

interface Row {
  n: number;
  grind?: number;
  ratio?: number;
  /** Dashed segment to the suggested next brew (last real brew + the ghost). */
  gGrind?: number;
  gRatio?: number;
  ghost?: boolean;
  point?: DialPoint;
}

/** Grind (left axis) and ratio (right axis) over brews; each dot is coloured by the cup's sour / balanced / bitter. */
export default function DialInChart({
  points,
  grindUnit,
  next,
  band,
  sweet,
}: {
  points: DialPoint[];
  grindUnit: "setting" | "step";
  next?: NextDial;
  /** The grinder's range for this method (dial units); shaded faintly. */
  band?: { lo: number; hi: number };
  /** Between the latest bitter and sour cups. */
  sweet?: { lo: number; hi: number };
}) {
  const { t, locale } = useI18n();
  const headline = useBrewHeadline();
  const grindLabel = t(grindUnit === "setting" ? "journal.grindSetting" : "journal.grindStep");
  const color = (p?: DialPoint) => (p?.balance ? TASTE_COLOR[p.balance] : NO_TASTE);

  const ghostGrind = next
    ? grindUnit === "setting"
      ? next.grind.toValue
      : grindStepValue(next.grind.toGrind)
    : undefined;
  const last = points[points.length - 1];
  const rows: Row[] = points.map((p) => ({ n: p.n, grind: p.grind, ratio: p.ratio, point: p }));
  if (next && ghostGrind != null && last) {
    const lastRow = rows[rows.length - 1];
    lastRow.gGrind = last.grind;
    lastRow.gRatio = last.ratio;
    rows.push({ n: last.n + 1, gGrind: ghostGrind, gRatio: next.ratio.to, ghost: true });
  }
  const lastN = rows[rows.length - 1].n;

  const grindVals = rows.flatMap((r) => [r.grind, r.gGrind].filter((v): v is number => v != null));
  const ratioVals = rows.flatMap((r) => [r.ratio, r.gRatio].filter((v): v is number => v != null));
  const gAxis =
    grindUnit === "step"
      ? { domain: [1, 5] as [number, number], ticks: [1, 2, 3, 4, 5] }
      : niceDomain(grindVals, { flatPad: 2, minStep: 1 });
  const rAxis = niceDomain(ratioVals, { flatPad: 1, minStep: 0.5 });
  const xTicks = rows.map((r) => r.n);

  const shortDate = (n: number) => {
    const at = points.find((p) => p.n === n)?.at;
    return at ? new Date(at).toLocaleDateString(locale === "es" ? "es" : "en", { day: "numeric", month: "short" }) : "";
  };
  function DateTick(props: { x?: number; y?: number; payload?: { value: number } }) {
    const { x = 0, y = 0, payload } = props;
    if (!payload) return <g />;
    const d = shortDate(payload.value);
    return (
      <g transform={`translate(${x},${y})`} fill="var(--color-muted)" fontSize={10} textAnchor="middle">
        <text dy={10}>{payload.value > points.length ? t("journal.nextPoint") : `#${payload.value}`}</text>
        {d && <text dy={21} fontSize={9}>{d}</text>}
      </g>
    );
  }
  const dot = (axis: "grind" | "ratio") =>
    // Recharts passes cx / cy / payload to a custom shape.
    function Dot(props: { cx?: number; cy?: number; index?: number; payload?: Row }) {
      const row = props.payload;
      const k = `${axis}-${props.index ?? 0}`;
      if (props.cx == null || props.cy == null || !row?.point) return <g key={k} />;
      const stars = row.point.entry.taste?.stars ?? 0;
      const label = axis === "grind" && grindUnit === "setting" ? `${row.point.grind}${stars ? ` ★${stars}` : ""}` : stars && axis === "grind" ? `★${stars}` : "";
      return (
        <g key={k}>
          <circle
            cx={props.cx}
            cy={props.cy}
            r={(axis === "grind" ? 4 : 3) + (stars >= 4 ? 1.5 : 0)}
            fill={color(row.point)}
            stroke={axis === "ratio" ? "var(--color-ink)" : "none"}
            strokeWidth={1}
          />
          {label && (
            <text x={props.cx} y={props.cy - 8} fontSize={9} fill="var(--color-label)" textAnchor="middle">
              {label}
            </text>
          )}
        </g>
      );
    };
  const ghostDot = (axis: "grind" | "ratio") =>
    function GhostDot(props: { cx?: number; cy?: number; index?: number; payload?: Row }) {
      const k = `g${axis}-${props.index ?? 0}`;
      if (props.cx == null || props.cy == null || !props.payload?.ghost) return <g key={k} />;
      return (
        <circle
          key={k}
          cx={props.cx}
          cy={props.cy}
          r={axis === "grind" ? 4 : 3}
          fill="none"
          stroke={axis === "grind" ? "var(--color-label)" : "var(--color-accent-ink)"}
          strokeWidth={1.5}
          strokeDasharray="2 2"
        />
      );
    };

  function Tip({ active, payload }: { active?: boolean; payload?: { payload?: Row }[] }) {
    const row = payload?.[0]?.payload;
    if (!active || !row) return null;
    const box = "max-w-[260px] rounded-xl border border-line bg-card2 p-2.5 text-[12px] leading-relaxed text-label";
    if (row.ghost && next) {
      return (
        <div className={box}>
          <div className="font-semibold text-fg">{t("journal.nextPoint")}</div>
          <div>
            {t("journal.tipGrind")}: {next.grind.kind === "setting" ? next.grind.toLabel : grindWord(next.grind.toGrind, t)}
          </div>
          <div>{t("journal.tipRatio", { ratio: next.ratio.to })}</div>
        </div>
      );
    }
    const p = row.point;
    if (!p) return null;
    const e = p.entry;
    return (
      <div className={box}>
        <div className="font-semibold text-fg">{`#${p.n} · ${headline(e)}`}</div>
        <div>{t("journal.tipRatio", { ratio: Math.round(e.ratio * 10) / 10 })}</div>
        <div>
          <TasteSummary entry={e} />
        </div>
        {e.taste?.note && <div className="italic">“{e.taste.note}”</div>}
      </div>
    );
  }

  return (
    <div>
      <div className="h-[220px] w-full">
        <ResponsiveContainer>
          <ComposedChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="var(--color-line)" />
            <XAxis
              dataKey="n"
              type="number"
              domain={[1, Math.max(2, lastN)]}
              ticks={xTicks}
              allowDecimals={false}
              stroke="var(--color-muted)"
              tick={<DateTick />}
              height={30}
            />
            <YAxis yAxisId="grind" stroke="var(--color-muted)" tick={{ fontSize: 10 }} width={32} domain={gAxis.domain} ticks={gAxis.ticks} allowDataOverflow />
            <YAxis yAxisId="ratio" orientation="right" stroke="var(--color-muted)" tick={{ fontSize: 10 }} width={36} domain={rAxis.domain} ticks={rAxis.ticks} allowDataOverflow />
            {grindUnit === "setting" && band && (
              <ReferenceArea yAxisId="grind" y1={band.lo} y2={band.hi} fill="var(--color-accent-ink)" fillOpacity={0.07} ifOverflow="hidden" />
            )}
            {grindUnit === "setting" && sweet && (
              <ReferenceArea yAxisId="grind" y1={sweet.lo} y2={sweet.hi} fill="var(--color-green)" fillOpacity={0.16} ifOverflow="hidden" />
            )}
            <Tooltip content={<Tip />} />
            <Line yAxisId="grind" dataKey="grind" name="grind" stroke="var(--color-label)" strokeWidth={1.5} dot={dot("grind")} activeDot={false} isAnimationActive={false} connectNulls />
            <Line yAxisId="ratio" dataKey="ratio" name="ratio" stroke="var(--color-accent-ink)" strokeWidth={1.5} strokeDasharray="4 3" dot={dot("ratio")} activeDot={false} isAnimationActive={false} connectNulls />
            {next && (
              <Line yAxisId="grind" dataKey="gGrind" name="gGrind" stroke="var(--color-label)" strokeWidth={1} strokeDasharray="2 3" dot={ghostDot("grind")} activeDot={false} isAnimationActive={false} connectNulls legendType="none" />
            )}
            {next && (
              <Line yAxisId="ratio" dataKey="gRatio" name="gRatio" stroke="var(--color-accent-ink)" strokeWidth={1} strokeDasharray="2 3" dot={ghostDot("ratio")} activeDot={false} isAnimationActive={false} connectNulls legendType="none" />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 bg-label" /> {grindLabel}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 border-t border-dashed border-accent" /> {t("journal.ratio")}
        </span>
        {(["sour", "balanced", "bitter"] as const).map((b) => (
          <span key={b} className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: TASTE_COLOR[b] }} />
            {t(`taste.balance.${b}` as MessageKey)}
          </span>
        ))}
        {grindUnit === "setting" && sweet && (
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-3 bg-green/30" /> {t("journal.sweet")}
          </span>
        )}
        {next && (
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full border border-dashed border-label" /> {t("journal.nextPoint")}
          </span>
        )}
      </div>
    </div>
  );
}
