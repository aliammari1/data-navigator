"use client";

/**
 * KRunner-style command resolver for the desktop Spotlight.
 *
 * `resolveCommands(query)` turns a free-text query into a ranked list of
 * actionable {@link CommandResult}s. It is a pure, synchronous, dependency-free
 * function: it reads live store state via `getState()` (never hooks) so it can be
 * called from any render path or event handler, and every result carries a
 * self-contained `run()` that performs the action through documented desktop
 * contracts (CustomEvents + store actions). No network, no async.
 *
 * Result families (mirrors a KRunner):
 *  - App launches            → "ouvrir <app>" (fuzzy over the app registry)
 *  - Moudir data questions   → "Demander à Moudir : « … »" (routed to the agent)
 *  - Appearance              → set wallpaper / set glass palette
 *  - Calculator              → inline math eval ("= 12 * 3")
 *  - Report export           → "Exporter le rapport"
 *
 * The Spotlight integration consumes the returned list, renders each item with
 * {@link CommandResultCard}, and calls `result.run()` on Enter / click.
 */

import type { LucideIcon } from "lucide-react";
import {
  AppWindow,
  Calculator,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Palette,
  Presentation,
  Sparkles,
} from "lucide-react";
import type { HostedDesktopApp } from "../hosted-app.js";
import {
  type DesktopState,
  GLASS_PALETTES,
  type GlassPaletteId,
  WALLPAPERS,
  type WallpaperId,
} from "../store/desktop-store.js";

/** Coarse grouping so the integration can section / icon-tint results. */
export type CommandKind =
  | "app"
  | "moudir"
  | "wallpaper"
  | "palette"
  | "math"
  | "export"
  | "window"
  | "file";

/** A single resolved, runnable command surfaced in the Spotlight list. */
export interface CommandResult {
  /** Stable id for React keys + de-duplication. */
  id: string;
  /** Family bucket (drives the trailing tag + accent in the card). */
  kind: CommandKind;
  /** Primary label (French). */
  title: string;
  /** Secondary muted line (French). Optional. */
  subtitle?: string;
  /** Lucide icon component to render on the left. */
  icon: LucideIcon;
  /**
   * Optional accent hue (0-360) for the icon tint. Falls back to a per-kind
   * default in the card when omitted (e.g. app launches reuse the app hue).
   */
  hue?: number;
  /** Relevance score (higher = better). Results are returned sorted desc. */
  score: number;
  /** Perform the command. Self-contained; safe to call from a click handler. */
  run: () => void;
}

// ─── Event helpers (documented desktop contracts) ───────────────────────────

function openAppEvent(appId: string, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("desktop:open-app", {
      detail: props ? { appId, props } : { appId },
    }),
  );
}

export interface ResolveCommandsOptions {
  openApp?: (appId: string, options?: { props?: Record<string, unknown> }) => unknown;
}

/** Live services the resolver reads; bound by the host so no store or registry is imported here. */
export interface CommandsHost {
  launcherApps: readonly HostedDesktopApp[];
  isOnline(): boolean;
  /** Current desktop snapshot (read through `getState()`, never a hook). */
  getDesktopState(): DesktopState;
  /** Routes a question to the Moudir agent. */
  askMoudir(
    prompt: string,
    options: { openApp?: ResolveCommandsOptions["openApp"]; autoSend?: boolean },
  ): void;
}

// ─── Fuzzy matching ─────────────────────────────────────────────────────────

/**
 * Subsequence fuzzy score: 0 when `term` is not a subsequence of `text`,
 * otherwise a positive score that rewards contiguous runs, word-boundary
 * starts, and an exact prefix. Case-insensitive.
 */
function fuzzyScore(text: string, term: string): number {
  if (!term) return 1;
  const haystack = text.toLowerCase();
  const needle = term.toLowerCase();

  // Strong shortcuts.
  if (haystack === needle) return 1000;
  if (haystack.startsWith(needle)) return 600 + (needle.length / haystack.length) * 100;
  if (haystack.includes(needle)) return 300 + (needle.length / haystack.length) * 100;

  // Subsequence walk.
  let score = 0;
  let ti = 0;
  let lastMatch = -2;
  for (let ni = 0; ni < needle.length; ni++) {
    const ch = needle[ni];
    let found = -1;
    for (let j = ti; j < haystack.length; j++) {
      if (haystack[j] === ch) {
        found = j;
        break;
      }
    }
    if (found === -1) return 0; // not a subsequence
    score += 10;
    if (found === lastMatch + 1) score += 8; // contiguous run bonus
    if (found === 0 || haystack[found - 1] === " ") score += 6; // word start
    lastMatch = found;
    ti = found + 1;
  }
  return score;
}

