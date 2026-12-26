export function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** Locale is pinned so prerendered markup matches whatever locale the browser happens to use. */
export function formatCount(n: number) {
  return n.toLocaleString('en-US');
}
