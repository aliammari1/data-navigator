// ─── Theme resolver ───────────────────────────────────────────────────────────
//
// Chart options are BUILT on the main thread, then serialized to a Web Worker
// (OffscreenCanvas) for rendering. A worker has no DOM, so theme colors MUST be
// resolved to canvas-safe rgb/rgba strings HERE, before serialization — never in
// the worker. We resolve each CSS custom property through a hidden probe element
// (`getComputedStyle().color` reliably yields an `rgb()`/`rgba()` string even for
// `oklch()` source values, which some canvas backends reject).

/** Dark Catppuccin fallbacks — only used when no DOM is available (SSR). */
const FALLBACK = {
  tooltipBg: "#1e1e2e",
  tooltipBorder: "rgba(255,255,255,0.10)",
  tooltipText: "#cdd6f4",
  axisDim: "#6c7086",
  axisFg: "#cdd6f4",
  splitLine: "rgba(255,255,255,0.08)",
  pieBorder: "#0f1117",
  legendText: "#a6adc8",
  success: "#10b981",
  danger: "#ef4444",
  warning: "#f59e0b",
  primary: "#89b4fa",
  ai: "#a78bfa",
  neutralBar: "#313244",
} as const;

export interface ChartTheme {
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  axisDim: string;
  axisFg: string;
  splitLine: string;
  pieBorder: string;
  legendText: string;
  success: string;
  danger: string;
  warning: string;
  primary: string;
  ai: string;
  neutralBar: string;
}

let colorCanvasCtx: CanvasRenderingContext2D | null | undefined;

function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (colorCanvasCtx !== undefined) return colorCanvasCtx;
  if (typeof document === "undefined") {
    colorCanvasCtx = null;
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  colorCanvasCtx = canvas.getContext("2d", { willReadFrequently: true });
  return colorCanvasCtx;
}

/**
 * Normalize any CSS Color 4 string (oklch, color-mix, space-separated rgb, etc.)
 * into a comma-separated `rgb()`/`rgba()` string accepted by WebKit and Chromium
 * OffscreenCanvas `addColorStop`.
 */
function toCanvasRgba(cssColor: string, fallback: string): string {
  const ctx = getColorCanvasCtx();
  if (!ctx) return fallback;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = fallback;
  ctx.fillStyle = cssColor;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  if (a === 255) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`;
}

function resolveCssColor(value: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;color:${value}`;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved ? toCanvasRgba(resolved, fallback) : fallback;
}

/**
 * Re-express a resolved `rgb()`/`rgba()` color at a new alpha. Used for canvas
 * gradient stops (ECharts area fills) that need a translucent variant of a
 * theme-resolved hue. Falls back to the input string if it can't be parsed.
 */
export function withAlpha(color: string, alpha: number): string {
  const m = color.match(/^rgba?\(([^)]+)\)$/i);
  if (!m) return color;
  const parts = m[1]
    .trim()
    .split(/[\s,/]+/)
    .filter(Boolean);
  if (parts.length < 3) return color;
  return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
}

let cachedThemeKey: string | null = null;
let cachedChartTheme: ChartTheme | null = null;

function getDocumentThemeKey(): string {
  if (typeof document === "undefined") return "ssr";
  const el = document.documentElement;
  return `${el.className}|${el.getAttribute("data-theme") ?? ""}|${el.style.colorScheme ?? ""}`;
}

/**
 * Snapshot the active theme into canvas-safe rgb/rgba strings. Call ONCE at the
 * top of each builder (it touches the DOM, so avoid calling it per-series).
 * Caches the resolved theme keyed by DOM theme attributes so repeated chart builds
 * do not cause layout/style recalc thrashing.
 */
export function chartTheme(): ChartTheme {
  const key = getDocumentThemeKey();
  if (cachedChartTheme && cachedThemeKey === key) {
    return cachedChartTheme;
  }
  const v = (name: string, fb: string) => resolveCssColor(`var(${name})`, fb);
  const border = v("--border", FALLBACK.tooltipBorder);
  const resolved: ChartTheme = {
    tooltipBg: v("--popover", FALLBACK.tooltipBg),
    tooltipBorder: border,
    tooltipText: v("--popover-foreground", FALLBACK.tooltipText),
    axisDim: v("--muted-foreground", FALLBACK.axisDim),
    axisFg: v("--foreground", FALLBACK.axisFg),
    splitLine: border,
    pieBorder: v("--card", FALLBACK.pieBorder),
    legendText: v("--muted-foreground", FALLBACK.legendText),
    // Semantic data colors — keep their MEANING but pull from tokens so each
    // theme can tune the exact hue for contrast on its own background.
    success: v("--success", FALLBACK.success),
    danger: v("--destructive", FALLBACK.danger),
    warning: v("--warning", FALLBACK.warning),
    primary: v("--primary", FALLBACK.primary),
    ai: v("--ai", FALLBACK.ai),
    neutralBar: v("--muted-foreground", FALLBACK.neutralBar),
  };
  cachedThemeKey = key;
  cachedChartTheme = resolved;
  return resolved;
}

/**
 * Re-tint an already-built option when the theme flips.
 *
 * The telecom chart builders run on the main thread and resolve theme colors at
 * build time. But the React components that call them `useMemo` the option with
 * data-only deps, so a theme change does NOT rebuild the option — the chart keeps
 * the previous theme's colors. `<EChart>` calls this on a theme flip to swap any
 * color string that came from the OLD `ChartTheme` for the matching color in the
 * NEW one (including `rgba()` alpha variants used by gradient stops), producing a
 * fresh option object the worker re-renders via `setOption`.
 *
 * Color-string identity is the matching key: builders only ever emit theme colors
 * via the `ChartTheme` values (or `withAlpha` of them), so a value-equality swap
 * is exact for chrome + semantic-data colors. Config-sourced hues (STATUS_COLORS,
 * CANAL_CONFIG, caller-provided `color`) don't match the palette and pass through
 * untouched — which is correct, they're theme-independent on purpose.
 */
export function retintOption(option: unknown, from: ChartTheme, to: ChartTheme): unknown {
  // Build a string→string substitution map: every `from` palette value (and its
  // rgba alpha variants seen in the option) maps to the matching `to` value.
  const swap = new Map<string, string>();
  for (const key of Object.keys(from) as (keyof ChartTheme)[]) {
    if (from[key] !== to[key]) swap.set(from[key], to[key]);
  }

  const remapColor = (value: string): string => {
    const direct = swap.get(value);
    if (direct !== undefined) return direct;
    // Alpha variant: match on the rgb channels, preserve the original alpha.
    const m = value.match(/^rgba?\(([^,]+),([^,]+),([^,)]+)(?:,\s*([\d.]+))?\)$/i);
    if (!m) return value;
    const baseRgb = `rgb(${m[1].trim()}, ${m[2].trim()}, ${m[3].trim()})`;
    const swapped = swap.get(baseRgb);
    if (swapped === undefined) return value;
    const alpha = m[4];
    return alpha === undefined ? swapped : withAlpha(swapped, Number(alpha));
  };

  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return remapColor(node);
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") {
      const next: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(node as Record<string, unknown>)) {
        // Functions (formatters/label callbacks) can't be cloned to the worker
        // and carry no theme color — keep the reference as-is.
        next[k] = typeof val === "function" ? val : walk(val);
      }
      return next;
    }
    return node;
  };

  return walk(option);
}
