import { describe, expect, it, vi } from "vitest";
import { createLiveCommentary } from "./liveCommentary";

function setup(opts: { enabled?: boolean; ask?: () => Promise<string> } = {}) {
  let t = 1_000_000;
  const ask = vi.fn(opts.ask ?? (async () => "Nice."));
  const comments: string[] = [];
  const c = createLiveCommentary({
    enabled: () => opts.enabled ?? true,
    ask,
    onComment: (_e, text) => comments.push(text),
    now: () => t,
  });
  return { c, ask, comments, advance: (s: number) => (t += s * 1000) };
}

describe("live commentary", () => {
  it("fires each event once", async () => {
    const { c, ask, advance } = setup();
    expect(await c.fire("charge")).toBe("sent");
    advance(60);
    expect(await c.fire("charge")).toBe("skipped");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("skips events closer than 30 s to the last one", async () => {
    const { c, ask, advance } = setup();
    await c.fire("charge");
    advance(10);
    expect(await c.fire("dryEnd")).toBe("skipped");
    advance(25);
    expect(await c.fire("firstCrack")).toBe("sent");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("makes no calls when AI is off", async () => {
    const { c, ask } = setup({ enabled: false });
    expect(await c.fire("charge")).toBe("skipped");
    expect(ask).not.toHaveBeenCalled();
  });

  it("swallows failures and reports them", async () => {
    const { c, comments } = setup({ ask: async () => Promise.reject(new Error("boom")) });
    expect(await c.fire("roastEnd")).toBe("failed");
    expect(comments).toEqual([]);
  });

  it("reset allows a new roast", async () => {
    const { c, ask } = setup();
    await c.fire("charge");
    c.reset();
    await c.fire("charge");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("a rate-limited skip does not use the event up", async () => {
    const { c, ask, advance } = setup();
    await c.fire("charge");
    advance(10);
    expect(await c.fire("dryEnd")).toBe("skipped");
    advance(25);
    expect(await c.fire("dryEnd")).toBe("sent");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("roast end goes out even inside the gap", async () => {
    const { c, ask, advance } = setup();
    await c.fire("firstCrack");
    advance(5);
    expect(await c.fire("roastEnd")).toBe("sent");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("a reply that lands after reset() is dropped", async () => {
    let release: (v: string) => void = () => {};
    const { c, comments } = setup({ ask: () => new Promise<string>((r) => (release = r)) });
    const pending = c.fire("charge");
    c.reset();
    release("Late.");
    expect(await pending).toBe("skipped");
    expect(comments).toEqual([]);
  });
});
