import { describe, expect, it } from "vitest";
import { snapshotContext } from "./attachments";

describe("attachments", () => {
  it("snapshots are capped JSON", () => {
    const text = snapshotContext({ big: "y".repeat(50_000), allowed: { a: 1 } }, "studio");
    expect(text.length).toBeLessThanOrEqual(12_000);
    expect(JSON.parse(text).page).toBe("studio");
  });
});

describe("fileAttachment", () => {
  it("reads a .kpro with the Overlay parser and labels it with the file name", async () => {
    const { generateProfile } = await import("../generate");
    const { defaultIntent } = await import("../../../shared/lib/roastIntent");
    const { fileAttachment } = await import("./attachments");
    const a = fileAttachment("My roast.kpro", generateProfile(defaultIntent()).kproText);
    expect(a.label).toBe("My roast.kpro");
    expect(a.kind).toBe("overlay");
    expect(JSON.parse(a.context).page).toBe("overlay");
  });
  it("rejects unknown types", async () => {
    const { fileAttachment } = await import("./attachments");
    expect(() => fileAttachment("notes.txt", "hello")).toThrow();
  });
});
