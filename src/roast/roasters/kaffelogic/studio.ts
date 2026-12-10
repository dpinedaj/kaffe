/** Parsers for the files Kaffelogic Studio (desktop app) keeps around its sync folder. */

export interface StudioConfig {
  syncFolder?: string;
  serial?: string;
  version?: string;
  workingDirectory?: string;
  raw: Record<string, string>;
}

/** `key:value` lines; the value may itself contain ':' (e.g. Windows paths). */
export function parseStudioConfig(text: string): StudioConfig {
  const raw: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i <= 0) continue;
    raw[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return {
    syncFolder: raw.sync_folder || undefined,
    serial: raw.last_connect_serial_num || undefined,
    version: raw.version || undefined,
    workingDirectory: raw.working_directory || undefined,
    raw,
  };
}

/** `.operational_status.json` holds string values; numeric ones become numbers. */
export function parseOperationalStatus(json: string): Record<string, string | number> {
  let obj: unknown;
  try {
    obj = JSON.parse(json);
  } catch {
    return {};
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof v === "number") out[k] = v;
    else if (typeof v === "string") {
      const s = v.trim();
      out[k] = s !== "" && Number.isFinite(Number(s)) ? Number(s) : v;
    }
  }
  return out;
}
