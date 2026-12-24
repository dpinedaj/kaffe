import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepScreenAwake } from "./wakeLock";

class Lock extends EventTarget {
  released = false;
  release = vi.fn(async () => {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event("release"));
  });
}

let doc: EventTarget & { visibilityState: string };
let win: EventTarget;
/** Requests not yet answered, oldest first. */
let asked: { grant: () => Lock; refuse: () => void }[];
let request: ReturnType<typeof vi.fn>;

const tick = () => new Promise((r) => setTimeout(r, 0));
async function grant() {
  const lock = asked.shift()!.grant();
  await tick();
  return lock;
}
async function refuse() {
  asked.shift()!.refuse();
  await tick();
}
const show = (state: "visible" | "hidden") => {
  doc.visibilityState = state;
  doc.dispatchEvent(new Event("visibilitychange"));
};
const touch = (type = "pointerdown") => win.dispatchEvent(new Event(type));

beforeEach(() => {
  doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  win = new EventTarget();
  asked = [];
  request = vi.fn(
    () =>
      new Promise<Lock>((resolve, reject) => {
        asked.push({
          grant: () => {
            const lock = new Lock();
            resolve(lock);
            return lock;
          },
          refuse: () => reject(new Error("NotAllowedError")),
        });
      }),
  );
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { wakeLock: { request } });
});

afterEach(() => vi.unstubAllGlobals());

describe("keepScreenAwake", () => {
  it("asks at once and releases when no longer wanted", async () => {
    const stop = keepScreenAwake();
    expect(request).toHaveBeenCalledWith("screen");
    const lock = await grant();
    stop();
    expect(lock.release).toHaveBeenCalledTimes(1);
    show("visible");
    touch();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("never holds two locks", async () => {
    const stop = keepScreenAwake();
    touch();
    show("visible");
    await grant();
    touch("keydown");
    show("visible");
    expect(request).toHaveBeenCalledTimes(1);
    stop();
  });

  it("releases a lock that arrives after it stopped being wanted", async () => {
    const stop = keepScreenAwake();
    stop();
    const lock = await grant();
    expect(lock.release).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("asks again when the page becomes visible", async () => {
    const stop = keepScreenAwake();
    const first = await grant();
    show("hidden");
    await first.release();
    expect(request).toHaveBeenCalledTimes(1);
    show("visible");
    expect(request).toHaveBeenCalledTimes(2);
    await grant();
    stop();
  });

  it("asks again when the browser releases the lock by itself", async () => {
    const stop = keepScreenAwake();
    await (await grant()).release();
    expect(request).toHaveBeenCalledTimes(2);
    const second = await grant();
    stop();
    expect(second.release).toHaveBeenCalledTimes(1);
  });

  it.each(["pointerdown", "touchend", "click", "keydown"])("tries a refused request again on %s, and only then", async (type) => {
    const stop = keepScreenAwake();
    await refuse();
    await tick();
    expect(request).toHaveBeenCalledTimes(1);
    touch(type);
    expect(request).toHaveBeenCalledTimes(2);
    stop();
  });

  it("asks once more when the page came back while a doomed request was pending", async () => {
    const stop = keepScreenAwake();
    show("hidden");
    show("visible");
    await refuse();
    expect(request).toHaveBeenCalledTimes(2);
    await refuse();
    expect(request).toHaveBeenCalledTimes(2);
    stop();
  });

  it("waits for the page to be visible", () => {
    doc.visibilityState = "hidden";
    const stop = keepScreenAwake();
    expect(request).not.toHaveBeenCalled();
    show("visible");
    expect(request).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does nothing where the browser has no wake lock", () => {
    vi.stubGlobal("navigator", {});
    const stop = keepScreenAwake();
    touch();
    expect(() => stop()).not.toThrow();
  });

  it("survives a request that throws", () => {
    vi.stubGlobal("navigator", {
      wakeLock: {
        request: () => {
          throw new Error("boom");
        },
      },
    });
    const stop = keepScreenAwake();
    expect(() => touch()).not.toThrow();
    stop();
  });
});
