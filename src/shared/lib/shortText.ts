/**
 * First sentence of a text, cut at a word boundary when it is still longer than `max`. `truncated` says whether
 * anything was left out, so the caller can offer the rest behind an (i).
 */
export function shortLine(text: string, max = 64): { short: string; truncated: boolean } {
  const full = text.trim();
  const m = /^(.+?[.!?])(?:\s|$)/.exec(full);
  let short = m ? m[1] : full;
  let truncated = short.length < full.length;
  if (short.length > max) {
    truncated = true;
    const cut = short.slice(0, max - 1);
    const sp = cut.lastIndexOf(" ");
    short = `${(sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s,;:·—-]+$/, "")}…`;
  } else {
    short = short.replace(/[.]$/, "");
  }
  return { short, truncated };
}
