import type { RejectReason } from "./bookoo";
import { toHex, viewHex } from "./diag";
import { allServices, protocolForName, PROTOCOLS, requestFilters } from "./protocols";
import type { ScaleDriver, ScaleInfo, ScaleKind, ScaleProtocol, ScaleReading } from "./types";

export const MAX_RECONNECTS = 3;

export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== "undefined" && !!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;
}

// Minimal Web Bluetooth typings (not in lib.dom).
interface BtChar {
  value?: DataView;
  startNotifications(): Promise<BtChar>;
  stopNotifications(): Promise<BtChar>;
  writeValue(v: BufferSource): Promise<void>;
  writeValueWithoutResponse?(v: BufferSource): Promise<void>;
  addEventListener(t: "characteristicvaluechanged", cb: (e: Event) => void): void;
  removeEventListener(t: "characteristicvaluechanged", cb: (e: Event) => void): void;
}
interface BtService {
  getCharacteristic(c: string): Promise<BtChar>;
}
interface BtServer {
  connected: boolean;
  connect(): Promise<BtServer>;
  disconnect(): void;
  getPrimaryService(s: string): Promise<BtService>;
}
interface BtDevice {
  name?: string;
  gatt?: BtServer;
  addEventListener(t: "gattserverdisconnected", cb: () => void): void;
  removeEventListener(t: "gattserverdisconnected", cb: () => void): void;
}

async function firstChar(service: BtService, uuids: string[]): Promise<BtChar> {
  let last: unknown;
  for (const u of uuids) {
    try {
      return await service.getCharacteristic(u);
    } catch (e) {
      last = e;
    }
  }
  throw last ?? new Error("Characteristic not found");
}

/**
 * One driver for every supported scale: shows the chooser for all brands, picks the protocol by advertised
 * name (then by the primary service the device exposes) and runs it. Brand specifics live in the
 * ScaleProtocol objects (bookoo.ts, decent.ts, acaia.ts, difluid.ts, felicita.ts).
 */
export class BluetoothScale implements ScaleDriver {
  private protocol: ScaleProtocol | null = null;
  private device: BtDevice | null = null;
  private notifyChar: BtChar | null = null;
  private writeChar: BtChar | null = null;
  private readings = new Set<(r: ScaleReading) => void>();
  private disconnects = new Set<() => void>();
  private reconnecting = new Set<(n: number) => void>();
  private raws = new Set<(hex: string, reason: RejectReason | null) => void>();
  private manual = false;
  private rejectedLogged = 0;
  private timers: ReturnType<typeof setInterval>[] = [];
  private writeQueue: Promise<unknown> = Promise.resolve();
  private battery: number | null = null;
  private last: { g: number; at: number } | null = null;

  get kind(): ScaleKind | null {
    return this.protocol?.kind ?? null;
  }

  async connect(): Promise<ScaleInfo> {
    const bt = (navigator as Navigator & { bluetooth?: { requestDevice(o: unknown): Promise<BtDevice> } }).bluetooth;
    if (!bt) throw new Error("Web Bluetooth unavailable");
    const device = await bt.requestDevice({ filters: requestFilters(), optionalServices: allServices() });
    this.manual = false;
    this.device = device;
    this.protocol = protocolForName(device.name);
    device.addEventListener("gattserverdisconnected", this.onGattDisconnected);
    await this.openLink();
    const p = this.protocol!;
    return { name: device.name ?? p.brand, kind: p.kind, brand: p.brand, confirmed: p.confirmed };
  }

  /** Name first; when the name is unknown, the first protocol whose service the device really has. */
  private async openLink() {
    const server = await this.device!.gatt!.connect();
    const candidates = this.protocol ? [this.protocol] : PROTOCOLS;
    let found: { p: ScaleProtocol; service: BtService } | null = null;
    for (const p of candidates) {
      for (const s of p.services) {
        try {
          found = { p, service: await server.getPrimaryService(s) };
          break;
        } catch {
          /* next service */
        }
      }
      if (found) break;
    }
    if (!found) throw new Error("No supported scale service on this device");
    this.protocol = found.p;
    const { p, service } = found;
    this.writeChar = await firstChar(service, p.writeChars);
    const notify = await firstChar(service, p.notifyChars);
    notify.addEventListener("characteristicvaluechanged", this.onValue);
    await notify.startNotifications();
    this.notifyChar = notify;
    this.last = null;
    for (const frame of p.handshake?.() ?? []) await this.write(frame);
    this.timers = (p.timers ?? []).map((t) =>
      setInterval(() => {
        for (const f of t.frames()) void this.write(f).catch(() => undefined);
      }, t.intervalMs),
    );
  }

