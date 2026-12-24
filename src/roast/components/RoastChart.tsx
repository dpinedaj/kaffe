import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTheme, isHighContrast } from "../lib/chartTheme";
import { useTheme } from "../../shared/hooks/useTheme";
import { clockTick, FAN_RPM_MAX, FAN_RPM_MIN, FAN_TICKS, ROR_TICKS, TEMP_TICKS, timeTicks } from "../lib/chart";
import { useRef } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { expandCurve, rorSeries, sampleAtTime } from "../lib/curve";
import { useElementWidth } from "../hooks/useElementWidth";
import { KLOG_COL } from "../lib/klog";
import { DEVIATION_BAND, type OverlayTrack, trackZones } from "../lib/overlay";

export type OverlayRightAxis = "ror" | "fan";

export function PreviewChart({
  roast,
  ror,
  fan,
  fcTime,
  endTime,
}: {
  roast: { t: number; v: number }[];
  ror: { t: number; v: number }[];
  fan: { t: number; v: number }[];
  fcTime?: number;
  endTime?: number;
}) {
  const { t } = useI18n();
  const { resolved: themeNow, style } = useTheme();
  const th = chartTheme(isHighContrast(), themeNow === "light", style);
  const rorMap = new Map(ror.map((p) => [Math.round(p.t), p.v]));
  const fanMap = new Map(fan.map((p) => [Math.round(p.t), p.v]));
  const data = roast.map((p) => ({
    t: p.t,
    bt: p.v,
    ror: rorMap.get(Math.round(p.t)) ?? null,
    fan: fanMap.get(Math.round(p.t)) ?? null,
  }));

  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 12, right: 8, left: 8, bottom: 28 }}>
          <CartesianGrid stroke={th.grid} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[0, "dataMax"]}
            ticks={timeTicks(data[data.length - 1]?.t ?? 540)}
            interval={0}
            minTickGap={36}
            tickFormatter={clockTick}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            height={36}
            padding={{ left: 8, right: 12 }}
            label={{ value: t("common.time"), position: "insideBottom", offset: -4, fill: th.muted, fontSize: 11 }}
          />
          <YAxis
            yAxisId="temp"
            domain={[20, 230]}
            ticks={TEMP_TICKS}
            interval={0}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            width={40}
            label={{ value: "°C", angle: -90, position: "insideLeft", fill: th.muted, fontSize: 11 }}
          />
          <YAxis
            yAxisId="ror"
            orientation="right"
            domain={[-5, 40]}
            ticks={ROR_TICKS}
            interval={0}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            width={32}
            label={{ value: "RoR", angle: 90, position: "insideRight", fill: th.muted, fontSize: 11 }}
          />
          <YAxis yAxisId="fan" domain={[FAN_RPM_MIN, FAN_RPM_MAX]} hide />
          <Tooltip
            contentStyle={{ background: th.surface, border: `1px solid ${th.grid}`, borderRadius: 12, color: th.label }}
            labelFormatter={(v) => clockTick(Number(v))}
            formatter={(value, name) => {
              const n = typeof value === "number" ? value : Number(value);
              if (!Number.isFinite(n)) return ["—", String(name)];
              if (String(name) === "Fan") return [`${Math.round(n)} RPM`, "Fan"];
              return [n.toFixed(1), String(name)];
            }}
          />
          <Line yAxisId="temp" type="monotone" dataKey="bt" name="Bean" stroke={th.bean} strokeWidth={th.beanW} strokeLinecap="round" strokeLinejoin="round" dot={false} />
          <Line yAxisId="ror" type="monotone" dataKey="ror" name="RoR" stroke={th.ror} strokeWidth={th.rorW} strokeLinecap="round" dot={false} />
          <Line
            yAxisId="fan"
            type="monotone"
            dataKey="fan"
            name="Fan"
            stroke={th.fan}
            strokeWidth={th.fanW}
            dot={false}
          />
          {fcTime != null && fcTime > 0 && (
            <ReferenceLine
              yAxisId="temp"
              x={fcTime}
              stroke={th.event}
              strokeWidth={1}
              label={{ value: "FC", position: "insideBottomLeft", fill: th.label, fontSize: 11 }}
            />
          )}
          {endTime != null && endTime > 0 && (
            <ReferenceLine
              yAxisId="temp"
              x={endTime}
              stroke={th.event}
              strokeWidth={1}
              label={{ value: "Drop", position: "insideBottomRight", fill: th.label, fontSize: 11 }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OverlayChart({ tracks, right = "ror" }: { tracks: OverlayTrack[]; right?: OverlayRightAxis }) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const { resolved: themeNow, style } = useTheme();
  const th = chartTheme(isHighContrast(), themeNow === "light", style);
  const plotW = Math.max(160, useElementWidth(boxRef, 600) - 100);
  const step = 2;
  let maxT = 60;
  const series: Record<string, number | number[] | null>[] = [];
  const fanPolys = tracks.map((track) => expandCurve(track.profile.fan));
  const designRor = tracks.map((track) => (track.log ? [] : rorSeries(expandCurve(track.profile.roast))));
  const showRor = right === "ror";

  for (const track of tracks) {
    if (track.log) {
      for (const row of track.log.rows) {
        const t = row[KLOG_COL.time];
        if (t > track.log.roastEnd) continue;
        maxT = Math.max(maxT, t);
      }
    } else {
      const poly = expandCurve(track.profile.roast);
      maxT = Math.max(maxT, poly[poly.length - 1]?.t ?? 0);
    }
  }

  for (let t = 0; t <= maxT; t += step) {
    const row: Record<string, number | number[] | null> = { t };
    tracks.forEach((track, i) => {
      row[`${track.id}-fan-design`] = sampleAtTime(fanPolys[i], t);
      if (track.log) {
        const sample = track.log.rows.find((r) => Math.abs(r[KLOG_COL.time] - t) < step);
        if (sample && sample[KLOG_COL.time] <= track.log.roastEnd) {
          row[`${track.id}-actual`] = sample[KLOG_COL.meanTemp];
          row[`${track.id}-design`] = sample[KLOG_COL.profile];
          row[`${track.id}-band`] = [
            sample[KLOG_COL.profile] - DEVIATION_BAND,
            sample[KLOG_COL.profile] + DEVIATION_BAND,
          ];
          row[`${track.id}-ror`] = sample[KLOG_COL.actualROR];
          row[`${track.id}-ror-design`] = sample[KLOG_COL.profileROR];
          const rpm = sample[KLOG_COL.actualFanRPM];
          row[`${track.id}-fan-actual`] = rpm > 1000 ? rpm : null;
        }
      } else {
        const poly = expandCurve(track.profile.roast);
        const hit = poly.find((p) => Math.abs(p.t - t) < step);
        row[`${track.id}-design`] = hit?.v ?? null;
        row[`${track.id}-ror-design`] = t > 20 ? sampleAtTime(designRor[i], t) : null;
      }
    });
    series.push(row);
  }

  return (
    <div ref={boxRef} className="h-[320px] w-full sm:h-[380px]">
      <ResponsiveContainer>
        <ComposedChart data={series} margin={{ top: 12, right: 44, left: 8, bottom: 28 }}>
          <CartesianGrid stroke={th.grid} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[0, maxT]}
            ticks={timeTicks(maxT, plotW)}
            interval={0}
            minTickGap={36}
            tickFormatter={clockTick}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            height={36}
            padding={{ left: 8, right: 12 }}
            label={{ value: t("common.time"), position: "insideBottom", offset: -4, fill: th.muted, fontSize: 11 }}
          />
          <YAxis
            yAxisId="temp"
            domain={[20, 230]}
            ticks={TEMP_TICKS}
            interval={0}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            width={40}
            label={{ value: "°C", angle: -90, position: "insideLeft", fill: th.muted, fontSize: 11 }}
          />
          <YAxis
            yAxisId="fan"
            orientation="right"
            domain={[FAN_RPM_MIN, FAN_RPM_MAX]}
            ticks={FAN_TICKS}
            interval={0}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            width={44}
            hide={showRor}
            tickFormatter={(v) => String(v)}
            label={{ value: "RPM", angle: 90, position: "insideRight", fill: th.muted, fontSize: 11 }}
          />
          <YAxis
            yAxisId="ror"
            orientation="right"
            domain={[-5, 40]}
            ticks={ROR_TICKS}
            interval={0}
            stroke={th.muted}
            tick={{ fontSize: 10 }}
            width={32}
            hide={!showRor}
            label={{ value: "RoR", angle: 90, position: "insideRight", fill: th.muted, fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{ background: th.surface, border: `1px solid ${th.grid}`, borderRadius: 12, color: th.label }}
            labelFormatter={(v) => clockTick(Number(v))}
            formatter={(value, name) => {
              const n = typeof value === "number" ? value : Number(value);
              if (!Number.isFinite(n)) return ["—", String(name)];
              if (Array.isArray(value)) return ["—", String(name)];
              if (String(name).toLowerCase().includes("fan")) return [`${Math.round(n)} RPM`, String(name)];
              return [n.toFixed(1), String(name)];
            }}
          />
          {tracks.flatMap((track) => {
            const zones = trackZones(track);
            return zones.map((z) => (
              <ReferenceArea
                key={`${track.id}-${z.key}`}
                x1={z.start}
                x2={z.end}
                fill={track.color}
                fillOpacity={0.08}
              />
            ));
          })}
          {tracks
            .filter((t) => t.log)
            .map((track) => (
              <Area
                key={`${track.id}-band`}
                yAxisId="temp"
                type="monotone"
                dataKey={`${track.id}-band`}
                name={`${track.name} ±${DEVIATION_BAND} °C`}
                stroke="none"
                fill={track.color}
                fillOpacity={0.1}
                connectNulls
                isAnimationActive={false}
                legendType="none"
              />
            ))}
          {tracks.map((track) => (
            <Line
              key={`${track.id}-d`}
              yAxisId="temp"
              type="monotone"
              dataKey={`${track.id}-design`}
              name={`${track.name} design`}
              stroke={track.color}
              strokeOpacity={0.6}
              strokeDasharray="5 4"
              strokeWidth={1.5}
              dot={false}
              connectNulls
            />
          ))}
          {showRor &&
            tracks.map((track) => (
              <Line
                key={`${track.id}-rd`}
                yAxisId="ror"
                type="monotone"
                dataKey={`${track.id}-ror-design`}
                name={`${track.name} RoR design`}
                stroke={track.color}
                strokeOpacity={0.7}
                strokeDasharray="2 3"
                strokeWidth={1.2}
                dot={false}
                connectNulls
              />
            ))}
          {showRor &&
            tracks
              .filter((t) => t.log)
              .map((track) => (
                <Line
                  key={`${track.id}-ra`}
                  yAxisId="ror"
                  type="monotone"
                  dataKey={`${track.id}-ror`}
                  name={`${track.name} RoR`}
                  stroke={track.color}
                  strokeOpacity={0.85}
                  strokeWidth={1.3}
                  dot={false}
                  connectNulls
                />
              ))}
          {!showRor && tracks.map((track) => (
            <Line
              key={`${track.id}-fd`}
              yAxisId="fan"
              type="monotone"
              dataKey={`${track.id}-fan-design`}
              name={`${track.name} fan`}
              stroke={track.color}
              strokeDasharray="2 4"
              strokeWidth={1.3}
              dot={false}
              connectNulls
            />
          ))}
          {tracks
            .filter((t) => t.log)
            .map((track) => (
              <Line
                key={`${track.id}-a`}
                yAxisId="temp"
                type="monotone"
                dataKey={`${track.id}-actual`}
                name={`${track.name} actual`}
                stroke={track.color}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ))}
          {!showRor && tracks
            .filter((t) => t.log)
            .map((track) => (
              <Line
                key={`${track.id}-fa`}
                yAxisId="fan"
                type="monotone"
                dataKey={`${track.id}-fan-actual`}
                name={`${track.name} fan actual`}
                stroke={track.color}
                strokeWidth={1.4}
                dot={false}
                connectNulls
              />
            ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
