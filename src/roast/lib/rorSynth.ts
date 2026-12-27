import { cpOffset, monotoneTangents, rebuildFromAnchors } from "./curve";
import type { BezierSegment, CurveData, Point } from "../../shared/lib/kpro";

/**
 * RoR-first roast synthesis (roast model v2, docs/ROAST-MODEL.md §4).
 *
 * A lumped bean heated by hotter air follows Newton's law, so its RoR falls roughly
 * exponentially from a peak shortly after charge to the drop (Rao: declining RoR, no
 * crash, no flick). We design that RoR(t) as one monotone cubic (Fritsch–Carlson) over a few
 * knots, solve the knot values so the integral hits the phase pins
 * (yellow, first crack, drop), integrate to temperature and write Bézier handles from
 * the exact RoR (Hermite → cubic Bézier).
 */

export interface SynthInput {
  t0: number;
  v0: number;
  tYellow: number;
  tFc: number;
  tDrop: number;
  yellowTemp: number;
  fcTemp: number;
  dropTemp: number;
  tailS: number;
  tailC: number;
}

export interface SynthResult {
  curve: CurveData;
  /** RoR (°C/min) at first crack and at drop on the design curve. */
  rorFc: number;
  rorDrop: number;
  /** Largest absolute pin miss (°C) between the design integral and the targets. */
  pinError: number;
  /** False when the RoR-first solve could not hit the pins with a declining RoR (fallback or flat Maillard). */
  feasible: boolean;
  /** True when the monotone-cubic fallback through the pins was used. */
  fallback?: boolean;
}

interface Knots {
  t: number[];
  r: number[];
  m: number[];
}

function makeKnots(t: number[], r: number[]): Knots {
  const m = monotoneTangents(t.map((tt, i) => ({ t: tt, v: r[i] })));
  return { t, r, m };
}

/** ∫ r dt over knot segment i from its start to start+s (r in °C/min, result °C·s/min). */
function segIntegral(k: Knots, i: number, s: number): number {
  const h = k.t[i + 1] - k.t[i];
  if (h <= 0) return 0;
  const u = Math.min(1, Math.max(0, s / h));
  const u2 = u * u;
  const u3 = u2 * u;
  const u4 = u3 * u;
  const H00 = u4 / 2 - u3 + u;
  const H10 = u4 / 4 - (2 * u3) / 3 + u2 / 2;
  const H01 = -u4 / 2 + u3;
  const H11 = u4 / 4 - u3 / 3;
  return h * (k.r[i] * H00 + h * k.m[i] * H10 + k.r[i + 1] * H01 + h * k.m[i + 1] * H11);
}

/** °C gained from k.t[0] to t. */
function gain(k: Knots, t: number): number {
  let sum = 0;
  for (let i = 0; i + 1 < k.t.length; i++) {
    if (t <= k.t[i]) break;
    sum += segIntegral(k, i, Math.min(t, k.t[i + 1]) - k.t[i]);
  }
  return sum / 60;
}

function rorAt(k: Knots, t: number): number {
  const n = k.t.length;
  if (t <= k.t[0]) return k.r[0];
  if (t >= k.t[n - 1]) return k.r[n - 1];
  let i = 0;
  while (i + 2 < n && k.t[i + 1] < t) i++;
  const h = k.t[i + 1] - k.t[i];
  const u = (t - k.t[i]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * k.r[i] +
    (u3 - 2 * u2 + u) * h * k.m[i] +
    (-2 * u3 + 3 * u2) * k.r[i + 1] +
    (u3 - u2) * h * k.m[i + 1]
  );
}

interface Solved {
  knots: Knots;
  err: number;
  rough: number;
  rp: number;
  ry: number;
  rfc: number;
  rd: number;
  bulge: number;
}

/** 24 halvings of the widest bracket (260 °C/min) leave under 0.0001 °C/min. */
function bisect(f: (x: number) => number, lo: number, hi: number, iters = 24): number {
  let a = lo;
  let b = hi;
  for (let i = 0; i < iters; i++) {
    const mid = 0.5 * (a + b);
    if (f(mid) < 0) a = mid;
    else b = mid;
  }
  return 0.5 * (a + b);
}

function geo(a: number, b: number, u: number): number {
  return a * Math.pow(b / a, u);
}

/** Knot layout. Interior Maillard / development knots are log-linear (Newtonian decay). */
function layout(inp: SynthInput) {
  const { t0, tYellow, tFc, tDrop } = inp;
  const tp = t0 + Math.min(34, Math.max(14, 0.3 * (tYellow - t0)));
  const dryF = [0.25, 0.5, 0.75];
  const dryT = dryF.map((f) => tp + f * (tYellow - tp));
  const mailSpan = tFc - tYellow;
  const nMail = mailSpan > 150 ? 3 : mailSpan > 60 ? 2 : 1;
  const mailT: number[] = [];
  for (let j = 1; j <= nMail; j++) mailT.push(tYellow + (mailSpan * j) / (nMail + 1));
  const devT = tDrop - tFc > 70 ? [0.5 * (tFc + tDrop)] : [];
  return { tp, dryF, dryT, mailT, devT };
}

