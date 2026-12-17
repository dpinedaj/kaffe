import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";

/**
 * A card body that scrolls inside its card when `inner` is on (the one-screen desktop page), else plain content that
 * the page scrolls. A bottom fade with "More below" shows only while there is more to scroll (hidden from screen readers).
 * `overscroll-auto`: at the end of the list the wheel passes to the page.
 */
export function ScrollFade({ inner, className = "", children }: { inner: boolean; className?: string; children: ReactNode }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!inner || !el) {
      setMore(false);
      return;
    }
    const check = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(check);
    ro?.observe(el);
    for (const c of Array.from(el.children)) ro?.observe(c);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener("scroll", check);
      ro?.disconnect();
      mo.disconnect();
    };
  }, [inner]);
  if (!inner) return <div className={className}>{children}</div>;
  return (
    <div className="relative min-h-0 flex-1">
      <div ref={box} className={`h-full overflow-y-auto overscroll-auto ${className}`}>
        {children}
      </div>
      {more && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-end justify-center bg-gradient-to-t from-card from-35% to-transparent pb-1 text-[11px] font-semibold text-muted"
        >
          {t("brew.moreBelow")} ↓
        </div>
      )}
    </div>
  );
}
