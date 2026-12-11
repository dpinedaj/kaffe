import { useEffect, useMemo, useState } from "react";
import { byokTransport as sharedByok, serverTransport } from "../lib/ai/coachTransport";
import type { CoachStatus, CoachTransport, CoachTransportState } from "../lib/ai/coachTypes";
import { loadByok, type ByokConfig } from "../lib/ai/byok";
import { AI_PROVIDERS, type AiProviderId } from "../lib/ai/providers";
import { useI18n } from "../../i18n/LocaleContext";

/**
 * Which model answers: the dev server when configured, otherwise the key saved in this browser.
 * `makeByok` lets an area add its own non-chat prompts to the browser transport.
 */
export function useCoachTransport(makeByok: (cfg: ByokConfig) => CoachTransport = (cfg) => sharedByok(cfg)): CoachTransportState {
  const { t } = useI18n();
  const dev = import.meta.env.DEV;
  const [serverStatus, setServerStatus] = useState<CoachStatus | null>(null);
  const [byok, setByok] = useState<ByokConfig | null>(() => loadByok());
  const [preferByok, setPreferByok] = useState(false);
  const [editing, setEditing] = useState(false);
  const [setupPreset, setSetupPreset] = useState<AiProviderId | null>(null);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dev]);

  const serverReady = dev && serverStatus?.enabled === true;
  const mode: "server" | "byok" = serverReady && !preferByok ? "server" : "byok";
  const transport = useMemo<CoachTransport | null>(
    () => (mode === "server" ? serverTransport : byok ? makeByok(byok) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, byok],
  );
  const activeLabel =
    mode === "server"
      ? [serverStatus?.provider, serverStatus?.model].filter(Boolean).join(" · ")
      : byok
        ? `${AI_PROVIDERS[byok.provider].label} · ${byok.model || AI_PROVIDERS[byok.provider].defaultModel}`
        : "";
  const webSearch = mode === "server" ? serverStatus?.webSearch === true : byok ? AI_PROVIDERS[byok.provider].webSearch === true : false;
  return {
    dev,
    serverStatus,
    serverReady,
    mode,
    byok,
    setByok,
    preferByok,
    setPreferByok,
    editing,
    setEditing,
    setupPreset,
    setSetupPreset,
    setup: mode === "byok" && editing,
    transport,
    webSearch,
    activeLabel,
  };
}
