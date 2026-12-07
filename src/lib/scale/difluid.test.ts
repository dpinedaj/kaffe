import { describe, expect, it } from "vitest";
import { buildDifluidFrame, difluidSensorRequest, difluidSerialRequest, difluidStatusRequest, difluidTare, parseDifluidPacket } from "./difluid";
import { hex, hx } from "./testUtil";

const SENSOR = "DF DF 03 00 0D 00 00 0F 64 00 00 00 00 00 07 57 88 00 27";

describe("DiFluid codec", () => {
  it("builds the documented frames with computed checksums", () => {
    expect(hx(difluidTare())).toBe("dfdf030201" + "01c5");
    expect(hx(difluidSensorRequest())).toBe("dfdf030000c1");
    expect(hx(difluidStatusRequest())).toBe("dfdf030500c6");
    expect(hx(difluidSerialRequest())).toBe("dfdf000000be");
    expect(buildDifluidFrame(3, 2, [1])[6]).toBe(0xc5);
  });
  it("decodes the captured sensor frame: 3940 -> 394.0 g", () => {
    expect(parseDifluidPacket(hex(SENSOR))).toEqual({ reason: null, grams: 394 });
  });
  it("decodes negative weight (signed int32; sign is an assumption)", () => {
    const f = buildDifluidFrame(3, 0, [0xff, 0xff, 0xff, 0xf3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(parseDifluidPacket(new DataView(f.buffer)).grams).toBe(-1.3);
  });
  it("decodes ounce mode", () => {
    const f = buildDifluidFrame(3, 0, [0, 0, 0x03, 0xe8, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(parseDifluidPacket(new DataView(f.buffer)).grams).toBeCloseTo(28.349523125, 5);
  });
  it("reads the battery from the status frame (data1)", () => {
    expect(parseDifluidPacket(hex("DF DF 03 05 08 05 3F 00 00 00 00 00 00 12")).battery).toBe(63);
  });
  it("splits two frames in one notification", () => {
    const both = hex(SENSOR.replace(/ /g, "") + "DFDF030508053F0000000000" + "0012");
    const r = parseDifluidPacket(both);
    expect(r.grams).toBe(394);
    expect(r.battery).toBe(63);
  });
  it("rejects bad checksum, header and short frames", () => {
    expect(parseDifluidPacket(hex(SENSOR.replace(/27$/, "28"))).reason).toBe("checksum");
    expect(parseDifluidPacket(hex("AA BB 03 00 00 C1")).reason).toBe("header");
    expect(parseDifluidPacket(hex("DF DF 03")).reason).toBe("short");
  });
});
