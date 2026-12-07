/**
 * Offline chart export + clipboard helpers for the formulator chart surface.
 */

import Papa from "papaparse";
import type { ECharts } from "./echarts-core.js";

/** Live ECharts instance (as returned by `ReactEChartsCore.getEchartsInstance()`). */
export type EChartsInstance = ECharts;

/** Getter the caller wires to the main-thread fallback instance ref. */
export type EChartsInstanceGetter = () => EChartsInstance | null;

const PNG_PIXEL_RATIO = 2;
const FALLBACK_BACKGROUND = "#ffffff";
const IMAGE_MIME = "image/png";
const UTF8_BOM = "\uFEFF";

function resolveCardBackground(): string {
  if (typeof document === "undefined") return FALLBACK_BACKGROUND;
  const probe = document.createElement("div");
  probe.style.backgroundColor = "var(--card)";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).backgroundColor;
  probe.remove();
  if (!resolved || resolved === "rgba(0, 0, 0, 0)" || resolved === "transparent") {
    return FALLBACK_BACKGROUND;
  }
  return resolved;
}

/**
 * Build a PNG data URL from the fallback ECharts instance, or `null` when the
 * instance isn't reachable.
 */
export function buildChartPngDataUrl(getInstance: EChartsInstanceGetter): string | null {
  const chart = getInstance();
  if (!chart) return null;
  return chart.getDataURL({
    type: "png",
    pixelRatio: PNG_PIXEL_RATIO,
    backgroundColor: resolveCardBackground(),
  });
}

function triggerDownload(href: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.click();
}

function withExtension(filename: string, ext: string): string {
  const lower = filename.toLowerCase();
  return lower.endsWith(`.${ext}`) ? filename : `${filename}.${ext}`;
}

/**
 * Download the chart as a PNG. Returns `false` when the fallback instance isn't reachable.
 */
export function exportChartPng(getInstance: EChartsInstanceGetter, filename: string): boolean {
  const dataUrl = buildChartPngDataUrl(getInstance);
  if (!dataUrl) return false;
  triggerDownload(dataUrl, withExtension(filename, "png"));
  return true;
}

type ClipboardBridge = { writeImage(dataUrl: string): Promise<void> };

function clipboardBridge(): ClipboardBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { electronClipboard?: ClipboardBridge }).electronClipboard ?? null;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, commaIndex);
  const base64 = dataUrl.slice(commaIndex + 1);
  const mime = /data:([^;]+)/.exec(meta)?.[1] ?? IMAGE_MIME;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function copyImageDataUrl(dataUrl: string): Promise<void> {
  const bridge = clipboardBridge();
  if (bridge) {
    await bridge.writeImage(dataUrl);
    return;
  }

  const canUseAsyncClipboard =
    typeof navigator !== "undefined" &&
    !!navigator.clipboard &&
    typeof navigator.clipboard.write === "function" &&
    typeof ClipboardItem !== "undefined";

  if (canUseAsyncClipboard) {
    const blob = dataUrlToBlob(dataUrl);
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    return;
  }

  throw new Error("Copie d'image disponible uniquement dans l'application de bureau.");
}

/**
 * Copy the chart to the clipboard as a PNG.
 */
export async function copyChartPng(getInstance: EChartsInstanceGetter): Promise<void> {
  const dataUrl = buildChartPngDataUrl(getInstance);
  if (!dataUrl) {
    throw new Error("Aucun graphique à copier — rendu hors-écran actif.");
  }
  await copyImageDataUrl(dataUrl);
}

function collectHeaders(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  return headers;
}

function formatCell(value: unknown): unknown {
  if (value === null || value === undefined) return "";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Encode rows to an RFC-4180 CSV string (CRLF line terminators, header from the
 * union of row keys). Pure — no BOM, no side effects. Returns `""` for no rows.
 */
export function encodeRowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = collectHeaders(rows);
  const data = rows.map((row) => headers.map((header) => formatCell(row[header])));
  return Papa.unparse({ fields: headers, data }, { newline: "\r\n" });
}

/**
 * Download rows as a CSV file with UTF-8 BOM.
 */
export function exportRowsCsv(rows: Record<string, unknown>[], filename: string): void {
  const csv = encodeRowsToCsv(rows);
  const blob = new Blob([UTF8_BOM + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, withExtension(filename, "csv"));
  URL.revokeObjectURL(url);
}
