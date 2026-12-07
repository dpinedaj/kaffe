/** 16-bit Bluetooth UUID to its full 128-bit string (Bluetooth base UUID). */
export function uuid16(short: number): string {
  return `0000${short.toString(16).padStart(4, "0")}-0000-1000-8000-00805f9b34fb`;
}
