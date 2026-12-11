export interface ChipLike {
  key: string;
  divider?: string;
}

/**
 * Wide screens wrap every recipe chip; past `max` the rest sit behind "See all". The selected recipe always stays
 * visible (it takes the last slot), and a section divider is kept only when a chip follows it.
 */
export function limitChips<T extends ChipLike>(items: T[], max: number, selectedKey?: string): T[] {
  const tabs = items.filter((i) => !i.divider);
  if (tabs.length <= max) return items;
  const keep = new Set(tabs.slice(0, max).map((i) => i.key));
  if (selectedKey && !keep.has(selectedKey) && tabs.some((i) => i.key === selectedKey)) {
    keep.delete(tabs[max - 1].key);
    keep.add(selectedKey);
  }
  const out: T[] = [];
  items.forEach((it, i) => {
    if (it.divider) {
      const next = items.slice(i + 1).find((x) => !x.divider);
      const nextDivider = items.slice(i + 1).findIndex((x) => x.divider);
      const run = nextDivider < 0 ? items.slice(i + 1) : items.slice(i + 1, i + 1 + nextDivider);
      if (next && run.some((x) => keep.has(x.key))) out.push(it);
    } else if (keep.has(it.key)) out.push(it);
  });
  return out;
}

/**
 * One row of chips: the indices (in order) that fit in `avail` px. When not all fit, room is kept for the "All" chip
 * (`moreW`), and the selected chip always stays visible, taking the last slot if it would have been cut.
 */
export function fitChips(widths: number[], avail: number, gap: number, moreW: number, selected = -1): { shown: number[]; cut: boolean } {
  const all = widths.map((_, i) => i);
  const total = widths.reduce((a, w) => a + w, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= avail) return { shown: all, cut: false };
  const room = avail - moreW - gap;
  let used = 0;
  let n = 0;
  while (n < widths.length && used + widths[n] + (n ? gap : 0) <= room) {
    used += widths[n] + (n ? gap : 0);
    n++;
  }
  let shown = all.slice(0, n);
  if (selected >= 0 && !shown.includes(selected)) {
    // Drop chips from the end until the selected one fits.
    while (shown.length > 0 && shown.reduce((a, i) => a + widths[i] + gap, 0) + widths[selected] > room) shown.pop();
    shown = [...shown, selected];
  }
  return { shown, cut: true };
}
