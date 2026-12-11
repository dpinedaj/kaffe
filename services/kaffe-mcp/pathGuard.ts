import { closeSync, constants, existsSync, fstatSync, openSync, readSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

/** Largest file the server will read (a long .klog is well under this). */
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Resolve the allowed root (KAFFE_MCP_ROOT, else the working directory) to a real path. */
export function resolveRoot(root: string = process.env.KAFFE_MCP_ROOT || process.cwd()): string {
  return realpathSync(resolve(root));
}

/**
 * Turn a tool's path argument into a real file path inside `root`, or throw.
 * Relative paths are taken from the root; `..` traversal, absolute paths elsewhere and symlinks that
 * leave the root are rejected.
 */
export function resolveInside(root: string, input: string): string {
  if (typeof input !== "string" || input.trim() === "" || input.includes("\0")) {
    throw new Error("A file path is required.");
  }
  const lexical = isAbsolute(input) ? resolve(input) : resolve(root, input);
  assertInside(root, lexical, input);
  if (!existsSync(lexical)) throw new Error(`File not found: ${input}`);
  const real = realpathSync(lexical);
  assertInside(root, real, input);
  const st = statSync(real);
  if (!st.isFile()) throw new Error(`Not a file: ${input}`);
  if (st.size > MAX_FILE_BYTES) throw new Error(`File is too large: ${input}`);
  return real;
}

/**
 * Read a file inside `root` as UTF-8 text. The path is checked by resolveInside, then the file is opened once
 * (never following a symlink swapped in since) and its size is taken from that open handle, so a file that grew or was
 * replaced after the check cannot get past the size cap.
 */
export function readInside(root: string, input: string): { file: string; text: string } {
  const file = resolveInside(root, input);
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) throw new Error(`Not a file: ${input}`);
    if (st.size > MAX_FILE_BYTES) throw new Error(`File is too large: ${input}`);
    const buf = Buffer.alloc(st.size + 1);
    let n = 0;
    for (;;) {
      const got = readSync(fd, buf, n, buf.length - n, null);
      if (got === 0) break;
      n += got;
      if (n >= buf.length) throw new Error(`File is too large: ${input}`);
    }
    return { file, text: buf.subarray(0, n).toString("utf8") };
  } finally {
    closeSync(fd);
  }
}

function assertInside(root: string, target: string, shown: string): void {
  const rel = relative(root, target);
  if (rel === "" || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) {
    throw new Error(`Path is outside the allowed root: ${shown}`);
  }
}
