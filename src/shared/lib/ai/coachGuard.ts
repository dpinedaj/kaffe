/**
 * Pure request checks for the dev-only coach endpoint (vite/overlay-coach.ts).
 * The dev server may be reachable from the LAN or a tunnel (server.host: true), and the
 * endpoint spends the developer's API key, so it only serves local, same-origin JSON.
 */

export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_HISTORY_TURNS = 8;
export const MAX_CONTEXT_CHARS = 120_000;
export const MAX_FIELD_CHARS = 8_000;

const LOOPBACK_ADDRS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostName(host: string): string {
  const h = host.trim().toLowerCase();
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.split(":")[0];
}

/** Loopback socket AND a loopback Host header (blocks tunnels, which connect from localhost). */
export function isLocalRequest(remoteAddress: string | undefined, host: string | undefined): boolean {
  if (!remoteAddress || !LOOPBACK_ADDRS.has(remoteAddress)) return false;
  return Boolean(host) && LOCAL_HOSTS.has(hostName(host!));
}

export interface GuardInput {
  remoteAddress?: string;
  host?: string;
  origin?: string;
  contentType?: string;
  allowRemote: boolean;
}

export interface GuardFailure {
  status: number;
  error: string;
}

/** Null when the request may proceed to the chat handler. */
export function checkChatRequest(i: GuardInput): GuardFailure | null {
  if (!i.allowRemote && !isLocalRequest(i.remoteAddress, i.host)) {
    return { status: 403, error: "The AI coach only accepts requests from localhost." };
  }
  if (!/^application\/json\s*(;|$)/i.test(i.contentType ?? "")) {
    return { status: 415, error: "Content-Type must be application/json." };
  }
  if (i.origin) {
    const o = i.origin.toLowerCase();
    const h = (i.host ?? "").toLowerCase();
    if (!h || (o !== `http://${h}` && o !== `https://${h}`)) {
      return { status: 403, error: "Cross-origin requests are not allowed." };
    }
  }
  return null;
}

/** Last N turns, each capped; anything not an array becomes empty. */
export function clampHistory(history: unknown): unknown[] {
  if (!Array.isArray(history)) return [];
  return history.slice(-MAX_HISTORY_TURNS).map((turn) => {
    const t = turn as { role?: unknown; text?: unknown };
    return {
      role: t?.role === "assistant" ? "assistant" : "user",
      text: typeof t?.text === "string" ? t.text.slice(0, MAX_FIELD_CHARS) : "",
    };
  });
}

/** Context is replaced by a notice when its JSON exceeds the cap. */
export function clampContext(context: unknown): unknown {
  let text: string | undefined;
  try {
    text = JSON.stringify(context ?? null);
  } catch {
    text = undefined;
  }
  if (text === undefined || text.length > MAX_CONTEXT_CHARS) {
    return { note: "Context omitted: too large." };
  }
  return context ?? null;
}

const KEY_PATTERN = /sk-[A-Za-z0-9_-]{8,}|sk-ant-\S+|AIza[0-9A-Za-z_-]{10,}|nvapi-\S+|Bearer\s+\S+|x-api-key|api[_-]?key\s*[:=]\s*\S+/i;

/** `<provider> error (HTTP n)`, plus the upstream message only when it does not look like it leaks a key. */
export function safeUpstreamError(label: string, status: number | undefined, message: string): string {
  const head = status ? `${label} request failed (HTTP ${status})` : message.slice(0, 200);
  if (!status) return KEY_PATTERN.test(message) ? `${label} request failed.` : head;
  if (!message || KEY_PATTERN.test(message)) return `${head}.`;
  return `${head}: ${message.slice(0, 300)}`;
}
