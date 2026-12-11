import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { buildInput, buildInstructions } from "../src/roast/lib/ai/coachPrompt";
import { buildChatInput } from "../src/shared/lib/ai/coachChat";
import {
  MAX_BODY_BYTES,
  checkChatRequest,
  clampContext,
  clampHistory,
  isLocalRequest,
  safeUpstreamError,
} from "../src/shared/lib/ai/coachGuard";
import { callProvider } from "../src/shared/lib/ai/providers";
import { resolveAiConfig } from "../src/shared/lib/ai/providers/config";

const STATUS_PATH = "/api/overlay-coach/status";
const CHAT_PATH = "/api/overlay-coach";
const TIMEOUT_MS = 120_000;
const FALLBACK_SYSTEM = "You are Kaffe's coffee coach. Answer in short markdown and talk about coffee only.";

export function overlayCoachPlugin(env: Record<string, string>): Plugin {
  return {
    name: "kaffe-overlay-coach",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (req.method === "GET" && url === STATUS_PATH) {
          const local = allowRemote(env) || isLocalRequest(req.socket.remoteAddress, req.headers.host);
          void writeJson(res, 200, local ? statusPayload(env) : { enabled: false, available: false });
          return;
        }
        if (req.method === "POST" && url === CHAT_PATH) {
          // A failure inside a request must answer that request, never become an unhandled rejection (Node exits on those).
          handleChat(req, res, env).catch((err: unknown) => {
            // Name only: an error message can carry a provider URL, and some carry the key as a query parameter.
            console.error("[overlay-coach] request failed:", err instanceof Error ? err.name : "unknown error");
            if (res.headersSent) res.end();
            else void writeJson(res, 500, { error: "The coach request failed." }).catch(() => res.end());
          });
          return;
        }
        next();
      });
    },
  };
}

function allowRemote(env: Record<string, string>): boolean {
  return env.AI_COACH_ALLOW_REMOTE?.trim() === "1";
}

function statusPayload(env: Record<string, string>) {
  const cfg = resolveAiConfig(env);
  return {
    enabled: cfg.problem === null,
    provider: cfg.provider.id,
    model: cfg.model,
    reason: cfg.problem,
    webSearch: cfg.provider.webSearch === true,
  };
}

async function handleChat(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string>,
) {
  const denied = checkChatRequest({
    remoteAddress: req.socket.remoteAddress,
    host: req.headers.host,
    origin: req.headers.origin,
    contentType: req.headers["content-type"],
    allowRemote: allowRemote(env),
  });
  if (denied) {
    await writeJson(res, denied.status, { error: denied.error });
    return;
  }
  let body: {
    question?: unknown;
    context?: unknown;
    history?: unknown;
    intent?: unknown;
    task?: unknown;
    chat?: unknown;
    system?: unknown;
    webSearch?: unknown;
  };
  try {
    body = JSON.parse(await readBody(req)) as typeof body;
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      await writeJson(res, 413, { error: "Request body too large." });
      return;
    }
    await writeJson(res, 400, { error: "Invalid JSON body." });
    return;
  }
  const task = typeof body.task === "string" ? body.task : undefined;
  const cfg = resolveAiConfig(env, task);
  if (cfg.problem) {
    await writeJson(res, 503, { error: cfg.problem });
    return;
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    await writeJson(res, 400, { error: "question is required." });
    return;
  }

  const chat = body.chat === true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const result = await callProvider(
      cfg.provider,
      { apiKey: cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl },
      {
        instructions: chat ? (typeof body.system === "string" && body.system ? body.system.slice(0, 12_000) : FALLBACK_SYSTEM) : buildInstructions(),
        input: chat
          ? buildChatInput(question.slice(0, 8_000), clampContext(body.context), clampHistory(body.history))
          : buildInput(
              question.slice(0, 8_000),
              clampContext(body.context),
              clampHistory(body.history),
              clampContext(body.intent),
            ),
        json: chat ? false : cfg.jsonMode,
        webSearch: chat && body.webSearch === true && cfg.provider.webSearch === true,
      },
      { signal: controller.signal },
    );
    if (!result.ok) {
      await writeJson(res, 502, {
        error: safeUpstreamError(cfg.provider.label, result.status, result.error),
      });
      return;
    }
    await writeJson(res, 200, { text: result.text, sources: result.sources ?? [], provider: cfg.provider.id, model: cfg.model });
  } finally {
    clearTimeout(timer);
  }
}

class BodyTooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.pause();
        req.removeAllListeners("data");
        reject(new BodyTooLarge());
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function writeJson(res: ServerResponse, status: number, body: unknown): Promise<void> {
  const text = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(text);
}
