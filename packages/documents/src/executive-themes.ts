export type ExecutiveThemeId = "classic" | "navy" | "emerald" | "slate";

export interface ExecutiveThemeConfig {
  id: ExecutiveThemeId;
  label: string;
  bgClass: string;
  textClass: string;
  accentClass: string;
  badgeBg: string;
}

export const EXECUTIVE_THEMES: Record<ExecutiveThemeId, ExecutiveThemeConfig> = {
  classic: {
    id: "classic",
    label: "Classique Blanc",
    bgClass: "bg-white",
    textClass: "text-slate-900",
    accentClass: "text-orange-600",
    badgeBg: "bg-orange-100 text-orange-800",
  },
  navy: {
    id: "navy",
    label: "Bleu Marine",
    bgClass: "bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900",
    textClass: "text-white",
    accentClass: "text-sky-400",
    badgeBg: "bg-sky-950 text-sky-300 border border-sky-800",
  },
  emerald: {
    id: "emerald",
    label: "Sombre Émeraude",
    bgClass: "bg-gradient-to-br from-stone-950 via-emerald-950 to-stone-900",
    textClass: "text-emerald-50",
    accentClass: "text-emerald-400",
    badgeBg: "bg-emerald-950 text-emerald-300 border border-emerald-800",
  },
  slate: {
    id: "slate",
    label: "Ardoise Moderne",
    bgClass: "bg-gradient-to-br from-zinc-900 to-zinc-950",
    textClass: "text-zinc-100",
    accentClass: "text-amber-400",
    badgeBg: "bg-zinc-800 text-amber-300 border border-zinc-700",
  },
};
