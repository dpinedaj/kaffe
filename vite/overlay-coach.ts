import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import {
  DEFAULT_OPENAI_MODEL,
  buildInput,
  buildInstructions,
  extractErrorMessage,
  extractOutputText,
} from "../src/roast/lib/ai/openaiResponses";

const STATUS_PATH = "/api/overlay-coach/status";
const CHAT_PATH = "/api/overlay-coach";
const OPENAI_URL = "https://api.openai.com/v1/responses";
const TIMEOUT_MS = 60_000;

export function overlayCoachPlugin(env: Record<string, string>): Plugin {
  return {
    name: "kaffe-overlay-coach",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (req.method === "GET" && url === STATUS_PATH) {
          void writeJson(res, 200, statusPayload(env));
          return;
        }
        if (req.method === "POST" && url === CHAT_PATH) {
          void handleChat(req, res, env);
          return;
        }
        next();
      });
    },
  };
}

function statusPayload(env: Record<string, string>) {
  const hasKey = Boolean(env.OPENAI_API_KEY?.trim());
  return {
    enabled: hasKey,
    model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
    reason: hasKey
      ? null
      : "Set OPENAI_API_KEY in .env (see .env.example) and restart npm run dev.",
  };
}

async function handleChat(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string>,
) {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) {
    await writeJson(res, 503, { error: statusPayload(env).reason });
    return;
  }
  let body: {
    question?: unknown;
    context?: unknown;
    history?: unknown;
    intent?: unknown;
  };
  try {
    body = JSON.parse(await readBody(req)) as typeof body;
  } catch {
    await writeJson(res, 400, { error: "Invalid JSON body." });
    return;
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    await writeJson(res, 400, { error: "question is required." });
    return;
  }

  const model = env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(OPENAI_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        instructions: buildInstructions(),
        input: buildInput(question, body.context, body.history, body.intent),
        text: { format: { type: "json_object" } },
      }),
    });
    const data: unknown = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      await writeJson(res, 502, { error: extractErrorMessage(data, upstream.status) });
      return;
    }
    await writeJson(res, 200, { text: extractOutputText(data) });
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    await writeJson(res, 502, {
      error: aborted ? "OpenAI request timed out after 60 s." : "OpenAI request failed.",
    });
  } finally {
    clearTimeout(timer);
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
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
