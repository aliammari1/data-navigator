/**
 * Sniffs common delimiters (, ; \t |) from a sample text buffer.
 */
export function sniffDelimiter(sampleText: string): string {
  const delimiters = [",", "\t", ";", "|"];
  const lines = sampleText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (lines.length === 0) return ",";

  let bestDelimiter = ",";
  let maxConsistentCount = 0;

  for (const delim of delimiters) {
    const counts = lines.map((line) => line.split(delim).length - 1);
    const firstCount = counts[0];
    const isConsistent = counts.every((c) => c === firstCount && c > 0);

    if (isConsistent && firstCount > maxConsistentCount) {
      maxConsistentCount = firstCount;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}
