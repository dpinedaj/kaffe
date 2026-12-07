import { describe, expect, it } from "vitest";
import { buildCommand, parseWeightPacket, SIGN_NEGATIVE } from "./bookoo";

function packet(o: { timerMs?: number; unit?: number; neg?: boolean; w100?: number; fneg?: boolean; f100?: number; bat?: number }): DataView {
  const b = new Uint8Array(20);
  const t = o.timerMs ?? 0;
  const w = o.w100 ?? 0;
  const f = o.f100 ?? 0;
  b.set([0x03, 0x0b, (t >> 16) & 255, (t >> 8) & 255, t & 255, o.unit ?? 1, o.neg ? SIGN_NEGATIVE : 0x2b]);
  b.set([(w >> 16) & 255, (w >> 8) & 255, w & 255, o.fneg ? SIGN_NEGATIVE : 0x2b, (f >> 8) & 255, f & 255, o.bat ?? 80], 7);
  let cs = 0;
  for (let i = 0; i < 19; i++) cs ^= b[i];
  b[19] = cs;
  return new DataView(b.buffer);
}

describe("parseWeightPacket", () => {
  it("parses positive weight, flow, timer, battery", () => {
    const r = parseWeightPacket(packet({ timerMs: 65_432, w100: 25_050, f100: 412, bat: 87 }));
    expect(r).toEqual({ grams: 250.5, flowGps: 4.12, battery: 87, timerMs: 65_432, unit: 1 });
  });
  it("parses negative weight and flow", () => {
    const r = parseWeightPacket(packet({ neg: true, w100: 130, fneg: true, f100: 50 }));
    expect(r?.grams).toBe(-1.3);
    expect(r?.flowGps).toBe(-0.5);
  });
  it("treats a zero weight with a sign byte as 0 (not -0)", () => {
    expect(Object.is(parseWeightPacket(packet({ neg: true }))!.grams, 0)).toBe(true);
  });
  it("rejects a bad checksum", () => {
    const v = packet({ w100: 100 });
    v.setUint8(19, v.getUint8(19) ^ 0xff);
    expect(parseWeightPacket(v)).toBeNull();
  });
  it("rejects a bad header and a short packet", () => {
    const v = packet({ w100: 100 });
    v.setUint8(1, 0x0d);
    expect(parseWeightPacket(v)).toBeNull();
    expect(parseWeightPacket(new DataView(new ArrayBuffer(12)))).toBeNull();
  });
  it("respects the DataView byteOffset", () => {
    const inner = new Uint8Array(packet({ w100: 500 }).buffer);
    const padded = new Uint8Array(24);
    padded.set(inner, 4);
    expect(parseWeightPacket(new DataView(padded.buffer, 4, 20))?.grams).toBe(5);
  });
});

describe("buildCommand", () => {
  const xor5 = (a: number[]) => a.reduce((x, y) => x ^ y, 0);
  const cases = [
    ["tare", 0x01],
    ["startTimer", 0x04],
    ["stopTimer", 0x05],
    ["resetTimer", 0x06],
    ["tareAndStart", 0x07],
  ] as const;
  for (const [cmd, d1] of cases) {
    it(`${cmd}: 03 0A ${d1.toString(16)} 00 00 + XOR`, () => {
      const body = [0x03, 0x0a, d1, 0, 0];
      expect([...buildCommand(cmd)]).toEqual([...body, xor5(body)]);
    });
  }
});
