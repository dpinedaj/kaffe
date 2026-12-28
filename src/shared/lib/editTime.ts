/**
 * Edit times for stored lists (coffees, Library plans, green lots, cuppings), so a merge of two devices can
 * keep the later edit. The save functions call `stampEdits`, so every screen that edits an item gets it.
 */

/** JSON with sorted keys and without `skip`: equal content gives equal text. */
export function contentText(value: unknown, skip: readonly string[] = []): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map((k) => [k, sort(o[k])]));
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) return JSON.stringify(sort(value)) ?? "";
  const top = { ...(value as Record<string, unknown>) };
  for (const k of skip) delete top[k];
  return JSON.stringify(sort(top));
}

/**
 * The list about to be saved, with `updatedAt` set on the items whose content differs from the stored copy.
 * An unchanged item keeps the time it had (none, for data from before edit times), also when the caller's
 * copy in memory lacks it. A new item is not an edit. `ignore` names fields that are not edits of the item.
 * `read` brings a stored item to the shape the app loads, so that loading old data is not an edit.
 */
export function stampEdits<T extends { id: string; updatedAt?: string }>(
  stored: readonly unknown[],
  next: T[],
  read: (raw: unknown) => T | null,
  ignore: readonly string[] = [],
  now: number = Date.now(),
): T[] {
  const before = new Map<string, T>();
  for (const raw of stored) {
    const item = raw && typeof raw === "object" ? read(raw) : null;
    if (item) before.set(item.id, item);
  }
  const skip = [...ignore, "updatedAt"];
  return next.map((item) => {
    const old = before.get(item.id);
    if (!old) return item;
    const was = old.updatedAt ? Date.parse(old.updatedAt) || 0 : 0;
    if (contentText(read(item) ?? item, skip) === contentText(old, skip)) {
      const has = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
      return was > has ? { ...item, updatedAt: old.updatedAt } : item;
    }
    // Always later than the version being edited, even if it came from a device whose clock runs ahead.
    return { ...item, updatedAt: new Date(Math.max(now, was + 1)).toISOString() };
  });
}

/** The stored list under `key`, or empty when there is none or it cannot be read. */
export function storedList(key: string): unknown[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
