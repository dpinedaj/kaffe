import { useEffect, useState } from "react";
import { Button } from "../../shared/components/ui";
import { defaultIntent } from "../lib/generate";
import { type OverlayCoachChatTurn } from "../lib/ai/overlayCoach";
import { buildAgentPrompt, readCoachReply } from "../lib/ai/coachExport";
import { useCoachTransport } from "../hooks/useCoachTransport";
import { useI18n } from "../../i18n/LocaleContext";
import { CoachMarkdown } from "../../shared/components/CoachMarkdown";
import {
  ByokSetup,
  ConnectionChip,
} from "../../shared/components/CoachConnection";
import { saveByok } from "../../shared/lib/ai/byok";

/**
 * The Live screen's side drawer: a short coach thread you can use mid-roast (you cannot leave Live then).
 * Everything else lives in the Coach tab. It reads whatever context the host passes and talks to a model
 * through the same transport as the Coach tab.
 */
export function AiPanel({
  open,
  onClose,
  getContext,
  hasContext,
  onTurns,
}: {
  open: boolean;
  onClose: () => void;
  getContext: () => unknown;
  hasContext: boolean;
  /** Called with the whole thread whenever it changes (Live keeps it to hand over to the Coach tab). */
  onTurns?: (turns: OverlayCoachChatTurn[]) => void;
}) {
  const { t } = useI18n();
  const conn = useCoachTransport();
  const { transport, byok, setup } = conn;
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<OverlayCoachChatTurn[]>([]);
  const base = defaultIntent();

  useEffect(() => {
    onTurns?.(turns);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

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
        intent: base,
        history: nextTurns.slice(-8),
      });
      setTurns((prev) => [
        ...prev,
        { role: "assistant", text: readCoachReply(raw, base).feedback },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("coach.fail"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`}
      aria-hidden={!open}
    >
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
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ConnectionChip
              conn={conn}
              onForget={() => setTurns([])}
              buildPrompt={() =>
                buildAgentPrompt({
                  question,
                  context: getContext(),
                  intent: base,
                  history: turns.slice(-8),
                })
              }
              onApplyReply={(text) => {
                setTurns((prev) => [
                  ...prev,
                  { role: "user", text: t("coach.agentPasted") },
                  {
                    role: "assistant",
                    text: readCoachReply(text, base).feedback,
                  },
                ]);
                setError(null);
              }}
            />
            {!setup && (
              <Button
                variant="secondary"
                size="sm"
                disabled={turns.length === 0 && !question && !error}
                onClick={() => {
                  setTurns([]);
                  setQuestion("");
                  setError(null);
                }}
              >
                {t("coach.newChat")}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t("coach.close")}
            </Button>
          </div>
        </div>

        {setup ? (
          <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4">
            <ByokSetup
              initial={byok}
              preset={conn.setupPreset}
              onSave={(cfg) => {
                saveByok(cfg);
                conn.setByok(cfg);
                conn.setEditing(false);
                conn.setSetupPreset(null);
              }}
              onCancel={() => {
                conn.setEditing(false);
                conn.setSetupPreset(null);
              }}
            />
          </div>
        ) : (
          <>
            <div className="mb-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {turns.length === 0 && (
                <p className="text-[13px] text-muted">
                  {t("coach.empty.live")}
                </p>
              )}
              {turns.map((turn, i) => (
                <div
                  key={`${turn.role}-${i}`}
                  className={`rounded-xl px-3 py-2 text-[13px] ${turn.role === "user" ? "bg-card2 text-white" : "bg-ink text-label"}`}
                >
                  <div className="mb-1.5 text-[11px] uppercase tracking-wide text-muted">
                    {turn.role === "user" ? t("coach.you") : t("coach.coach")}
                  </div>
                  {turn.role === "assistant" ? (
                    <CoachMarkdown text={turn.text} />
                  ) : (
                    <div className="whitespace-pre-wrap">{turn.text}</div>
                  )}
                </div>
              ))}
            </div>
            {error && <p className="mb-2 text-[13px] text-orange">{error}</p>}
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
                placeholder={
                  hasContext
                    ? t("coach.placeholder")
                    : t("coach.placeholderEmpty")
                }
                className="min-w-0 flex-1 rounded-lg bg-card2 px-3 py-2 text-[13px] text-white outline-none placeholder:text-muted"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={busy || !transport || !question.trim()}
              >
                {busy ? t("coach.asking") : t("coach.ask")}
              </Button>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}
