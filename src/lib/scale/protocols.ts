import { acaiaProtocol } from "./acaia";
import { bookooProtocol } from "./bookoo";
import { decentProtocol } from "./decent";
import { difluidProtocol } from "./difluid";
import { felicitaProtocol } from "./felicita";
import type { ScaleProtocol } from "./types";

export const PROTOCOLS: ScaleProtocol[] = [bookooProtocol, decentProtocol, acaiaProtocol, difluidProtocol, felicitaProtocol];

/** Driver choice by advertised name (case-insensitive prefix). */
export function protocolForName(name: string | null | undefined): ScaleProtocol | null {
  if (!name) return null;
  const n = name.toLowerCase();
  return PROTOCOLS.find((p) => p.namePrefixes.some((x) => n.startsWith(x.toLowerCase()))) ?? null;
}

/** First protocol whose primary service is among those the device exposes (UUIDs lower-case). */
export function protocolForServices(services: readonly string[]): ScaleProtocol | null {
  const have = new Set(services.map((s) => s.toLowerCase()));
  return PROTOCOLS.find((p) => p.services.some((s) => have.has(s.toLowerCase()))) ?? null;
}

/** requestDevice filters for every supported scale. */
export function requestFilters(): Array<{ namePrefix: string } | { services: string[] }> {
  const filters: Array<{ namePrefix: string } | { services: string[] }> = [];
  for (const p of PROTOCOLS) {
    p.namePrefixes.forEach((namePrefix) => filters.push({ namePrefix }));
    p.advertisedServices?.forEach((s) => filters.push({ services: [s] }));
  }
  return filters;
}

/** Every service any driver talks to (requestDevice optionalServices). */
export function allServices(): string[] {
  return [...new Set(PROTOCOLS.flatMap((p) => p.services))];
}
