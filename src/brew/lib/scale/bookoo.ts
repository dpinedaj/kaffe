/**
 * BOOKOO Themis (Mini / Ultra) BLE protocol. Source: the official MIT-licensed protocol docs
 * (bookoo_mini_scale_protocols.md, bookoo_ultra_scale_protocols.md). Pure functions, no I/O.
 */

import type { ScaleProtocol } from "./types";
import { uuid16 } from "./uuid";

export const BOOKOO_SERVICE = 0x0ffe;
/** Notify: weight packets. */
export const BOOKOO_WEIGHT_CHAR = 0xff11;
/** Write: commands. */
export const BOOKOO_COMMAND_CHAR = 0xff12;

export const PACKET_LEN = 20;
const HEADER_1 = 0x03;
const TYPE_WEIGHT = 0x0b;
const TYPE_COMMAND = 0x0a;

/**
 * Value of the sign byte (weight byte 6, flow byte 10) for a negative number. The official docs only say
 * "symbol data points (+/-)"; the third-party MIT library uses ASCII '-' (0x2D). Anything else is positive.
 * To be verified on a real scale.
 */
export const SIGN_NEGATIVE = 0x2d;

export type BookooCommand = "tare" | "startTimer" | "stopTimer" | "resetTimer" | "tareAndStart";

/** DATA1 of each command (docs: 01 tare, 04 start, 05 stop, 06 reset, 07 tare + start). */
const COMMAND_CODE: Record<BookooCommand, number> = {
  tare: 0x01,
  startTimer: 0x04,
  stopTimer: 0x05,
  resetTimer: 0x06,
  tareAndStart: 0x07,
};

export interface WeightPacket {
  grams: number;
  flowGps: number;
  /** Battery percentage. */
  battery: number;
  timerMs: number;
  /** Raw unit byte (Ultra: 01 gram, 02 ounce; Mini: grams only). The weight field itself is always grams. */
  unit: number;
}

export function xorChecksum(bytes: ArrayLike<number>, length = bytes.length): number {
  let cs = 0;
  for (let i = 0; i < length; i++) cs ^= bytes[i];
  return cs & 0xff;
}

export type RejectReason = "short" | "header" | "checksum";

/** Why a notification is not a valid weight packet (null = valid). Strict on purpose. */
export function rejectReason(view: DataView): RejectReason | null {
  if (view.byteLength < PACKET_LEN) return "short";
  if (view.getUint8(0) !== HEADER_1 || view.getUint8(1) !== TYPE_WEIGHT) return "header";
  const bytes = new Uint8Array(view.buffer, view.byteOffset, PACKET_LEN);
  return xorChecksum(bytes, PACKET_LEN - 1) !== bytes[PACKET_LEN - 1] ? "checksum" : null;
}

/** Null when the packet is short, has the wrong header or fails the XOR checksum. */
export function parseWeightPacket(view: DataView): WeightPacket | null {
  if (rejectReason(view)) return null;
  const bytes = new Uint8Array(view.buffer, view.byteOffset, PACKET_LEN);
  const timerMs = (bytes[2] << 16) | (bytes[3] << 8) | bytes[4];
  const w = (bytes[7] << 16) | (bytes[8] << 8) | bytes[9];
  const f = (bytes[11] << 8) | bytes[12];
  return {
    grams: ((bytes[6] === SIGN_NEGATIVE ? -w : w) / 100) || 0,
    flowGps: ((bytes[10] === SIGN_NEGATIVE ? -f : f) / 100) || 0,
    battery: bytes[13],
    timerMs,
    unit: bytes[5],
  };
}

/** 6-byte command: 03 0A D1 D2 D3 CS, CS = XOR of the first five bytes. */
export function buildCommand(cmd: BookooCommand): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array([HEADER_1, TYPE_COMMAND, COMMAND_CODE[cmd], 0x00, 0x00, 0x00]);
  out[5] = xorChecksum(out, 5);
  return out;
}

export const bookooProtocol: ScaleProtocol = {
  kind: "bookoo",
  brand: "BOOKOO",
  confirmed: true,
  namePrefixes: ["BOOKOO", "bookoo"],
  services: [uuid16(BOOKOO_SERVICE)],
  notifyChars: [uuid16(BOOKOO_WEIGHT_CHAR)],
  writeChars: [uuid16(BOOKOO_COMMAND_CHAR)],
  parse(view) {
    const reason = rejectReason(view);
    const p = reason ? null : parseWeightPacket(view);
    return p ? { reason: null, grams: p.grams, flowGps: p.flowGps, battery: p.battery, timerMs: p.timerMs } : { reason };
  },
  tareFrames: () => [buildCommand("tare")],
};
