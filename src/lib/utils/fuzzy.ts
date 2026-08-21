/** Subsequence fuzzy match score. Returns -1 when `query` does not match `text`. */
export function fuzzyScore(query: string, text: string): number {
  if (query.length === 0) return 0;
  const haystack = text.toLowerCase();
  const needle = query.toLowerCase();
  if (haystack.includes(needle)) {
    // direct substring: rank by earliness and brevity
    return (
      1000 -
      haystack.indexOf(needle) * 2 -
      Math.max(0, haystack.length - needle.length)
    );
  }
  let score = 0;
  let hayIndex = 0;
  let streak = 0;
  for (const char of needle) {
    const found = haystack.indexOf(char, hayIndex);
    if (found === -1) return -1;
    streak = found === hayIndex ? streak + 1 : 0;
    score += 10 - Math.min(9, found - hayIndex) + streak * 3;
    const previous = haystack[found - 1] ?? "";
    if (found === 0 || /[\s/._-]/.test(previous)) score += 8;
    hayIndex = found + 1;
  }
  return score;
}

export function fuzzyFilter<T>(
  items: T[],
  query: string,
  keyOf: (item: T) => string,
): T[] {
  const trimmed = query.trim();
  if (trimmed === "") return items;
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const score = fuzzyScore(trimmed, keyOf(item));
    if (score >= 0) scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.item);
}
