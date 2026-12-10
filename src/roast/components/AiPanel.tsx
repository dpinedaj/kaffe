import { useEffect, useMemo, useState } from "react";
import { generateProfile, type RoastIntent } from "../lib/generate";
import {
  applyIntentPatch,
  isLocalAiUiEnabled,
  parseCoachReply,
  type OverlayCoachChatTurn,
} from "../lib/ai/overlayCoach";
import {
  byokTransport,
  serverTransport,
  type CoachStatus,
  type CoachTransport,
} from "../lib/ai/coachTransport";
import { defaultLevel, type OverlayTrack } from "../lib/overlay";
import { parseKpro } from "../../shared/lib/kpro";
import {
  byokProblem,
  forgetByok,
  loadByok,
  saveByok,
  type ByokConfig,
} from "../../shared/lib/ai/byok";
import { AI_PROVIDER_IDS, AI_PROVIDERS, type AiProviderId } from "../../shared/lib/ai/providers";
import { useI18n } from "../../i18n/LocaleContext";
import { CoachMarkdown } from "./CoachMarkdown";

/**
 * Standalone AI coach in a side drawer. It is optional everywhere: pages work fully
 * without it and only render the button that opens it. It reads whatever the host page
 * passes as context and talks to a model through a CoachTransport (dev server, or the
 * user's own key straight from the browser).
 */
