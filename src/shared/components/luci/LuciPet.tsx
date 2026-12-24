import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useI18n } from "../../../i18n/LocaleContext";
import type { MessageKey } from "../../../i18n/en";
import {
  atHome,
  clampOffset,
  LUCI_EVENT,
  LUCI_HOME,
  LUCI_PLAY_EVENT,
  type LuciMood,
  type LuciOffset,
  type LuciScreen,
  loadLuciOffset,
  luciTipKey,
  saveLuciHidden,
  saveLuciOffset,
} from "../../lib/luci";
import { prefersReducedMotion } from "../../lib/motion";
import { LuciFigure } from "./LuciFigure";
import { LUCI_SCENES, type LuciPose, type LuciScene } from "./luciRig";
import s from "./luciPet.module.css";

/**
 * Luci in the corner: the assistant's face, floating over the page on phones and desktops alike. Tap for a note with
 * a tip for this screen and "Ask Luci", which opens the coach. Luci can be carried anywhere (pointer, touch or the
 * arrow keys), stays where put in this browser, and the note moves Luci home or hides Luci.
 *
 * Between short idle moves (blinks, ear flicks, a wag, a head tilt) Luci plays one short scene every 20 to 40 seconds
 * (chase the tail, dig, eat, bat a ball, groom, stretch, scratch, ear play) and after three quiet minutes curls up
 * asleep, waking with a stretch. A mood from the app (luciReact) interrupts whatever Luci is doing.
 *
 * Performance: one inline SVG; every move is a CSS transform or opacity that runs once, so nothing repaints while
 * Luci waits (sleep's zzz and breaths are the exception, paused with the tab). The eyes follow the cursor through one
 * passive, frame-throttled listener writing a CSS variable. Reduced motion gets blinks and ear twitches only.
 */

type Mood = "talk" | "bark" | "celebrate" | "worried" | "think";
type Activity = "idle" | "sleep" | Mood | LuciScene;

const poseOf = (a: Activity): LuciPose => (a === "idle" ? "front" : a === "bark" ? "talk" : a);
/** How long each runs before Luci rests; sleep lasts until the next pointer or key. */
const LASTS: Partial<Record<Activity, number>> = {
  talk: 1800, bark: 1800, celebrate: 2600, worried: 2600, think: 2600,
  chase: 4400, dig: 6200, eat: 6200, ball: 5200, groom: 4800, stretch: 3600, scratch: 3900, ears: 3600,
};
const SAYS: Partial<Record<Activity, MessageKey>> = { think: "luci.says.think", bark: "luci.says.bark", worried: "luci.says.worried" };
const SLEEP_AFTER_MS = 3 * 60_000;

/** One short move at a time between scenes, set as data-micro and removed when it ends. Blinks come most often. */
const MICRO = ["blink", "blink", "blink", "blink2", "flickL", "flickR", "wag", "breathe", "tilt"] as const;
const MICRO_CALM = ["blink", "blink", "blink2", "flickL", "flickR"] as const;
const MICRO_MS: Record<(typeof MICRO)[number], number> = {
  blink: 260, blink2: 520, flickL: 720, flickR: 720, wag: 1500, breathe: 6600, tilt: 1650,
};
const MARGIN = 8;

/** The figure's top-left as drawn with no offset (its corner). */
function cornerOf(el: HTMLElement, cur: LuciOffset) {
  const r = el.getBoundingClientRect();
  return { x: r.left - cur.dx, y: r.top - cur.dy };
}

/** Which side the bubble and note open towards, wherever Luci is: the roomier one, never past a screen edge. */
type Aim = { left: boolean; below: boolean; noteX: number; maxH: number };
const HOME_AIM: Aim = { left: false, below: false, noteX: 0, maxH: 480 };
function aimFrom(el: HTMLElement): Aim {
  const r = el.getBoundingClientRect();
  const w = Math.min(288, window.innerWidth - 2 * MARGIN);
  const left = r.left + r.width / 2 < window.innerWidth / 2;
  const prefer = left ? 0 : r.width - w;
  const noteX = Math.min(Math.max(prefer, MARGIN - r.left), window.innerWidth - MARGIN - w - r.left);
  const below = r.top < window.innerHeight - r.bottom;
  const maxH = Math.max(160, (below ? window.innerHeight - r.bottom : r.top) - 16);
  return { left, below, noteX, maxH };
}

