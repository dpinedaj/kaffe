/**
 * Decent Scale / Half Decent Scale BLE protocol. Pure functions, no I/O.
 *
 * Source: the official "Decent Scale API" documentation by Decent Espresso,
 * https://decentespresso.com/decentscale_api, licensed CC BY 4.0
 * (https://creativecommons.org/licenses/by/4.0/). Attribution: Decent Espresso. Re-expressed here as
 * TypeScript; see THIRD_PARTY_NOTICES.md.
 */
import type { ParsedPacket, ScaleProtocol } from "./types";

/** Notify: weight. Documented as FFF4. */
export const DECENT_NOTIFY_CHAR = "0000fff4-0000-1000-8000-00805f9b34fb";
/** Write: commands. Documented as 36F5. */
export const DECENT_WRITE_CHAR = "000036f5-0000-1000-8000-00805f9b34fb";
/** The docs name the characteristics only, not their service. FFF0 is inferred, confirm on hardware. */
export const DECENT_SERVICE = "0000fff0-0000-1000-8000-00805f9b34fb";

const MODEL = 0x03;
const TYPE_WEIGHT_STABLE = 0xce;
const TYPE_WEIGHT_CHANGING = 0xca;
const TYPE_LED = 0x0a;
/** Weight frames: 7 bytes (firmware 1.0/1.1) or 10 bytes with a timestamp (1.2+). */
export const DECENT_MIN_FRAME = 7;

/** The Half Decent Scale disconnects when no heartbeat arrives within 5 s. We send one every 4 s. */
export const DECENT_HEARTBEAT_MS = 4000;

export function xor(bytes: ArrayLike<number>, length = bytes.length): number {
  let cs = 0;
  for (let i = 0; i < length; i++) cs ^= bytes[i];
  return cs & 0xff;
}

/**
 * 7-byte command: 03 TYPE D1 D2 D3 D4 XOR (XOR of the first six bytes). The checksum is computed, never
 * copied: the doc's command table says 0E for tare, but its own text and the XOR give 0D.
 */
export function buildDecentCommand(type: number, d1 = 0, d2 = 0, d3 = 0, d4 = 0): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array([MODEL, type, d1, d2, d3, d4, 0]);
  out[6] = xor(out, 6);
  return out;
}

/** Byte 6 (the 4th data byte) = 01 on TARE and LED ON tells the scale we send heartbeats, so it enforces them. */
export const decentTare = () => buildDecentCommand(0x0f, 0, 0, 0, 1);
export const decentLedOn = () => buildDecentCommand(0x0a, 1, 1, 0, 1);
export const decentLedOff = () => buildDecentCommand(0x0a, 0, 0, 0, 0);
export const decentHeartbeat = () => buildDecentCommand(0x0a, 0x03, 0xff, 0xff, 0);

/**
 * Weight: signed int16 big-endian at bytes 2-3, tenths of a gram. Works for both the 7 and the 10 byte frame.
 * The XOR byte is not enforced on receive: the doc calls it deprecated on the Half Decent Scale, and its
 * own 10-byte examples reuse the 7-byte checksum.
 * The LED answer (03 0A ...) carries the battery in byte 4 (hex 64 = 100%, FF = on USB power).
 */
export function parseDecentPacket(view: DataView): ParsedPacket {
  if (view.byteLength < DECENT_MIN_FRAME) return { reason: "short" };
  if (view.getUint8(0) !== MODEL) return { reason: "header" };
  const type = view.getUint8(1);
  if (type === TYPE_WEIGHT_STABLE || type === TYPE_WEIGHT_CHANGING) {
    return { reason: null, grams: view.getInt16(2, false) / 10 || 0 };
  }
  if (type === TYPE_LED) {
    const b = view.getUint8(4);
    return { reason: null, ...(b <= 100 ? { battery: b } : {}) };
  }
  return { reason: null };
}

export const decentProtocol: ScaleProtocol = {
  kind: "decent",
  brand: "Decent",
  confirmed: false,
  namePrefixes: ["Decent Scale"],
  services: [DECENT_SERVICE],
  notifyChars: [DECENT_NOTIFY_CHAR],
  writeChars: [DECENT_WRITE_CHAR],
  handshake: () => [decentLedOn()],
  timers: [{ intervalMs: DECENT_HEARTBEAT_MS, frames: () => [decentHeartbeat()] }],
  parse: parseDecentPacket,
  tareFrames: () => [decentTare()],
};
