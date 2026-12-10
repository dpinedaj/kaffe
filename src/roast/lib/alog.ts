import { kproFromRaw } from "../../shared/lib/kpro";
import { KLOG_COL, type KlogEvent, type RoastLog } from "./klog";

/**
 * Artisan `.alog` reader. An .alog is the `repr()` of a Python dict (single quotes, True/False/None),
 * so it is parsed with a small tokenizer and never evaluated. Field meanings follow Artisan's file
 * format: timex = sample times (s), temp1 = ET, temp2 = BT, timeindex = indices of
 * [CHARGE, DRY END, FC start, FC end, SC start, SC end, DROP, COOL] into timex (0 = not set).
 */

export type PyValue = string | number | boolean | null | PyValue[] | { [key: string]: PyValue };

class Reader {
  private i = 0;
  constructor(private readonly s: string) {}

  parse(): PyValue {
    const v = this.value();
    this.ws();
    if (this.i < this.s.length) this.fail("unexpected trailing text");
    return v;
  }

  private fail(msg: string): never {
    throw new Error(`Invalid .alog (${msg} at ${this.i})`);
  }

  private ws() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }

  private value(): PyValue {
    this.ws();
    const c = this.s[this.i];
    if (c === "{") return this.dict();
    if (c === "[" || c === "(") return this.list(c === "[" ? "]" : ")");
    if (c === "'" || c === '"') return this.str();
    if (c === "-" || c === "+" || c === "." || (c >= "0" && c <= "9")) return this.num();
    const m = /^[A-Za-z_]+/.exec(this.s.slice(this.i, this.i + 8));
    if (m) {
      const w = m[0];
      const map: Record<string, PyValue> = { True: true, False: false, None: null, nan: Number.NaN, inf: Infinity };
      if (w in map) {
        this.i += w.length;
        return map[w];
      }
    }
    return this.fail("unexpected token");
  }

  private dict(): PyValue {
    const out: Record<string, PyValue> = {};
    this.i++;
    for (;;) {
      this.ws();
      if (this.s[this.i] === "}") {
        this.i++;
        return out;
      }
      const k = this.value();
      this.ws();
      if (this.s[this.i] !== ":") this.fail("expected ':'");
      this.i++;
      const v = this.value();
      if (typeof k === "string" && k !== "__proto__") out[k] = v;
      this.ws();
      if (this.s[this.i] === ",") this.i++;
      else if (this.s[this.i] !== "}") this.fail("expected ',' or '}'");
    }
  }

  private list(close: string): PyValue {
    const out: PyValue[] = [];
    this.i++;
    for (;;) {
      this.ws();
      if (this.s[this.i] === close) {
        this.i++;
        return out;
      }
      out.push(this.value());
      this.ws();
      if (this.s[this.i] === ",") this.i++;
      else if (this.s[this.i] !== close) this.fail("expected ',' or closing bracket");
    }
  }

  private str(): string {
    const q = this.s[this.i++];
    let out = "";
    while (this.i < this.s.length) {
      const c = this.s[this.i++];
      if (c === q) return out;
      if (c === "\\") {
        const n = this.s[this.i++];
        if (n === "n") out += "\n";
        else if (n === "t") out += "\t";
        else if (n === "r") out += "\r";
        else if (n === "x" || n === "u") {
          const len = n === "x" ? 2 : 4;
          const hex = this.s.slice(this.i, this.i + len);
          if (!new RegExp(`^[0-9a-fA-F]{${len}}$`).test(hex)) this.fail("bad escape");
          out += String.fromCharCode(parseInt(hex, 16));
          this.i += len;
        } else out += n ?? "";
      } else out += c;
    }
    return this.fail("unterminated string");
  }

  private num(): number {
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(this.s.slice(this.i));
    if (!m) {
      if (this.s.startsWith("-inf", this.i)) {
        this.i += 4;
        return -Infinity;
      }
      return this.fail("bad number");
    }
    this.i += m[0].length;
    return Number(m[0]);
  }
}

/** Parse a Python-literal value (dict/list/str/number/bool/None) without evaluating anything. */
export function parsePythonLiteral(text: string): PyValue {
  return new Reader(text.replace(/^﻿/, "")).parse();
}

function numArray(v: PyValue | undefined): number[] {
  return Array.isArray(v) ? v.map((x) => (typeof x === "number" ? x : Number.NaN)) : [];
}

