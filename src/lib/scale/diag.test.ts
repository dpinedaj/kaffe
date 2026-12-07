import { describe, expect, it } from "vitest";
import { emptyDiag, recordPacket, toHex, viewHex } from "./diag";

function good(): Uint8Array {
  const b = new Uint8Array(20);
  b.set([3, 0x0b, 0, 0, 1, 1, 0x2b, 0, 0, 100]);
  b[19] = b.slice(0, 19).reduce((x, y) => x ^ y, 0);
  return b;
}
const dv = (b: Uint8Array) => new DataView(b.buffer);

describe("diag counters", () => {
  it("splits accepted / short / header / checksum", () => {
    let s = emptyDiag();
    s = recordPacket(s, dv(good()));
    s = recordPacket(s, dv(good().slice(0, 7)));
    const h = good();
    h[1] = 0x0d;
    s = recordPacket(s, dv(h));
    const c = good();
    c[19] ^= 1;
    s = recordPacket(s, dv(c));
    s = recordPacket(s, dv(c));
    expect(s).toEqual({ accepted: 1, rejected: 4, short: 1, header: 1, checksum: 2 });
  });
  it("formats hex", () => {
    expect(toHex([3, 11, 255, 0])).toBe("03 0b ff 00");
    expect(viewHex(dv(new Uint8Array([1, 2])))).toBe("01 02");
  });
});
