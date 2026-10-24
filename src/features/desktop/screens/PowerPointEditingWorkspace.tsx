"use client";

import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  FileImage,
  FolderPlus,
  Palette,
  Play,
  Plus,
  Presentation,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import {
  generatePresentationHtmlCarousel,
  generatePresentationJson,
  generateSlideSvg,
} from "@/features/desktop/lib/powerpoint-exporter";
import {
  type ReadingBlock,
  type ReadingImage,
  SvgSlideChart,
} from "@/features/desktop/screens/OfficeReadingView";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { copyTextToClipboard } from "@/platform/collab/copy-text";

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

interface PowerPointEditingWorkspaceProps {
  blocks: ReadingBlock[];
  images?: ReadingImage[];
  pageCount?: number;
  onChange: (index: number, text: string) => void;
  onAddSlide?: () => void;
  onDuplicateSlide?: (page: number) => void;
  onDeleteSlide?: (page: number) => void;
  onMoveSlide?: (page: number, direction: "up" | "down") => void;
  theme?: ExecutiveThemeId;
  onThemeChange?: (theme: ExecutiveThemeId) => void;
  onAddTextBlock?: (page: number, heading: boolean) => void;
  onDeleteBlock?: (index: number) => void;
  readOnly?: boolean;
  fileName?: string;
}

function slideTitle(blocks: ReadingBlock[], page: number): string {
  const slideBlocks = blocks.filter((block) => block.page === page && !block.chart && !block.table);
  const title = slideBlocks.find((block) => block.heading) ?? slideBlocks[0];
  return title?.text.trim().split("\n")[0]?.slice(0, 60) || `Diapositive ${page}`;
}