export function LuciPet({ screen, onAsk }: { screen: LuciScreen; onAsk: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [activity, setActivity] = useState<Activity>("idle");
  const [open, setOpen] = useState(false);
  const offset = useRef<LuciOffset>(LUCI_HOME);
  const [moved, setMoved] = useState(() => loadLuciOffset() !== null);
  const [aim, setAim] = useState<Aim>(HOME_AIM);
  const dragged = useRef(false); // the click that ends a drag does not open the note
  const timers = useRef({ end: 0, landed: 0 });

  /** Start an activity; it ends by itself after its length (sleep lasts until Luci is woken). */
  const play = useCallback((a: Activity) => {
    const tm = timers.current;
    window.clearTimeout(tm.end);
    if (ref.current) delete ref.current.dataset.micro;
    setActivity(a);
    const ms = LASTS[a];
    if (ms) tm.end = window.setTimeout(() => setActivity("idle"), ms);
  }, []);

  useEffect(() => {
    const tm = timers.current;
    return () => {
      window.clearTimeout(tm.end);
      window.clearTimeout(tm.landed);
    };
  }, []);

  /** Draw Luci at an offset from the corner; floating, so the page's layout never moves. */
  const place = useCallback((o: LuciOffset) => {
    const el = ref.current;
    if (!el) return;
    offset.current = o;
    el.style.transform = atHome(o) ? "" : `translate3d(${o.dx}px, ${o.dy}px, 0)`;
  }, []);

  /** Put Luci down for good: drawn, remembered, and the bubbles turned towards the roomier side. */
  const settle = useCallback(
    (o: LuciOffset) => {
      place(o);
      saveLuciOffset(o);
      setMoved(!atHome(o));
      if (ref.current) setAim(aimFrom(ref.current));
    },
    [place],
  );

  // where Luci was left in this browser (before the first paint), kept on screen as the window resizes
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    offset.current = LUCI_HOME;
    place(clampOffset(loadLuciOffset() ?? LUCI_HOME, cornerOf(el, LUCI_HOME), MARGIN));
    const onResize = () => place(clampOffset(offset.current, cornerOf(el, offset.current), MARGIN));
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [place]);

  // idle life: a blink, an ear flick, a wag, a few breaths or a head tilt every few seconds, written straight on the
  // element (no React render); blinks and ear twitches only for reduced motion, nothing while the tab is hidden
  useEffect(() => {
    const calm = prefersReducedMotion();
    let next = 0;
    let done = 0;
    const tick = () => {
      const el = ref.current;
      if (el && !document.hidden && el.dataset.activity === "idle" && !("dragging" in el.dataset)) {
        const pool = calm ? MICRO_CALM : MICRO;
        const move = pool[Math.floor(Math.random() * pool.length)];
        el.dataset.micro = move;
        done = window.setTimeout(() => {
          delete el.dataset.micro;
        }, MICRO_MS[move]);
      }
      next = window.setTimeout(tick, 2200 + Math.random() * 3000);
    };
    next = window.setTimeout(tick, 1500);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(done);
    };
  }, []);

  // scenes: one every 20 to 40 seconds (the first a little sooner), never the same twice in a row, only while Luci
  // rests, the note is shut, Luci is not carried and the tab is visible; none for reduced motion
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let timer = 0;
    let last: LuciScene | null = null;
    const schedule = (ms: number) => {
      timer = window.setTimeout(() => {
        const el = ref.current;
        if (el && !document.hidden && el.dataset.activity === "idle" && !el.dataset.open && !("dragging" in el.dataset)) {
          const pool = LUCI_SCENES.filter((x) => x !== last);
          last = pool[Math.floor(Math.random() * pool.length)];
          play(last);
        }
        schedule(20_000 + Math.random() * 20_000);
      }, ms);
    };
    schedule(8_000 + Math.random() * 6_000);
    return () => window.clearTimeout(timer);
  }, [play]);

  // asleep after three quiet minutes, awake with a stretch on the next pointer or key; a hidden tab holds still
  useEffect(() => {
    let lastActive = Date.now();
    const onActive = () => {
      lastActive = Date.now();
      if (ref.current?.dataset.activity === "sleep") play(prefersReducedMotion() ? "idle" : "stretch");
    };
    const check = window.setInterval(() => {
      const el = ref.current;
      if (el && !document.hidden && el.dataset.activity === "idle" && !el.dataset.open && Date.now() - lastActive > SLEEP_AFTER_MS) {
        play("sleep");
      }
    }, 10_000);
    const onVisibility = () => ref.current?.toggleAttribute("data-paused", document.hidden);
    onVisibility();
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const ev of events) window.addEventListener(ev, onActive, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(check);
      for (const ev of events) window.removeEventListener(ev, onActive);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [play]);

  // the eyes follow the cursor nearby
  useEffect(() => {
    let frame = 0;
    let last: PointerEvent | null = null;
    const look = () => {
      frame = 0;
      const el = ref.current;
      if (!el || !last) return;
      const r = el.getBoundingClientRect();
      const dx = last.clientX - (r.x + r.width / 2);
      const dy = last.clientY - (r.y + r.height * 0.33);
      const dist = Math.hypot(dx, dy);
      const k = dist > 400 || dist < 1 ? 0 : 1.7 / dist;
      el.style.setProperty("--px", `${(dx * k).toFixed(2)}px`);
      el.style.setProperty("--py", `${(dy * k).toFixed(2)}px`);
    };
    const onMove = (e: PointerEvent) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(look);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  // the note closes on a tap outside Luci or Escape; drags start inside, so they never close it
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // ...and when the screen changes (kept in state, so this runs during render, not in an effect)
  const [openedOn, setOpenedOn] = useState(screen);
  if (openedOn !== screen) {
    setOpenedOn(screen);
    setOpen(false);
  }

  // the app nudges Luci: a mood wins over whatever Luci is doing, then Luci goes back to resting
  useEffect(() => {
    const onMood = (e: Event) => {
      const m = (e as CustomEvent<LuciMood>).detail;
      play(m === "happy" ? "celebrate" : m === "sad" ? "worried" : m === "alert" ? "bark" : "think");
    };
    const onPlay = (e: Event) => {
      const a = (e as CustomEvent<string>).detail;
      if (a === "sleep" || ((LUCI_SCENES as readonly string[]).includes(a) && !prefersReducedMotion())) play(a as Activity);
    };
    window.addEventListener(LUCI_EVENT, onMood);
    window.addEventListener(LUCI_PLAY_EVENT, onPlay);
    return () => {
      window.removeEventListener(LUCI_EVENT, onMood);
      window.removeEventListener(LUCI_PLAY_EVENT, onPlay);
    };
  }, [play]);

  // carried by pointer or touch: past a few pixels it is a drag (Luci dangles), not a tap; dropped next to the corner
  // Luci settles back into it
  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (e.button !== 0 || !el) return;
    dragged.current = false;
    const start = { x: e.clientX, y: e.clientY, ...offset.current };
    let moving = false;
    let frame = 0;
    let last = { clientX: e.clientX, clientY: e.clientY };
    const to = (p: { clientX: number; clientY: number }) =>
      clampOffset({ dx: start.dx + p.clientX - start.x, dy: start.dy + p.clientY - start.y }, cornerOf(el, offset.current), MARGIN);
    const move = (ev: PointerEvent) => {
      last = ev;
      if (!moving) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        moving = true;
        dragged.current = true;
        el.dataset.dragging = "";
        setOpen(false);
        play("idle");
      }
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          place(to(last));
        });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      cancelAnimationFrame(frame);
      if (!moving) return;
      const o = to(last);
      settle(Math.hypot(o.dx, o.dy) < 24 ? LUCI_HOME : o);
      delete el.dataset.dragging;
      el.dataset.landed = "";
      timers.current.landed = window.setTimeout(() => {
        delete el.dataset.landed;
      }, 500);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onClick = () => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    if (!open && ref.current) setAim(aimFrom(ref.current));
    if (!open) play("talk");
    setOpen((o) => !o);
  };

  // the arrow keys carry Luci too
  const onLuciKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, number[]>)[e.key];
    if (!step || !ref.current) return;
    e.preventDefault();
    const o = offset.current;
    settle(clampOffset({ dx: o.dx + step[0], dy: o.dy + step[1] }, cornerOf(ref.current, o), MARGIN));
  };

  const said = SAYS[activity];
  const pill = "rounded-lg px-2.5 py-1.5 text-[12px] font-semibold";
  return (
    <div ref={ref} className={s.pet} data-activity={activity} data-open={open || undefined} data-testid="luci">
      <button
        type="button"
        data-press="none"
        className={s.luci}
        aria-label={t("luci.label")}
        aria-expanded={open}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onKeyDown={onLuciKey}
      >
        <LuciFigure pose={poseOf(activity)} />
      </button>
      {said && !open && (
        <span className={`${s.bubble}${aim.below ? ` ${s.bubbleBelow}` : ""}`} style={aim.left ? { left: 0 } : { right: 0 }} aria-hidden="true">
          {t(said)}
        </span>
      )}
      {open && (
        <div
          role="dialog"
          aria-label="Luci"
          className={`popover pointer-events-auto absolute w-72 max-w-[calc(100vw-16px)] overflow-y-auto rounded-2xl bg-card p-3 text-[13px] text-fg shadow-[var(--float-shadow)] ring-1 ring-line ${
            aim.below ? "top-[calc(100%+8px)]" : "bottom-[calc(100%+8px)]"
          }`}
          style={{ left: aim.noteX, maxHeight: aim.maxH }}
        >
          <p className="flex items-center gap-2 font-semibold">
            <LuciFigure pose="front" avatar className="h-7 w-7 shrink-0 rounded-full bg-card2" />
            Luci
            <span className="rounded bg-card2 px-1.5 py-0.5 text-[10px] font-medium text-muted">{t("luci.badge")}</span>
          </p>
          <p className="mt-2 text-label">{t(luciTipKey(screen))}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${pill} bg-accent text-on-accent`}
              onClick={() => {
                setOpen(false);
                onAsk();
              }}
            >
              {t("luci.ask")}
            </button>
            {moved && (
              <button
                type="button"
                className={`${pill} bg-card2 text-label hover:text-fg`}
                onClick={() => {
                  setOpen(false);
                  settle(LUCI_HOME);
                }}
              >
                {t("luci.home")}
              </button>
            )}
            <button
              type="button"
              className={`${pill} bg-card2 text-label hover:text-fg`}
              onClick={() => {
                setOpen(false);
                saveLuciHidden(true);
              }}
            >
              {t("luci.hide")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