/** Highest drop RoR (°C/min) a Studio-safe tail (one CP, end RoR ≥ 1 °C/min) can continue. */
function tailRorMax(inp: SynthInput): number {
  const dt = inp.tailS;
  const off = Math.min(Math.max(dt * 0.35, Math.min(14, dt * 0.4)), dt * 0.45);
  return Math.max(1, ((inp.tailC - (dt - off) / 60) / off) * 60);
}

const BW = 8;
function solveFor(inp: SynthInput, rfc: number, tailLimited = true): Solved {
  const { t0, v0, tYellow, tFc, tDrop } = inp;
  const L = layout(inp);
  const need1 = inp.yellowTemp - v0;
  const need2 = inp.fcTemp - inp.yellowTemp;
  const need3 = inp.dropTemp - inp.fcTemp;
  const times = [t0, L.tp, ...L.dryT, tYellow, ...L.mailT, tFc, ...L.devT, tDrop];
  let rp = 60;
  let ry = Math.max(rfc, need2 / ((tFc - tYellow) / 60));
  let rd = Math.max(0.5, rfc * 0.6);
  const values = (): number[] => {
    const r: number[] = [0.88 * rp, rp];
    for (const f of L.dryF) {
      const sm = f * f * (3 - 2 * f);
      r.push(rp - (rp - ry) * (0.5 * f + 0.5 * sm));
    }
    r.push(ry);
    for (let j = 0; j < L.mailT.length; j++) r.push(geo(ry, rfc, (j + 1) / (L.mailT.length + 1)));
    r.push(rfc);
    for (let j = 0; j < L.devT.length; j++) r.push(geo(rfc, rd, 0.5));
    r.push(rd);
    return r;
  };
  const build = () => makeKnots(times, values());
  for (let it = 0; it < 7; it++) {
    rd = bisect((x) => {
      rd = x;
      const k = build();
      return gain(k, tDrop) - gain(k, tFc) - need3;
    }, 0.3, tailLimited ? Math.min(Math.max(rfc, 0.4), tailRorMax(inp)) : Math.max(rfc, 0.4));
    ry = bisect((x) => {
      ry = x;
      const k = build();
      return gain(k, tFc) - gain(k, tYellow) - need2;
    }, Math.max(rfc, 0.4), 220);
    rp = bisect((x) => {
      rp = x;
      const k = build();
      return gain(k, tYellow) - need1;
    }, Math.max(ry, 1), 260);
  }
  const knots = build();
  const err = Math.max(
    Math.abs(gain(knots, tYellow) - need1),
    Math.abs(gain(knots, tFc) - gain(knots, tYellow) - need2),
    Math.abs(gain(knots, tDrop) - gain(knots, tFc) - need3),
  );
  // Roughness: how far the decay is from one steady exponential (after the peak).
  let rough = 0;
  for (let i = 1; i < knots.t.length - 1; i++) {
    const dt = knots.t[i + 1] - knots.t[i];
    const slope = (knots.r[i + 1] - knots.r[i]) / dt;
    rough += slope * slope * dt;
  }
  // Short development span (no interior knot): the Bézier span is a quadratic RoR, which bulges
  // by 1.5 × (avg − chord mean). Penalise it so RoR does not rise after crack.
  const bulge = L.devT.length === 0 ? 1.5 * Math.abs(need3 / ((tDrop - tFc) / 60) - 0.5 * (rfc + rd)) : 0;
  rough += BW * bulge * bulge;
  return { knots, err, rough, rp, ry, rfc, rd, bulge };
}

function exactAnchor(inp: SynthInput, k: Knots, t: number): Point {
  return { t, v: inp.v0 + gain(k, t) };
}