export default function PowerPointEditingWorkspace({
  blocks,
  images = [],
  pageCount = 0,
  onChange,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
  theme,
  onThemeChange,
  onAddTextBlock,
  onDeleteBlock,
  readOnly = false,
  fileName,
}: PowerPointEditingWorkspaceProps) {
  const windowContext = useWindowContext();
  const isActiveWindow = useDesktopStore((state) => {
    if (!windowContext) return true;
    const frontmost = state.windows
      .filter((item) => !item.minimized)
      .reduce<(typeof state.windows)[number] | null>(
        (current, item) => (!current || item.z > current.z ? item : current),
        null,
      );
    return frontmost?.id === windowContext.windowId;
  });

  const [presentationMode, setPresentationMode] = useState(false);
  const [internalTheme, setInternalTheme] = useState<ExecutiveThemeId>(theme ?? "classic");
  const currentTheme = theme ?? internalTheme;
  const activeTheme = EXECUTIVE_THEMES[currentTheme] ?? EXECUTIVE_THEMES.classic;

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportPreviewPage, setExportPreviewPage] = useState<number>(1);
  const [exportScope, setExportScope] = useState<"all" | "current">("all");
  const [exportFormat, setExportFormat] = useState<"html" | "svg" | "json">("html");
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const handleThemeChange = (newTheme: ExecutiveThemeId) => {
    setInternalTheme(newTheme);
    onThemeChange?.(newTheme);
  };

  const pages = Array.from(
    new Set([
      ...Array.from({ length: pageCount }, (_, index) => index + 1),
      ...blocks.map((block) => block.page),
      ...images.map((image) => image.page),
    ]),
  ).sort((a, b) => a - b);
  const effectivePages = pages.length > 0 ? pages : [1];
  const [requestedPage, setRequestedPage] = useState<number | null>(null);
  const selectedPage =
    requestedPage !== null && effectivePages.includes(requestedPage)
      ? requestedPage
      : effectivePages[0];
  const currentIndex = effectivePages.indexOf(selectedPage);
  const selectedBlocks = blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => block.page === selectedPage);
  const selectedImages = images.filter((image) => image.page === selectedPage);
  const textBlockCount = selectedBlocks.filter(({ block }) => !block.chart && !block.table).length;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isActiveWindow) return;
      if (e.key === "F5") {
        e.preventDefault();
        setPresentationMode((prev) => !prev);
        return;
      }

      if (presentationMode) {
        if (e.key === "Escape") {
          e.preventDefault();
          setPresentationMode(false);
        } else if (
          e.key === "ArrowRight" ||
          e.key === "ArrowDown" ||
          e.key === " " ||
          e.key === "PageDown" ||
          e.key === "Enter"
        ) {
          e.preventDefault();
          setRequestedPage((prev) => {
            const cur = prev !== null && effectivePages.includes(prev) ? prev : effectivePages[0];
            const idx = effectivePages.indexOf(cur);
            return idx < effectivePages.length - 1 ? effectivePages[idx + 1] : cur;
          });
        } else if (
          e.key === "ArrowLeft" ||
          e.key === "ArrowUp" ||
          e.key === "Backspace" ||
          e.key === "PageUp"
        ) {
          e.preventDefault();
          setRequestedPage((prev) => {
            const cur = prev !== null && effectivePages.includes(prev) ? prev : effectivePages[0];
            const idx = effectivePages.indexOf(cur);
            return idx > 0 ? effectivePages[idx - 1] : cur;
          });
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActiveWindow, presentationMode, effectivePages]);

  const handleExportSaveToDesktop = () => {
    const pagesToExport = exportScope === "all" ? effectivePages : [exportPreviewPage];
    const presentationTitle = fileName ? fileName.replace(/\.[^/.]+$/, "") : "presentation";
    let content = "";
    let ext = "html";
    let mimeType = "text/html";

    if (exportFormat === "html") {
      content = generatePresentationHtmlCarousel(
        pagesToExport,
        blocks,
        images,
        currentTheme,
        presentationTitle,
      );
      ext = "html";
      mimeType = "text/html";
    } else if (exportFormat === "svg") {
      content = generateSlideSvg(exportPreviewPage, blocks, images, currentTheme);
      ext = "svg";
      mimeType = "image/svg+xml";
    } else {
      content = generatePresentationJson(pagesToExport, blocks, images, currentTheme);
      ext = "json";
      mimeType = "application/json";
    }

    const exportFileName = `${presentationTitle}-${exportScope === "all" ? "deck" : `diapo-${exportPreviewPage}`}-${Date.now().toString().slice(-4)}.${ext}`;
    const base64 = typeof btoa !== "undefined" ? btoa(unescape(encodeURIComponent(content))) : "";

    const addDesktopFile = useDesktopStore.getState().addDesktopFile;
    addDesktopFile({
      name: exportFileName,
      kind: ext === "json" ? "json" : "report",
      size: content.length,
      dataUrl: `data:${mimeType};base64,${base64}`,
      tags: ["#Présentation", "#Export"],
    });

    setSavedFeedback(`Enregistré sur le Bureau : ${exportFileName}`);
    setTimeout(() => setSavedFeedback(null), 4000);
  };

  const handleExportDownload = () => {
    const pagesToExport = exportScope === "all" ? effectivePages : [exportPreviewPage];
    const presentationTitle = fileName ? fileName.replace(/\.[^/.]+$/, "") : "presentation";
    let content = "";
    let ext = "html";
    let mimeType = "text/html";

    if (exportFormat === "html") {
      content = generatePresentationHtmlCarousel(
        pagesToExport,
        blocks,
        images,
        currentTheme,
        presentationTitle,
      );
      ext = "html";
      mimeType = "text/html";
    } else if (exportFormat === "svg") {
      content = generateSlideSvg(exportPreviewPage, blocks, images, currentTheme);
      ext = "svg";
      mimeType = "image/svg+xml";
    } else {
      content = generatePresentationJson(pagesToExport, blocks, images, currentTheme);
      ext = "json";
      mimeType = "application/json";
    }

    const exportFileName = `${presentationTitle}-${exportScope === "all" ? "deck" : `diapo-${exportPreviewPage}`}.${ext}`;
    if (typeof document !== "undefined") {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const handleExportCopy = async () => {
    const pagesToExport = exportScope === "all" ? effectivePages : [exportPreviewPage];
    const presentationTitle = fileName ? fileName.replace(/\.[^/.]+$/, "") : "presentation";
    let content = "";

    if (exportFormat === "html") {
      content = generatePresentationHtmlCarousel(
        pagesToExport,
        blocks,
        images,
        currentTheme,
        presentationTitle,
      );
    } else if (exportFormat === "svg") {
      content = generateSlideSvg(exportPreviewPage, blocks, images, currentTheme);
    } else {
      content = generatePresentationJson(pagesToExport, blocks, images, currentTheme);
    }

    try {
      await copyTextToClipboard(content);
      setCopiedFeedback(true);
      setTimeout(() => setCopiedFeedback(false), 2500);
    } catch {
      setCopiedFeedback(false);
      toast.error("Impossible de copier la présentation");
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-background dark:border-stone-800 lg:flex-row">
      <aside
        aria-label="Diapositives"
        className="flex min-h-0 shrink-0 flex-col border-b border-stone-200 bg-[#faf8f5] dark:border-stone-800 dark:bg-stone-950/40 lg:w-56 lg:border-r lg:border-b-0 lg:overflow-y-auto"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-stone-200/80 px-3 py-2.5 dark:border-stone-800">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-600 dark:text-stone-400">
            Diapositives ({effectivePages.length})
          </span>
          {!readOnly && onAddSlide && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-7 w-7 p-0 text-orange-700 hover:bg-orange-100 dark:text-orange-400 dark:hover:bg-orange-950/50"
              aria-label="Ajouter une diapositive"
              title="Ajouter une diapositive"
              onClick={onAddSlide}
            >
              <Plus className="size-3.5" />
            </Button>
          )}
        </div>

        <div className="flex min-h-0 gap-2 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden">
          {effectivePages.map((page, pageIndex) => {
            const active = page === selectedPage;
            return (
              <div
                key={page}
                className={`group relative flex w-36 shrink-0 flex-col gap-1 rounded-md p-1.5 text-left transition-colors lg:w-full ${active ? "bg-orange-100/80 text-orange-950 ring-1 ring-orange-300 dark:bg-orange-950/30 dark:text-orange-100 dark:ring-orange-900" : "hover:bg-stone-200/70 dark:hover:bg-stone-800/70"}`}
              >
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setRequestedPage(page)}
                  className="w-full rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                >
                  <span
                    className={`flex aspect-video w-full flex-col justify-center gap-1.5 overflow-hidden rounded-sm border px-3 ${active ? "border-orange-500" : "border-stone-300"} ${activeTheme.bgClass} ${activeTheme.textClass}`}
                  >
                    <span className="line-clamp-2 text-[10px] font-semibold leading-tight">
                      {slideTitle(blocks, page)}
                    </span>
                    <span className="h-0.5 w-4/5 rounded-full bg-slate-200/60" />
                    <span className="h-0.5 w-3/5 rounded-full bg-slate-200/60" />
                  </span>
                  <span className="flex w-full items-start gap-2 px-0.5 pt-1.5 text-[11px] leading-tight">
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${active ? "text-orange-800 dark:text-orange-300" : "text-stone-500"}`}
                    >
                      {page}
                    </span>
                    <span className="line-clamp-2 text-stone-600 dark:text-stone-400">
                      {slideTitle(blocks, page)}
                    </span>
                  </span>
                </button>

                {!readOnly && (
                  <div className="flex items-center justify-end gap-1 px-0.5 pt-0.5 lg:opacity-0 lg:transition-opacity lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                    {onMoveSlide && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-6 w-6 p-0 text-stone-500 hover:text-stone-900 dark:text-stone-400 disabled:opacity-25"
                          aria-label={`Monter la diapositive ${page}`}
                          title={`Monter la diapositive ${page}`}
                          data-testid={`move-slide-up-${page}`}
                          disabled={pageIndex === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveSlide(page, "up");
                            setRequestedPage(effectivePages[pageIndex - 1] ?? page);
                          }}
                        >
                          <ChevronUp className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-6 w-6 p-0 text-stone-500 hover:text-stone-900 dark:text-stone-400 disabled:opacity-25"
                          aria-label={`Descendre la diapositive ${page}`}
                          title={`Descendre la diapositive ${page}`}
                          data-testid={`move-slide-down-${page}`}
                          disabled={pageIndex === effectivePages.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveSlide(page, "down");
                            setRequestedPage(effectivePages[pageIndex + 1] ?? page);
                          }}
                        >
                          <ChevronDown className="size-3" />
                        </Button>
                      </>
                    )}
                    {onDuplicateSlide && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="h-6 w-6 p-0 text-stone-500 hover:text-stone-900 dark:text-stone-400"
                        aria-label={`Dupliquer la diapositive ${page}`}
                        title={`Dupliquer la diapositive ${page}`}
                        data-testid={`duplicate-slide-${page}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateSlide(page);
                        }}
                      >
                        <Copy className="size-3" />
                      </Button>
                    )}
                    {onDeleteSlide && effectivePages.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="h-6 w-6 p-0 text-stone-500 hover:text-red-700 dark:text-stone-400"
                        aria-label={`Supprimer la diapositive ${page}`}
                        title={`Supprimer la diapositive ${page}`}
                        data-testid={`delete-slide-${page}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSlide(page);
                        }}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      <section
        aria-label={`Modification de la diapositive ${selectedPage}`}
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-stone-200 bg-background px-4 py-3 text-xs dark:border-stone-800 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex items-center gap-2 font-semibold text-foreground">
              <Presentation className="size-4 text-orange-700 dark:text-orange-400" />
              Diapositive{" "}
              <span className="tabular-nums">
                {selectedPage} / {effectivePages.length}
              </span>
            </span>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="h-8 gap-1.5 bg-orange-600 px-3 text-xs text-white shadow-sm hover:bg-orange-700 dark:bg-orange-600 dark:hover:bg-orange-700"
              aria-label="Lancer le diaporama"
              title="Lancer le diaporama (F5)"
              onClick={() => setPresentationMode(true)}
            >
              <Play className="size-3.5 fill-current" /> Diaporama
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-stone-300 px-3 text-xs dark:border-stone-700"
              aria-label="Exporter en images"
              title="Exporter la présentation en images HD ou diaporama HTML"
              data-testid="export-slides-images-btn"
              onClick={() => {
                setExportModalOpen(true);
                setExportPreviewPage(selectedPage);
              }}
            >
              <FileImage className="size-3.5 text-stone-600 dark:text-stone-300" /> Exporter
            </Button>
            {/* Theme Selector */}
            <div
              className="flex items-center gap-1.5 border-l border-stone-200 pl-4 dark:border-stone-800"
              data-testid="theme-selector"
            >
              <span className="flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                <Palette className="size-3.5 text-stone-600 dark:text-stone-300" />
                Thème :
              </span>
              {(Object.keys(EXECUTIVE_THEMES) as ExecutiveThemeId[]).map((themeKey) => {
                const isSelected = currentTheme === themeKey;
                const conf = EXECUTIVE_THEMES[themeKey];
                return (
                  <button
                    key={themeKey}
                    type="button"
                    data-testid={`theme-btn-${themeKey}`}
                    onClick={() => handleThemeChange(themeKey)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors border ${
                      isSelected
                        ? "bg-stone-900 text-white border-stone-900 dark:bg-white dark:text-stone-900 shadow-2xs font-semibold"
                        : "bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200 dark:bg-stone-900 dark:text-stone-400 dark:border-stone-800"
                    }`}
                  >
                    {conf.label}
                  </button>
                );
              })}
            </div>
            {!readOnly && onAddTextBlock && (
              <div className="flex items-center gap-1.5 border-l border-stone-200 pl-4 dark:border-stone-800">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 border-stone-300 px-3 text-xs dark:border-stone-700"
                  onClick={() => onAddTextBlock(selectedPage, true)}
                >
                  <Plus className="size-3.5" /> Ajouter un titre
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 border-stone-300 px-3 text-xs dark:border-stone-700"
                  aria-label="Zone de texte"
                  onClick={() => onAddTextBlock(selectedPage, false)}
                >
                  <Type className="size-3.5" /> Zone de texte
                </Button>
              </div>
            )}
          </div>
          <span className="text-stone-500 dark:text-stone-400">
            {readOnly ? "Lecture seule" : "Sélectionnez une zone de texte pour la modifier"}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#f2eee8] p-4 dark:bg-[#24211d] sm:p-8">
          <div
            data-testid="powerpoint-slide-stage"
            className={`relative aspect-video w-full max-w-5xl shrink-0 overflow-hidden border border-stone-300 shadow-[0_8px_32px_-20px_rgba(51,43,32,0.45)] dark:border-stone-700 transition-colors duration-200 ${activeTheme.bgClass} ${activeTheme.textClass}`}
          >
            {selectedImages.map((image, index) => (
              <div
                key={`${selectedPage}:image:${index}`}
                role="img"
                aria-label={`Illustration ${index + 1} de la diapositive ${selectedPage}`}
                className="absolute bg-contain bg-center bg-no-repeat"
                style={{
                  left: `${image.box?.left ?? 0}%`,
                  top: `${image.box?.top ?? 0}%`,
                  width: `${image.box?.width ?? 100}%`,
                  height: `${image.box?.height ?? 100}%`,
                  backgroundImage: `url(${image.src})`,
                }}
              />
            ))}
            {selectedBlocks.map(({ block, index }, position) => {
              const box = block.box ?? {
                left: 7,
                top: Math.min(72, 9 + position * 14),
                width: 86,
                height: 12,
              };
              const style = {
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
                textAlign: block.align ?? "left",
                color: block.color,
                backgroundColor: block.fill,
              } as const;

              if (block.chart) {
                return (
                  <div
                    key={`${block.file}:${block.index}:${index}`}
                    className="absolute overflow-hidden"
                    style={style}
                  >
                    <SvgSlideChart chart={block.chart} />
                  </div>
                );
              }

              if (block.table) {
                return (
                  <div
                    key={`${block.file}:${block.index}:${index}`}
                    className="absolute overflow-auto border border-slate-200 bg-white"
                    style={style}
                  >
                    <table className="w-full border-collapse text-left text-[10px]">
                      <thead className="bg-slate-100">
                        <tr>
                          {block.table.headers.map((heading, column) => (
                            <th
                              key={`${block.file}:${block.index}:heading:${column}`}
                              className="border-b px-1.5 py-1"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.table.rows.map((row, rowIndex) => (
                          <tr key={`${block.file}:${block.index}:row:${rowIndex}`}>
                            {row.map((value, column) => (
                              <td
                                key={`${block.file}:${block.index}:cell:${rowIndex}:${column}`}
                                className="border-b px-1.5 py-1"
                              >
                                {value}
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
                <div
                  key={`${block.file}:${block.index}:${index}`}
                  className="group absolute"
                  style={style}
                >
                  <Textarea
                    aria-label={block.label}
                    title={block.label}
                    value={block.text}
                    readOnly={readOnly}
                    onChange={(event) => onChange(index, event.target.value)}
                    className={`h-full w-full min-h-0 resize-none overflow-auto rounded-sm border border-transparent bg-transparent p-0 leading-none shadow-none hover:border-orange-300 focus-visible:z-10 focus-visible:border-orange-500 focus-visible:ring-orange-500/20 dark:bg-transparent ${block.heading ? "font-semibold" : ""}`}
                    style={{
                      fontSize: `clamp(10px, ${Math.min(block.fontSize ?? (block.heading ? 22 : 16), 32) / 16}vw, ${Math.min(block.fontSize ?? (block.heading ? 22 : 16), 32)}px)`,
                    }}
                  />
                  {!readOnly && onDeleteBlock && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="absolute -top-3 -right-3 flex h-6 w-6 rounded-full border border-stone-200 bg-white p-0 text-red-600 opacity-0 shadow-sm transition-opacity hover:text-red-800 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 max-lg:opacity-100"
                      aria-label={`Supprimer ${block.label}`}
                      title="Supprimer ce bloc"
                      onClick={() => onDeleteBlock(index)}
                    >
                      <Trash2 className="size-2.5" />
                    </Button>
                  )}
                </div>
              );
            })}
            {selectedBlocks.length === 0 && selectedImages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center text-sm text-slate-500">
                <p>Cette diapositive est vide.</p>
                {!readOnly && onAddTextBlock && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onAddTextBlock(selectedPage, true)}
                  >
                    <Plus className="mr-1.5 size-4" /> Ajouter un titre
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-stone-200 bg-background px-4 py-1.5 dark:border-stone-800">
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            {textBlockCount} {textBlockCount === 1 ? "zone" : "zones"} de texte
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Diapositive précédente"
              disabled={currentIndex <= 0}
              onClick={() => setRequestedPage(effectivePages[currentIndex - 1] ?? selectedPage)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Diapositive suivante"
              disabled={currentIndex >= effectivePages.length - 1}
              onClick={() => setRequestedPage(effectivePages[currentIndex + 1] ?? selectedPage)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* ── Mode Diaporama (Plein écran / Presentation) ── */}
      {presentationMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mode Diaporama"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-4 text-white backdrop-blur-sm sm:p-8"
        >
          {/* Top floating control bar */}
          <div className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-slate-700/80 bg-slate-900/90 px-4 py-1.5 shadow-xl backdrop-blur-md">
            <span className="text-xs font-medium text-slate-300">
              Diapositive <span className="font-semibold text-white">{selectedPage}</span> /{" "}
              {effectivePages.length}
            </span>
            <div className="h-4 w-px bg-slate-700" />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-7 w-7 text-slate-300 hover:bg-slate-800 hover:text-white"
              disabled={currentIndex <= 0}
              aria-label="Diapositive précédente"
              title="Diapositive précédente (←)"
              onClick={() =>
                setRequestedPage(effectivePages[Math.max(0, currentIndex - 1)] ?? selectedPage)
              }
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-7 w-7 text-slate-300 hover:bg-slate-800 hover:text-white"
              disabled={currentIndex >= effectivePages.length - 1}
              aria-label="Diapositive suivante"
              title="Diapositive suivante (→ ou Espace)"
              onClick={() =>
                setRequestedPage(
                  effectivePages[Math.min(effectivePages.length - 1, currentIndex + 1)] ??
                    selectedPage,
                )
              }
            >
              <ChevronRight className="size-4" />
            </Button>
            <div className="h-4 w-px bg-slate-700" />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="h-7 w-7 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Quitter le diaporama"
              title="Quitter le diaporama (Échap)"
              onClick={() => setPresentationMode(false)}
            >
              <X className="size-4" />
            </Button>
          </div>

          {/* Centered Presentation Slide Canvas */}
          <div
            data-testid="presentation-slide-stage"
            className={`relative aspect-video w-full max-w-6xl shrink-0 overflow-hidden rounded-lg border border-slate-700/80 shadow-2xl transition-colors duration-200 ${activeTheme.bgClass} ${activeTheme.textClass}`}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              if (clickX > rect.width * 0.4) {
                if (currentIndex < effectivePages.length - 1) {
                  setRequestedPage(effectivePages[currentIndex + 1] ?? selectedPage);
                }
              } else {
                if (currentIndex > 0) {
                  setRequestedPage(effectivePages[currentIndex - 1] ?? selectedPage);
                }
              }
            }}
          >
            {selectedImages.map((image, index) => (
              <div
                key={`pres:${selectedPage}:image:${index}`}
                role="img"
                aria-label={`Illustration ${index + 1} de la diapositive ${selectedPage}`}
                className="pointer-events-none absolute bg-contain bg-center bg-no-repeat"
                style={{
                  left: `${image.box?.left ?? 0}%`,
                  top: `${image.box?.top ?? 0}%`,
                  width: `${image.box?.width ?? 100}%`,
                  height: `${image.box?.height ?? 100}%`,
                  backgroundImage: `url(${image.src})`,
                }}
              />
            ))}
            {selectedBlocks.map(({ block, index }, position) => {
              const box = block.box ?? {
                left: 7,
                top: Math.min(72, 9 + position * 14),
                width: 86,
                height: 12,
              };
              const style = {
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
                textAlign: block.align ?? "left",
                color: block.color,
                backgroundColor: block.fill,
              } as const;

              if (block.chart) {
                return (
                  <div
                    key={`pres:${block.file}:${block.index}:${index}`}
                    className="absolute overflow-hidden"
                    style={style}
                  >
                    <SvgSlideChart chart={block.chart} />
                  </div>
                );
              }

              if (block.table) {
                return (
                  <div
                    key={`pres:${block.file}:${block.index}:${index}`}
                    className="absolute overflow-auto border border-slate-200 bg-white"
                    style={style}
                  >
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-slate-100 font-semibold">
                        <tr>
                          {block.table.headers.map((heading, column) => (
                            <th
                              key={`pres:${block.file}:${block.index}:h:${column}`}
                              className="border-b px-2 py-1.5"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.table.rows.map((row, rowIndex) => (
                          <tr key={`pres:${block.file}:${block.index}:r:${rowIndex}`}>
                            {row.map((val, colIndex) => (
                              <td
                                key={`pres:${block.file}:${block.index}:c:${rowIndex}:${colIndex}`}
                                className="border-b px-2 py-1"
                              >
                                {val}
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
                <div
                  key={`pres:${block.file}:${block.index}:${index}`}
                  className="absolute flex items-center overflow-hidden"
                  style={style}
                >
                  <p
                    className={`w-full whitespace-pre-wrap leading-snug ${block.heading ? `font-bold ${currentTheme !== "classic" ? activeTheme.accentClass : "text-slate-900"}` : currentTheme !== "classic" ? activeTheme.textClass : "text-slate-700"}`}
                    style={{
                      fontSize: `clamp(12px, ${Math.min(block.fontSize ?? (block.heading ? 24 : 16), 36) / 16}vw, ${Math.min(block.fontSize ?? (block.heading ? 24 : 16), 36)}px)`,
                    }}
                  >
                    {block.text}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Bottom helper text */}
          <div className="mt-3 flex items-center gap-4 text-xs text-slate-400">
            <span>Navigation : Flèches / Espace / Clic</span>
            <span>•</span>
            <span>Quitter : Échap</span>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {exportModalOpen && (
        <div
          data-testid="powerpoint-image-export-modal"
          role="dialog"
          aria-label="Exporter la présentation"
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-stone-200 bg-background shadow-2xl dark:border-stone-800">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5 dark:border-stone-800">
              <div className="flex items-center gap-2.5">
                <FileImage className="size-5 text-orange-600 dark:text-orange-400" />
                <h2 className="text-sm font-semibold text-foreground">
                  Exporter la Présentation en Images / Diaporama
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-testid="close-export-modal-btn"
                onClick={() => setExportModalOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Modal Body */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto p-5 md:grid-cols-12">
              {/* Left Column: Visual Preview & Carousel */}
              <div className="flex flex-col gap-3 md:col-span-7">
                <div className="flex items-center justify-between text-xs font-medium text-stone-600 dark:text-stone-400">
                  <span>Aperçu de la diapositive</span>
                  <span
                    data-testid="export-slide-indicator"
                    className="font-semibold text-foreground"
                  >
                    Diapositive {exportPreviewPage} / {effectivePages.length}
                  </span>
                </div>

                {/* Slide Preview Stage */}
                <div
                  data-testid="export-slide-preview"
                  className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-stone-300 bg-stone-950 shadow-inner dark:border-stone-700"
                >
                  <div
                    className="h-full w-full"
                    dangerouslySetInnerHTML={{
                      __html: generateSlideSvg(exportPreviewPage, blocks, images, currentTheme),
                    }}
                  />
                </div>

                {/* Carousel Navigation Buttons */}
                <div className="flex items-center justify-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="export-carousel-prev-btn"
                    disabled={effectivePages.indexOf(exportPreviewPage) <= 0}
                    onClick={() => {
                      const idx = effectivePages.indexOf(exportPreviewPage);
                      if (idx > 0) setExportPreviewPage(effectivePages[idx - 1]);
                    }}
                  >
                    <ChevronLeft className="size-4" /> Précédente
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="export-carousel-next-btn"
                    disabled={
                      effectivePages.indexOf(exportPreviewPage) >= effectivePages.length - 1
                    }
                    onClick={() => {
                      const idx = effectivePages.indexOf(exportPreviewPage);
                      if (idx < effectivePages.length - 1)
                        setExportPreviewPage(effectivePages[idx + 1]);
                    }}
                  >
                    Suivante <ChevronRight className="size-4" />
                  </Button>
                </div>

                {/* Thumbnail Strip */}
                <div
                  data-testid="export-thumbnail-strip"
                  className="flex gap-2 overflow-x-auto rounded-lg border border-stone-200 bg-stone-100 p-2 dark:border-stone-800 dark:bg-stone-900"
                >
                  {effectivePages.map((page) => {
                    const active = page === exportPreviewPage;
                    return (
                      <button
                        key={page}
                        type="button"
                        data-testid={`export-thumb-${page}`}
                        onClick={() => setExportPreviewPage(page)}
                        className={`flex aspect-video w-20 shrink-0 flex-col items-center justify-center rounded border text-[10px] font-semibold transition-all ${
                          active
                            ? "border-orange-500 bg-orange-100 text-orange-950 ring-2 ring-orange-400 dark:bg-orange-950/60 dark:text-orange-100"
                            : "border-stone-300 bg-background text-stone-600 hover:border-stone-400 dark:border-stone-700 dark:text-stone-400"
                        }`}
                      >
                        <span>D{page}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Settings & Export Actions */}
              <div className="flex flex-col justify-between gap-5 md:col-span-5">
                <div className="space-y-4">
                  {/* Scope */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Portée de l'export
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="export-scope-all"
                        onClick={() => setExportScope("all")}
                        className={`rounded-md border p-2 text-left text-xs transition-colors ${
                          exportScope === "all"
                            ? "border-orange-500 bg-orange-50 font-semibold text-orange-950 dark:bg-orange-950/40 dark:text-orange-200"
                            : "border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-900"
                        }`}
                      >
                        Toutes les diapos ({effectivePages.length})
                      </button>
                      <button
                        type="button"
                        data-testid="export-scope-current"
                        onClick={() => setExportScope("current")}
                        className={`rounded-md border p-2 text-left text-xs transition-colors ${
                          exportScope === "current"
                            ? "border-orange-500 bg-orange-50 font-semibold text-orange-950 dark:bg-orange-950/40 dark:text-orange-200"
                            : "border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-900"
                        }`}
                      >
                        Diapo {exportPreviewPage} seule
                      </button>
                    </div>
                  </div>

                  {/* Format */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Format
                    </label>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        data-testid="export-format-html"
                        onClick={() => setExportFormat("html")}
                        className={`w-full rounded-md border p-2 text-left text-xs transition-colors ${
                          exportFormat === "html"
                            ? "border-orange-500 bg-orange-50 font-semibold text-orange-950 dark:bg-orange-950/40 dark:text-orange-200"
                            : "border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-900"
                        }`}
                      >
                        <div className="font-medium">Diaporama HTML Autonome</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          Interactif avec carrousel, plein écran et navigation clavier
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="export-format-svg"
                        onClick={() => setExportFormat("svg")}
                        className={`w-full rounded-md border p-2 text-left text-xs transition-colors ${
                          exportFormat === "svg"
                            ? "border-orange-500 bg-orange-50 font-semibold text-orange-950 dark:bg-orange-950/40 dark:text-orange-200"
                            : "border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-900"
                        }`}
                      >
                        <div className="font-medium">Image Vectorielle SVG (HD 960x540)</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          Net sans pixellisation, parfait pour rapports et e-mails
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="export-format-json"
                        onClick={() => setExportFormat("json")}
                        className={`w-full rounded-md border p-2 text-left text-xs transition-colors ${
                          exportFormat === "json"
                            ? "border-orange-500 bg-orange-50 font-semibold text-orange-950 dark:bg-orange-950/40 dark:text-orange-200"
                            : "border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-900"
                        }`}
                      >
                        <div className="font-medium">Structure Données JSON</div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          Export brut des diapositives et zones de texte
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Feedback notifications */}
                  {savedFeedback && (
                    <div
                      data-testid="export-saved-feedback"
                      className="flex items-center gap-2 rounded-md bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                    >
                      <Check className="size-4 shrink-0 text-emerald-600" />
                      <span>{savedFeedback}</span>
                    </div>
                  )}
                  {copiedFeedback && (
                    <div
                      data-testid="export-copied-badge"
                      className="flex items-center gap-2 rounded-md bg-sky-50 p-2.5 text-xs font-medium text-sky-800 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800"
                    >
                      <Check className="size-4 shrink-0 text-sky-600" />
                      <span>Code copié dans le presse-papier !</span>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
                  <Button
                    type="button"
                    variant="default"
                    className="w-full gap-2 bg-orange-600 hover:bg-orange-700 text-white"
                    data-testid="export-save-to-desktop-btn"
                    onClick={handleExportSaveToDesktop}
                  >
                    <FolderPlus className="size-4" /> Enregistrer sur le Bureau
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5"
                      data-testid="export-download-btn"
                      onClick={handleExportDownload}
                    >
                      <Download className="size-3.5" /> Télécharger
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5"
                      data-testid="export-copy-btn"
                      onClick={handleExportCopy}
                    >
                      <Copy className="size-3.5" /> Copier
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
