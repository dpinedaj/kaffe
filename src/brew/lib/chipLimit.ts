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
