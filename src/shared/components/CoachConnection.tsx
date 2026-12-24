import { useEffect, useState, type ReactNode } from "react";
import { Short } from "./Short";
import { byokProblem, type ByokConfig } from "../lib/ai/byok";
import { AI_PROVIDER_IDS, AI_PROVIDERS, type AiProviderId } from "../lib/ai/providers";
import { useI18n } from "../../i18n/LocaleContext";
import { forgetByok } from "../lib/ai/byok";
import type { CoachTransportState } from "../lib/ai/coachTypes";
import { AGENT_SITE_LABEL, AGENT_SITES, agentLink, GEMINI_KEY_URL, type AgentSite } from "../lib/ai/agentLinks";

export function ByokSetup({
  initial,
  preset,
  onSave,
  onCancel,
  footerClassName = "bg-card",
}: {
  initial: ByokConfig | null;
  /** Start on this provider (the free Gemini key path). */
  preset?: AiProviderId | null;
  onSave: (cfg: ByokConfig) => void;
  onCancel?: () => void;
  /** Background of the pinned Save bar: match the surface the form sits on. */
  footerClassName?: string;
}) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<AiProviderId>(preset ?? initial?.provider ?? "gemini");
  const [model, setModel] = useState(initial?.model ?? "");
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? "");
  const [ack, setAck] = useState(false);
  const p = AI_PROVIDERS[provider];
  const cfg: ByokConfig = { provider, model: model.trim(), apiKey: apiKey.trim(), baseUrl: baseUrl.trim() };
  const problem = byokProblem(cfg);
  // 16px on phones: iOS zooms the page into any smaller field on focus, which pushes Save off screen.
  const field = "w-full scroll-mb-44 rounded-lg bg-card2 px-3 py-2.5 text-[16px] text-fg outline-none placeholder:text-muted sm:py-2 sm:text-[13px]";

  return (
    <form
      className="flex flex-col text-[13px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (ack && !problem) onSave(cfg);
      }}
    >
      <div className="space-y-3 pb-3">
      <h4 className="text-[14px] font-semibold">{t("coach.byokTitle")}</h4>
      {provider === "gemini" && (
        <div className="rounded-xl bg-ink px-3 py-2.5">
          <p className="font-semibold text-fg">{t("coach.free.title")}</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-label">
            <li>
              <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-ink">
                {t("coach.free.step1")}
              </a>
            </li>
            <li>{t("coach.free.step2")}</li>
            <li>{t("coach.free.step3")}</li>
          </ol>
          <div className="mt-1.5 text-[12px] text-muted"><Short text={t("coach.free.privacy")} title={t("coach.free.title")} max={80} /></div>
        </div>
      )}
      <div className="rounded-xl bg-ink px-3 py-2 text-orange"><Short text={t("coach.warn")} title={t("coach.byokTitle")} max={80} /></div>
      <label className="block">
        <span className="mb-1 block text-muted">{t("coach.provider")}</span>
        <select className={field} value={provider} onChange={(e) => setProvider(e.target.value as AiProviderId)}>
          {AI_PROVIDER_IDS.filter((id) => AI_PROVIDERS[id].browser !== "no").map((id) => (
            <option key={id} value={id}>
              {AI_PROVIDERS[id].label}
            </option>
          ))}
        </select>
      </label>
      {p.requiresBaseUrl && (
        <label className="block">
          <span className="mb-1 block text-muted">{t("coach.baseUrl")}</span>
          <input className={field} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="http://localhost:11434/v1" />
          <span className="mt-1 block text-[12px] text-muted"><Short text={t("coach.corsNote")} title={t("coach.baseUrl")} max={80} /></span>
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-muted">{t("coach.model")}</span>
        <input className={field} value={model} onChange={(e) => setModel(e.target.value)} placeholder={p.defaultModel || t("coach.modelRequired")} />
      </label>
      <label className="block">
        <span className="mb-1 block text-muted">{p.requiresKey ? t("coach.apiKey") : t("coach.apiKeyOptional")}</span>
        <input
          className={field}
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="done"
          spellCheck={false}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
        />
      </label>
      </div>
      {/* Pinned to the bottom of whatever scrolls, so Save stays in reach on phones and above the keyboard. */}
      <div className={`sticky bottom-0 z-10 mt-auto space-y-2 border-t border-line pb-1 pt-3 ${footerClassName}`}>
        <label className="flex items-start gap-2.5 text-label">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-accent" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>{t("coach.ack")}</span>
        </label>
        {problem && apiKey + baseUrl + model !== "" && <p className="text-orange">{t(`coach.err.${problem}`)}</p>}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!ack || problem !== null}
            className="min-h-11 flex-1 rounded-xl bg-accent px-3 py-2.5 text-[14px] font-semibold text-on-accent disabled:opacity-40"
          >
            {t("coach.save")}
          </button>
          {onCancel && (
            <button type="button" className="min-h-11 rounded-xl bg-card2 px-4 py-2.5 text-[14px] text-fg" onClick={onCancel}>
              {t("common.cancel")}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

/**
 * One small chip ("OpenAI · gpt-5.4-mini ▾", or "No AI ▾") that opens a menu: the current mode in one line, switching
 * between the dev server and your own key, the saved-key controls, and the "use your own agent" path (copy the
 * prompt out, paste the reply back). Shared by the coach panel and the Live panel.
 */
export function ConnectionChip({
  conn,
  buildPrompt,
  onApplyReply,
  onForget,
  agentExtra,
}: {
  conn: CoachTransportState;
  buildPrompt: () => string;
  onApplyReply: (text: string) => void;
  onForget?: () => void;
  /** Rendered at the end of the own-agent section (the skill export link). */
  agentExtra?: ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { mode, byok, serverReady, serverStatus, dev } = conn;
  const act = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };
  const row = "block w-full rounded-lg bg-card2 px-3 py-1.5 text-left text-[12px] font-semibold text-fg";
  useEffect(() => {
    if (!open) return;
    // Escape closes this menu only: caught first (capture) and stopped, so the coach panel behind it stays open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);
  return (
    <div className="relative min-w-0">
      {open && <button type="button" data-press="none" aria-label={t("coach.close")} tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />}
      <button
        type="button"
        aria-expanded={open}
        aria-label={t("coach.connection")}
        title={t("coach.connection")}
        onClick={() => setOpen(!open)}
        className={`block max-w-full truncate whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${conn.transport ? "bg-card2 text-fg" : "bg-card2 text-orange"}`}
      >
        {/* The model is enough on the chip; the provider is in the menu's first line. */}
        {conn.transport ? conn.activeLabel.split(" · ").pop() || t("coach.connection") : t("coach.noAi")} ▾
      </button>
      {open && (
        <div data-kb-fit className="popover fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.5rem)] z-50 max-h-[70dvh] space-y-2 overflow-y-auto rounded-2xl bg-card p-3 text-[12px] shadow-2xl ring-1 ring-line sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-80">
          {conn.activeLabel && <p className="font-semibold text-fg">{conn.activeLabel}</p>}
          <p className="text-muted">{mode === "server" ? t("coach.blurb") : byok ? t("coach.blurbByok") : t("coach.noKey")}</p>
          {dev && mode === "byok" && !serverReady && serverStatus?.reason && <p className="text-muted">{serverStatus.reason}</p>}
          {mode === "byok" && byok && <p className="text-muted">{t("coach.keyInBrowser")}</p>}
          {!byok && (
            <button
              type="button"
              className="block w-full rounded-lg bg-accent px-3 py-2 text-left text-[12px] font-semibold text-on-accent"
              onClick={act(() => {
                conn.setPreferByok(true);
                conn.setSetupPreset("gemini");
                conn.setEditing(true);
              })}
            >
              {t("coach.free.cta")}
              <span className="block text-[11px] font-normal text-on-accent/80">{t("coach.free.ctaHelp")}</span>
            </button>
          )}
          {mode === "server" ? (
            <button
              type="button"
              className={row}
              onClick={act(() => {
                conn.setPreferByok(true);
                conn.setEditing(!byok);
              })}
            >
              {t("coach.useOwnKey")}
            </button>
          ) : (
            <>
              <button type="button" className={row} onClick={act(() => conn.setEditing(true))}>
                {byok ? t("coach.edit") : t("coach.useOwnKey")}
              </button>
              {serverReady && (
                <button
                  type="button"
                  className={row}
                  onClick={act(() => {
                    conn.setPreferByok(false);
                    conn.setEditing(false);
                  })}
                >
                  {t("coach.useServer")}
                </button>
              )}
              {byok && (
                <button
                  type="button"
                  className={`${row} text-red`}
                  onClick={act(() => {
                    forgetByok();
                    conn.setByok(null);
                    onForget?.();
                  })}
                >
                  {t("coach.forget")}
                </button>
              )}
            </>
          )}
          <AgentBox buildPrompt={buildPrompt} onApply={onApplyReply} defaultOpen={!conn.transport}>
            {agentExtra}
          </AgentBox>
        </div>
      )}
    </div>
  );
}

/** The "Use your own agent" path: copy the prompt out, paste the reply back. */
export function AgentBox({
  buildPrompt,
  onApply,
  defaultOpen,
  children,
}: {
  buildPrompt: () => string;
  onApply: (text: string) => void;
  defaultOpen?: boolean;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const [pasted, setPasted] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "fail"; text: string } | null>(null);
  /**
   * Copy first, then open. The copy is started before the new tab takes focus (the clipboard needs a focused page);
   * the tab opens in the same click so it is not blocked as a pop-up.
   */
  function open(site: AgentSite | null) {
    const prompt = buildPrompt();
    const copying = navigator.clipboard?.writeText(prompt) ?? Promise.reject(new Error("no clipboard"));
    const link = site ? agentLink(site, prompt) : null;
    if (link) window.open(link.url, "_blank", "noopener,noreferrer");
    void copying.then(
      () =>
        setStatus({
          tone: "ok",
          text: !site
            ? t("coach.agentCopied")
            : link?.prefilled
              ? t("coach.agentOpenedFilled", { site: AGENT_SITE_LABEL[site] })
              : t("coach.agentOpenedPaste", { site: AGENT_SITE_LABEL[site] }),
        }),
      () => setStatus({ tone: "fail", text: t("coach.agentCopyFail") }),
    );
  }
  const btn = "rounded-lg bg-card2 px-2.5 py-1.5 font-semibold text-fg";
  return (
    <details className="rounded-xl bg-ink px-3 py-2 text-[12px]" open={defaultOpen}>
      <summary className="cursor-pointer font-semibold text-label">{t("coach.agentTitle")}</summary>
      <p className="mt-2 text-muted">{t("coach.agentBlurb")}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {AGENT_SITES.map((site) => (
          <button key={site} type="button" className={btn} onClick={() => open(site)}>
            {t("coach.agentOpen", { site: AGENT_SITE_LABEL[site] })} ↗
          </button>
        ))}
        <button type="button" className={`${btn} text-label`} onClick={() => open(null)}>
          {t("coach.agentCopy")}
        </button>
      </div>
      {status && (
        <p className={`mt-1.5 ${status.tone === "ok" ? "text-green" : "text-orange"}`} role="status">
          {status.text}
        </p>
      )}
      <textarea
        value={pasted}
        onChange={(e) => setPasted(e.target.value)}
        rows={3}
        aria-label={t("coach.agentPaste")}
        placeholder={t("coach.agentPaste")}
        className="mt-2 w-full rounded-lg bg-card2 px-3 py-2 text-[12px] text-fg outline-none placeholder:text-muted"
      />
      <button
        type="button"
        disabled={!pasted.trim()}
        className="mt-1 rounded-lg bg-card2 px-3 py-1.5 font-semibold text-fg disabled:text-muted"
        onClick={() => {
          onApply(pasted.trim());
          setPasted("");
        }}
      >
        {t("coach.agentApply")}
      </button>
      {children}
    </details>
  );
}


/**
 * What an empty chat shows when no AI is connected: the free ways in, right where the person is looking, instead of a
 * hint pointing at the header chip. A free Gemini key (answers here), or ChatGPT / Claude / Gemini in their own tab.
 */
export function NoAiCard({
  conn,
  buildPrompt,
  onApplyReply,
}: {
  conn: CoachTransportState;
  buildPrompt: () => string;
  onApplyReply: (text: string) => void;
}) {
  const { t } = useI18n();
  const startKey = (preset: AiProviderId | null) => {
    conn.setPreferByok(true);
    conn.setSetupPreset(preset);
    conn.setEditing(true);
  };
  return (
    <div className="surface mt-3 space-y-2 rounded-2xl bg-card p-3 text-[12px] ring-1 ring-line">
      <p className="text-[13px] font-semibold text-fg">{t("coach.setup.title")}</p>
      <button type="button" className="block w-full rounded-xl bg-accent px-3 py-2.5 text-left font-semibold text-on-accent" onClick={() => startKey("gemini")}>
        {t("coach.free.cta")}
        <span className="block text-[11px] font-normal text-on-accent/80">{t("coach.free.ctaHelp")}</span>
      </button>
      <AgentBox buildPrompt={buildPrompt} onApply={onApplyReply} defaultOpen />
      <button type="button" className="min-h-6 text-[12px] font-semibold text-accent-ink" onClick={() => startKey(null)}>
        {t("coach.setup.haveKey")}
      </button>
    </div>
  );
}
