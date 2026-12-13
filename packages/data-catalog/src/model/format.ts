export { formatBytes } from "@dn/core";

const cellNumber = new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 21 });
const fillRate = new Intl.NumberFormat("fr-FR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Format numeric cells without coercing text identifiers or rounding to three decimals. */
export function formatCellNumber(value: number | bigint, column = ""): string {
  if (
    (/(?:^|_)(?:id|msisdn|imsi|imei)(?:_|$)/i.test(column) || /[a-z]Id$/.test(column)) &&
    (typeof value === "bigint" || Number.isInteger(value))
  ) {
    return String(value);
  }
  return cellNumber.format(value);
}

/** No observations means no measured rate, even when the null count is zero. */
export function formatFillRate(missing: number, total: number): string {
  if (total <= 0) {
    return "—";
  }
  if (missing > 0 && missing * 1000 < total) {
    return ">99,9\u00a0%";
  }
  if (missing < total && (total - missing) * 1000 < total) {
    return "<0,1\u00a0%";
  }
  return fillRate.format(Math.max(0, 1 - missing / total));
}

export function formatAge(d: Date): string {
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return "à l’instant";
  if (sec < 3600) return `il y a ${Math.floor(sec / 60)} min`;
  if (sec < 86400) return `il y a ${Math.floor(sec / 3600)} h`;
  if (sec < 86400 * 7) return `il y a ${Math.floor(sec / 86400)} j`;
  return d.toLocaleDateString("fr-FR");
}

export function qualityColor(q: number): string {
  if (q >= 0.9) return "#22c55e";
  if (q >= 0.7) return "#f59e0b";
  return "#ef4444";
}

/** Palette offered by the folder "Set color" submenu. */
export const FOLDER_COLORS: { name: string; value: string }[] = [
  { name: "Bleu", value: "#1E40AF" },
  { name: "Indigo", value: "#6366f1" },
  { name: "Vert", value: "#22c55e" },
  { name: "Ambre", value: "#f59e0b" },
  { name: "Rouge", value: "#ef4444" },
  { name: "Violet", value: "#a855f7" },
  { name: "Cyan", value: "#06b6d4" },
  { name: "Rose", value: "#ec4899" },
];
