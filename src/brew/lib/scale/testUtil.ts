export const hex = (s: string) => new DataView(new Uint8Array(s.replace(/\s+/g, "").match(/../g)!.map((h) => parseInt(h, 16))).buffer);
export const hx = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
