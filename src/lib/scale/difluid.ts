/**
 * DiFluid Microbalance (and Microbalance Ti) BLE protocol. Pure functions, no I/O.
 * Sources (MIT): radecke/ha-difluid-microbalance, the difluid-korea BLE guide and the DiFluid SDK demo,
 * see THIRD_PARTY_NOTICES.md. Only fields the guide verified on hardware are used: weight, battery, tare.
 */
import { uuid16 } from "./uuid";
import type { ParsedPacket, ScaleProtocol } from "./types";

/** Microbalance 0x00EE, Microbalance Ti 0x00DD (the 000000XX-0000-1000-8000-00805f9b34fb form). */
export const DIFLUID_SERVICE = uuid16(0x00ee);
export const DIFLUID_SERVICE_TI = uuid16(0x00dd);
/** Read/write/notify, cleartext. */
export const DIFLUID_CHAR = uuid16(0xaa01);
/** The vendor doc says FF01, the capture-backed guide says that is the encrypted channel. Last resort only. */
export const DIFLUID_CHAR_FALLBACK = uuid16(0xff01);

const HEADER = 0xdf;
const MIN_FRAME = 6;
const FUNC_DEVICE = 0x03;
const GRAMS_PER_OUNCE = 28.349523125;
export const DIFLUID_POLL_MS = 200;
export const DIFLUID_STATUS_MS = 5000;

/** DF DF FUNC CMD LEN DATA... SUM, SUM = sum of every preceding byte & 0xFF. */
export function buildDifluidFrame(func: number, cmd: number, data: number[] = []): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array([HEADER, HEADER, func, cmd, data.length, ...data, 0]);
  let sum = 0;
  for (let i = 0; i < out.length - 1; i++) sum += out[i];
  out[out.length - 1] = sum & 0xff;
  return out;
}

export const difluidSerialRequest = () => buildDifluidFrame(0x00, 0x00);
export const difluidSensorRequest = () => buildDifluidFrame(FUNC_DEVICE, 0x00);
export const difluidStatusRequest = () => buildDifluidFrame(FUNC_DEVICE, 0x05);
/** The data byte 01 is required: without it the scale silently ignores the tare. */
export const difluidTare = () => buildDifluidFrame(FUNC_DEVICE, 0x02, [0x01]);

/**
 * One notification can carry several frames: split by the length byte. Sensor frame (func 3, cmd 0,
 * len 13): data 0-3 = signed int32 big-endian weight (tenths of a gram; thousandths of an ounce when
 * data 12 = 1). Status (func 3, cmd 5): data 1 = battery %. Signed weight is an assumption (no negative
 * capture); the unit "gering" (2) has no documented conversion and is rejected.
 */
export function parseDifluidPacket(view: DataView): ParsedPacket {
  if (view.byteLength < MIN_FRAME) return { reason: "short" };
  let pos = 0;
  const out: ParsedPacket = { reason: null };
  let frames = 0;
  while (pos < view.byteLength) {
    if (view.byteLength - pos < MIN_FRAME) return frames ? out : { reason: "short" };
    if (view.getUint8(pos) !== HEADER || view.getUint8(pos + 1) !== HEADER) return { reason: "header" };
    const len = view.getUint8(pos + 4);
    const end = pos + 5 + len + 1;
    if (end > view.byteLength) return frames ? out : { reason: "short" };
    let sum = 0;
    for (let i = pos; i < end - 1; i++) sum += view.getUint8(i);
    if ((sum & 0xff) !== view.getUint8(end - 1)) return { reason: "checksum" };
    const func = view.getUint8(pos + 2);
    const cmd = view.getUint8(pos + 3);
    const d = pos + 5;
    if (func === FUNC_DEVICE && cmd === 0x00 && len >= 13) {
      const raw = view.getInt32(d, false);
      const unit = view.getUint8(d + 12);
      if (unit === 0) out.grams = raw / 10 || 0;
      else if (unit === 1) out.grams = (raw / 1000) * GRAMS_PER_OUNCE || 0;
      else return { reason: "header" };
    } else if (func === FUNC_DEVICE && cmd === 0x05 && len >= 2) {
      const b = view.getUint8(d + 1);
      if (b <= 100) out.battery = b;
    }
    frames++;
    pos = end;
  }
  return out;
}

export const difluidProtocol: ScaleProtocol = {
  kind: "difluid",
  brand: "DiFluid",
  confirmed: false,
  // Documented advertised name: "Mb Ti NNNNNN". The plain Microbalance name is not recorded, so the
  // chooser also accepts devices advertising the service. A "DiFluid" prefix would catch the R2 refractometer.
  namePrefixes: ["Mb Ti"],
  advertisedServices: [DIFLUID_SERVICE, DIFLUID_SERVICE_TI],
  services: [DIFLUID_SERVICE, DIFLUID_SERVICE_TI],
  notifyChars: [DIFLUID_CHAR, DIFLUID_CHAR_FALLBACK],
  writeChars: [DIFLUID_CHAR, DIFLUID_CHAR_FALLBACK],
  handshake: () => [difluidSerialRequest()],
  timers: [
    { intervalMs: DIFLUID_POLL_MS, frames: () => [difluidSensorRequest()] },
    { intervalMs: DIFLUID_STATUS_MS, frames: () => [difluidStatusRequest()] },
  ],
  parse: parseDifluidPacket,
  tareFrames: () => [difluidTare()],
};
