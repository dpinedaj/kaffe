/**
 * Acaia "new-style" BLE protocol (Lunar, Pearl S, Pyxis, ...). Pure functions, no I/O.
 * Sources (MIT): zweckj/aioacaia and FelixMau/AcaiaEspressoIOT, see THIRD_PARTY_NOTICES.md. Both agree on the
 * command bytes and the weight layout. Old-style scales (characteristic 2A80) are not supported.
 */
import type { ParsedPacket, ScaleProtocol } from "./types";

/**
 * INFERRED, confirm on hardware: no source names the service, only the characteristics. This is the
 * Microchip ISSC transparent-UART service that owns them.
 */
export const ACAIA_SERVICE = "49535343-fe7d-4ae5-8fa9-9fafd205e455";
/** Write. */
export const ACAIA_WRITE_CHAR = "49535343-8841-43f4-a8d4-ecbe34729bb3";
/** Notify. */
export const ACAIA_NOTIFY_CHAR = "49535343-1e4d-4bd9-ba61-23c647249616";

export const ACAIA_NAME_PREFIXES = ["ACAIA", "PYXIS", "LUNAR", "PROCH", "BARW270"];

const H1 = 0xef;
const H2 = 0xdd;
const MIN_FRAME = 6;
const CMD_EVENT = 12;
const CMD_SETTINGS = 8;
const MSG_WEIGHT = 5;
const MSG_HEARTBEAT = 11;
const UNIT_DIVISORS: Record<number, number> = { 1: 10, 2: 100, 3: 1000, 4: 10000 };

export const ACAIA_HEARTBEAT_MS = 1000;

/** EF DD TYPE BODY... EVEN ODD: even/odd = sums of the body bytes at even/odd positions, & 0xFF. */
export function encodeAcaia(type: number, body: number[]): Uint8Array<ArrayBuffer> {
  let even = 0;
  let odd = 0;
  body.forEach((b, i) => (i % 2 === 0 ? (even += b) : (odd += b)));
  return new Uint8Array([H1, H2, type, ...body.map((b) => b & 0xff), even & 0xff, odd & 0xff]);
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** Pyxis-style identify (the Lunar family uses "-" x 15 in aioacaia; Pyxis style is what the brief asks for). */
export const acaiaIdent = () => encodeAcaia(11, ascii("012345678901234"));
export const acaiaNotificationRequest = () => encodeAcaia(12, [9, 0, 1, 1, 2, 2, 5, 3, 4]);
export const acaiaHeartbeat = () => encodeAcaia(0, [2, 0]);
export const acaiaGetSettings = () => encodeAcaia(6, new Array(16).fill(0));
export const acaiaTare = () => encodeAcaia(4, [0]);

/** int16 little-endian magnitude, divided by 10^unit-exponent, bit 0x02 of the sign byte = negative. */
function decodeWeight(p: ArrayLike<number>): number | null {
  if (p.length < 6) return null;
  const div = UNIT_DIVISORS[p[4]];
  if (!div) return null;
  const w = ((p[1] << 8) | p[0]) / div;
  return (p[5] & 0x02 ? -w : w) || 0;
}

/**
 * Walks every frame in the notification (they can be concatenated). Weight arrives as an event frame
 * (cmd 12, message type 5) or wrapped in a heartbeat reply (type 11); the settings frame (cmd 8) carries
 * the battery in the low 7 bits of its second byte. Other frames (timer, buttons, acks) are accepted and ignored.
 */
export function parseAcaiaPacket(view: DataView): ParsedPacket {
  const b = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  let start = -1;
  for (let i = 0; i + 1 < b.length; i++) {
    if (b[i] === H1 && b[i + 1] === H2) {
      start = i;
      break;
    }
  }
  if (start < 0) return { reason: b.length < MIN_FRAME ? "short" : "header" };
  const out: ParsedPacket = { reason: null };
  let frames = 0;
  while (start + MIN_FRAME <= b.length && b[start] === H1 && b[start + 1] === H2) {
    const end = start + b[start + 3] + 5;
    if (end > b.length) break;
    let even = 0;
    let odd = 0;
    for (let i = start + 3; i < end - 2; i++) ((i - start - 3) % 2 === 0 ? (even += b[i]) : (odd += b[i]));
    if ((even & 0xff) !== b[end - 2] || (odd & 0xff) !== b[end - 1]) return { reason: "checksum" };
    const cmd = b[start + 2];
    if (cmd === CMD_EVENT && b[start + 3] >= 2) {
      const type = b[start + 4];
      const payload = b.subarray(start + 5, end - 2);
      if (type === MSG_WEIGHT) out.grams = decodeWeight(payload) ?? out.grams;
      else if (type === MSG_HEARTBEAT && payload.length >= 3 && payload[2] === MSG_WEIGHT) out.grams = decodeWeight(payload.subarray(3)) ?? out.grams;
    } else if (cmd === CMD_SETTINGS) {
      const payload = b.subarray(start + 3, end - 2);
      if (payload.length >= 7) out.battery = payload[1] & 0x7f;
    }
    frames++;
    start = end;
  }
  return frames ? out : { reason: "short" };
}

export const acaiaProtocol: ScaleProtocol = {
  kind: "acaia",
  brand: "Acaia",
  confirmed: false,
  namePrefixes: ACAIA_NAME_PREFIXES,
  services: [ACAIA_SERVICE],
  notifyChars: [ACAIA_NOTIFY_CHAR],
  writeChars: [ACAIA_WRITE_CHAR],
  handshake: () => [acaiaIdent(), acaiaNotificationRequest()],
  timers: [{ intervalMs: ACAIA_HEARTBEAT_MS, frames: () => [acaiaIdent(), acaiaHeartbeat(), acaiaGetSettings()] }],
  parse: parseAcaiaPacket,
  tareFrames: () => [acaiaTare()],
};
