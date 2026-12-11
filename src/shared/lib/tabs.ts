/** Arrow keys on a tab list: Left/Right move by one and wrap; Home/End jump. Returns the same index for other keys. */
export function nextTab(index: number, count: number, key: string): number {
  if (count <= 0) return 0;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return index;
}