function obj(v: PyValue | undefined): Record<string, PyValue> {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

function toC(v: number, fahrenheit: boolean): number {
  return fahrenheit ? ((v - 32) * 5) / 9 : v;
}

function grams(v: PyValue | undefined): number | null {
  if (!Array.isArray(v) || typeof v[0] !== "number" || !(v[0] > 0)) return null;
  const unit = String(v[2] ?? "g").toLowerCase();
  const f = unit === "kg" ? 1000 : unit === "lb" ? 453.592 : unit === "oz" ? 28.3495 : 1;
  return Math.round(v[0] * f * 10) / 10;
}

/** °C/min from a least-squares slope over samples within ±halfWindow seconds. */
function slopes(t: number[], v: number[], halfWindow: number): number[] {
  return t.map((ti, i) => {
    let lo = i;
    let hi = i;
    while (lo > 0 && ti - t[lo - 1] <= halfWindow) lo--;
    while (hi < t.length - 1 && t[hi + 1] - ti <= halfWindow) hi++;
    const n = hi - lo + 1;
    if (n < 2) return 0;
    let st = 0;
    let sv = 0;
    for (let k = lo; k <= hi; k++) {
      st += t[k];
      sv += v[k];
    }
    const mt = st / n;
    const mv = sv / n;
    let num = 0;
    let den = 0;
    for (let k = lo; k <= hi; k++) {
      num += (t[k] - mt) * (v[k] - mv);
      den += (t[k] - mt) ** 2;
    }
    return den > 0 ? (num / den) * 60 : 0;
  });
}

const RATE_HALF_WINDOW_S = 10;
/**
 * Kaffe heuristic: an .alog has no design curve, so the "design RoR" the crash/flick detectors compare
 * against is the same BT slope over a much wider window (a slow baseline the crash falls below).
 */
const BASELINE_HALF_WINDOW_S = 45;

/** Map an Artisan .alog onto the same RoastLog the .klog parser produces. */
export function parseAlog(text: string, fileName: string): RoastLog {
  const root = parsePythonLiteral(text);
  if (!root || typeof root !== "object" || Array.isArray(root)) throw new Error("Invalid .alog (not a dict)");
  const timex = numArray(root.timex);
  const et = numArray(root.temp1);
  const bt = numArray(root.temp2);
  if (timex.length < 3 || bt.length < 3) throw new Error("Invalid .alog (no bean temperature curve)");
  const fahrenheit = String(root.mode ?? "C").toUpperCase() === "F";
  const idx = numArray(root.timeindex);
  const computed = obj(root.computed);

  const charge = idx[0] > 0 && idx[0] < timex.length ? idx[0] : 0;
  const t0 = timex[charge];
  const at = (k: number): number | null =>
    Number.isInteger(idx[k]) && idx[k] > charge && idx[k] < timex.length ? timex[idx[k]] - t0 : null;
  const comp = (k: string): number | null =>
    typeof computed[k] === "number" && (computed[k] as number) > 0 ? (computed[k] as number) : null;

  const t: number[] = [];
  const btC: number[] = [];
  const etC: number[] = [];
  let lastEt = Number.NaN;
  for (let i = charge; i < timex.length; i++) {
    const b = bt[i];
    if (!Number.isFinite(timex[i]) || !Number.isFinite(b) || b <= 0) continue;
    const e = et[i];
    if (Number.isFinite(e) && e > 0) lastEt = e;
    t.push(timex[i] - t0);
    btC.push(toC(b, fahrenheit));
    etC.push(toC(Number.isFinite(lastEt) ? lastEt : b, fahrenheit));
  }
  if (t.length < 3) throw new Error("Invalid .alog (no samples after charge)");

  const ror = slopes(t, btC, RATE_HALF_WINDOW_S);
  const baseline = slopes(t, btC, BASELINE_HALF_WINDOW_S);
  const rows = t.map((ti, i) => {
    const row = new Array<number>(KLOG_COL.actualFanRPM + 1).fill(0);
    row[KLOG_COL.time] = ti;
    row[KLOG_COL.spotTemp] = etC[i];
    row[KLOG_COL.temp] = btC[i];
    row[KLOG_COL.meanTemp] = btC[i];
    // No design curve in an .alog: the temperature "design" mirrors the actual (zero deviation).
    row[KLOG_COL.profile] = btC[i];
    row[KLOG_COL.profileROR] = baseline[i];
    row[KLOG_COL.actualROR] = ror[i];
    row[KLOG_COL.desiredROR] = baseline[i];
    return row;
  });

  const lastT = t[t.length - 1];
  const drop = at(6) ?? comp("DROP_time") ?? lastT;
  const roastEnd = Math.min(drop, lastT);
  const fcStart = at(2) ?? comp("FCs_time");
  const firstCrack = fcStart != null && fcStart < roastEnd ? fcStart : null;
  const dryEnd = at(1) ?? comp("DRY_time");

  const events: KlogEvent[] = [];
  const push = (key: string, v: number | null) => {
    if (v != null) events.push({ key, t: v });
  };
  push("first_crack", firstCrack);
  push("first_crack_end", at(3));
  push("second_crack", at(4));
  push("second_crack_end", at(5));
  push("roast_end", roastEnd);
  events.push({ key: "roast_end_reason", t: 0 });

  const dtrPct =
    typeof computed.DEV_ratio === "number" && computed.DEV_ratio > 0
      ? computed.DEV_ratio
      : firstCrack != null && roastEnd > 0
        ? ((roastEnd - firstCrack) / roastEnd) * 100
        : null;
  if (dtrPct != null) events.push({ key: "development_percent", t: Math.round(dtrPct * 10) / 10 });

  const stem = fileName.replace(/\.alog$/i, "");
  const title = typeof root.title === "string" ? root.title.trim() : "";
  const name = title && title !== stem ? `${stem} (${title})` : stem;

  const header: Record<string, string> = { model: "Artisan" };
  const iso = typeof root.roastisodate === "string" ? root.roastisodate : "";
  const date = iso || (typeof root.roastdate === "string" ? root.roastdate : "");
  if (date) header.roast_date = date;
  const load = grams(root.weight);
  if (load != null) header.reference_load_size = `${load}`;
  if (dryEnd != null) {
    const v = rows.find((r) => r[KLOG_COL.time] >= dryEnd)?.[KLOG_COL.meanTemp];
    if (v != null) header.expect_colrchange = v.toFixed(1);
  }

  return {
    fileName,
    name,
    header,
    events,
    rows,
    firstCrack,
    roastEnd,
    endReason: 0,
    developmentPercent: dtrPct != null ? Math.round(dtrPct * 10) / 10 : null,
    roastingLevel: 0,
    roastLevels: [],
    design: kproFromRaw({}, name, fileName),
    aborted: roastEnd < 60,
  };
}
