import type { RoastIntent } from "../generate";
import { ORIGINS, VARIETIES } from "../../../shared/lib/knowledge";
import { extractBlocks, stripBlocks } from "../../../shared/lib/ai/skills/blocks";
import { sanitizeSources } from "../../../shared/lib/ai/skills/sources";
import type { CoachSource } from "../../../shared/lib/ai/skills/types";
import { BREW_IDS, DRINK_IDS, PROCESS_IDS, STYLE_IDS, sanitizeIntentPatch } from "./overlayCoach";

/** The fence tag the coach uses for a roast it suggests. */
export const PROPOSAL_FENCE = "kaffe-profile" as const;
export const MAX_PROPOSALS = 3;

/** Instructions for the kaffe-profile response format (one "skill" of the coach). */
export const PROFILE_SKILL_INSTRUCTIONS = [
  `When you suggest a roast to try, add a fenced code block tagged ${PROPOSAL_FENCE} containing one JSON object with "v": 1, and also explain it in prose.`,
  'The object may only contain "v" and these RoastIntent fields: originId, varietyId, process, altitudeM, moisture, autoDensity, densityGL, expectFc, autoZones, drinkPlan, brew, roastStyle, autoLevel, level, flavors, name.',
  "flavors is at most two { id, weight } objects. Use only allowed ids from the attachments; unknown fields are ignored.",
  "Do not emit the block when you are only answering a question.",
].join("\n");

export const BASE_CHAT_INSTRUCTIONS = [
  "You are Kaffe's roast coach for a Kaffelogic Nano 7. The user already has the BOOST kit and enters load size on the machine.",
  "Do not retune the time-temperature curve for batch size. Never write curve points or a .kpro: Kaffe generates the curve from parameters.",
  "Answer in short markdown (paragraphs, bullet lists, bold). Attachments are frozen snapshots; use their rules and allowed ids.",
].join("\n");

/** System prompt for Coach chats: the base rules plus the instructions of each enabled response format. */
export function buildChatInstructions(skillInstructions: string[] = [PROFILE_SKILL_INSTRUCTIONS]): string {
  return [BASE_CHAT_INSTRUCTIONS, ...skillInstructions].join("\n");
}

/** Enum fields whose value must be a known id; sanitizeIntentPatch would otherwise swap a bad one for a default. */
const ENUMS: Record<string, string[]> = {
  process: PROCESS_IDS,
  brew: BREW_IDS,
  roastStyle: STYLE_IDS,
  drinkPlan: DRINK_IDS,
  originId: ORIGINS.map((o) => o.id),
  varietyId: VARIETIES.map((v) => v.id),
};

function dropBadEnums(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const obj = { ...(raw as Record<string, unknown>) };
  for (const [k, ids] of Object.entries(ENUMS)) {
    if (k in obj && !(typeof obj[k] === "string" && ids.includes(obj[k] as string))) delete obj[k];
  }
  return obj;
}

/** A kaffe-profile block after whitelisting and clamping. `adjusted` lists fields that were out of range or not a known id. */
export interface ProfileProposal {
  intent: Partial<RoastIntent>;
  sources: CoachSource[];
  adjusted: string[];
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One block's fields as a clamped intent patch (null when nothing usable is left). Shared with kaffe-check changes. */
export function intentFromFields(raw: Record<string, unknown>): { intent: Partial<RoastIntent>; adjusted: string[] } | null {
  const fields = { ...raw };
  delete fields.v;
  delete fields.sources;
  const intent = sanitizeIntentPatch(dropBadEnums(fields));
  if (!intent) return null;
  const got = intent as Record<string, unknown>;
  const adjusted = Object.keys(fields).filter(
    (k) => k !== "name" && KNOWN_FIELDS.has(k) && (!(k in got) || !sameValue(fields[k], got[k])),
  );
  return { intent, adjusted };
}

const KNOWN_FIELDS = new Set(["originId", "varietyId", "process", "altitudeM", "moisture", "autoDensity", "densityGL", "expectFc", "autoZones", "drinkPlan", "brew", "roastStyle", "autoLevel", "level", "flavors", "name"]);

/**
 * Valid proposals from every `kaffe-profile` block (version 1 only): bad JSON and non-objects are skipped, values are
 * clamped, unknown keys dropped. Research drops proposals without http(s) sources.
 */
export function parseProfileBlocks(text: string, opts: { requireSources?: boolean } = {}): ProfileProposal[] {
  const out: ProfileProposal[] = [];
  for (const raw of extractBlocks(text, PROPOSAL_FENCE, MAX_PROPOSALS)) {
    const sources = sanitizeSources(raw.sources);
    // An empty list means "no sources" (models add `"sources": []` by habit); a non-empty list must hold valid links.
    const listed = Array.isArray(raw.sources) ? raw.sources.length > 0 : raw.sources != null;
    if ((opts.requireSources || listed) && sources.length === 0) continue;
    const r = intentFromFields(raw);
    if (r) out.push({ intent: r.intent, sources, adjusted: r.adjusted });
  }
  return out;
}

/** Valid partial intents from every `kaffe-profile` block. */
export function parseProfileProposals(text: string): Partial<RoastIntent>[] {
  return parseProfileBlocks(text).map((p) => p.intent);
}

/** The reply without its proposal blocks (they are shown as cards), plus the proposals. */
export function splitProposals(text: string): { text: string; proposals: Partial<RoastIntent>[] } {
  return { text: stripBlocks(text, [PROPOSAL_FENCE]), proposals: parseProfileProposals(text) };
}

/** Short "field: value" pairs for a proposal card. */
export function proposalRows(p: Partial<RoastIntent>): [string, string][] {
  return Object.entries(p).map(([k, v]) => [
    k,
    k === "flavors" && Array.isArray(v) ? (v as { id: string }[]).map((f) => f.id).join(", ") || "-" : String(v),
  ]);
}
