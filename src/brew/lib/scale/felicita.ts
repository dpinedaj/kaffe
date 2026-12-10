/**
 * Felicita (Arc / Parallel / Incline) BLE protocol. Pure functions, no I/O.
 * Source: miguelangel-nubla/homeassistant_felicita_scale (MIT), see THIRD_PARTY_NOTICES.md.
 */
import { uuid16 } from "./uuid";
import type { ParsedPacket, ScaleProtocol } from "./types";

export const FELICITA_SERVICE = uuid16(0xffe0);
/** Notify and write. */
export const FELICITA_CHAR = uuid16(0xffe1);

export const FELICITA_PACKET_LEN = 18;
export const FELICITA_TARE = 0x54;
const GRAMS_PER_OUNCE = 28.349523125;
/** The scale never reports anything this heavy; larger values are garbage. */
const MAX_GRAMS = 5000;
const BATTERY_MIN = 129;
const BATTERY_MAX = 158;

export const batteryPercent = (raw: number) =>
  Math.round(((Math.min(Math.max(raw, BATTERY_MIN), BATTERY_MAX) - BATTERY_MIN) / (BATTERY_MAX - BATTERY_MIN)) * 100);

/**
 * 18 ASCII bytes: sign at 2 ('-' = negative), six digits at 3-8, unit text at 9-10 ("g" or "oz"),
 * battery at 15. Grams: digits / 100. Ounces: digits / 10000, times 28.349523125.
 * "header" here means "not a plausible weight frame" (no digits, or beyond 5000 g).
 */
export function parseFelicitaPacket(view: DataView): ParsedPacket {
  if (view.byteLength < FELICITA_PACKET_LEN) return { reason: "short" };
  if (view.byteLength !== FELICITA_PACKET_LEN) return { reason: "header" };
  let digits = "";
  for (let i = 3; i < 9; i++) {
    const b = view.getUint8(i);
    if (b >= 0x30 && b <= 0x39) digits += String.fromCharCode(b);
  }
  if (!digits) return { reason: "header" };
  const unit = String.fromCharCode(view.getUint8(9), view.getUint8(10)).trim().toLowerCase();
  const ounces = unit.startsWith("oz");
  let grams = ounces ? (Number(digits) / 10000) * GRAMS_PER_OUNCE : Number(digits) / 100;
  if (view.getUint8(2) === 0x2d) grams = -grams;
  if (Math.abs(grams) > MAX_GRAMS) return { reason: "header" };
  return { reason: null, grams: grams || 0, battery: batteryPercent(view.getUint8(15)) };
}

export const felicitaProtocol: ScaleProtocol = {
  kind: "felicita",
  brand: "Felicita",
  confirmed: false,
  namePrefixes: ["FELICITA"],
  services: [FELICITA_SERVICE],
  notifyChars: [FELICITA_CHAR],
  writeChars: [FELICITA_CHAR],
  writeWithoutResponseFirst: true,
  parse: parseFelicitaPacket,
  tareFrames: () => [new Uint8Array([FELICITA_TARE])],
};