  /** Writes are serialised: GATT rejects overlapping operations. */
  private write(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    const run = async () => {
      const c = this.writeChar;
      if (!c) throw new Error("Scale not connected");
      if (this.protocol?.writeWithoutResponseFirst && c.writeValueWithoutResponse) {
        try {
          await c.writeValueWithoutResponse(bytes);
          return;
        } catch {
          /* fall back to a write with response */
        }
      }
      await c.writeValue(bytes);
    };
    const p = this.writeQueue.then(run, run);
    this.writeQueue = p.catch(() => undefined);
    return p;
  }

  private onValue = (e: Event) => {
    const view = (e.target as unknown as BtChar).value;
    const p = this.protocol;
    if (!view || !p) return;
    const packet = p.parse(view);
    if (this.raws.size || (packet.reason && this.rejectedLogged < 5)) {
      const hex = viewHex(view);
      if (packet.reason && this.rejectedLogged < 5) {
        this.rejectedLogged++;
        console.debug(`[scale] rejected packet (${packet.reason}) ${this.rejectedLogged}/5:`, hex);
      }
      this.raws.forEach((cb) => cb(hex, packet.reason));
    }
    if (packet.reason) return;
    if (packet.battery !== undefined) this.battery = packet.battery;
    if (packet.grams === undefined) return;
    const at = performance.now();
    let flowGps = packet.flowGps;
    if (flowGps === undefined) {
      const prev = this.last;
      flowGps = prev && at - prev.at > 20 ? ((packet.grams - prev.g) / (at - prev.at)) * 1000 : 0;
    }
    this.last = { g: packet.grams, at };
    const r: ScaleReading = { grams: packet.grams, flowGps, battery: this.battery, timerMs: packet.timerMs ?? 0, at };
    this.readings.forEach((cb) => cb(r));
  };

  private stopLink() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    this.notifyChar?.removeEventListener("characteristicvaluechanged", this.onValue);
    this.notifyChar = null;
    this.writeChar = null;
  }

  private onGattDisconnected = () => {
    this.stopLink();
    if (this.manual) return;
    void this.reconnect();
  };

  private async reconnect() {
    for (let attempt = 1; attempt <= MAX_RECONNECTS; attempt++) {
      this.reconnecting.forEach((cb) => cb(attempt));
      await new Promise((r) => setTimeout(r, 800 * attempt));
      if (this.manual) return;
      try {
        await this.openLink();
        return;
      } catch {
        /* try again */
      }
    }
    this.disconnects.forEach((cb) => cb());
  }

  disconnect() {
    this.manual = true;
    this.device?.removeEventListener("gattserverdisconnected", this.onGattDisconnected);
    this.stopLink();
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    this.disconnects.forEach((cb) => cb());
  }

  /** Writes the tare frame(s) and returns the bytes as hex. */
  async tareDebug() {
    const p = this.protocol;
    if (!p || !this.writeChar) throw new Error("Scale not connected");
    const frames = p.tareFrames();
    for (const f of frames) await this.write(f);
    return frames.map((f) => toHex(f)).join(" ; ");
  }

  async tare() {
    await this.tareDebug();
  }

  onRaw(cb: (hex: string, reason: RejectReason | null) => void) {
    this.raws.add(cb);
    return () => void this.raws.delete(cb);
  }
  onReading(cb: (r: ScaleReading) => void) {
    this.readings.add(cb);
    return () => void this.readings.delete(cb);
  }
  onDisconnect(cb: () => void) {
    this.disconnects.add(cb);
    return () => void this.disconnects.delete(cb);
  }
  onReconnecting(cb: (n: number) => void) {
    this.reconnecting.add(cb);
    return () => void this.reconnecting.delete(cb);
  }
}
