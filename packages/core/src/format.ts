/**
 * Canonical formatting helpers shared across features.
 */

const fractionalSize = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const wholeSize = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Human-readable byte size (e.g. `1,4 GB`). Returns `—` for unknown/invalid values. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  const exponent = Math.min(
    units.length - 1,
    Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024))),
  );
  const value = bytes / 1024 ** exponent;
  const formatter = value >= 100 || exponent === 0 ? wholeSize : fractionalSize;
  return `${formatter.format(value)} ${units[exponent]}`;
}
