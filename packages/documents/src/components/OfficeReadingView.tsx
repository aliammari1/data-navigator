"use client";

/* biome-ignore-all lint/a11y/noNoninteractiveTabindex: The reading canvas implements page navigation and needs keyboard focus. */

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Database,
  Download,
  FilePenLine,
  LayoutGrid,
  ListTree,
  Minimize2,
  Play,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDocumentsHost } from "../host.js";
import { useReaderHistory, useStoredReaderView } from "../reader-view-state.js";
import { type ReaderPreset, ReaderViewControls } from "./ReaderViewControls.js";

export interface ReadingTableData {
  headers: string[];
  rows: string[][];
}

interface ReadingChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ReadingChartData {
  type: "bar" | "line" | "pie" | "doughnut" | "area";
  title?: string;
  categories: string[];
  series: ReadingChartSeries[];
}

export interface ReadingBlock {
  file: string;
  index: number;
  label: string;
  text: string;
  page: number;
  heading?: boolean;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  listType?: "bullet" | "number";
  box?: { left: number; top: number; width: number; height: number };
  fontSize?: number;
  color?: string;
  fill?: string;
  table?: ReadingTableData;
  chart?: ReadingChartData;
}

export interface ReadingImage {
  page: number;
  src: string;
  box?: { left: number; top: number; width: number; height: number };
}

