import { parseKlog } from "../../lib/klog";
import { parseKpro } from "../../../shared/lib/kpro";
import { roasterById } from "../../../shared/lib/roasters";
import type { PathKind, RoasterAdapter } from "../types";

export function classifyKaffelogicPath(relPath: string): PathKind {
  const p = relPath.replace(/\\/g, "/");
  const base = p.split("/").pop() ?? "";
  if (base === ".operational_status.json") return "status";
  if (p.startsWith("roast-profiles/") && base.toLowerCase().endsWith(".kpro")) return "profile";
  if (p.startsWith("roast-logs-archive/") && base.toLowerCase().endsWith(".klog")) return "log";
  return "ignore";
}

export const kaffelogicNano7: RoasterAdapter = {
  info: roasterById("kaffelogic-nano7"),
  parseProfile: parseKpro,
  parseLog: parseKlog,
  classifyPath: classifyKaffelogicPath,
};