// ─── Calculator ─────────────────────────────────────────────────────────────

/**
 * Evaluate a simple arithmetic expression. Supports + - * / % ( ) and decimals.
 * Returns null when the input is not a pure math expression (so it never fights
 * with text queries). No `eval`/`Function` — a tiny shunting-yard evaluator.
 */
export function tryEvalMath(input: string): number | null {
  const raw = input.trim().replace(/^=\s*/, "");
  if (!raw) return null;
  // Must look like math: digits + operators only (allow spaces, dot, parens).
  if (!/^[\d\s+\-*/%().]+$/.test(raw)) return null;
  if (!/\d/.test(raw)) return null;
  // Require at least one operator OR parens so a bare "5" is not "math noise".
  if (!/[+\-*/%()]/.test(raw)) return null;

  const tokens = raw.match(/\d+\.?\d*|\.\d+|[+\-*/%()]/g);
  if (!tokens) return null;

  const prec: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2 };
  const output: number[] = [];
  const ops: string[] = [];

  const apply = (op: string): boolean => {
    const b = output.pop();
    const a = output.pop();
    if (a === undefined || b === undefined) return false;
    switch (op) {
      case "+":
        output.push(a + b);
        break;
      case "-":
        output.push(a - b);
        break;
      case "*":
        output.push(a * b);
        break;
      case "/":
        if (b === 0) return false;
        output.push(a / b);
        break;
      case "%":
        if (b === 0) return false;
        output.push(a % b);
        break;
      default:
        return false;
    }
    return true;
  };

  let prevType: "num" | "op" | "open" | "close" | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^[\d.]/.test(t)) {
      const n = Number(t);
      if (!Number.isFinite(n)) return null;
      output.push(n);
      prevType = "num";
    } else if (t === "(") {
      ops.push(t);
      prevType = "open";
    } else if (t === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") {
        if (!apply(ops.pop() as string)) return null;
      }
      if (ops.pop() !== "(") return null; // unbalanced
      prevType = "close";
    } else {
      // Operator. Handle unary minus/plus at start or after an operator/open.
      if (
        (t === "-" || t === "+") &&
        (prevType === null || prevType === "op" || prevType === "open")
      ) {
        output.push(0); // turn unary into binary (0 - x / 0 + x)
      }
      while (ops.length && ops[ops.length - 1] !== "(" && prec[ops[ops.length - 1]] >= prec[t]) {
        if (!apply(ops.pop() as string)) return null;
      }
      ops.push(t);
      prevType = "op";
    }
  }
  while (ops.length) {
    const op = ops.pop() as string;
    if (op === "(") return null; // unbalanced
    if (!apply(op)) return null;
  }
  if (output.length !== 1) return null;
  const result = output[0];
  return Number.isFinite(result) ? result : null;
}

function formatNumber(n: number): string {
  // Trim float noise, then group thousands the French way.
  const rounded = Math.round(n * 1e10) / 1e10;
  return rounded.toLocaleString("fr-FR", { maximumFractionDigits: 10 });
}

// ─── Resolver ────────────────────────────────────────────────────────────────

const MAX_RESULTS = 8;

/**
 * Resolve a Spotlight query into a ranked list of runnable commands.
 *
 * Pure + synchronous. Reads live store snapshots via `getState()`. When `query`
 * is empty, returns a small set of pinned defaults (top apps + a Moudir hint).
 */
