import { basename, extname } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { recommendBrew } from "../../src/brew/lib/brewRecommend";
import { BREW_METHODS, type BrewQuery } from "../../src/brew/lib/brewCatalogue";
import { parseKlog, type RoastLog } from "../../src/roast/lib/klog";
import { generateProfile } from "../../src/roast/lib/generate";
import {
  PALETTE,
  formatDiffValue,
  summarizeOverlayTrack,
  trackFromLog,
  trackFromProfile,
  visibleDiffGroups,
  type OverlayTrack,
} from "../../src/roast/lib/overlay";
import { parseKpro } from "../../src/shared/lib/kpro";
import { defaultIntent, type RoastIntent } from "../../src/shared/lib/roastIntent";
import { STYLES } from "../../src/shared/lib/knowledge";
import { readInside, resolveRoot } from "./pathGuard";

/** Set by build.mjs from the package version; absent when run from source. */
declare const __KAFFE_MCP_VERSION__: string | undefined;

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(value: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

function fail(e: unknown): ToolResult {
  return { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true };
}

/** Run a tool body, turning any thrown error (bad path, unparsable file, ...) into an MCP error result. */
function guarded(fn: () => unknown): ToolResult {
  try {
    return ok(fn());
  } catch (e) {
    return fail(e);
  }
}

function readText(root: string, path: string): { file: string; text: string } {
  return readInside(root, path);
}

function readLog(root: string, path: string): RoastLog {
  const { file, text } = readText(root, path);
  const log = parseKlog(text, basename(file));
  if (log.rows.length === 0) throw new Error(`Not a Kaffelogic roast log (no samples): ${path}`);
  return log;
}

function readTrack(root: string, path: string, index: number): OverlayTrack {
  const { file, text } = readText(root, path);
  const ext = extname(file).toLowerCase();
  const color = PALETTE[index % PALETTE.length];
  const id = `t${index + 1}`;
  if (ext === ".kpro") return trackFromProfile(id, parseKpro(text, basename(file)), color);
  if (ext === ".klog") return trackFromLog(id, readLog(root, path), color);
  throw new Error(`Expected a .kpro or .klog file: ${path}`);
}

function trackSummary(track: OverlayTrack) {
  const s = summarizeOverlayTrack(track);
  return {
    name: s.name,
    kind: s.kind,
    fileName: s.fileName,
    designer: s.designer,
    headline: s.headline,
    sections: s.sections,
  };
}

const methodIds = BREW_METHODS.map((m) => m.id) as [string, ...string[]];
const styleIds = STYLES.map((s) => s.id) as [string, ...string[]];

/**
 * Read-only Kaffe tools over the app's pure functions. File paths are limited to `root`
 * (default: KAFFE_MCP_ROOT or the working directory).
 */
export function createKaffeServer(rootDir?: string): McpServer {
  const root = resolveRoot(rootDir);
  const server = new McpServer({ name: "kaffe", version: typeof __KAFFE_MCP_VERSION__ === "string" ? __KAFFE_MCP_VERSION__ : "dev" });

  server.registerTool(
    "parse_kpro",
    {
      title: "Parse a Kaffelogic .kpro profile",
      description: "Read a .kpro roast profile under the allowed root and return its headline numbers and sections.",
      inputSchema: { path: z.string().describe("Path to a .kpro file, relative to the allowed root") },
      annotations: { readOnlyHint: true },
    },
    ({ path }) =>
      guarded(() => {
        const { file, text } = readText(root, path);
        const profile = parseKpro(text, basename(file));
        return {
          name: profile.name,
          anchors: profile.roast.anchors.length,
          recommendedLevel: profile.raw.recommended_level ?? null,
          summary: trackSummary(trackFromProfile("t1", profile, PALETTE[0])),
        };
      }),
  );

  server.registerTool(
    "parse_klog",
    {
      title: "Parse a Kaffelogic .klog roast log",
      description: "Read a .klog roast log under the allowed root and return first crack, drop, development and a summary.",
      inputSchema: { path: z.string().describe("Path to a .klog file, relative to the allowed root") },
      annotations: { readOnlyHint: true },
    },
    ({ path }) =>
      guarded(() => {
        const log = readLog(root, path);
        return {
          name: log.name,
          samples: log.rows.length,
          firstCrackS: log.firstCrack,
          roastEndS: log.roastEnd,
          developmentPercent: log.developmentPercent,
          roastingLevel: log.roastingLevel,
          aborted: log.aborted,
          summary: trackSummary(trackFromLog("t1", log, PALETTE[0])),
        };
      }),
  );

  server.registerTool(
    "compare_tracks",
    {
      title: "Compare roast profiles and logs",
      description:
        "Compare two to six .kpro / .klog files under the allowed root: a summary of each plus the profile fields that differ.",
      inputSchema: { paths: z.array(z.string()).min(2).max(6).describe("Two to six .kpro or .klog paths") },
      annotations: { readOnlyHint: true },
    },
    ({ paths }) =>
      guarded(() => {
        const tracks = paths.map((p, i) => readTrack(root, p, i));
        const differences: { group: string; field: string; unit?: string; values: string[] }[] = [];
        for (const [group, fields] of visibleDiffGroups(tracks)) {
          for (const f of fields) {
            const values = tracks.map((t) => formatDiffValue(f, t.profile.raw[f.key]));
            if (new Set(values).size > 1) differences.push({ group, field: f.label, unit: f.unit, values });
          }
        }
        return { tracks: tracks.map(trackSummary), differences };
      }),
  );

  server.registerTool(
    "generate_profile",
    {
      title: "Generate a roast profile",
      description:
        "Generate a Kaffelogic profile from bean and style settings (defaults: washed Colombia, light, filter). Returns the numbers; set includeKpro for the .kpro text.",
      inputSchema: {
        originId: z.string().optional(),
        varietyId: z.string().optional(),
        process: z.enum(["washed", "natural", "honey", "anaerobic", "other"]).optional(),
        altitudeM: z.number().min(0).max(3000).optional(),
        roastStyle: z.enum(styleIds).optional(),
        brew: z.enum(["filter", "espresso", "omni", "cupping"]).optional(),
        moisture: z.number().min(5).max(16).optional(),
        expectFc: z.number().min(185).max(222).optional(),
        includeKpro: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    ({ includeKpro, ...rest }) =>
      guarded(() => {
        const intent = { ...defaultIntent(), ...stripUndefined(rest) } as RoastIntent;
        const g = generateProfile(intent);
        return {
          name: g.profile.name,
          curveName: g.curveName,
          totalTimeS: g.totalTime,
          firstCrackTempC: g.firstCrackTemp,
          firstCrackTimeS: g.firstCrackTime,
          dtr: g.dtr,
          densityClass: g.densityClass,
          ...(includeKpro ? { kproText: g.kproText } : {}),
        };
      }),
  );

  server.registerTool(
    "recommend_brew",
    {
      title: "Recommend a brew recipe",
      description: "Starting brew recipe (dose, water, temperature, grind, time, steps) for a method and roast.",
      inputSchema: {
        method: z.enum(methodIds),
        roastStyle: z.enum(styleIds),
        drinkPlan: z.enum(["rest", "rtd"]).optional(),
        daysSinceRoast: z.number().min(0).max(365).optional(),
        kitchenAltitudeM: z.number().min(0).max(5000).optional(),
        coffeeG: z.number().min(1).max(200).optional(),
        technique: z.string().optional(),
        locale: z.enum(["en", "es"]).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      guarded(() =>
        recommendBrew({
          drinkPlan: "rest",
          daysSinceRoast: 7,
          ...stripUndefined(args),
        } as unknown as BrewQuery),
      ),
  );

  return server;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
