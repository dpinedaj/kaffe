import type { AiProviderId } from "./providers";
import type { ByokConfig } from "./byok";
import type { CoachSource } from "./skills/types";

/** How a Coach UI reaches a model. The implementations (dev server, browser key) live with the area that owns the prompts. */
export interface CoachStatus {
  enabled: boolean;
  reason: string | null;
  provider: string;
  model: string;
  /** The provider documents a web search tool this transport can use. */
  webSearch?: boolean;
}

export interface CoachAsk {
  question: string;
  context: unknown;
  intent: unknown;
  history: unknown;
  /** Optional task name; the dev server maps it to AI_MODEL_<TASK>. */
  task?: string;
  /** Chat mode: free markdown reply (no JSON mode); `context` is the list of attachments. */
  chat?: boolean;
  /** Chat mode: the system prompt of the area that owns the chat. */
  system?: string;
  /** Let the model search the web (extra provider fees). Ignored where unsupported. */
  webSearch?: boolean;
}

export interface CoachReply {
  text: string;
  sources: CoachSource[];
}

export interface CoachTransport {
  id: "server" | "byok";
  status(): Promise<CoachStatus>;
  /** Raw model text. Throws Error with a readable message. */
  ask(req: CoachAsk): Promise<string>;
  /** Like ask, plus the sources cited by a web search. */
  askFull(req: CoachAsk): Promise<CoachReply>;
}

/** Which model answers right now, and the controls state for choosing it. */
export interface CoachTransportState {
  dev: boolean;
  serverStatus: CoachStatus | null;
  serverReady: boolean;
  mode: "server" | "byok";
  byok: ByokConfig | null;
  setByok: (b: ByokConfig | null) => void;
  preferByok: boolean;
  setPreferByok: (v: boolean) => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  /** Provider the key form starts on (the "free Gemini key" path sets it); null keeps the saved one. */
  setupPreset: AiProviderId | null;
  setSetupPreset: (p: AiProviderId | null) => void;
  /** The key form is showing. */
  setup: boolean;
  transport: CoachTransport | null;
  /** The active transport can search the web (only providers whose current API documents it). */
  webSearch: boolean;
  activeLabel: string;
}
