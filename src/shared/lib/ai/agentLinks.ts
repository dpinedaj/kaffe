/**
 * "Open in ChatGPT / Claude / Gemini" for the own-agent path. The prompt is always copied first (that path always works);
 * where the site takes a prefilled question in its link the tab also opens with it in the box, never sent.
 *
 * - ChatGPT: `chatgpt.com/?q=` fills the box. Undocumented by OpenAI, so it may stop working; the copy covers that.
 * - Claude: `q` is the documented prefill parameter (Claude Help Center, "Open Claude Desktop with a link"); the web
 *   `claude.ai/new?q=` form is used the same way.
 * - Gemini: no prefill link; it opens a new chat and the person pastes.
 *
 * Long prompts are not put in the link. Both prefill sites sit behind Cloudflare, which refuses URLs past 16 KB; past
 * MAX_LINK_CHARS (with room for the rest of the request line) the tab opens empty and the copied prompt is pasted instead.
 */
export const AGENT_SITES = ["chatgpt", "claude", "gemini"] as const;
export type AgentSite = (typeof AGENT_SITES)[number];

export const AGENT_SITE_LABEL: Record<AgentSite, string> = { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini" };

/** Encoded query length kept well under Cloudflare's 16 KB URL limit. A typical coach prompt encodes to ~7–9 K. */
export const MAX_LINK_CHARS = 12000;

const BASE: Record<AgentSite, { plain: string; prefill?: string }> = {
  chatgpt: { plain: "https://chatgpt.com/", prefill: "https://chatgpt.com/?q=" },
  claude: { plain: "https://claude.ai/new", prefill: "https://claude.ai/new?q=" },
  gemini: { plain: "https://gemini.google.com/app" },
};

export function agentLink(site: AgentSite, prompt: string): { url: string; prefilled: boolean } {
  const b = BASE[site];
  const q = encodeURIComponent(prompt);
  if (b.prefill && q.length > 0 && q.length <= MAX_LINK_CHARS) return { url: b.prefill + q, prefilled: true };
  return { url: b.plain, prefilled: false };
}

/** Where a free Gemini API key is created (Google AI Studio). */
export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";