export function resolveCommands(
  query: string,
  host: CommandsHost,
  options?: ResolveCommandsOptions,
): CommandResult[] {
  const term = query.trim();
  const LAUNCHER_APPS = host.launcherApps;
  const askMoudir = (
    prompt: string,
    openApp?: ResolveCommandsOptions["openApp"],
    autoSend?: boolean,
  ) => host.askMoudir(prompt, { openApp, autoSend });
  const results: CommandResult[] = [];

  // 1) Calculator — highest priority when the query is pure math.
  const math = tryEvalMath(term);
  if (math !== null) {
    const value = formatNumber(math);
    results.push({
      id: "math",
      kind: "math",
      title: `= ${value}`,
      subtitle: "Copier le résultat",
      icon: Calculator,
      hue: 142,
      score: 10000,
      run: () => {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          navigator.clipboard.writeText(value).catch(() => {});
        }
      },
    });
  }

  // 2) App launches — fuzzy over the launcher registry.
  for (const app of LAUNCHER_APPS) {
    if (app.id === "collaboration" && !host.isOnline()) continue;
    const s = term ? Math.max(fuzzyScore(app.title, term), fuzzyScore(app.blurb, term)) : 0;
    if (term && s <= 0) continue;
    results.push({
      id: `app:${app.id}`,
      kind: "app",
      title: app.title,
      subtitle: app.blurb,
      icon: app.icon,
      hue: app.hue,
      // Apps rank just under exact-intent commands; empty query keeps order.
      score: term ? 2000 + s : 50 - LAUNCHER_APPS.indexOf(app),
      run: () => openAppEvent(app.id),
    });
  }

  // 3) Open Windows — switch to or restore an already open window.
  if (term) {
    const openWindows = host.getDesktopState().windows ?? [];
    for (const w of openWindows) {
      const title = w.title || w.appId;
      const s = Math.max(fuzzyScore(title, term), fuzzyScore(w.appId, term));
      if (s <= 0) continue;
      results.push({
        id: `window:${w.id}`,
        kind: "window",
        title,
        subtitle: w.minimized
          ? "Fenêtre minimisée · Cliquer pour afficher"
          : "Fenêtre active · Cliquer pour basculer",
        icon: AppWindow,
        hue: 212,
        score: 3500 + s,
        run: () => {
          const { focusWindow, restoreWindow } = host.getDesktopState();
          if (w.minimized) {
            restoreWindow(w.id);
          }
          focusWindow(w.id);
        },
      });
    }
  }

  // 3.5) Desktop Files — open documents, spreadsheets, presentations, and PDFs directly.
  if (term) {
    const state = host.getDesktopState() as unknown as {
      desktopFiles?: Array<{ id: string; name: string; kind: string }>;
      files?: Array<{ id: string; name: string; kind: string }>;
    };
    const desktopFiles = state.desktopFiles ?? state.files ?? [];
    for (const f of desktopFiles) {
      const s = Math.max(fuzzyScore(f.name, term), fuzzyScore(f.kind, term));
      if (s <= 0) continue;
      const icon =
        f.kind === "xlsx" || f.kind === "csv"
          ? FileSpreadsheet
          : f.kind === "pptx"
            ? Presentation
            : FileText;
      const hue =
        f.kind === "xlsx" || f.kind === "csv"
          ? 142
          : f.kind === "pptx"
            ? 28
            : f.kind === "pdf"
              ? 0
              : 212;
      results.push({
        id: `file:${f.id}`,
        kind: "file",
        title: f.name,
        subtitle: `Fichier ${f.kind.toUpperCase()} sur le bureau`,
        icon,
        hue,
        score: 2600 + s,
        run: () => {
          const targetApp = f.kind === "pdf" ? "pdf-viewer" : "document-editor";
          if (options?.openApp) {
            options.openApp(targetApp, { props: { fileId: f.id, file: f } });
          } else {
            openAppEvent(targetApp, { fileId: f.id, file: f });
          }
        },
      });
    }
  }

  // 4) Appearance — set wallpaper (matches "fond", "papier peint", or label).
  if (term && /fond|papier|wall|theme|thème|aube|encre|crépus|cr.pus|papier/i.test(term)) {
    const { setWallpaper } = host.getDesktopState();
    for (const wp of WALLPAPERS) {
      const s = Math.max(fuzzyScore(wp.label, term), fuzzyScore(`fond ${wp.label}`, term));
      if (s <= 0) continue;
      results.push({
        id: `wallpaper:${wp.id}`,
        kind: "wallpaper",
        title: `Fond d'écran : ${wp.label}`,
        subtitle: "Changer le papier peint du bureau",
        icon: ImageIcon,
        hue: 36,
        score: 1200 + s,
        run: () => setWallpaper(wp.id as WallpaperId),
      });
    }
  }

  // 5) Appearance — set glass palette (matches "palette", "couleur", or label).
  if (term && /palette|couleur|verre|glass|sable|p.che|peche|ambre/i.test(term)) {
    const { setGlassPalette } = host.getDesktopState();
    for (const gp of GLASS_PALETTES) {
      const s = Math.max(fuzzyScore(gp.label, term), fuzzyScore(`palette ${gp.label}`, term));
      if (s <= 0) continue;
      results.push({
        id: `palette:${gp.id}`,
        kind: "palette",
        title: `Palette : ${gp.label}`,
        subtitle: "Changer la teinte du verre dépoli",
        icon: Palette,
        hue: 286,
        score: 1200 + s,
        run: () => setGlassPalette(gp.id as GlassPaletteId),
      });
    }
  }

  // 7) Moudir AI resolution — for questions and conversational data queries,
  //    ranks at high priority (score 5000) so Enter immediately asks Moudir.
  //    Otherwise provides an ever-present fallback.
  if (term) {
    const isExplicitMoudir =
      /^(@moudir\s*:?|moudir\s*:?|\/moudir|\/ask|ia\s*:?|ai\s*:?|\?|>)\s*/i.test(term);
    const isQuestion =
      /^(quel|quelle|quels|quelles|comment|pourquoi|combien|est-ce|qui|où|ou|quand|analyse|résume|resume|explique|trouve|montre|donne|affiche|compare|calcule|prédit|predit)\b/i.test(
        term,
      ) || term.includes("?");
    const isMultiWord =
      term.split(/\s+/).length >= 3 && !/^(ouvrir|lancer|open|launch|run)\b/i.test(term);
    const isDataKeyword =
      /\b(churn|ventes|vente|revenu|chiffre|ca|kpi|anomalie|anomalies|transactions|transaction|télécom|telecom|dashboard|tableau|graphique|graphiques|données|donnees|data|taux|client|clients|croissance|perte)\b/i.test(
        term,
      );
    const isConversational = isExplicitMoudir || isQuestion || isMultiWord || isDataKeyword;

    const cleanedPrompt =
      term
        .replace(/^(@moudir\s*:?|moudir\s*:?|\/moudir|\/ask|ia\s*:?|ai\s*:?|\?|>)\s*/i, "")
        .trim() || term;

    const hasStrong = results.some((r) => r.score >= 2000);
    const moudirScore = isExplicitMoudir ? 15000 : isConversational ? 5000 : hasStrong ? 800 : 2500;

    // 1. Direct Ask (send immediately)
    results.push({
      id: "moudir",
      kind: "moudir",
      title: `Demander à Moudir : « ${cleanedPrompt} »`,
      subtitle: isConversational
        ? "Poser directement cette question à l'assistant IA Moudir"
        : "Poser une question sur vos données",
      icon: Sparkles,
      hue: 268,
      score: moudirScore,
      run: () => askMoudir(cleanedPrompt, options?.openApp),
    });

    // 2. Direct Write into Composer (open and populate textarea ready for user edit)
    results.push({
      id: "moudir-compose",
      kind: "moudir",
      title: `Rédiger dans Moudir : « ${cleanedPrompt} »`,
      subtitle: "Insérer dans le champ de saisie de Moudir pour modifier avant d'envoyer",
      icon: Sparkles,
      hue: 268,
      score: moudirScore - 10,
      run: () => askMoudir(cleanedPrompt, options?.openApp, false),
    });
  } else {
    // Empty query: gentle Moudir hint at the very bottom.
    results.push({
      id: "moudir-hint",
      kind: "moudir",
      title: "Demander à Moudir",
      subtitle: "Posez une question sur vos données",
      icon: Sparkles,
      hue: 268,
      score: 1,
      run: () => openAppEvent("moudir-chat"),
    });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, MAX_RESULTS);
}

/** Re-export the full registry list for integrations that want raw app data. */
