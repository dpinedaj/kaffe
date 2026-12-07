import type { RejectReason } from "./bookoo";

export interface ScaleReading {
  grams: number;
  /** Flow in g/s (as reported by the scale, or derived from successive weights when it does not report one). */
  flowGps: number;
  /** Battery percentage, null when the scale has not reported one (yet). */
  battery: number | null;
  /** Scale-side timer, ms (0 when the scale does not report one). */
  timerMs: number;
  /** Local `performance.now()` when the packet arrived. */
  at: number;
}

export type ScaleKind = "bookoo" | "decent" | "acaia" | "difluid" | "felicita";

export interface ScaleInfo {
  name: string;
  kind: ScaleKind | "sim";
  /** Brand label for the UI, e.g. "Decent". */
  brand: string;
  /** False for brands built from community sources and not yet confirmed on hardware. */
  confirmed: boolean;
}

/** A Bluetooth (or simulated) scale. */
export interface ScaleDriver {
  /** Known once connected (the Bluetooth driver picks the brand after the device chooser). */
  readonly kind: ScaleKind | "sim" | null;
  /** Opens the device chooser (needs a user gesture) and starts notifications. */
  connect(): Promise<ScaleInfo>;
  disconnect(): void;
  tare(): Promise<void>;
  /** Returns an unsubscribe function. */
  onReading(cb: (r: ScaleReading) => void): () => void;
  /** Fires once the link is lost for good (after any reconnect attempts). */
  onDisconnect(cb: () => void): () => void;
  /** Fires while the driver tries to get the link back (optional). */
  onReconnecting?(cb: (attempt: number) => void): () => void;
  /** Diagnostics: every raw notification as hex, with why it was rejected (null = accepted). */
  onRaw?(cb: (hex: string, reason: RejectReason | null) => void): () => void;
  /** Diagnostics: tare and report the exact bytes written. Rejects if the write fails. */
  tareDebug?(): Promise<string>;
}

/** What a protocol decoded from one notification. Missing fields mean "not in this packet". */
export interface ParsedPacket {
  /** Why the packet is not usable (null = accepted, even if it carries no weight, e.g. a status frame). */
  reason: RejectReason | null;
  grams?: number;
  flowGps?: number;
  battery?: number | null;
  timerMs?: number;
}

/** A periodic write (heartbeat, polling). */
export interface ScaleTimer {
  intervalMs: number;
  frames: () => Uint8Array<ArrayBuffer>[];
}

/**
 * Everything brand-specific about a BLE scale. The shared driver (webBluetooth.ts) does the rest:
 * connect, notifications, reconnect, timers, write queue, diagnostics. UUIDs are full 128-bit strings.
 */
export interface ScaleProtocol {
  kind: ScaleKind;
  brand: string;
  /** False until someone confirms the brand on real hardware. */
  confirmed: boolean;
  /** Advertised-name prefixes for the device chooser (Web Bluetooth prefixes are case sensitive). */
  namePrefixes: string[];
  /** Also offer devices that advertise one of these services (only when the name is not enough). */
  advertisedServices?: string[];
  /** Primary services to try, in order. */
  services: string[];
  /** Notify characteristic, in order of preference. */
  notifyChars: string[];
  /** Write characteristic, in order of preference. */
  writeChars: string[];
  /** Try write-without-response first, then fall back to write-with-response. */
  writeWithoutResponseFirst?: boolean;
  /** Sent once after notifications start. */
  handshake?: () => Uint8Array<ArrayBuffer>[];
  /** Repeating writes while connected. */
  timers?: ScaleTimer[];
  parse(view: DataView): ParsedPacket;
  tareFrames(): Uint8Array<ArrayBuffer>[];
}
