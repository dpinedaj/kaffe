import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { debugRequested, emptyDiag, tally, type DiagStats } from "../lib/scale/diag";
import { smoothFlow } from "../lib/scale/pourCoach";
import { SimulatedScale, simulatedScaleRequested } from "../lib/scale/simulated";
import type { ScaleDriver, ScaleInfo, ScaleReading } from "../lib/scale/types";
import { BluetoothScale, isWebBluetoothAvailable } from "../lib/scale/webBluetooth";

export type ScaleStatus = "idle" | "connecting" | "connected" | "reconnecting" | "error";

export interface ScaleDiag {
  lastHex: string | null;
  stats: DiagStats;
  /** Result of the last "Send tare": the bytes written and whether the write promise resolved. */
  tare: { bytes: string; ok: boolean; error?: string } | null;
}

export interface ScaleState {
  /** Only with `?scale=debug`. */
  diag: ScaleDiag | null;
  sendTareDebug: () => Promise<void>;
  /** Web Bluetooth exists here (or the simulated scale is enabled via ?scale=sim). */
  supported: boolean;
  status: ScaleStatus;
  name: string | null;
  /** Brand and whether it is confirmed on hardware, once connected. */
  brand: Pick<ScaleInfo, "brand" | "confirmed"> | null;
  battery: number | null;
  reading: ScaleReading | null;
  /** Flow in g/s averaged over the last second. */
  flowGps: number;
  connect: () => Promise<void>;
  disconnect: () => void;
  tare: () => Promise<void>;
}

const Ctx = createContext<ScaleState | null>(null);

/** One scale connection for the whole app, so it survives moving between Brew screens. */
export function ScaleProvider({ children }: { children: ReactNode }) {
  const sim = simulatedScaleRequested();
  const supported = sim || isWebBluetoothAvailable();
  const [status, setStatus] = useState<ScaleStatus>("idle");
  const [name, setName] = useState<string | null>(null);
  const [brand, setBrand] = useState<Pick<ScaleInfo, "brand" | "confirmed"> | null>(null);
  const [reading, setReading] = useState<ScaleReading | null>(null);
  const [flowGps, setFlowGps] = useState(0);
  const debug = debugRequested();
  const [diag, setDiag] = useState<ScaleDiag>({ lastHex: null, stats: emptyDiag(), tare: null });
  const driver = useRef<ScaleDriver | null>(null);
  const unsubs = useRef<(() => void)[]>([]);
  const samples = useRef<{ at: number; gps: number }[]>([]);

  const cleanup = useCallback(() => {
    unsubs.current.forEach((u) => u());
    unsubs.current = [];
    driver.current = null;
    samples.current = [];
    setReading(null);
    setFlowGps(0);
    setName(null);
    setBrand(null);
  }, []);

  const connect = useCallback(async () => {
    if (!supported || driver.current) return;
    const d: ScaleDriver = sim ? new SimulatedScale() : new BluetoothScale();
    setStatus("connecting");
    try {
      driver.current = d;
      unsubs.current.push(
        d.onReading((r) => {
          const buf = samples.current;
          buf.push({ at: r.at, gps: r.flowGps });
          while (buf.length && r.at - buf[0].at > 1000) buf.shift();
          setReading(r);
          setFlowGps(smoothFlow(buf, r.at));
          setStatus("connected");
        }),
        d.onDisconnect(() => {
          cleanup();
          setStatus("idle");
        }),
      );
      if (debug && d.onRaw) {
        unsubs.current.push(d.onRaw((hex, reason) => setDiag((s) => ({ ...s, lastHex: hex, stats: tally(s.stats, reason) }))));
      }
      if (d.onReconnecting) unsubs.current.push(d.onReconnecting(() => setStatus("reconnecting")));
      const info = await d.connect();
      setName(info.name);
      setBrand({ brand: info.brand, confirmed: info.confirmed });
      setStatus("connected");
    } catch {
      // Chooser dismissed or connection failed.
      d.disconnect();
      cleanup();
      setStatus("error");
    }
  }, [supported, sim, debug, cleanup]);

  const disconnect = useCallback(() => {
    const d = driver.current;
    if (!d) return;
    d.disconnect();
    cleanup();
    setStatus("idle");
  }, [cleanup]);

  const tare = useCallback(async () => {
    try {
      await driver.current?.tare();
    } catch {
      /* link dropped; the reconnect logic reports it */
    }
  }, []);

  const sendTareDebug = useCallback(async () => {
    const d = driver.current;
    if (!d?.tareDebug) return;
    try {
      const bytes = await d.tareDebug();
      setDiag((s) => ({ ...s, tare: { bytes, ok: true } }));
    } catch (e) {
      setDiag((s) => ({ ...s, tare: { bytes: "?", ok: false, error: String(e) } }));
    }
  }, []);

  useEffect(() => () => driver.current?.disconnect(), []);

  const value = useMemo<ScaleState>(
    () => ({ diag: debug ? diag : null, sendTareDebug, supported, status, name, brand, battery: reading?.battery ?? null, reading, flowGps, connect, disconnect, tare }),
    [debug, diag, sendTareDebug, supported, status, name, brand, reading, flowGps, connect, disconnect, tare],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useScale(): ScaleState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useScale must be used inside <ScaleProvider>");
  return v;
}

export const scaleConnected = (s: ScaleState) => s.status === "connected" || s.status === "reconnecting";
