import { describe, expect, it } from "vitest";
import { acaiaGetSettings, acaiaHeartbeat, acaiaIdent, acaiaNotificationRequest, acaiaTare, encodeAcaia, parseAcaiaPacket } from "./acaia";
import { hex, hx } from "./testUtil";

/** Event frame: EF DD 0C LEN 05 w0 w1 00 00 unit sign + checksums. */
function weight(raw: number, unit: number, neg = false) {
  return encodeAcaia(12, [8, 5, raw & 255, raw >> 8, 0, 0, unit, neg ? 2 : 0]);
}
const view = (u: Uint8Array) => new DataView(u.buffer);

describe("Acaia codec", () => {
  it("matches the command bytes from FelixMau/AcaiaEspressoIOT and aioacaia", () => {
    expect(hx(acaiaHeartbeat())).toBe("efdd00020002" + "00");
    expect(hx(acaiaNotificationRequest())).toBe("efdd0c09000101020205030415" + "06");
    expect(hx(acaiaTare())).toBe("efdd04000000");
    expect(hx(acaiaIdent())).toBe("efdd0b303132333435363738393031323334" + "9a6d");
    expect(acaiaGetSettings().length).toBe(3 + 16 + 2);
  });
  it("decodes weight: int16 LE, 10^unit divisor", () => {
    expect(parseAcaiaPacket(view(weight(1940, 1)))).toEqual({ reason: null, grams: 194 });
    expect(parseAcaiaPacket(view(weight(19405, 2))).grams).toBe(194.05);
  });
  it("decodes negative weight (sign bit 0x02)", () => {
    expect(parseAcaiaPacket(view(weight(13, 1, true))).grams).toBe(-1.3);
  });
  it("decodes weight wrapped in a heartbeat reply", () => {
    // body: len 11, type 11 (heartbeat), ack 2 bytes (0,0), then weight record 05 + 6 bytes
    const f = encodeAcaia(12, [11, 11, 0, 0, 5, 100, 0, 0, 0, 1, 0]);
    expect(parseAcaiaPacket(view(f))).toEqual({ reason: null, grams: 10 });
  });
  it("decodes the battery from a settings frame", () => {
    const f = encodeAcaia(8, [9, 0x80 | 55, 2, 0, 3, 0, 1, 0, 0]);
    expect(parseAcaiaPacket(view(f)).battery).toBe(55);
  });
  it("accepts a concatenated frame pair", () => {
    const a = weight(500, 1);
    const b = acaiaHeartbeat();
    const both = new Uint8Array([...b, ...a]);
    expect(parseAcaiaPacket(view(both)).grams).toBe(50);
  });
  it("rejects bad checksum, missing header and short data", () => {
    const bad = weight(500, 1);
    bad[bad.length - 1] ^= 0xff;
    expect(parseAcaiaPacket(view(bad)).reason).toBe("checksum");
    expect(parseAcaiaPacket(hex("0102030405060708")).reason).toBe("header");
    expect(parseAcaiaPacket(hex("efdd0c")).reason).toBe("short");
  });
});
