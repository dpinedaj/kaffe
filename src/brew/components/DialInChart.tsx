import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import type { DialPoint } from "../lib/journal";

const TASTE_COLOR = { sour: "#ff9f0a", balanced: "#30d158", bitter: "#bf5af2" } as const;
const NO_TASTE = "#8e8e93";

/** Grind (left axis) and ratio (right axis) over brews; each dot is coloured by the cup's sour / balanced / bitter. */
export default function DialInChart({ points, grindUnit }: { points: DialPoint[]; grindUnit: "setting" | "step" }) {
  const { t } = useI18n();
  const grindLabel = t(grindUnit === "setting" ? "journal.grindSetting" : "journal.grindStep");
  const color = (p: DialPoint) => (p.balance ? TASTE_COLOR[p.balance] : NO_TASTE);
  const dot = (axis: "grind" | "ratio") =>
    // Recharts passes cx / cy / payload to a custom shape.
    function Dot(props: { cx?: number; cy?: number; payload?: DialPoint }) {
      if (props.cx == null || props.cy == null || !props.payload) return <g />;
      return (
        <circle
          cx={props.cx}
          cy={props.cy}
          r={axis === "grind" ? 5 : 4}
          fill={color(props.payload)}
          stroke={axis === "ratio" ? "#000" : "none"}
          strokeWidth={1}
        />
      );
    };
  return (
    <div>
      <div className="h-[200px] w-full">
        <ResponsiveContainer>
          <ComposedChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="#2c2c2e" />
            <XAxis dataKey="n" type="number" domain={[1, Math.max(2, points.length)]} allowDecimals={false} stroke="#8e8e93" tick={{ fontSize: 10 }} />
            <YAxis yAxisId="grind" stroke="#8e8e93" tick={{ fontSize: 10 }} width={32} domain={["dataMin - 1", "dataMax + 1"]} allowDecimals={false} />
            <YAxis yAxisId="ratio" orientation="right" stroke="#8e8e93" tick={{ fontSize: 10 }} width={36} domain={["dataMin - 1", "dataMax + 1"]} />
            <Tooltip
              contentStyle={{ background: "#1c1c1e", border: "1px solid #38383a", borderRadius: 12 }}
              labelFormatter={(n) => `#${n}`}
              formatter={(v, name) => [v as number, name === "grind" ? grindLabel : t("journal.ratio")]}
            />
            <Line yAxisId="grind" dataKey="grind" name="grind" stroke="#aeaeb2" strokeWidth={1.5} dot={dot("grind")} activeDot={false} isAnimationActive={false} />
            <Line yAxisId="ratio" dataKey="ratio" name="ratio" stroke="#0a84ff" strokeWidth={1.5} strokeDasharray="4 3" dot={dot("ratio")} activeDot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 bg-label" /> {grindLabel}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 border-t border-dashed border-blue" /> {t("journal.ratio")}
        </span>
        {(["sour", "balanced", "bitter"] as const).map((b) => (
          <span key={b} className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: TASTE_COLOR[b] }} />
            {t(`taste.balance.${b}` as MessageKey)}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: NO_TASTE }} /> {t("journal.untasted")}
        </span>
      </div>
    </div>
  );
}
