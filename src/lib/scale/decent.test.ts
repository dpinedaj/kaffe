import { describe, expect, it } from "vitest";
import { buildDecentCommand, decentHeartbeat, decentLedOn, decentProtocol, decentTare, parseDecentPacket, xor } from "./decent";
import { hex, hx } from "./testUtil";

describe("Decent codec", () => {
  it("decodes the 7-byte frames from the official doc", () => {
    for (const [frame, g] of [
      ["03CE00000000CD", 0],
      ["03CE00650000A8", 10.1],
      ["03CE07940000 5E", 194],
      ["03CE1B930000 5E", 705.9],
      ["03CE2BAC0000 4A", 1118],
    ] as const) {
      expect(parseDecentPacket(hex(frame))).toEqual({ reason: null, grams: g });
    }
  });
  it("decodes the 10-byte frames (firmware 1.2+)", () => {
    expect(parseDecentPacket(hex("03CE 0794 010205 0000 5E")).grams).toBe(194);
    expect(parseDecentPacket(hex("03CA 2BAC 010207 0000 4A")).grams).toBe(1118);
  });
  it("decodes negative weight as a signed int16", () => {
    // -1.3 g = 0xFFF3
    expect(parseDecentPacket(hex("03CEFFF3000000")).grams).toBe(-1.3);
  });
  it("rejects short and foreign frames", () => {
    expect(parseDecentPacket(hex("03CE0794")).reason).toBe("short");
    expect(parseDecentPacket(hex("04CE07940000 5E")).reason).toBe("header");
  });
  it("ignores button frames but accepts them", () => {
    expect(parseDecentPacket(hex("03aa0101 0000a9"))).toEqual({ reason: null });
  });
  it("reads battery from the LED answer (FF = USB power = unknown)", () => {
    expect(parseDecentPacket(hex("030a0000 64026f")).battery).toBe(100);
    expect(parseDecentPacket(hex("030a0000ff0ac7")).battery).toBeUndefined();
  });
  it("computes the XOR: tare is 0D (the doc table's 0E is wrong), LED on 08, heartbeat 0A", () => {
    expect(hx(decentTare())).toBe("030f000000010d");
    expect(hx(decentLedOn())).toBe("030a0101000108");
    expect(hx(decentHeartbeat())).toBe("030a03ffff000a");
    expect(hx(buildDecentCommand(0x0a, 0, 0, 0, 0))).toBe("030a0000000009");
    const t = decentTare();
    expect(xor(t, 6)).toBe(t[6]);
  });
  it("sets byte 6 = 01 on tare and LED on (enables the heartbeat)", () => {
    expect(decentTare()[5]).toBe(1);
    expect(decentLedOn()[5]).toBe(1);
  });
  it("heartbeat is at least every 5 s", () => {
    expect(decentProtocol.timers![0].intervalMs).toBeLessThan(5000);
  });
});
