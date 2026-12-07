import { describe, expect, it } from "vitest";
import { batteryPercent, felicitaProtocol, parseFelicitaPacket } from "./felicita";

function frame(sign: string, digits: string, unit: string, bat = 158): DataView {
  const b = new Uint8Array(18).fill(0x20);
  b[0] = 0x01;
  b[1] = 0x02;
  b[2] = sign.charCodeAt(0);
  [...digits].forEach((c, i) => (b[3 + i] = c.charCodeAt(0)));
  [...unit.padEnd(2)].forEach((c, i) => (b[9 + i] = c.charCodeAt(0)));
  b[15] = bat;
  return new DataView(b.buffer);
}

describe("Felicita codec", () => {
  it("decodes grams /100", () => {
    expect(parseFelicitaPacket(frame("+", "012345", "g"))).toEqual({ reason: null, grams: 123.45, battery: 100 });
  });
  it("decodes negative weight", () => {
    expect(parseFelicitaPacket(frame("-", "000130", "g")).grams).toBe(-1.3);
  });
  it("decodes ounces /10000 x 28.349523125", () => {
    expect(parseFelicitaPacket(frame("+", "010000", "oz")).grams).toBeCloseTo(28.349523125, 6);
  });
  it("maps the battery byte 129..158 to 0..100", () => {
    expect(batteryPercent(129)).toBe(0);
    expect(batteryPercent(158)).toBe(100);
    expect(batteryPercent(200)).toBe(100);
    expect(parseFelicitaPacket(frame("+", "000000", "g", 129)).battery).toBe(0);
  });
  it("rejects wrong length, no digits and absurd weights", () => {
    expect(parseFelicitaPacket(new DataView(new Uint8Array(10).buffer)).reason).toBe("short");
    expect(parseFelicitaPacket(new DataView(new Uint8Array(20).buffer)).reason).toBe("header");
    expect(parseFelicitaPacket(frame("+", "      ", "g")).reason).toBe("header");
    expect(parseFelicitaPacket(frame("+", "999999", "g")).reason).toBe("header");
  });
  it("tare is the single byte 0x54", () => {
    expect(Array.from(felicitaProtocol.tareFrames()[0])).toEqual([0x54]);
    expect(felicitaProtocol.writeWithoutResponseFirst).toBe(true);
  });
});
