import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import { REPO_URL } from "../lib/sponsor";
import { smoothBehavior } from "../lib/motion";
import { SCIENCE, type ScienceTopic } from "../../science/content";

const DOCS = `${REPO_URL}/blob/main/docs/`;
const FULL: Record<ScienceTopic, string> = { brew: `${DOCS}BREW.md`, roast: `${DOCS}ROAST-MODEL.md` };

/** `**bold**` is the only markup the curated text uses. */
function rich(text: string): ReactNode {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-fg">
        {part}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export function SciencePage({
  topic: initialTopic,
  section,
  onClose,
}: {
  topic: ScienceTopic;
  section?: string;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [topic, setTopic] = useState<ScienceTopic>(initialTopic);
  const tab = SCIENCE[locale][topic];

  /** Reference number = position across the tab’s groups, the same order they print in. */
  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    tab.groups.forEach((g) => g.refs.forEach((r) => map.set(r.id, map.size + 1)));
    return map;
  }, [tab]);

  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: smoothBehavior(), block: "start" });

  useEffect(() => {
    if (section) requestAnimationFrame(() => document.getElementById(`sci-${section}`)?.scrollIntoView({ block: "start" }));
  }, [section]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [topic]);

  // Browser Back (the phone's Back gesture) and Escape leave the page instead of leaving Kaffe.
  useEffect(() => {
    window.history.pushState({ kaffeScience: true }, "");
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && window.history.back();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const topicSwitch = (
    <div className="grid grid-cols-2 rounded-full bg-white/12 p-1" role="tablist" aria-label={t("science.title")}>
      {(["brew", "roast"] as const).map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={topic === id}
          onClick={() => setTopic(id)}
          className={`min-h-9 rounded-full px-5 py-1.5 text-[14px] font-semibold lg:text-[13px] ${topic === id ? "bg-white text-hero" : "text-on-hero/80"}`}
        >
          {t(id === "brew" ? "mode.brew" : "mode.roast")}
        </button>
      ))}
    </div>
  );

  return (
    <div data-testid="science-page" className="mx-auto w-full max-w-[1760px] min-w-0 flex-1 p-4">
      <div className="flex flex-col gap-3 rounded-3xl bg-hero px-5 py-4 text-on-hero sm:flex-row sm:items-center sm:justify-between lg:h-28 lg:gap-6 lg:px-7 lg:py-5">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-tight font-bold lg:text-[30px]">{t("science.title")}</h1>
          <p className="text-[13px] text-hero-muted">{t("science.menuBody")}</p>
        </div>
        {topicSwitch}
      </div>

      <div className="mt-4 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-5">
        <nav
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:sticky lg:top-5 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl bg-(image:--obsidian-sheen) lg:surface lg:bg-card lg:p-2 lg:ring-1 lg:ring-line"
          aria-label={t("science.contents")}
        >
          <span className="hidden px-3 pt-1 pb-0.5 text-[11px] font-semibold tracking-wide text-muted uppercase lg:block">{t("science.contents")}</span>
          {tab.sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => jump(`sci-${s.id}`)}
              className="surface min-h-9 shrink-0 rounded-full bg-card px-3 py-1.5 text-[13px] whitespace-nowrap text-label ring-1 ring-line lg:rounded-xl lg:bg-transparent lg:text-left lg:whitespace-normal lg:ring-0 lg:hover:bg-card2"
            >
              {s.title}
            </button>
          ))}
        </nav>

        <div className="mt-4 min-w-0 lg:mt-0">
          <p className="text-[15px] leading-relaxed text-label">{rich(tab.intro)}</p>

          <div className="mt-4 space-y-3">
            {tab.sections.map((s) => (
              <section key={s.id} id={`sci-${s.id}`} className="scroll-mt-24 lg:scroll-mt-6 surface rounded-2xl bg-card p-4 ring-1 ring-line">
                <h2 className="text-[17px] font-semibold text-fg">{s.title}</h2>
                {s.body.map((p, i) => (
                  <p key={i} className="mt-2 text-[14px] leading-relaxed text-label">
                    {rich(p)}
                  </p>
                ))}
                {s.refs.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                    <span>{t("science.sources")}</span>
                    {s.refs.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => jump(`ref-${id}`)}
                        className="rounded-md bg-card2 px-1.5 py-0.5 font-semibold text-accent-ink"
                      >
                        {numbers.get(id)}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          {tab.limits.length > 0 && (
            <section className="mt-6">
              <h2 className="text-[15px] font-semibold text-fg">{t("science.limits")}</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-label">
                {tab.limits.map((l) => (
                  <li key={l}>{rich(l)}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-6">
            <h2 className="text-[15px] font-semibold text-fg">{t("science.references")}</h2>
            {tab.groups.map((g) => (
              <div key={g.title} className="mt-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{g.title}</h3>
                <ol className="mt-1.5 space-y-2">
                  {g.refs.map((r) => (
                    <li key={r.id} id={`ref-${r.id}`} className="flex scroll-mt-24 lg:scroll-mt-6 gap-2 text-[13px] leading-relaxed text-label">
                      <span className="w-6 shrink-0 text-right font-semibold text-muted">{numbers.get(r.id)}.</span>
                      <span className="min-w-0 break-words">
                        {r.text}
                        {r.url && (
                          <>
                            {" "}
                            <a href={r.url} target="_blank" rel="noreferrer" className="break-all text-accent-ink">
                              {t("science.open")} ↗
                            </a>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>

          <a
            href={FULL[topic]}
            target="_blank"
            rel="noreferrer"
            className="surface mt-6 flex items-center justify-between rounded-2xl bg-card px-4 py-3 text-[14px] font-medium text-fg ring-1 ring-line"
          >
            <span>
              {t("science.full")}
              <span className="mt-0.5 block text-[12px] font-normal text-muted">{t("science.fullBody")}</span>
            </span>
            <span className="text-accent-ink" aria-hidden="true">
              ↗
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
