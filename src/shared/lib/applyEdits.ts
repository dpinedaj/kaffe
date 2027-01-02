/**
 * A form holds a copy of an item from when it was opened. Put only what the person changed in it over the item as it
 * is stored now, so that what another tab saved in the other fields stays.
 */
export function applyEdits<T extends object>(opened: T, edited: T, stored: T): T {
  const next = { ...stored };
  for (const key of new Set([...Object.keys(opened), ...Object.keys(edited)]) as Set<keyof T>) {
    if (JSON.stringify(opened[key]) !== JSON.stringify(edited[key])) next[key] = edited[key];
  }
  return next;
}
