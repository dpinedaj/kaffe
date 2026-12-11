import type { MessageKey } from "../../../i18n/en";

/** Largest file the coach reads (Kaffe heuristic: roast logs are a few hundred kB; this keeps a page responsive). */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

/** The i18n key of the problem with a file, or null when it may be read. `exts` are lowercase with the dot. */
export function uploadProblem(file: { name: string; size: number }, exts: readonly string[]): MessageKey | null {
  const name = file.name.toLowerCase();
  if (!exts.some((e) => name.endsWith(e))) return "coach.upload.badType";
  if (file.size > MAX_UPLOAD_BYTES) return "coach.upload.tooBig";
  return null;
}