const CHART_PALETTE = ["#4F46E5", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899"];

export function SvgSlideChart({
  chart,
  isFullscreen = false,
}: {
  chart: ReadingChartData;
  isFullscreen?: boolean;
}) {
  const { type, title, categories, series } = chart;
  const isDonutOrPie = type === "doughnut" || type === "pie";

  if (isDonutOrPie) {
    const s = series[0] || { name: "Valeurs", values: [] };
    const values = s.values;
    const total = values.reduce((sum, v) => sum + v, 0);
    const radius = isFullscreen ? 110 : 66;
    const innerRadius = type === "doughnut" ? (isFullscreen ? 65 : 40) : 0;
    const cx = isFullscreen ? 160 : 105;
    const cy = isFullscreen ? 140 : 95;

    let currentAngle = -Math.PI / 2;
    const slices = values.map((val, i) => {
      const sliceAngle = total > 0 ? (val / total) * (2 * Math.PI) : 0;
      const start = currentAngle;
      const end = currentAngle + sliceAngle;
      currentAngle = end;

      const x1 = cx + radius * Math.cos(start);
      const y1 = cy + radius * Math.sin(start);
      const x2 = cx + radius * Math.cos(end);
      const y2 = cy + radius * Math.sin(end);

      const ix1 = cx + innerRadius * Math.cos(end);
      const iy1 = cy + innerRadius * Math.sin(end);
      const ix2 = cx + innerRadius * Math.cos(start);
      const iy2 = cy + innerRadius * Math.sin(start);

      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const path =
        innerRadius > 0
          ? `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix2} ${iy2} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;

      const color = categories[i]?.toLowerCase().includes("succ")
        ? "#10B981"
        : categories[i]?.toLowerCase().includes("echec") ||
            categories[i]?.toLowerCase().includes("declined")
          ? "#EF4444"
          : categories[i]?.toLowerCase().includes("inst") ||
              categories[i]?.toLowerCase().includes("pend")
            ? "#F59E0B"
            : CHART_PALETTE[i % CHART_PALETTE.length];

      return {
        path,
        color,
        label: categories[i] || `Élément ${i + 1}`,
        value: val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
      };
    });

    return (
      <div className="flex h-full w-full flex-col justify-between overflow-hidden rounded-xs border border-slate-200 bg-white/95 p-2 shadow-xs select-none dark:border-slate-800 dark:bg-slate-900/95">
        {title && (
          <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
            {title}
          </div>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
          <svg
            viewBox={isFullscreen ? "0 0 320 280" : "0 0 210 190"}
            className="aspect-square h-full max-h-48 w-auto shrink-0"
          >
            {slices.map((slice, i) => (
              <path
                key={i}
                d={slice.path}
                fill={slice.color}
                className="transition-opacity hover:opacity-85"
              />
            ))}
            {type === "doughnut" && (
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                className="fill-slate-800 font-mono text-[11px] font-bold dark:fill-slate-100"
              >
                {new Intl.NumberFormat("fr-TN").format(total)}
              </text>
            )}
          </svg>
          <div className="flex max-h-44 flex-1 flex-col gap-1.5 overflow-y-auto text-[11px]">
            {slices.slice(0, 8).map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate">
                  <span
                    className="size-2 shrink-0 rounded-xs"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate text-slate-700 dark:text-slate-300">{s.label}</span>
                </span>
                <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {s.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Line or Bar chart
  const numCats = Math.max(categories.length, 1);
  const allValues = series.flatMap((s) => s.values);
  const maxVal = Math.max(...allValues, 1);
  const chartW = 460;
  const chartH = 180;
  const padLeft = 40;
  const padBottom = 26;
  const plotW = chartW - padLeft - 10;
  const plotH = chartH - padBottom - 10;

  return (
    <div className="flex h-full w-full flex-col justify-between overflow-hidden rounded-xs border border-slate-200 bg-white/95 p-2 shadow-xs select-none dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 dark:border-slate-800">
        <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
          {title || "Visualisation des Données"}
        </span>
        <div className="flex items-center gap-2">
          {series.map((s, i) => (
            <span
              key={i}
              className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground"
            >
              <span
                className="size-2 rounded-xs"
                style={{ backgroundColor: s.color || CHART_PALETTE[i % CHART_PALETTE.length] }}
              />
              <span className="max-w-[100px] truncate">{s.name}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="min-h-0 w-full flex-1 pt-1">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="h-full w-full"
          preserveAspectRatio="none"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
            const y = 10 + plotH * (1 - pct);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartW - 10}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                  strokeWidth="0.8"
                />
                <text
                  x={padLeft - 4}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[8px]"
                >
                  {new Intl.NumberFormat("fr-TN", { notation: "compact" }).format(
                    Math.round(maxVal * pct),
                  )}
                </text>
              </g>
            );
          })}

          {type === "bar" &&
            categories.map((cat, cIdx) => {
              const groupW = plotW / numCats;
              const barSlotW = groupW / series.length;
              const barW = Math.max(3, barSlotW * 0.75);

              return (
                <g key={cIdx}>
                  {series.map((s, sIdx) => {
                    const val = s.values[cIdx] ?? 0;
                    const bH = Math.max(2, (val / maxVal) * plotH);
                    const bx = padLeft + cIdx * groupW + sIdx * barSlotW + (barSlotW - barW) / 2;
                    const by = 10 + plotH - bH;
                    const color = s.color || CHART_PALETTE[sIdx % CHART_PALETTE.length];
                    return (
                      <rect
                        key={sIdx}
                        x={bx}
                        y={by}
                        width={barW}
                        height={bH}
                        rx="2"
                        fill={color}
                        className="transition-all hover:brightness-110"
                      >
                        <title>{`${s.name} - ${cat}: ${new Intl.NumberFormat("fr-TN").format(val)}`}</title>
                      </rect>
                    );
                  })}
                  <text
                    x={padLeft + cIdx * groupW + groupW / 2}
                    y={chartH - 6}
                    textAnchor="middle"
                    className="truncate fill-slate-500 text-[8px] font-medium"
                  >
                    {cat.length > 8 ? `${cat.slice(0, 7)}…` : cat}
                  </text>
                </g>
              );
            })}

          {type === "line" &&
            series.map((s, sIdx) => {
              const color = s.color || CHART_PALETTE[sIdx % CHART_PALETTE.length];
              const points = categories
                .map((_, cIdx) => {
                  const val = s.values[cIdx] ?? 0;
                  const px = padLeft + (cIdx / Math.max(numCats - 1, 1)) * plotW;
                  const py = 10 + plotH - Math.max(2, (val / maxVal) * plotH);
                  return `${px},${py}`;
                })
                .join(" ");

              return (
                <g key={sIdx}>
                  <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
                  {categories.map((cat, cIdx) => {
                    const val = s.values[cIdx] ?? 0;
                    const px = padLeft + (cIdx / Math.max(numCats - 1, 1)) * plotW;
                    const py = 10 + plotH - Math.max(2, (val / maxVal) * plotH);
                    return (
                      <circle
                        key={cIdx}
                        cx={px}
                        cy={py}
                        r="3"
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      >
                        <title>{`${s.name} - ${cat}: ${new Intl.NumberFormat("fr-TN").format(val)}`}</title>
                      </circle>
                    );
                  })}
                </g>
              );
            })}
        </svg>
      </div>
    </div>
  );
}

interface OfficeReadingViewProps {
  kind: "docx" | "pptx";
  blocks: ReadingBlock[];
  pageCount?: number;
  images?: ReadingImage[];
  aspectRatio?: string;
  fileName?: string;
  onSwitchToEdit?: () => void;
  onSwitchToParams?: () => void;
  onDownload?: () => void;
}

function renderCellContent(cell: string) {
  return cell.trim();
}

function isNumericColumn(colIndex: number, rows: string[][]): boolean {
  if (!rows || rows.length === 0) return false;
  return rows.slice(0, 8).every((row) => {
    const val = row[colIndex]?.trim() ?? "";
    return (
      val === "" || /^[\d\s.,+-]+%?$/.test(val) || /^\d{1,2}:\d{2}$/.test(val) || /TND/i.test(val)
    );
  });
}

export function tableToChartData(table: ReadingTableData, label?: string): ReadingChartData | null {
  if (!table.rows || table.rows.length === 0 || !table.headers || table.headers.length < 2)
    return null;
  const categories = table.rows.slice(0, 10).map((r) => r[0]?.trim() || "");
  const numericColIndices: number[] = [];
  for (let c = 1; c < table.headers.length; c++) {
    if (isNumericColumn(c, table.rows)) {
      numericColIndices.push(c);
    }
  }
  if (numericColIndices.length === 0) return null;

  const series: ReadingChartSeries[] = numericColIndices.slice(0, 3).map((cIdx, sIdx) => ({
    name: table.headers[cIdx] || `Série ${sIdx + 1}`,
    values: table.rows.slice(0, 10).map((r) => {
      const val = parseFloat((r[cIdx] || "").replace(/[^\d.-]/g, ""));
      return Number.isFinite(val) ? val : 0;
    }),
    color: CHART_PALETTE[sIdx % CHART_PALETTE.length],
  }));

  const isDoughnut =
    series.length === 1 &&
    categories.length <= 6 &&
    (label?.toLowerCase().includes("statut") || table.headers[0]?.toLowerCase().includes("statut"));

  return {
    type: isDoughnut ? "doughnut" : "bar",
    title: label || "Visualisation du tableau",
    categories,
    series,
  };
}

export default function OfficeReadingView({
  kind,
  blocks,
  pageCount,
  images = [],
  aspectRatio,
  fileName,
  onSwitchToEdit,
  onSwitchToParams,
  onDownload,
}: OfficeReadingViewProps) {
  const host = useDocumentsHost();
  const readerRef = useRef<HTMLDivElement>(null);
  const viewKey = `${kind}:${fileName || "untitled"}`;
  const [page, setPage] = useStoredReaderView(`${viewKey}:page`, 0);
  const [zoom, setZoom] = useStoredReaderView(`${viewKey}:zoom`, 100);
  const [showOutline, setShowOutline] = useStoredReaderView(`${viewKey}:outline`, false);
  const [showThumbnails, setShowThumbnails] = useStoredReaderView(
    `${viewKey}:thumbnails`,
    kind === "pptx",
  );
  const [showSlideSorter, setShowSlideSorter] = useStoredReaderView(`${viewKey}:sorter`, false);
  const [focused, setFocused] = useStoredReaderView(`${viewKey}:focus`, false);
  const [preset, setPreset] = useStoredReaderView<ReaderPreset>(`${viewKey}:preset`, "comfortable");
  const [thumbnailWidth, setThumbnailWidth] = useState(252);
  const thumbnailDrag = useRef<{ x: number; width: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [isFullscreenSlideshow, setIsFullscreenSlideshow] = useState(false);
  const [tableChartViews, setTableChartViews] = useState<Record<string, boolean>>({});
  const [thumbnailDensity, setThumbnailDensity] = useState<"compact" | "normal" | "large">(
    "normal",
  );
  const [hoveredSlide, setHoveredSlide] = useState<number | null>(null);
  const hoveredSlideAnchor = useRef<HTMLButtonElement>(null);
  const slidePreviewRef = useRef<HTMLDivElement>(null);
  const [scrubSlide, setScrubSlide] = useState<number | null>(null);
  const [pinnedSlide, setPinnedSlide] = useState<number | null>(null);
  const [jumpValue, setJumpValue] = useState("");
  const [readingRuler, setReadingRuler] = useState(false);
  const [readingLineTop, setReadingLineTop] = useState<number | null>(null);
  const [narrowReading, setNarrowReading] = useState(false);
  const [bookmarkedPages, setBookmarkedPages] = useState<number[]>([]);
  const [bookmarkedBlocks, setBookmarkedBlocks] = useState<
    Array<{ key: string; page: number; label: string }>
  >([]);
  const pendingBookmark = useRef<string | null>(null);
  const [activeHeadingKey, setActiveHeadingKey] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (hoveredSlide === null) return;

    const placePreview = () => {
      const anchor = hoveredSlideAnchor.current;
      const preview = slidePreviewRef.current;
      if (!anchor || !preview) return;

      const thumb = anchor.getBoundingClientRect();
      const card = preview.getBoundingClientRect();
      const gap = 12;
      const margin = 12;
      const right = thumb.right + gap;
      const left = thumb.left - card.width - gap;
      const preferredLeft = right + card.width + margin <= window.innerWidth ? right : left;
      preview.style.left = `${Math.max(margin, Math.min(preferredLeft, window.innerWidth - card.width - margin))}px`;
      preview.style.top = `${Math.max(margin, Math.min(thumb.top + thumb.height / 2 - card.height / 2, window.innerHeight - card.height - margin))}px`;
      preview.style.visibility = "visible";
    };

    placePreview();
    window.addEventListener("resize", placePreview);
    window.addEventListener("scroll", placePreview, true);
    return () => {
      window.removeEventListener("resize", placePreview);
      window.removeEventListener("scroll", placePreview, true);
    };
  }, [hoveredSlide]);

  const pages = Math.max(
    1,
    pageCount ?? 1,
    ...blocks.map((block) => block.page),
    ...images.map((item) => item.page),
  );
  const current = Math.min(page, pages - 1);
  const history = useReaderHistory(viewKey, current, setPage);

  const pageLabel = kind === "docx" ? "Page" : "Diapositive";
  const visible = blocks.filter((block) => block.page === current + 1);
  const visibleImages = images.filter((item) => item.page === current + 1);

  // Document metrics for Office status bar
  const stats = useMemo(() => {
    let words = 0;
    let chars = 0;
    for (const b of blocks) {
      if (b.text) {
        chars += b.text.length;
        words += b.text.trim().split(/\s+/).filter(Boolean).length;
      }
    }
    return { words, chars };
  }, [blocks]);

  // Headings outline
  const headings = useMemo(() => {
    return blocks.filter((b) => b.heading);
  }, [blocks]);
  const headingForPage =
    headings.find((heading) => heading.page === current + 1) ??
    [...headings].reverse().find((heading) => heading.page < current + 1);
  const currentHeading =
    headings.find(
      (heading) =>
        heading.page === current + 1 && `${heading.file}:${heading.index}` === activeHeadingKey,
    ) ?? headingForPage;
  const currentSection = currentHeading?.text.trim() || "Document";
  const savedPageLabel = (savedPage: number) => {
    const heading = [...headings].reverse().find((item) => item.page <= savedPage);
    return `Page ${savedPage} · ${heading?.text.trim() || "Document"}`;
  };
  const toggleBlockBookmark = (block: ReadingBlock) => {
    const key = `${block.file}:${block.index}`;
    setBookmarkedBlocks((saved) =>
      saved.some((item) => item.key === key)
        ? saved.filter((item) => item.key !== key)
        : [
            ...saved,
            { key, page: block.page, label: block.text.trim().slice(0, 45) || block.label },
          ],
    );
  };

  useEffect(() => {
    const key = pendingBookmark.current;
    if (!key) return;
    if (bookmarkedBlocks.find((saved) => saved.key === key)?.page !== current + 1) return;
    const target = Array.from(
      readerRef.current?.querySelectorAll<HTMLElement>("[data-bookmark-target]") ?? [],
    ).find((node) => node.dataset.bookmarkTarget === key);
    if (target) {
      target.scrollIntoView?.({ block: "center" });
      pendingBookmark.current = null;
    }
  }, [current, bookmarkedBlocks]);

  const followHeadingOnScroll = (container: HTMLElement) => {
    const headingNodes = Array.from(
      container.querySelectorAll<HTMLElement>("[data-outline-heading]"),
    );
    let closest: HTMLElement | undefined;
    for (const node of headingNodes) {
      if (node.getBoundingClientRect().top <= container.getBoundingClientRect().top + 140)
        closest = node;
    }
    if (closest?.dataset.outlineHeading) setActiveHeadingKey(closest.dataset.outlineHeading);
  };

  // Search matching
  const matchingBlocks = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return blocks.filter((b) => b.text.toLowerCase().includes(q));
  }, [blocks, searchQuery]);

  // Slideshow and presentation keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!isFullscreenSlideshow && (!target || !readerRef.current?.contains(target))) return;
      if (
        target?.closest(
          "button, a, input, textarea, select, [role='button'], [role='separator'], [contenteditable='true']",
        )
      )
        return;
      if (
        e.key === "ArrowRight" ||
        e.key === "PageDown" ||
        (e.key === " " && isFullscreenSlideshow)
      ) {
        e.preventDefault();
        setPage((p) => Math.min(pages - 1, p + 1));
      } else if (
        e.key === "ArrowLeft" ||
        e.key === "PageUp" ||
        (e.key === "Backspace" && isFullscreenSlideshow)
      ) {
        e.preventDefault();
        setPage((p) => Math.max(0, p - 1));
      } else if (e.key === "Home" && (kind === "pptx" || isFullscreenSlideshow)) {
        e.preventDefault();
        setPage(0);
      } else if (e.key === "End" && (kind === "pptx" || isFullscreenSlideshow)) {
        e.preventDefault();
        setPage(pages - 1);
      } else if (e.key === "F5" && kind === "pptx") {
        e.preventDefault();
        setIsFullscreenSlideshow((v) => !v);
      } else if (e.key === "Escape" && isFullscreenSlideshow) {
        setIsFullscreenSlideshow(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreenSlideshow, kind, pages, setPage]);

  // Handle printing
  const handlePrint = () => {
    if (typeof window !== "undefined") {
      host.print();
    }
  };

  const declaredRatio = aspectRatio ?? (kind === "pptx" ? "16 / 9" : undefined);

  return (
    <div
      ref={readerRef}
      data-office-reader=""
      data-view-preset={preset}
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#eef1f5] text-foreground dark:bg-[#252a32]"
    >
      {/* ── Office App Ribbon Header ── */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border bg-background px-4 py-2 text-xs shadow-xs dark:bg-[#20252c]">
        {/* Left: Office Brand & Document title */}
        <div className={`${focused ? "hidden" : "flex"} min-w-0 flex-1 items-center gap-3`}>
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-lg font-bold text-white ${kind === "docx" ? "bg-[#2857a6]" : "bg-[#c4492d]"}`}
          >
            {kind === "docx" ? "W" : "P"}
          </span>
          <span className="min-w-0 truncate text-sm font-semibold tracking-tight" title={fileName}>
            {fileName || (kind === "docx" ? "Document Word" : "Présentation PowerPoint")}
          </span>
          <Badge
            variant="outline"
            className="hidden border-border bg-muted/40 text-[10px] text-muted-foreground sm:inline-flex"
          >
            {kind === "docx" ? "DOCX · Microsoft Word" : "PPTX · Microsoft PowerPoint"}
          </Badge>
        </div>

        {/* Center: Primary Office Navigation & Zoom */}
        <div
          className={`${focused ? "hidden" : "flex"} order-3 w-full min-w-0 items-center justify-start gap-2 overflow-x-auto border-t border-border/70 pt-2 [scrollbar-width:thin]`}
        >
          {kind === "pptx" && (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 border border-[#c4492d]/20 bg-[#c4492d]/10 px-3 text-xs font-semibold text-[#aa341e] hover:bg-[#c4492d]/15 dark:text-orange-300"
              onClick={() => setIsFullscreenSlideshow(true)}
              title="Lancer le Diaporama (Plein écran)"
            >
              <Play className="size-3.5 fill-current" />
              <span className="hidden sm:inline">Diaporama</span>
            </Button>
          )}

          {kind === "pptx" && (
            <label className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
              <span className="sr-only">Aller à la diapositive</span>
              <input
                aria-label="Aller à la diapositive"
                type="number"
                min={1}
                max={pages}
                value={jumpValue}
                onChange={(event) => setJumpValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  const target = Number(jumpValue);
                  if (Number.isInteger(target) && target >= 1 && target <= pages) {
                    setPage(target - 1);
                    setShowSlideSorter(false);
                    event.currentTarget.blur();
                  }
                }}
                placeholder="#"
                className="h-8 w-12 rounded-md border border-border bg-background px-1.5 text-center tabular-nums text-foreground"
              />
            </label>
          )}

          {kind === "pptx" && (
            <Button
              size="sm"
              variant={pinnedSlide === current ? "secondary" : "ghost"}
              aria-label={
                pinnedSlide === current
                  ? `Retirer la diapositive ${current + 1} épinglée`
                  : `Épingler la diapositive ${current + 1}`
              }
              className="h-8 gap-1 px-2 text-xs"
              onClick={() => setPinnedSlide(pinnedSlide === current ? null : current)}
            >
              <Columns2 className="size-3.5" />
              Comparer
            </Button>
          )}

          {kind === "docx" && (
            <>
              <Button
                size="sm"
                variant={readingRuler ? "secondary" : "ghost"}
                aria-label={
                  readingRuler ? "Désactiver la règle de lecture" : "Activer la règle de lecture"
                }
                className="h-8 px-2 text-xs"
                onClick={() => setReadingRuler((value) => !value)}
              >
                Règle
              </Button>
              <Button
                size="sm"
                variant={narrowReading ? "secondary" : "ghost"}
                aria-label="Vue lecture étroite"
                aria-pressed={narrowReading}
                className="h-8 px-2 text-xs"
                onClick={() => {
                  setNarrowReading((value) => !value);
                  setShowOutline(false);
                }}
              >
                Lecture
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={
                  bookmarkedPages.includes(current + 1)
                    ? "Retirer le signet de cette page"
                    : "Ajouter un signet à cette page"
                }
                className="h-8 gap-1 px-2 text-xs"
                onClick={() =>
                  setBookmarkedPages((saved) =>
                    saved.includes(current + 1)
                      ? saved.filter((value) => value !== current + 1)
                      : [...saved, current + 1].sort((a, b) => a - b),
                  )
                }
              >
                <Bookmark className="size-3.5" /> Signet
              </Button>
            </>
          )}

          {kind === "pptx" && (
            <Button
              size="sm"
              variant={showSlideSorter ? "secondary" : "ghost"}
              aria-label="Vue d’ensemble des diapositives"
              aria-pressed={showSlideSorter}
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
              onClick={() => {
                setShowSlideSorter((value) => !value);
                setShowThumbnails(true);
              }}
            >
              <LayoutGrid className="size-3.5" />
              Vue d’ensemble
            </Button>
          )}

          <div className="flex shrink-0 items-center rounded-lg border border-border bg-background px-1 py-0.5">
            <Button
              size="sm"
              variant="ghost"
              aria-label={kind === "docx" ? "Page précédente" : "Diapositive précédente"}
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              className="h-7 w-7 p-0 text-foreground hover:bg-muted disabled:opacity-40"
            >
              ←
            </Button>
            <span className="min-w-24 px-1 text-center font-medium tabular-nums text-foreground text-[11px] sm:min-w-28 sm:text-xs">
              {pageLabel} {current + 1} / {pages}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={kind === "docx" ? "Page suivante" : "Diapositive suivante"}
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
              className="h-7 w-7 p-0 text-foreground hover:bg-muted disabled:opacity-40"
            >
              →
            </Button>
          </div>

          <div className="flex shrink-0 items-center rounded-lg border border-border bg-background px-1 py-0.5">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Zoom arrière"
              disabled={zoom <= 50}
              onClick={() => setZoom((value) => Math.max(50, value - 25))}
              className="h-7 w-7 p-0 text-foreground hover:bg-muted disabled:opacity-40"
            >
              −
            </Button>
            <span className="min-w-10 text-center tabular-nums text-muted-foreground text-[11px]">
              {zoom} %
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Zoom avant"
              disabled={zoom >= 200}
              onClick={() => setZoom((value) => Math.min(200, value + 25))}
              className="h-7 w-7 p-0 text-foreground hover:bg-muted disabled:opacity-40"
            >
              +
            </Button>
          </div>
        </div>

        {/* Right: Tools & Panels */}
        <div
          className={`${focused ? "hidden" : "flex"} max-w-full items-center gap-1 overflow-x-auto [scrollbar-width:thin]`}
        >
          {kind === "docx" && headings.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className={`h-7 px-2 text-xs text-foreground hover:bg-muted hover:text-foreground ${
                showOutline ? "bg-muted font-semibold" : ""
              }`}
              onClick={() => {
                setShowOutline((v) => !v);
              }}
              title="Plan du document"
              aria-label="Plan du document"
            >
              <ListTree className="size-3.5" />
              <span className="hidden md:inline">Plan</span>
            </Button>
          )}

          {kind === "pptx" && (
            <Button
              size="sm"
              variant="ghost"
              className={`h-7 px-2 text-xs text-foreground hover:bg-muted hover:text-foreground ${
                showThumbnails ? "bg-muted font-semibold" : ""
              }`}
              onClick={() => {
                setShowThumbnails((v) => !v);
                setShowSlideSorter(false);
              }}
              title="Miniatures des diapositives"
            >
              <SlidersHorizontal className="size-3.5" />
              <span className="hidden md:inline">Diapositives</span>
            </Button>
          )}

          {onSwitchToParams && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-foreground hover:bg-muted hover:text-foreground"
              onClick={onSwitchToParams}
              title="Paramètres du rapport"
            >
              <SlidersHorizontal className="size-3.5 mr-1" />
              <span className="hidden sm:inline">Paramètres</span>
            </Button>
          )}

          {onSwitchToEdit && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-foreground hover:bg-muted hover:text-foreground"
              onClick={onSwitchToEdit}
              aria-label="Modifier le texte"
              title={kind === "pptx" ? "Modifier les diapositives" : "Modifier le document"}
            >
              <FilePenLine className="size-3.5 mr-1" />
              <span>{kind === "pptx" ? "Modifier les diapositives" : "Modifier le document"}</span>
            </Button>
          )}

          {onDownload && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-foreground hover:bg-muted hover:text-foreground"
              onClick={onDownload}
            >
              <Download className="mr-1 size-3.5" />
              Télécharger
            </Button>
          )}

          <Button
            size="sm"
            variant="ghost"
            aria-label={
              kind === "pptx" ? "Rechercher dans les diapositives" : "Rechercher dans le document"
            }
            className="h-7 w-7 p-0 text-foreground hover:bg-muted hover:text-foreground"
            onClick={() => setShowSearch((v) => !v)}
            title={
              kind === "pptx" ? "Rechercher dans les diapositives" : "Rechercher dans le document"
            }
          >
            <Search className="size-3.5" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            aria-label="Imprimer le document"
            className="h-7 w-7 p-0 text-foreground hover:bg-muted hover:text-foreground"
            onClick={handlePrint}
            title="Imprimer"
          >
            <Printer className="size-3.5" />
          </Button>
        </div>
        <ReaderViewControls
          canBack={history.canBack}
          canForward={history.canForward}
          onBack={history.back}
          onForward={history.forward}
          focused={focused}
          onFocusChange={setFocused}
          preset={preset}
          onPresetChange={setPreset}
          shortcuts={
            kind === "pptx"
              ? [
                  { keys: "← →", label: "Changer de diapositive" },
                  { keys: "F5", label: "Diaporama" },
                ]
              : [{ keys: "← →", label: "Changer de page" }]
          }
        />
      </header>

      {/* ── Search Bar Drawer ── */}
      {showSearch && (
        <div className="flex items-center gap-2 border-b border-border/80 bg-background/95 px-4 py-1.5 shadow-xs backdrop-blur-xs">
          <Search className="size-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              kind === "pptx" ? "Rechercher dans les diapositives…" : "Rechercher dans le document…"
            }
            aria-label={
              kind === "pptx" ? "Rechercher dans les diapositives" : "Rechercher dans le document"
            }
            className="h-7 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
            autoFocus
          />
          {searchQuery && (
            <span className="text-muted-foreground text-xs font-mono">
              {matchingBlocks.length} occurrence{matchingBlocks.length !== 1 ? "s" : ""}
            </span>
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-label="Fermer la recherche"
            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery("");
            }}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {/* ── Main Workspace Body ── */}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden h-full">
        {/* Left Sidebar: Outline (Word) or Thumbnails (PPTX) */}
        {kind === "docx" && showOutline && !narrowReading && !focused && (
          <aside className="w-56 max-w-[42vw] shrink-0 overflow-y-auto border-r border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur-xs h-full lg:w-64">
            <div className="mb-2 flex items-center justify-between pb-1 border-b border-border/40">
              <span className="font-semibold text-xs text-foreground uppercase tracking-wider">
                Plan du document
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Fermer le plan du document"
                className="h-5 w-5 p-0"
                onClick={() => setShowOutline(false)}
              >
                <X className="size-3" />
              </Button>
            </div>
            <div className="space-y-1">
              {headings.map((h, i) => (
                <button
                  key={`heading-${i}`}
                  type="button"
                  onClick={() => setPage(h.page - 1)}
                  aria-current={h === currentHeading ? "location" : undefined}
                  className={`block w-full truncate rounded px-2 py-1 text-left text-xs transition-colors hover:bg-muted ${
                    h === currentHeading
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  {h.text}
                </button>
              ))}
            </div>
            {(bookmarkedPages.length > 0 || bookmarkedBlocks.length > 0) && (
              <div className="mt-5 border-t border-border pt-3">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Signets
                </div>
                {bookmarkedPages.map((savedPage) => (
                  <button
                    key={savedPage}
                    type="button"
                    className="block w-full truncate rounded px-2 py-1 text-left text-xs text-foreground hover:bg-muted"
                    onClick={() => setPage(savedPage - 1)}
                  >
                    {savedPageLabel(savedPage)}
                  </button>
                ))}
                {bookmarkedBlocks.map((saved) => (
                  <button
                    key={saved.key}
                    type="button"
                    className="block w-full truncate rounded px-2 py-1 text-left text-xs text-foreground hover:bg-muted"
                    onClick={() => {
                      pendingBookmark.current = saved.key;
                      setPage(saved.page - 1);
                      if (saved.page === current + 1)
                        requestAnimationFrame(() => {
                          const target = Array.from(
                            readerRef.current?.querySelectorAll<HTMLElement>(
                              "[data-bookmark-target]",
                            ) ?? [],
                          ).find((node) => node.dataset.bookmarkTarget === saved.key);
                          target?.scrollIntoView?.({ block: "center" });
                          pendingBookmark.current = null;
                        });
                    }}
                  >{`Page ${saved.page} · ${saved.label}`}</button>
                ))}
              </div>
            )}
          </aside>
        )}

        {kind === "pptx" && (showThumbnails || showSlideSorter) && !focused && (
          <aside
            role="region"
            data-density={thumbnailDensity}
            aria-label={
              showSlideSorter ? "Vue d’ensemble des diapositives" : "Miniatures des diapositives"
            }
            className={
              showSlideSorter
                ? "h-full min-w-0 flex-1 overflow-y-auto bg-slate-100 p-5 dark:bg-[#222830]"
                : "h-full max-w-[42vw] shrink-0 overflow-y-auto border-r border-border/70 bg-slate-100 p-3 dark:bg-[#222830]"
            }
            style={showSlideSorter ? undefined : { width: thumbnailWidth }}
          >
            <div className="mb-2 flex items-center justify-between pb-1 border-b border-border/40 px-1">
              <span className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
                Diapositives ({pages})
              </span>
              {!showSlideSorter && (
                <select
                  aria-label="Taille des miniatures"
                  value={thumbnailDensity}
                  onChange={(event) =>
                    setThumbnailDensity(event.target.value as "compact" | "normal" | "large")
                  }
                  className="h-6 rounded border border-border bg-background px-1 text-[11px] text-foreground"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="large">Large</option>
                </select>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label="Fermer les miniatures des diapositives"
                className="h-5 w-5 p-0"
                onClick={() => {
                  setShowThumbnails(false);
                  setShowSlideSorter(false);
                }}
              >
                <X className="size-3" />
              </Button>
            </div>
            <div
              className={
                showSlideSorter
                  ? "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] items-start gap-4"
                  : "space-y-2.5"
              }
            >
              {Array.from({ length: pages }, (_, i) => {
                const slideBlocks = blocks.filter((b) => b.page === i + 1);
                const slideImages = images.filter((image) => image.page === i + 1);
                const hasChart = slideBlocks.some((b) => b.chart);
                const hasTable = slideBlocks.some((b) => b.table);

                // Smart title & eyebrow detection
                const textOnly = slideBlocks.filter((b) => !b.chart && !b.table && b.text?.trim());
                let titleText = "";

                if (textOnly.length >= 2) {
                  // Often the first block is the category/eyebrow (e.g. "SYNTHÈSE", "ANALYSE IA")
                  const first = textOnly[0].text.trim();
                  const second = textOnly[1].text.trim();
                  if (first.length < 35 && first === first.toUpperCase()) {
                    titleText = second;
                  } else {
                    titleText = first;
                  }
                } else if (textOnly.length === 1) {
                  titleText = textOnly[0].text.trim();
                }

                if (!titleText) {
                  titleText = hasChart
                    ? "Visualisation Graphique"
                    : hasTable
                      ? "Tableau de Données"
                      : `Diapositive ${i + 1}`;
                }

                const isActive = i === current;

                return (
                  <button
                    key={`thumb-${i}`}
                    type="button"
                    aria-label={`Afficher la diapositive ${i + 1} : ${titleText}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      setPage(i);
                      setShowSlideSorter(false);
                    }}
                    onMouseEnter={(event) => {
                      hoveredSlideAnchor.current = event.currentTarget;
                      setHoveredSlide(i);
                    }}
                    onMouseLeave={() => setHoveredSlide(null)}
                    onFocus={(event) => {
                      hoveredSlideAnchor.current = event.currentTarget;
                      setHoveredSlide(i);
                    }}
                    onBlur={() => setHoveredSlide(null)}
                    className={`group relative flex w-full flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors ${
                      isActive
                        ? "border-[#c4492d] bg-[#c4492d]/5 ring-1 ring-[#c4492d]/25"
                        : "border-transparent bg-transparent hover:border-border hover:bg-background"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span
                        className={`${
                          isActive
                            ? "font-semibold text-[#aa341e] dark:text-orange-300"
                            : "text-muted-foreground group-hover:text-foreground"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span
                        className="max-w-[80%] truncate text-muted-foreground"
                        title={titleText}
                      >
                        {titleText}
                      </span>
                    </div>

                    {/* Render the slide's content at its real positions, rather than a text-only card. */}
                    <div
                      className="relative overflow-hidden border border-slate-200 bg-white text-slate-900 shadow-sm"
                      style={{
                        aspectRatio: declaredRatio,
                        width: showSlideSorter
                          ? "100%"
                          : thumbnailDensity === "compact"
                            ? "72%"
                            : thumbnailDensity === "large"
                              ? "100%"
                              : "88%",
                      }}
                    >
                      {slideBlocks.map((block) => {
                        const left = Math.max(0, Math.min(95, block.box?.left ?? 8));
                        const top = Math.max(0, Math.min(95, block.box?.top ?? 12));
                        const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 84));
                        const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 16));
                        if (block.chart) {
                          return (
                            <div
                              key={`${block.file}:${block.index}`}
                              className="absolute overflow-hidden"
                              style={{
                                left: `${left}%`,
                                top: `${top}%`,
                                width: `${width}%`,
                                height: `${height}%`,
                              }}
                            >
                              <div
                                className="origin-top-left"
                                style={{ width: "400%", height: "400%", transform: "scale(0.25)" }}
                              >
                                <SvgSlideChart chart={block.chart} />
                              </div>
                            </div>
                          );
                        }
                        if (block.table) {
                          return (
                            <div
                              key={`${block.file}:${block.index}`}
                              className="absolute overflow-hidden border border-slate-200 bg-white"
                              style={{
                                left: `${left}%`,
                                top: `${top}%`,
                                width: `${width}%`,
                                height: `${height}%`,
                              }}
                            >
                              <table className="w-full table-fixed border-collapse text-[5px] leading-tight text-slate-700">
                                {block.table.headers && (
                                  <thead className="bg-slate-800 text-white">
                                    <tr>
                                      {block.table.headers.map((header, index) => (
                                        <th
                                          key={index}
                                          className="truncate border-r border-slate-200/30 px-0.5 py-0.5 text-left"
                                        >
                                          {header}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                )}
                                <tbody>
                                  {block.table.rows.slice(0, 8).map((row, rowIndex) => (
                                    <tr key={rowIndex} className="border-b border-slate-100">
                                      {row.map((cell, cellIndex) => (
                                        <td key={cellIndex} className="truncate px-0.5 py-0.5">
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        return (
                          <span
                            key={`${block.file}:${block.index}`}
                            className={`absolute block overflow-hidden whitespace-pre-wrap break-words leading-tight ${block.heading || (block.fontSize ?? 0) >= 22 ? "font-bold" : "font-medium"}`}
                            style={{
                              left: `${left}%`,
                              top: `${top}%`,
                              width: `${width}%`,
                              height: `${height}%`,
                              fontSize: `${Math.max(5, Math.min(11, (block.fontSize ?? 18) * 0.38))}px`,
                              color: block.color || undefined,
                              backgroundColor: block.fill,
                              textAlign: block.align,
                            }}
                          >
                            {block.text}
                          </span>
                        );
                      })}
                      {slideImages.map((image, index) => (
                        <img
                          key={`${image.src}:${index}`}
                          src={image.src}
                          alt={`Visuel de la diapositive ${i + 1}`}
                          className="absolute object-contain"
                          style={{
                            left: `${image.box?.left ?? 10}%`,
                            top: `${image.box?.top ?? 10}%`,
                            width: `${image.box?.width ?? 80}%`,
                            height: `${image.box?.height ?? 80}%`,
                          }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
            {!showSlideSorter &&
              hoveredSlide !== null &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  ref={slidePreviewRef}
                  role="dialog"
                  aria-label={`Aperçu de la diapositive ${hoveredSlide + 1}`}
                  className="pointer-events-none fixed z-[var(--z-popover)] w-[min(20rem,calc(100vw-1.5rem))] border border-border bg-white p-3 text-slate-900 shadow-xl"
                  style={{ visibility: "hidden" }}
                >
                  <div className="mb-2 text-xs font-semibold">Diapositive {hoveredSlide + 1}</div>
                  <div
                    className="relative overflow-hidden border border-slate-200 bg-white"
                    style={{ aspectRatio: declaredRatio }}
                  >
                    {blocks
                      .filter((block) => block.page === hoveredSlide + 1)
                      .map((block) => (
                        <div
                          key={`${block.file}:${block.index}`}
                          className="absolute overflow-hidden text-[9px] leading-tight"
                          style={{
                            left: `${block.box?.left ?? 8}%`,
                            top: `${block.box?.top ?? 12}%`,
                            width: `${block.box?.width ?? 84}%`,
                            height: `${block.box?.height ?? 16}%`,
                            color: block.color,
                            backgroundColor: block.fill,
                            textAlign: block.align,
                          }}
                        >
                          {block.chart ? (
                            <SvgSlideChart chart={block.chart} />
                          ) : block.table ? (
                            <table className="w-full text-[7px]">
                              <thead>
                                <tr>
                                  {block.table.headers.map((header) => (
                                    <th key={header}>{header}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {block.table.rows.slice(0, 5).map((row, index) => (
                                  <tr key={index}>
                                    {row.map((cell, cellIndex) => (
                                      <td key={cellIndex}>{cell}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            block.text
                          )}
                        </div>
                      ))}
                    {images
                      .filter((image) => image.page === hoveredSlide + 1)
                      .map((image, index) => (
                        <img
                          key={index}
                          src={image.src}
                          alt=""
                          className="absolute object-contain"
                          style={{
                            left: `${image.box?.left ?? 10}%`,
                            top: `${image.box?.top ?? 10}%`,
                            width: `${image.box?.width ?? 80}%`,
                            height: `${image.box?.height ?? 80}%`,
                          }}
                        />
                      ))}
                  </div>
                </div>,
                document.body,
              )}
          </aside>
        )}
        {kind === "pptx" && showThumbnails && !showSlideSorter && !focused && (
          <div
            role="separator"
            aria-label="Redimensionner le volet des diapositives"
            aria-orientation="vertical"
            aria-valuemin={176}
            aria-valuemax={352}
            aria-valuenow={thumbnailWidth}
            tabIndex={0}
            className="relative z-10 w-1 shrink-0 cursor-col-resize bg-border/50 transition-colors hover:bg-orange-500 focus-visible:bg-orange-500 focus-visible:outline-none"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              thumbnailDrag.current = { x: event.clientX, width: thumbnailWidth };
            }}
            onPointerMove={(event) => {
              if (!thumbnailDrag.current) return;
              setThumbnailWidth(
                Math.max(
                  176,
                  Math.min(
                    352,
                    thumbnailDrag.current.width + event.clientX - thumbnailDrag.current.x,
                  ),
                ),
              );
            }}
            onPointerUp={() => {
              thumbnailDrag.current = null;
            }}
            onPointerCancel={() => {
              thumbnailDrag.current = null;
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              setThumbnailWidth((width) =>
                Math.max(176, Math.min(352, width + (event.key === "ArrowRight" ? 16 : -16))),
              );
            }}
          />
        )}

        {/* Center: The Document / Presentation Stage */}
        <main
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable so keyboard users can scroll it and use its page shortcuts
          tabIndex={0}
          aria-label="Zone de lecture du document"
          onScroll={(event) => {
            if (kind === "docx") followHeadingOnScroll(event.currentTarget);
          }}
          className={`${showSlideSorter && !focused ? "hidden" : "flex"} relative h-full min-w-0 flex-1 flex-col overflow-auto bg-[#eef1f5] ${preset === "compact" ? "p-2 sm:p-3" : "p-4 sm:p-6 lg:p-8"} dark:bg-[#2b3039]`}
        >
          {kind === "docx" ? (
            /* ── Word / Writer Print Layout Page ── */
            <div className="flex min-h-full w-full justify-center">
              <article
                role="document"
                aria-label={`Page ${current + 1}`}
                data-reading-ruler={readingRuler ? "on" : "off"}
                data-narrow-reading={narrowReading ? "on" : "off"}
                onMouseMove={(event) => {
                  if (readingRuler)
                    setReadingLineTop(
                      Math.max(0, event.clientY - event.currentTarget.getBoundingClientRect().top),
                    );
                }}
                onMouseLeave={() => setReadingLineTop(null)}
                className="relative flex min-h-[60rem] flex-col origin-top rounded-xs border border-slate-300/80 bg-white px-[8%] py-[6%] pb-6 text-slate-900 shadow-2xl transition-all dark:border-slate-800 dark:bg-white dark:text-slate-950 overflow-hidden break-words"
                style={{
                  width: `${Math.round(((narrowReading ? 38 : preset === "compact" ? 44 : 48) * zoom) / 100)}rem`,
                  maxWidth: "100%",
                  fontSize: `${zoom}%`,
                }}
              >
                {readingRuler && readingLineTop !== null && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-10 h-6 border-y border-amber-400/35 bg-amber-300/15"
                    style={{ top: readingLineTop - 12 }}
                  />
                )}
                {/* Subtle header page stamp */}
                <div className="mb-6 flex shrink-0 justify-between border-b border-slate-200 pb-2 text-[10px] font-mono text-slate-400 select-none">
                  <span className="truncate max-w-[60%]">{fileName || "Document"}</span>
                  <span>
                    Page {current + 1} sur {pages}
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-4">
                  {visible.length ? (
                    visible.map((block) => {
                      const isMatched =
                        searchQuery && block.text.toLowerCase().includes(searchQuery.toLowerCase());

                      if (block.table) {
                        const table = block.table;
                        const blockKey = `${block.file}:${block.index}`;
                        const chartData = tableToChartData(table, block.label);
                        const isChartMode = tableChartViews[blockKey] && chartData;

                        return (
                          <div
                            key={blockKey}
                            className="my-4 w-full max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            {chartData && (
                              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950/70">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  {block.label}
                                </span>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setTableChartViews((prev) => ({
                                      ...prev,
                                      [blockKey]: !prev[blockKey],
                                    }))
                                  }
                                  className="h-6 gap-1 px-2 text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                                >
                                  <BarChart3 className="size-3" />
                                  {isChartMode ? "Afficher le tableau" : "Afficher le graphique"}
                                </Button>
                              </div>
                            )}

                            {isChartMode ? (
                              <div className="p-3">
                                <SvgSlideChart chart={chartData} />
                              </div>
                            ) : (
                              <div className="w-full max-w-full overflow-x-auto">
                                <table className="w-full border-collapse text-left text-xs">
                                  {table.headers && table.headers.length > 0 && (
                                    <thead>
                                      <tr className="border-b-2 border-indigo-600 bg-slate-900 font-semibold text-white dark:bg-slate-950">
                                        {table.headers.map((h, hi) => {
                                          const isNum = isNumericColumn(hi, table.rows);
                                          return (
                                            <th
                                              key={hi}
                                              className={`px-3 py-2 text-xs font-semibold tracking-wide ${
                                                isNum ? "text-right" : "text-left"
                                              }`}
                                            >
                                              {h}
                                            </th>
                                          );
                                        })}
                                      </tr>
                                    </thead>
                                  )}
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {table.rows.map((row, ri) => (
                                      <tr
                                        key={ri}
                                        className={
                                          ri % 2 === 1
                                            ? "bg-slate-50/80 dark:bg-slate-900/60"
                                            : "bg-white dark:bg-slate-900/30"
                                        }
                                      >
                                        {row.map((cell, ci) => {
                                          const isNum = isNumericColumn(ci, table.rows);
                                          return (
                                            <td
                                              key={ci}
                                              className={`px-3 py-2 text-slate-700 dark:text-slate-200 text-xs break-words max-w-[260px] ${
                                                isNum
                                                  ? "text-right font-mono"
                                                  : "text-left font-normal"
                                              }`}
                                            >
                                              {renderCellContent(cell)}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (block.heading) {
                        return (
                          <div
                            key={`${block.file}:${block.index}`}
                            data-outline-heading={`${block.file}:${block.index}`}
                            data-bookmark-target={`${block.file}:${block.index}`}
                            className={`mb-3 mt-6 flex items-center gap-2.5 border-b border-slate-100 pb-2 dark:border-slate-800 ${
                              isMatched ? "bg-amber-200 dark:bg-amber-300" : ""
                            }`}
                          >
                            <div className="h-5 w-1.5 shrink-0 rounded-full bg-indigo-600" />
                            <h2
                              className="text-lg font-bold tracking-tight text-slate-900 break-words dark:text-slate-100"
                              style={{ textAlign: block.align }}
                            >
                              {block.text}
                            </h2>
                            <button
                              type="button"
                              aria-label={`${bookmarkedBlocks.some((item) => item.key === `${block.file}:${block.index}`) ? "Retirer le signet de" : "Ajouter un signet à"} ${block.text.trim().slice(0, 45)}`}
                              className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              onClick={() => toggleBlockBookmark(block)}
                            >
                              <Bookmark className="size-3.5" />
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`${block.file}:${block.index}`}
                          data-bookmark-target={`${block.file}:${block.index}`}
                          className="group relative mb-3"
                        >
                          <p
                            className={`pr-6 whitespace-pre-wrap break-words leading-relaxed text-slate-800 text-xs sm:text-sm ${isMatched ? "bg-amber-200 dark:bg-amber-300" : ""}`}
                            style={{ textAlign: block.align }}
                          >
                            {block.text}
                          </p>
                          <button
                            type="button"
                            aria-label={`${bookmarkedBlocks.some((item) => item.key === `${block.file}:${block.index}`) ? "Retirer le signet de" : "Ajouter un signet à"} ${block.text.trim().slice(0, 45)}`}
                            className="absolute right-0 top-0 rounded p-1 text-slate-500 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-900 focus-visible:opacity-100 group-hover:opacity-100"
                            onClick={() => toggleBlockBookmark(block)}
                          >
                            <Bookmark className="size-3.5" />
                          </button>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-sm text-slate-400">
                      Cette page ne contient aucun texte accessible.
                    </p>
                  )}

                  {visibleImages.map((item, index) => (
                    <div key={`${item.src}:${index}`} className="my-6 flex justify-center">
                      <img
                        src={item.src}
                        alt={`Visuel ${index + 1}`}
                        className="max-h-[35rem] max-w-full rounded-xs border border-slate-200 object-contain shadow-xs"
                      />
                    </div>
                  ))}
                </div>

                {/* Subtle page footer in natural document flow */}
                <div className="mt-auto shrink-0 flex justify-center border-t border-slate-200 pt-3 text-[10px] font-mono text-slate-400 select-none">
                  Page {current + 1} · {currentSection}
                </div>
              </article>
            </div>
          ) : (
            /* ── PowerPoint / Impress Slide Stage ── */
            <div
              className={`flex min-h-full w-full items-center justify-center gap-4 ${pinnedSlide !== null ? "flex-col xl:flex-row" : ""}`}
            >
              {pinnedSlide !== null && (
                <section
                  aria-label={`Comparer avec la diapositive ${pinnedSlide + 1}`}
                  className="w-full max-w-[24rem] shrink-0 rounded-md border border-border bg-background p-2 shadow-sm"
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold">Diapositive épinglée {pinnedSlide + 1}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Fermer la comparaison"
                      className="h-6 w-6 p-0"
                      onClick={() => setPinnedSlide(null)}
                    >
                      <X className="size-3" />
                    </Button>
                  </div>
                  <div
                    className="relative overflow-hidden border border-slate-200 bg-white text-slate-900"
                    style={{ aspectRatio: declaredRatio }}
                  >
                    {blocks
                      .filter((block) => block.page === pinnedSlide + 1)
                      .map((block) => (
                        <div
                          key={`${block.file}:${block.index}`}
                          className="absolute overflow-hidden text-[9px] leading-tight"
                          style={{
                            left: `${block.box?.left ?? 8}%`,
                            top: `${block.box?.top ?? 12}%`,
                            width: `${block.box?.width ?? 84}%`,
                            height: `${block.box?.height ?? 16}%`,
                            color: block.color,
                            backgroundColor: block.fill,
                            textAlign: block.align,
                          }}
                        >
                          {block.chart ? (
                            <SvgSlideChart chart={block.chart} />
                          ) : block.table ? (
                            <table className="w-full text-[7px]">
                              <thead>
                                <tr>
                                  {block.table.headers.map((header) => (
                                    <th key={header}>{header}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {block.table.rows.slice(0, 5).map((row, index) => (
                                  <tr key={index}>
                                    {row.map((cell, cellIndex) => (
                                      <td key={cellIndex}>{cell}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            block.text
                          )}
                        </div>
                      ))}
                    {images
                      .filter((image) => image.page === pinnedSlide + 1)
                      .map((image, index) => (
                        <img
                          key={index}
                          src={image.src}
                          alt=""
                          className="absolute object-contain"
                          style={{
                            left: `${image.box?.left ?? 10}%`,
                            top: `${image.box?.top ?? 10}%`,
                            width: `${image.box?.width ?? 80}%`,
                            height: `${image.box?.height ?? 80}%`,
                          }}
                        />
                      ))}
                  </div>
                </section>
              )}
              <div
                role="img"
                aria-label={`Diapositive ${current + 1}`}
                className="group/slide relative mx-auto origin-top overflow-hidden border border-slate-200 bg-white text-slate-900 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.35)] transition-all"
                style={{
                  width: `${Math.round((64 * zoom) / 100)}rem`,
                  maxWidth: "100%",
                  aspectRatio: declaredRatio,
                }}
              >
                {visible.map((block) => {
                  if (block.chart) {
                    const chart = block.chart;
                    const left = Math.max(0, Math.min(95, block.box?.left ?? 5));
                    const top = Math.max(0, Math.min(95, block.box?.top ?? 20));
                    const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 90));
                    const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 65));
                    return (
                      <div
                        key={`${block.file}:${block.index}`}
                        className="absolute overflow-hidden p-1"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                      >
                        <SvgSlideChart chart={chart} />
                      </div>
                    );
                  }

                  if (block.table) {
                    const table = block.table;
                    const left = Math.max(0, Math.min(95, block.box?.left ?? 5));
                    const top = Math.max(0, Math.min(95, block.box?.top ?? 20));
                    const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 90));
                    const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 65));
                    return (
                      <div
                        key={`${block.file}:${block.index}`}
                        className="absolute overflow-hidden p-1"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                      >
                        <div className="w-full h-full overflow-hidden rounded-xs border border-slate-200 bg-white shadow-xs">
                          <table className="w-full h-full border-collapse text-left text-[11px]">
                            {table.headers && table.headers.length > 0 && (
                              <thead>
                                <tr className="bg-slate-900 text-white font-semibold border-b-2 border-indigo-500">
                                  {table.headers.map((h, hi) => {
                                    const isNum = isNumericColumn(hi, table.rows);
                                    return (
                                      <th
                                        key={hi}
                                        className={`px-2 py-1 text-[11px] font-semibold truncate ${
                                          isNum ? "text-right" : "text-left"
                                        }`}
                                      >
                                        {h}
                                      </th>
                                    );
                                  })}
                                </tr>
                              </thead>
                            )}
                            <tbody>
                              {table.rows.map((row, ri) => (
                                <tr
                                  key={ri}
                                  className={ri % 2 === 1 ? "bg-slate-50/90" : "bg-white"}
                                >
                                  {row.map((cell, ci) => {
                                    const isNum = isNumericColumn(ci, table.rows);
                                    return (
                                      <td
                                        key={ci}
                                        className={`px-2 py-0.5 border-b border-slate-100 text-slate-800 text-[11px] break-words ${
                                          isNum ? "text-right font-mono" : "text-left font-normal"
                                        }`}
                                      >
                                        {renderCellContent(cell)}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  }

                  const left = Math.max(0, Math.min(95, block.box?.left ?? 10));
                  const top = Math.max(0, Math.min(95, block.box?.top ?? 10));
                  const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 80));
                  const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 20));
                  const fontSize = Math.max(
                    10,
                    Math.min(46, ((block.fontSize ?? 18) * zoom) / 100),
                  );

                  const isRawDatasetName =
                    /dailytransactions_|synthetic|\.csv|\.parquet|^ds_[a-z0-9_-]+/i.test(
                      block.text.trim(),
                    ) && block.text.trim().length > 15;
                  const isEyebrow =
                    !isRawDatasetName &&
                    block.text.trim().length < 40 &&
                    block.text.trim() === block.text.trim().toUpperCase() &&
                    !block.text.includes(".") &&
                    fontSize <= 18;
                  const isTitle = block.heading || fontSize >= 22;

                  return (
                    <div
                      key={`${block.file}:${block.index}`}
                      className={`absolute overflow-hidden whitespace-pre-wrap break-words p-2 leading-tight ${
                        isTitle
                          ? "font-bold tracking-tight text-slate-900"
                          : isEyebrow
                            ? "font-bold tracking-wider uppercase text-indigo-600"
                            : "text-slate-800"
                      }`}
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `${width}%`,
                        height: `${height}%`,
                        fontSize: `${fontSize}px`,
                        color: block.color || undefined,
                        backgroundColor: block.fill,
                        textAlign: block.align,
                      }}
                    >
                      {isRawDatasetName ? (
                        <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200/90 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 shadow-2xs">
                          <Database className="size-3 shrink-0 text-indigo-500" />
                          <span className="truncate">{block.text}</span>
                        </span>
                      ) : (
                        block.text
                      )}
                    </div>
                  );
                })}

                {visibleImages.map((item, index) => {
                  const imgLeft = Math.max(0, Math.min(95, item.box?.left ?? 10));
                  const imgTop = Math.max(0, Math.min(95, item.box?.top ?? 10));
                  const imgWidth = Math.max(5, Math.min(100 - imgLeft, item.box?.width ?? 80));
                  const imgHeight = Math.max(5, Math.min(100 - imgTop, item.box?.height ?? 80));
                  return (
                    <img
                      key={`${item.src}:${index}`}
                      src={item.src}
                      alt={`Visuel ${index + 1}`}
                      className="absolute object-contain"
                      style={{
                        left: `${imgLeft}%`,
                        top: `${imgTop}%`,
                        width: `${imgWidth}%`,
                        height: `${imgHeight}%`,
                      }}
                    />
                  );
                })}

                {!visible.length && (
                  <div className="flex h-full w-full items-center justify-center p-10 text-sm text-slate-400">
                    Cette diapositive ne contient aucun texte accessible.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ── Office Bottom Status Bar ── */}
      {!focused && (
        <footer className="flex h-6 shrink-0 items-center justify-between border-t border-border/60 bg-muted/40 px-3 text-[11px] text-muted-foreground select-none">
          <div className="flex items-center gap-3">
            <span>
              {pageLabel} {current + 1} sur {pages}
            </span>
            {kind === "docx" && (
              <>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  {stats.words.toLocaleString()} mot{stats.words !== 1 ? "s" : ""}
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  {stats.chars.toLocaleString()} caractère{stats.chars !== 1 ? "s" : ""}
                </span>
                <span className="hidden md:inline">·</span>
                <span className="hidden md:inline">Français (Standard)</span>
              </>
            )}
            {kind === "pptx" && (
              <>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">Format: {declaredRatio}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {kind === "pptx" && (
              <div className="relative mr-2 flex items-center gap-2">
                <input
                  aria-label="Parcourir les diapositives"
                  type="range"
                  min={1}
                  max={pages}
                  value={current + 1}
                  onChange={(event) => setPage(Number(event.target.value) - 1)}
                  onPointerMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    if (rect.width > 0)
                      setScrubSlide(
                        Math.max(
                          0,
                          Math.min(
                            pages - 1,
                            Math.round(((event.clientX - rect.left) / rect.width) * (pages - 1)),
                          ),
                        ),
                      );
                  }}
                  onPointerLeave={() => setScrubSlide(null)}
                  className="h-1.5 w-24 cursor-pointer accent-[#c4492d]"
                />
                {scrubSlide !== null && (
                  <span
                    role="status"
                    className="pointer-events-none absolute bottom-5 left-0 whitespace-nowrap rounded bg-foreground px-2 py-1 text-background shadow"
                  >
                    {scrubSlide + 1} ·{" "}
                    {blocks
                      .find((block) => block.page === scrubSlide + 1 && block.text.trim())
                      ?.text.slice(0, 32) || "Diapositive"}
                  </span>
                )}
              </div>
            )}
            <span>{zoom}%</span>
            <input
              type="range"
              min="50"
              max="200"
              step="25"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-1.5 w-16 cursor-pointer accent-primary"
              title="Niveau de zoom"
            />
          </div>
        </footer>
      )}

      {/* ── Fullscreen Slideshow Mode (PPTX) ── */}
      {isFullscreenSlideshow && kind === "pptx" && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black select-none">
          <div
            role="progressbar"
            aria-label="Progression du diaporama"
            aria-valuemin={1}
            aria-valuemax={pages}
            aria-valuenow={current + 1}
            className="group absolute inset-x-0 bottom-0 z-10 h-1 bg-white/10 opacity-35 transition-opacity hover:opacity-100"
          >
            <div
              className="h-full bg-white/80"
              style={{ width: `${((current + 1) / pages) * 100}%` }}
            />
          </div>
          <div
            className="relative flex items-center justify-center overflow-hidden"
            style={{
              width: "90vw",
              maxHeight: "90vh",
              aspectRatio: declaredRatio,
            }}
          >
            <div className="relative h-full w-full bg-white text-slate-900 shadow-2xl">
              {visible.map((block) => {
                if (block.chart) {
                  const chart = block.chart;
                  const left = Math.max(0, Math.min(95, block.box?.left ?? 5));
                  const top = Math.max(0, Math.min(95, block.box?.top ?? 20));
                  const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 90));
                  const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 65));
                  return (
                    <div
                      key={`${block.file}:${block.index}`}
                      className="absolute overflow-hidden p-2"
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `${width}%`,
                        height: `${height}%`,
                      }}
                    >
                      <SvgSlideChart chart={chart} isFullscreen />
                    </div>
                  );
                }

                if (block.table) {
                  const table = block.table;
                  const left = Math.max(0, Math.min(95, block.box?.left ?? 5));
                  const top = Math.max(0, Math.min(95, block.box?.top ?? 20));
                  const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 90));
                  const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 65));
                  return (
                    <div
                      key={`${block.file}:${block.index}`}
                      className="absolute overflow-hidden p-2"
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `${width}%`,
                        height: `${height}%`,
                      }}
                    >
                      <div className="h-full w-full overflow-hidden rounded border border-slate-200 bg-white shadow-md">
                        <table className="h-full w-full border-collapse text-left text-xs md:text-sm">
                          {table.headers && table.headers.length > 0 && (
                            <thead>
                              <tr className="border-b-2 border-indigo-600 bg-slate-900 text-white font-semibold">
                                {table.headers.map((h, hi) => {
                                  const isNum = isNumericColumn(hi, table.rows);
                                  return (
                                    <th
                                      key={hi}
                                      className={`px-3 py-1.5 font-semibold truncate ${
                                        isNum ? "text-right" : "text-left"
                                      }`}
                                    >
                                      {h}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                          )}
                          <tbody>
                            {table.rows.map((row, ri) => (
                              <tr key={ri} className={ri % 2 === 1 ? "bg-slate-50/90" : "bg-white"}>
                                {row.map((cell, ci) => {
                                  const isNum = isNumericColumn(ci, table.rows);
                                  return (
                                    <td
                                      key={ci}
                                      className={`border-b border-slate-100 px-3 py-1 text-slate-800 break-words ${
                                        isNum ? "text-right font-mono" : "text-left font-normal"
                                      }`}
                                    >
                                      {renderCellContent(cell)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                }

                const left = Math.max(0, Math.min(95, block.box?.left ?? 10));
                const top = Math.max(0, Math.min(95, block.box?.top ?? 10));
                const width = Math.max(5, Math.min(100 - left, block.box?.width ?? 80));
                const height = Math.max(5, Math.min(100 - top, block.box?.height ?? 20));
                return (
                  <div
                    key={`${block.file}:${block.index}`}
                    className="absolute overflow-hidden whitespace-pre-wrap break-words p-3 leading-tight"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `${width}%`,
                      height: `${height}%`,
                      fontSize: `${Math.max(14, Math.min(48, (block.fontSize ?? 24) * 1.3))}px`,
                      color: block.color,
                      backgroundColor: block.fill,
                      textAlign: block.align,
                    }}
                  >
                    {block.text}
                  </div>
                );
              })}

              {visibleImages.map((item, index) => {
                const imgLeft = Math.max(0, Math.min(95, item.box?.left ?? 10));
                const imgTop = Math.max(0, Math.min(95, item.box?.top ?? 10));
                const imgWidth = Math.max(5, Math.min(100 - imgLeft, item.box?.width ?? 80));
                const imgHeight = Math.max(5, Math.min(100 - imgTop, item.box?.height ?? 80));
                return (
                  <img
                    key={`${item.src}:${index}`}
                    src={item.src}
                    alt={`Visuel ${index + 1}`}
                    className="absolute object-contain"
                    style={{
                      left: `${imgLeft}%`,
                      top: `${imgTop}%`,
                      width: `${imgWidth}%`,
                      height: `${imgHeight}%`,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Floating Controls Bar */}
          <div className="fixed bottom-6 flex items-center gap-3 rounded-full border border-white/20 bg-black/70 px-4 py-2 text-white backdrop-blur-md shadow-2xl">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Diapositive précédente"
              disabled={current === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="h-7 px-2 text-white hover:bg-white/20 disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="font-mono text-xs tabular-nums">
              {current + 1} / {pages}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Diapositive suivante"
              disabled={current >= pages - 1}
              onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
              className="h-7 px-2 text-white hover:bg-white/20 disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </Button>
            <span className="h-4 w-px bg-white/20" />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIsFullscreenSlideshow(false)}
              className="h-7 gap-1 px-2 text-xs text-white hover:bg-white/20"
            >
              <Minimize2 className="size-3.5" />
              <span>Quitter</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
