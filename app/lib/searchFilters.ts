/** Quote ids `start` up to, but not including, `end` belong to one episode of `season`. */
export interface EpisodeRange {
  season: number;
  start: number;
  end: number;
}

/** Sorted ids stored as gaps, which keeps the files small. */
export function encodeIds(ids: number[]): number[] {
  return ids.map((id, index) => id - (ids[index - 1] ?? 0));
}

export function decodeIds(gaps: number[]): number[] {
  let id = 0;
  return gaps.map((gap) => (id += gap));
}

/** Ranges are contiguous and in id order, so the season of an id is a binary search away. */
function seasonOf(id: number, ranges: EpisodeRange[]): number {
  let low = 0;
  let high = ranges.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (id < ranges[middle]!.end) high = middle;
    else low = middle + 1;
  }
  return ranges[low]!.season;
}

export function filterBySeason(ids: number[], ranges: EpisodeRange[], season: number): number[] {
  return ids.filter((id) => seasonOf(id, ranges) === season);
}

export function countBySeason(ids: number[], ranges: EpisodeRange[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const id of ids) {
    const season = seasonOf(id, ranges);
    counts[season] = (counts[season] ?? 0) + 1;
  }
  return counts;
}
