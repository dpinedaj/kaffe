import { rejectReason, type RejectReason } from "./bookoo";

export interface DiagStats {
  accepted: number;
  rejected: number;
  short: number;
  header: number;
  checksum: number;
}

export const emptyDiag = (): DiagStats => ({ accepted: 0, rejected: 0, short: 0, header: 0, checksum: 0 });

export function toHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
}

export function viewHex(view: DataView): string {
  return toHex(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
}

export function tally(stats: DiagStats, reason: RejectReason | null): DiagStats {
  if (!reason) return { ...stats, accepted: stats.accepted + 1 };
  return { ...stats, rejected: stats.rejected + 1, [reason]: stats[reason] + 1 };
}

export function recordPacket(stats: DiagStats, view: DataView): DiagStats {
  return tally(stats, rejectReason(view));
}

export function debugRequested(search: string = typeof location !== "undefined" ? location.search : ""): boolean {
  return new URLSearchParams(search).get("scale") === "debug";
}
