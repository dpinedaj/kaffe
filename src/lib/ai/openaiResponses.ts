/** Pure helpers for the dev-only OpenAI Responses API overlay coach. */

export const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";

export function buildInstructions(): string {
  return [
    "You are Kaffe's local overlay roast coach for a Kaffelogic Nano 7.",
    "The user already has the BOOST kit and will enter load size on the machine.",
    "Do not retune the time-temperature curve for batch size.",
    "Reply with a single JSON object only, no markdown outside it:",
    '{ "feedback": "markdown-ok string", "intentPatch": { ... } or null }',
    "intentPatch may only contain RoastIntent fields: originId, varietyId, process, altitudeM, moisture, autoDensity, densityGL, expectFc, autoZones, drinkPlan, brew, roastStyle, autoLevel, level, flavors, name.",
    "flavors is at most two { id, weight } objects. Use allowed ids from the context.",
    "If you are only answering, set intentPatch to null.",
    "If you propose a new profile, fill intentPatch so Kaffe can call generateProfile locally.",
  ].join("\n");
}

export function buildInput(
  question: string,
  context: unknown,
  history: unknown,
  intent: unknown,
): string {
  return [
    "Current Generate intent:",
    JSON.stringify(intent ?? null),
    "",
    "Overlay context:",
    JSON.stringify(context ?? null),
    "",
    "Recent chat:",
    JSON.stringify(history ?? []),
    "",
    "User question:",
    question,
    "",
    "Respond with the JSON object described in the instructions.",
  ].join("\n");
}

/** Text from a Responses API payload: `output_text`, else all output_text parts. */
export function extractOutputText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const d = data as { output_text?: unknown; output?: unknown };
  if (typeof d.output_text === "string") return d.output_text;
  if (!Array.isArray(d.output)) return "";
  let out = "";
  for (const item of d.output) {
    const content = (item as { content?: unknown })?.content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      const p = part as { type?: unknown; text?: unknown };
      if (p?.type === "output_text" && typeof p.text === "string") out += p.text;
    }
  }
  return out;
}

export function extractErrorMessage(data: unknown, status: number): string {
  const msg = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof msg === "string" && msg ? msg : `OpenAI request failed (HTTP ${status}).`;
}
