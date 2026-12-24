/**
 * Keep the screen on for as long as the caller wants it (Screen Wake Lock API).
 * `keepScreenAwake()` takes the lock and returns the function that lets it go.
 *
 * Browsers drop the lock when the page is hidden, may drop it by themselves, and may refuse a request.
 * It is asked again when the page becomes visible, when the browser releases it, and on the next touch
 * or key. There is no retry loop: only those events ask again. Without the API this does nothing.
 */

type Sentinel = EventTarget & { released: boolean; release: () => Promise<void> };
type WakeLockApi = { request: (type: "screen") => Promise<Sentinel> };

const INPUT_EVENTS = ["pointerdown", "touchend", "click", "keydown"] as const;

export function keepScreenAwake(): () => void {
  const api = typeof navigator === "undefined" ? undefined : (navigator as { wakeLock?: WakeLockApi }).wakeLock;
  if (!api) return () => {};

  let wanted = true;
  let lock: Sentinel | null = null;
  let pending = false;
  /** An event arrived while a request was pending: if that request fails, ask once more. */
  let missed = false;

  const letGo = (held: Sentinel) => void held.release().catch(() => {});

  const take = () => {
    if (!wanted || document.visibilityState !== "visible" || (lock && !lock.released)) return;
    if (pending) {
      missed = true;
      return;
    }
    pending = true;
    missed = false;
    const refused = () => {
      pending = false;
      if (missed) take();
    };
    try {
      api.request("screen").then((got) => {
        pending = false;
        // No longer wanted while the request was in flight.
        if (!wanted) return letGo(got);
        lock = got;
        got.addEventListener("release", () => {
          if (lock !== got) return;
          lock = null;
          take();
        });
      }, refused);
    } catch {
      pending = false;
    }
  };

  document.addEventListener("visibilitychange", take);
  for (const type of INPUT_EVENTS) window.addEventListener(type, take, true);
  take();

  return () => {
    wanted = false;
    document.removeEventListener("visibilitychange", take);
    for (const type of INPUT_EVENTS) window.removeEventListener(type, take, true);
    if (lock) letGo(lock);
    lock = null;
  };
}
