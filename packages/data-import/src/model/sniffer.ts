/**
 * Sniffs the delimiter of a delimited text sample by analyzing candidate separators.
 * Supported candidates: pipe (|), tab (\t), semicolon (;), comma (,).
 * This ensures files like pipe-delimited datasets (e.g. telecom daily transactions)
 * are properly parsed with all columns rather than falling back to DuckDB's
 * default comma/tab auto-detection which fails on pipe-separated files.
 */
export function sniffDelimiterFromText(sampleText: string): string | undefined {
  const lines = sampleText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 20);

  if (lines.length === 0) return undefined;

  const candidates = [",", "\t", "|", ";"];
  let bestCandidate: string | undefined;
  let bestScore = -1;

  for (const candidate of candidates) {
    const lineCounts = lines.map((line) => {
      let count = 0;
      let pos = 0;
      while ((pos = line.indexOf(candidate, pos)) !== -1) {
        count++;
        pos += candidate.length;
      }
      return count;
    });

    const sorted = [...lineCounts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    if (median === 0) continue;

    if (lines.length === 1) {
      if (median > bestScore) {
        bestScore = median;
        bestCandidate = candidate;
      }
      continue;
    }

    const allowedDelta = Math.max(1, Math.floor(median * 0.15));
    const matchingLines = lineCounts.filter((cnt) => Math.abs(cnt - median) <= allowedDelta).length;
    const consistency = matchingLines / lineCounts.length;

    // A valid delimiter must be consistent across rows (at least 70% matching count within tolerance)
    if (consistency >= 0.7) {
      const score = median * consistency;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }
  }

  return bestCandidate;
}