export function synthesizeRoast(inp: SynthInput): SynthResult {
  const { tFc } = inp;
  const need2 = inp.fcTemp - inp.yellowTemp;
  const avg2 = need2 / Math.max(1, (tFc - inp.tYellow) / 60);
  let best: Solved | null = null;
  let bestCost = Infinity;
  const N = 22;
  // Maillard must still decline: crack RoR ≤ 0.7 × the average Maillard RoR. If no candidate
  // solves cleanly, try up to 0.95× and report `feasible: false` so the caller can lengthen / steepen.
  let feasible = true;
  for (const [cap, tailLimited] of [[0.7, true], [0.95, true], [0.95, false]] as const) {
    const hi = Math.max(0.5, cap * avg2);
    const lo = Math.min(1.6, hi * 0.5);
    for (let j = 0; j < N; j++) {
      const rfc = lo * Math.pow(hi / lo, j / (N - 1));
      const s = solveFor(inp, rfc, tailLimited);
      if (s.err > 0.2 || s.bulge > 0.5) continue;
      const cost = s.rough + (s.rd < 2.2 ? 50 * (2.2 - s.rd) ** 2 : 0) + (s.rp > 95 ? (s.rp - 95) ** 2 : 0);
      if (!best || cost < bestCost) {
        best = s;
        bestCost = cost;
      }
    }
    if (best) break;
    feasible = false;
  }
  if (!best) return fallbackRoast(inp);
  const sol = best as Solved;
  const k = sol.knots;
  const { t0, tYellow, tFc: tF, tDrop } = inp;

  // Anchors: pins plus a few interior points (≥ 24 s from neighbours).
  const gap = 24;
  const L = layout(inp);
  const wanted: number[] = [L.tp, 0.5 * (L.tp + tYellow), ...L.mailT, ...L.devT];
  const pinTimes = [tYellow, tF, tDrop];
  const interior = wanted.filter(
    (t) => t > t0 + gap && pinTimes.every((p) => Math.abs(p - t) >= gap) && t < tDrop - gap,
  );
  const times = [t0, ...[...pinTimes, ...interior].sort((a, b) => a - b)];
  const anchors: Point[] = times.map((t, i) => {
    if (i === 0) return { t, v: inp.v0 };
    if (t === tYellow) return { t, v: inp.yellowTemp };
    if (t === tF) return { t, v: inp.fcTemp };
    if (t === tDrop) return { t, v: inp.dropTemp };
    return exactAnchor(inp, k, t);
  });
  // Post-drop tail: official-Nordic last span (one CP, ~2 °C over tailS, end RoR ≥ 1 °C/min).
  // The drop-side handle starts the tail at the same RoR, so there is no step at the drop.
  const dropA = anchors[anchors.length - 1];
  const end: Point = { t: tDrop + inp.tailS, v: inp.dropTemp + inp.tailC };
  const tailDt = end.t - dropA.t;
  const tailOff = Math.min(Math.max(tailDt * 0.35, Math.min(14, tailDt * 0.4)), tailDt * 0.45);
  const tailMax = Math.max(1 / 60, (end.v - dropA.v - (tailDt - tailOff) / 60) / tailOff);
  const rorDropDesign = rorAt(k, tDrop) / 60;
  const tailRor = Math.min(rorDropDesign, tailMax);

  const segments: BezierSegment[] = [];
  for (let i = 0; i + 1 < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const dv = Math.max(0, b.v - a.v);
    const off = cpOffset(b.t - a.t);
    let ra = Math.max(0, rorAt(k, a.t) / 60);
    let rb = Math.max(0, rorAt(k, b.t) / 60);
    // Keep T monotone: a.v ≤ cp1.v ≤ cp2.v ≤ b.v, i.e. (ra + rb)·off ≤ Δv.
    if ((ra + rb) * off > dv) {
      const f = dv / Math.max((ra + rb) * off, 1e-9);
      ra *= f;
      rb *= f;
    }
    segments.push({
      start: a,
      cp1: { t: a.t + off, v: Math.min(b.v, Math.max(a.v, a.v + ra * off)) },
      cp2: { t: b.t - off, v: Math.min(b.v, Math.max(a.v, b.v - rb * off)) },
      end: b,
    });
  }
  anchors.push(end);
  const cp = { t: dropA.t + tailOff, v: dropA.v + tailRor * tailOff };
  segments.push({ start: dropA, cp1: cp, cp2: { ...cp }, end });

  return {
    curve: { anchors, segments },
    rorFc: rorAt(k, tF),
    rorDrop: rorDropDesign * 60,
    pinError: sol.err,
    feasible,
  };
}

/** Pins unreachable with a declining RoR: monotone cubic through the pins (rebuildFromAnchors). */
function fallbackRoast(inp: SynthInput): SynthResult {
  const pts: Point[] = [
    { t: inp.t0, v: inp.v0 },
    { t: inp.tYellow, v: inp.yellowTemp },
    { t: inp.tFc, v: inp.fcTemp },
    { t: inp.tDrop, v: inp.dropTemp },
    { t: inp.tDrop + inp.tailS, v: inp.dropTemp + inp.tailC },
  ];
  const curve = rebuildFromAnchors(pts);
  const rorFc = curve.segments.length >= 2 ? ((inp.dropTemp - inp.fcTemp) / Math.max(1, inp.tDrop - inp.tFc)) * 60 : 0;
  return { curve, rorFc, rorDrop: rorFc, pinError: 0, feasible: false, fallback: true };
}
