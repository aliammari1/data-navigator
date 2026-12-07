export function formatBytes(b: number): string {
  if (b === 0) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export function formatAge(d: Date): string {
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  if (sec < 86400 * 7) return `${Math.floor(sec / 86400)}d ago`;
  return d.toLocaleDateString();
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