export function AiPanel({
  open,
  onClose,
  getContext,
  hasContext,
  baseIntent,
  onOpenInGenerate,
  onAddGeneratedTrack,
}: {
  open: boolean;
  onClose: () => void;
  getContext: () => unknown;
  hasContext: boolean;
  baseIntent: RoastIntent;
  onOpenInGenerate: (intent: RoastIntent) => void;
  onAddGeneratedTrack?: (track: OverlayTrack) => void;
}) {
  const { t } = useI18n();
  const dev = isLocalAiUiEnabled();
  const [serverStatus, setServerStatus] = useState<CoachStatus | null>(null);
  const [byok, setByok] = useState<ByokConfig | null>(() => loadByok());
  const [preferByok, setPreferByok] = useState(false);
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<OverlayCoachChatTurn[]>([]);
  const [proposal, setProposal] = useState<RoastIntent | null>(null);

  useEffect(() => {
    if (!dev) return;
    let cancelled = false;
    void serverTransport
      .status()
      .then((s) => !cancelled && setServerStatus(s))
      .catch(
        () =>
          !cancelled &&
          setServerStatus({ enabled: false, reason: t("coach.apiDown"), provider: "", model: "" }),
      );
    return () => {
      cancelled = true;
    };
  }, [dev]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const serverReady = dev && serverStatus?.enabled === true;
  const mode: "server" | "byok" = serverReady && !preferByok ? "server" : "byok";
  const transport: CoachTransport | null = useMemo(
    () => (mode === "server" ? serverTransport : byok ? byokTransport(byok) : null),
    [mode, byok],
  );
  const setup = mode === "byok" && (!byok || editing);
  const activeLabel =
    mode === "server"
      ? [serverStatus?.provider, serverStatus?.model].filter(Boolean).join(" · ")
      : byok
        ? `${AI_PROVIDERS[byok.provider].label} · ${byok.model || AI_PROVIDERS[byok.provider].defaultModel}`
        : "";

  async function send() {
    const text = question.trim();
    if (!text || busy || !transport) return;
    setBusy(true);
    setError(null);
    setQuestion("");
    const nextTurns = [...turns, { role: "user" as const, text }];
    setTurns(nextTurns);
    try {
      const raw = await transport.ask({
        question: text,
        context: getContext(),
        intent: baseIntent,
        history: nextTurns.slice(-8),
      });
      const parsed = parseCoachReply(raw);
      setTurns((prev) => [...prev, { role: "assistant", text: parsed.feedback }]);
      setProposal(parsed.intentPatch ? applyIntentPatch(baseIntent, parsed.intentPatch) : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("coach.fail"));
    } finally {
      setBusy(false);
    }
  }

  function applyGenerated() {
    if (!proposal || !onAddGeneratedTrack) return;
    const generated = generateProfile(proposal);
    const profile = parseKpro(generated.kproText, generated.profile.fileName);
    onAddGeneratedTrack({
      id: `ai-${Date.now()}`,
      kind: "profile",
      color: "#64D2FF",
      name: generated.curveName || profile.name,
      profile,
      level: defaultLevel(profile),
    });
  }

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-label={t("coach.title")}
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-card p-4 shadow-2xl transition-transform ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold">{t("coach.title")}</h3>
            <p className="mt-1 text-[12px] text-muted">{mode === "server" ? t("coach.blurb") : t("coach.blurbByok")}</p>
          </div>
          <button type="button" className="rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-semibold text-white" onClick={onClose}>
            {t("coach.close")}
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          {activeLabel && <span className="rounded-full bg-card2 px-2 py-1 text-[11px] text-muted">{activeLabel}</span>}
          {serverReady && (
            <button
              type="button"
              className="rounded-lg bg-card2 px-3 py-1.5 text-[12px] text-white"
              onClick={() => {
                setPreferByok(!preferByok);
                setEditing(false);
              }}
            >
              {preferByok ? t("coach.useServer") : t("coach.useOwnKey")}
            </button>
          )}
          {!setup && (
            <button
              type="button"
              disabled={turns.length === 0 && !proposal && !question && !error}
              className="rounded-lg bg-card2 px-3 py-1.5 text-[12px] font-semibold text-white disabled:text-muted"
              onClick={() => {
                setTurns([]);
                setProposal(null);
                setQuestion("");
                setError(null);
              }}
            >
              {t("coach.newChat")}
            </button>
          )}
        </div>

        {dev && mode === "byok" && !serverReady && serverStatus && serverStatus.reason && (
          <p className="mb-3 text-[12px] text-muted">{serverStatus.reason}</p>
        )}

        {setup ? (
          <ByokSetup
            initial={byok}
            onSave={(cfg) => {
              saveByok(cfg);
              setByok(cfg);
              setEditing(false);
            }}
            onCancel={byok ? () => setEditing(false) : undefined}
          />
        ) : (
          <>
            {mode === "byok" && byok && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                <span>{t("coach.keyInBrowser")}</span>
                <button type="button" className="rounded-lg bg-card2 px-2 py-1 text-white" onClick={() => setEditing(true)}>
                  {t("coach.edit")}
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-card2 px-2 py-1 text-red"
                  onClick={() => {
                    forgetByok();
                    setByok(null);
                    setTurns([]);
                    setProposal(null);
                  }}
                >
                  {t("coach.forget")}
                </button>
              </div>
            )}
            <div className="mb-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {turns.length === 0 && <p className="text-[13px] text-muted">{t("coach.empty")}</p>}
              {turns.map((turn, i) => (
                <div
                  key={`${turn.role}-${i}`}
                  className={`rounded-xl px-3 py-2 text-[13px] ${turn.role === "user" ? "bg-card2 text-white" : "bg-ink text-label"}`}
                >
                  <div className="mb-1.5 text-[11px] uppercase tracking-wide text-muted">
                    {turn.role === "user" ? t("coach.you") : t("coach.coach")}
                  </div>
                  {turn.role === "assistant" ? <CoachMarkdown text={turn.text} /> : <div className="whitespace-pre-wrap">{turn.text}</div>}
                </div>
              ))}
            </div>
            {error && <p className="mb-2 text-[13px] text-orange">{error}</p>}
            {proposal && (
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-blue px-3 py-2 text-[13px] font-semibold text-white"
                  onClick={() => onOpenInGenerate(proposal)}
                >
                  {t("coach.openGenerate")}
                </button>
                {onAddGeneratedTrack && (
                  <button type="button" className="rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-white" onClick={applyGenerated}>
                    {t("coach.addOverlay")}
                  </button>
                )}
              </div>
            )}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={busy || !transport}
                placeholder={hasContext ? t("coach.placeholder") : t("coach.placeholderEmpty")}
                className="min-w-0 flex-1 rounded-lg bg-card2 px-3 py-2 text-[13px] text-white outline-none placeholder:text-muted"
              />
              <button
                type="submit"
                disabled={busy || !transport || !question.trim()}
                className="rounded-lg bg-card2 px-3 py-2 text-[13px] font-semibold text-white disabled:text-muted"
              >
                {busy ? t("coach.asking") : t("coach.ask")}
              </button>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}

function ByokSetup({
  initial,
  onSave,
  onCancel,
}: {
  initial: ByokConfig | null;
  onSave: (cfg: ByokConfig) => void;
  onCancel?: () => void;
}) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<AiProviderId>(initial?.provider ?? "anthropic");
  const [model, setModel] = useState(initial?.model ?? "");
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? "");
  const [ack, setAck] = useState(false);
  const p = AI_PROVIDERS[provider];
  const cfg: ByokConfig = { provider, model: model.trim(), apiKey: apiKey.trim(), baseUrl: baseUrl.trim() };
  const problem = byokProblem(cfg);
  const field = "w-full rounded-lg bg-card2 px-3 py-2 text-[13px] text-white outline-none placeholder:text-muted";

  return (
    <form
      className="min-h-0 flex-1 space-y-3 overflow-y-auto text-[13px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (ack && !problem) onSave(cfg);
      }}
    >
      <h4 className="text-[14px] font-semibold">{t("coach.byokTitle")}</h4>
      <p className="rounded-xl bg-ink px-3 py-2 text-orange">{t("coach.warn")}</p>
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
          <span className="mt-1 block text-[12px] text-muted">{t("coach.corsNote")}</span>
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
          spellCheck={false}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
        />
      </label>
      <label className="flex items-start gap-2 text-label">
        <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        <span>{t("coach.ack")}</span>
      </label>
      {problem && apiKey + baseUrl + model !== "" && <p className="text-orange">{t(`coach.err.${problem}`)}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!ack || problem !== null}
          className="rounded-lg bg-blue px-3 py-2 font-semibold text-white disabled:opacity-40"
        >
          {t("coach.save")}
        </button>
        {onCancel && (
          <button type="button" className="rounded-lg bg-card2 px-3 py-2 text-white" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
