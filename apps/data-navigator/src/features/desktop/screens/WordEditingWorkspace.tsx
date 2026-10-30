"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BarChart2,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  FileText,
  Heading,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Plus,
  Printer,
  Replace,
  Rows3,
  Search,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import type { ReadingBlock, ReadingTableData } from "@/features/desktop/screens/OfficeReadingView";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { copyTextToClipboard } from "@/platform/collab/copy-text";

interface WordEditingWorkspaceProps {
  blocks: ReadingBlock[];
  onChange: (index: number, text: string) => void;
  onAddBlock?: (page: number, heading: boolean) => void;
  onRemoveBlock?: (index: number) => void;
  onToggleHeading?: (index: number) => void;
  onChangeAlign?: (index: number, align: "left" | "center" | "right") => void;
  onToggleStyle?: (index: number, style: "bold" | "italic" | "underline" | "strikethrough") => void;
  onSetColor?: (index: number, color?: string, fill?: string) => void;
  onToggleList?: (index: number, listType: "bullet" | "number") => void;
  onAddTable?: (page: number) => void;
  onUpdateTable?: (index: number, table: ReadingTableData) => void;
  onRemoveTable?: (index: number) => void;
  readOnly?: boolean;
}

export default function WordEditingWorkspace({
  blocks,
  onChange,
  onAddBlock,
  onRemoveBlock,
  onToggleHeading,
  onChangeAlign,
  onToggleStyle,
  onSetColor,
  onToggleList,
  onAddTable,
  onUpdateTable,
  onRemoveTable,
  readOnly = false,
}: WordEditingWorkspaceProps) {
  const instanceId = useId();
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
  const pages = Array.from(new Set(blocks.map((block) => block.page))).sort((a, b) => a - b);
  const effectivePages = pages.length > 0 ? pages : [1];
  const headings = blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => block.heading);

  // Live Statistics
  const stats = useMemo(() => {
    let wordCount = 0;
    let charCount = 0;
    let charCountNoSpaces = 0;

    for (const b of blocks) {
      if (b.table) {
        for (const h of b.table.headers) {
          wordCount += h.match(/\S+/g)?.length ?? 0;
          charCount += h.length;
          charCountNoSpaces += h.replace(/\s/g, "").length;
        }
        for (const row of b.table.rows) {
          for (const cell of row) {
            wordCount += cell.match(/\S+/g)?.length ?? 0;
            charCount += cell.length;
            charCountNoSpaces += cell.replace(/\s/g, "").length;
          }
        }
      } else {
        wordCount += b.text.match(/\S+/g)?.length ?? 0;
        charCount += b.text.length;
        charCountNoSpaces += b.text.replace(/\s/g, "").length;
      }
    }
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));
    return { wordCount, charCount, charCountNoSpaces, readingMinutes };
  }, [blocks]);

  // Search & Replace State
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Active Block State for Toolbar
  const [activeBlockIndex, setActiveBlockIndex] = useState<number | null>(null);

  // Zoom & Print Preview State
  const [zoom, setZoom] = useState(100);
  const [printPreview, setPrintPreview] = useState(false);

  // Table of Contents State
  const [showToc, setShowToc] = useState(false);
  const [copiedToc, setCopiedToc] = useState(false);

  // Detailed Document Metrics Modal State
  const [showMetricsModal, setShowMetricsModal] = useState(false);

  const handleCopyToc = async () => {
    if (headings.length === 0) return;
    const lines = headings.map(
      ({ block }, i) => `${i + 1}. ${block.text || block.label} ...... Page ${block.page || 1}`,
    );
    const text = `# Table des Matières\n\n${lines.join("\n")}`;
    try {
      await copyTextToClipboard(text);
      setCopiedToc(true);
      setTimeout(() => setCopiedToc(false), 2000);
    } catch {
      setCopiedToc(false);
      toast.error("Impossible de copier la table des matières");
    }
  };

  // Search Matches Calculation
  const searchMatches = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const matches: Array<{ blockIndex: number; matchOffset: number }> = [];
    blocks.forEach((block, bIdx) => {
      if (block.table) return;
      const lower = block.text.toLowerCase();
      let pos = lower.indexOf(q);
      while (pos !== -1) {
        matches.push({ blockIndex: bIdx, matchOffset: pos });
        pos = lower.indexOf(q, pos + q.length);
      }
    });
    return matches;
  }, [blocks, searchQuery]);

  // Keyboard shortcut Ctrl+F to open search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isActiveWindow) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setShowSearch(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === "Escape" && showSearch) {
        setShowSearch(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActiveWindow, showSearch]);

  const moveTo = (index: number) => {
    document.getElementById(`${instanceId}-block-${index}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  const handleNextMatch = () => {
    if (!searchMatches.length) return;
    const nextIdx = (activeMatchIndex + 1) % searchMatches.length;
    setActiveMatchIndex(nextIdx);
    const target = searchMatches[nextIdx];
    if (target) moveTo(target.blockIndex);
  };

  const handlePrevMatch = () => {
    if (!searchMatches.length) return;
    const prevIdx = (activeMatchIndex - 1 + searchMatches.length) % searchMatches.length;
    setActiveMatchIndex(prevIdx);
    const target = searchMatches[prevIdx];
    if (target) moveTo(target.blockIndex);
  };

  const handleReplaceOne = () => {
    if (!searchMatches.length || readOnly) return;
    const current = searchMatches[activeMatchIndex];
    if (!current) return;
    const targetBlock = blocks[current.blockIndex];
    if (!targetBlock) return;
    const text = targetBlock.text;
    const q = searchQuery;
    const idx = text.toLowerCase().indexOf(q.toLowerCase(), current.matchOffset);
    if (idx !== -1) {
      const newText = text.slice(0, idx) + replaceQuery + text.slice(idx + q.length);
      onChange(current.blockIndex, newText);
    }
  };

  const handleReplaceAll = () => {
    if (!searchQuery.trim() || readOnly) return;
    const q = searchQuery.toLowerCase();
    blocks.forEach((block, bIdx) => {
      if (block.table) return;
      if (block.text.toLowerCase().includes(q)) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
        const newText = block.text.replace(regex, replaceQuery);
        onChange(bIdx, newText);
      }
    });
  };

  // Color presets
  const TEXT_COLORS = [
    { label: "Défaut", color: undefined },
    { label: "Bleu", color: "#2563eb" },
    { label: "Vert", color: "#16a34a" },
    { label: "Rouge", color: "#dc2626" },
    { label: "Ambre", color: "#d97706" },
    { label: "Violet", color: "#9333ea" },
  ];

  const HIGHLIGHT_COLORS = [
    { label: "Sans", fill: undefined },
    { label: "Jaune", fill: "#fef08a" },
    { label: "Vert", fill: "#bbf7d0" },
    { label: "Rose", fill: "#fbcfe8" },
    { label: "Bleu", fill: "#bfdbfe" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[92rem] flex-col gap-5 pb-10">
      {/* ── Search & Replace Bar (Ctrl+F) ── */}
      {showSearch && (
        <div className="sticky top-2 z-30 w-full max-w-3xl rounded-lg border border-slate-300 bg-[#fffdfa] p-3 text-slate-900 shadow-[0_8px_24px_-16px_rgba(30,41,59,0.55)]">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Search className="size-3.5 text-blue-600 dark:text-blue-400" />
              <span>Rechercher & Remplacer</span>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="size-6"
              aria-label="Fermer la recherche"
              onClick={() => setShowSearch(false)}
            >
              <X className="size-3.5" />
            </Button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <div className="flex flex-1 min-w-44 items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
              <Search className="size-3 text-muted-foreground" />
              <input
                ref={searchInputRef}
                aria-label="Rechercher dans le document"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setActiveMatchIndex(0);
                }}
                placeholder="Rechercher dans le document…"
                className="w-full bg-transparent text-xs outline-none"
              />
              <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                {searchMatches.length > 0
                  ? `${activeMatchIndex + 1}/${searchMatches.length}`
                  : searchQuery
                    ? "0 résultat"
                    : ""}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="outline"
                className="size-7"
                disabled={!searchMatches.length}
                onClick={handlePrevMatch}
                title="Occurence précédente"
              >
                <ChevronUp className="size-3.5" />
              </Button>
              <Button
                size="icon"
                variant="outline"
                className="size-7"
                disabled={!searchMatches.length}
                onClick={handleNextMatch}
                title="Occurence suivante"
              >
                <ChevronDown className="size-3.5" />
              </Button>
            </div>

            {!readOnly && (
              <>
                <div className="flex flex-1 min-w-44 items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
                  <Replace className="size-3 text-muted-foreground" />
                  <input
                    aria-label="Remplacer par"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder="Remplacer par…"
                    className="w-full bg-transparent text-xs outline-none"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={!searchMatches.length}
                  onClick={handleReplaceOne}
                >
                  Remplacer
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={!searchMatches.length}
                  onClick={handleReplaceAll}
                >
                  Tout remplacer
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="flex min-w-0 gap-5 xl:gap-8">
        {/* ── Document Outline & Insert Tools ── */}
        <aside
          className={`${printPreview ? "hidden" : "hidden lg:block"} w-52 shrink-0 self-start lg:sticky lg:top-4 xl:w-56`}
        >
          <div className="space-y-4 rounded-lg border border-slate-200 bg-[#f8f9f8] p-3.5 dark:border-slate-700 dark:bg-slate-900">
            <div>
              <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-[0.08em] dark:border-slate-700">
                <span className="flex items-center gap-1.5">
                  <List className="size-4 text-blue-600 dark:text-blue-400" />
                  Plan
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6 text-muted-foreground"
                  title="Rechercher dans le plan"
                  onClick={() => setShowSearch(true)}
                >
                  <Search className="size-3.5" />
                </Button>
              </div>
              {headings.length > 0 ? (
                <nav aria-label="Titres du document" className="max-h-56 space-y-1 overflow-y-auto">
                  {headings.map(({ block, index }) => (
                    <Button
                      key={`${block.file}:${block.index}:${index}`}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto w-full justify-start whitespace-normal rounded-md px-2.5 py-2 text-left text-xs leading-snug hover:bg-blue-50 hover:text-blue-800 dark:hover:bg-slate-800"
                      onClick={() => moveTo(index)}
                    >
                      <span className="line-clamp-2">{block.text || block.label}</span>
                    </Button>
                  ))}
                </nav>
              ) : (
                <p className="px-1 text-xs leading-relaxed text-muted-foreground">
                  Les titres du document apparaîtront ici.
                </p>
              )}
            </div>

            {!readOnly && (
              <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-700">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Insérer
                </span>
                {onAddBlock && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-full justify-start gap-1.5 text-xs"
                      onClick={() =>
                        onAddBlock(effectivePages[effectivePages.length - 1] ?? 1, false)
                      }
                    >
                      <Plus className="size-3" />
                      Paragraphe
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-full justify-start gap-1.5 text-xs text-blue-600 dark:text-blue-400"
                      onClick={() =>
                        onAddBlock(effectivePages[effectivePages.length - 1] ?? 1, true)
                      }
                    >
                      <Heading className="size-3" />
                      Titre
                    </Button>
                  </>
                )}
                {onAddTable && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 w-full justify-start gap-1.5 text-xs text-emerald-600 dark:text-emerald-400"
                    onClick={() => onAddTable(effectivePages[effectivePages.length - 1] ?? 1)}
                  >
                    <Table className="size-3" />
                    Tableau (3×3)
                  </Button>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* ── Document Pages & Editor ── */}
        <section aria-label="Pages du document" className="min-w-0 flex-1">
          {/* Header Stats Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#f8f9f8] px-3 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:px-4">
            <div
              className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
              data-testid="word-stats-bar"
            >
              <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                <FileText className="size-4 text-blue-700 dark:text-blue-400" />
                Document
              </span>
              <span className="hidden h-4 w-px bg-slate-300 dark:bg-slate-600 sm:block" />
              <span>
                {effectivePages.length} {effectivePages.length === 1 ? "page" : "pages"}
              </span>
              <span className="tabular-nums" data-testid="word-count-badge">
                {stats.wordCount} mots
              </span>
              <span className="hidden tabular-nums sm:inline" data-testid="char-count-badge">
                {stats.charCount} caractères
              </span>
              <span className="hidden md:inline" data-testid="reading-time-badge">
                ~{stats.readingMinutes} min de lecture
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Detailed Metrics Modal Button */}
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="show-stats-modal-btn"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => setShowMetricsModal(true)}
                title="Statistiques détaillées du document"
              >
                <BarChart2 className="size-3 text-blue-600" />
                <span className="hidden sm:inline">Statistiques</span>
              </Button>

              {/* Zoom Controls */}
              <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-5 text-slate-500 hover:text-slate-900"
                  disabled={zoom <= 50}
                  onClick={() => setZoom((z) => Math.max(50, z - 25))}
                  title="Zoom arrière (-25%)"
                  aria-label="Zoom arrière"
                >
                  <ZoomOut className="size-3" />
                </Button>
                <span className="min-w-8 text-center font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300">
                  {zoom}%
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-5 text-slate-500 hover:text-slate-900"
                  disabled={zoom >= 200}
                  onClick={() => setZoom((z) => Math.min(200, z + 25))}
                  title="Zoom avant (+25%)"
                  aria-label="Zoom avant"
                >
                  <ZoomIn className="size-3" />
                </Button>
              </div>

              {/* Table of Contents Toggle */}
              <Button
                type="button"
                size="sm"
                data-testid="toggle-toc-btn"
                variant={showToc ? "default" : "outline"}
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => setShowToc((v) => !v)}
                title="Afficher la table des matières générée"
              >
                <BookOpen className="size-3" />
                <span>Sommaire</span>
                {headings.length > 0 && (
                  <span className="rounded-full bg-blue-500/20 px-1 py-0.2 text-[9px] font-bold text-blue-700 dark:text-blue-300">
                    {headings.length}
                  </span>
                )}
              </Button>

              {/* Print Preview Mode Toggle */}
              <Button
                type="button"
                size="sm"
                variant={printPreview ? "default" : "outline"}
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => setPrintPreview((v) => !v)}
                title="Aperçu avant impression (format page A4)"
              >
                <Eye className="size-3" />
                <span>{printPreview ? "Édition" : "Aperçu impression"}</span>
              </Button>

              {/* Print Button */}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 px-2 text-xs"
                onClick={() => window.print()}
                title="Imprimer ou enregistrer en PDF (Ctrl+P)"
              >
                <Printer className="size-3" />
                <span className="hidden sm:inline">Imprimer</span>
              </Button>

              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1.5 px-2 text-xs text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300"
                onClick={() => setShowSearch((v) => !v)}
                title="Rechercher (Ctrl+F)"
                aria-label="Rechercher (Ctrl+F)"
              >
                <Search className="size-3" />
                {showSearch ? "Fermer" : "Rechercher"}
              </Button>
              {readOnly && <span className="font-medium text-amber-600">Lecture seule</span>}
            </div>
          </div>

          {/* ── Executive Table of Contents (Sommaire) ── */}
          {showToc && (
            <div
              data-testid="document-toc-card"
              className="mb-4 rounded-xl border border-blue-200/90 bg-blue-50/60 p-4 shadow-xs dark:border-blue-900/50 dark:bg-slate-900/80"
            >
              <div className="flex items-center justify-between border-b border-blue-200/60 pb-2.5 dark:border-blue-900/40">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <BookOpen className="size-4 text-blue-600 dark:text-blue-400" />
                  <span>Table des Matières</span>
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                    {headings.length} section{headings.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="copy-toc-btn"
                    disabled={headings.length === 0}
                    className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={handleCopyToc}
                    title="Copier la table des matières au presse-papier"
                  >
                    {copiedToc ? (
                      <>
                        <Check className="size-3 text-emerald-600" />
                        <span className="font-medium text-emerald-600">Copié !</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        <span>Copier</span>
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    data-testid="close-toc-btn"
                    className="size-6 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowToc(false)}
                    title="Fermer le sommaire"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>

              {headings.length === 0 ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  Aucun titre détecté dans ce document. Ajoutez un bloc Titre pour générer la table
                  des matières.
                </p>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {headings.map(({ block, index }, i) => (
                    <button
                      key={`toc-${block.file}:${block.index}:${index}`}
                      type="button"
                      data-testid={`toc-item-${index}`}
                      onClick={() => moveTo(index)}
                      className="group flex w-full items-baseline text-left text-xs transition hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      <span className="mr-2 font-semibold tabular-nums text-muted-foreground group-hover:text-blue-600">
                        {i + 1}.
                      </span>
                      <span className="max-w-[70%] truncate font-medium text-foreground group-hover:text-blue-600">
                        {block.text || block.label}
                      </span>
                      <span className="mx-2 flex-1 border-b border-dotted border-border/80" />
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground group-hover:text-foreground">
                        Page {block.page || 1}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Detailed Document Metrics Modal ── */}
          {showMetricsModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Statistiques du document"
              data-testid="document-metrics-modal"
              className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <div className="grid size-8 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      <BarChart2 className="size-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        Statistiques du document
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        Volumétrie & temps de lecture estimé
                      </p>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    data-testid="close-metrics-modal-btn"
                    onClick={() => setShowMetricsModal(false)}
                    aria-label="Fermer les statistiques"
                  >
                    <X className="size-4" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-3 py-4 text-xs">
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">Mots</span>
                    <p
                      className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums"
                      data-testid="modal-word-count"
                    >
                      {stats.wordCount.toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">Caractères (total)</span>
                    <p
                      className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums"
                      data-testid="modal-char-count"
                    >
                      {stats.charCount.toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">
                      Caractères (sans espaces)
                    </span>
                    <p
                      className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums"
                      data-testid="modal-char-no-spaces"
                    >
                      {stats.charCountNoSpaces.toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">Pages estimées</span>
                    <p
                      className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums"
                      data-testid="modal-page-count"
                    >
                      {effectivePages.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">Lecture silencieuse</span>
                    <p
                      className="mt-1 font-mono text-xs font-semibold text-foreground flex items-center gap-1.5"
                      data-testid="modal-reading-time"
                    >
                      <Clock className="size-3.5 text-blue-500 shrink-0" />~{stats.readingMinutes}{" "}
                      min (200 m/min)
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/40 p-3">
                    <span className="text-[11px] text-muted-foreground">Élocution / Discours</span>
                    <p
                      className="mt-1 font-mono text-xs font-semibold text-foreground flex items-center gap-1.5"
                      data-testid="modal-speaking-time"
                    >
                      <Clock className="size-3.5 text-amber-500 shrink-0" />~
                      {Math.max(1, Math.ceil(stats.wordCount / 130))} min (130 m/min)
                    </p>
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-3">
                  <Button size="sm" onClick={() => setShowMetricsModal(false)}>
                    Fermer
                  </Button>
                </div>
              </div>
            </div>
          )}

          {!readOnly && (onAddBlock || onAddTable) && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-[#fffdfa] p-2.5 dark:border-slate-700 dark:bg-slate-900 lg:hidden">
              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Insérer
              </span>
              {onAddBlock && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() =>
                      onAddBlock(effectivePages[effectivePages.length - 1] ?? 1, false)
                    }
                  >
                    <Plus className="size-3" /> Paragraphe
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs text-blue-600 dark:text-blue-400"
                    onClick={() => onAddBlock(effectivePages[effectivePages.length - 1] ?? 1, true)}
                  >
                    <Heading className="size-3" /> Titre
                  </Button>
                </>
              )}
              {onAddTable && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs text-emerald-600 dark:text-emerald-400"
                  onClick={() => onAddTable(effectivePages[effectivePages.length - 1] ?? 1)}
                >
                  <Table className="size-3" /> Tableau (3×3)
                </Button>
              )}
            </div>
          )}

          {blocks.length === 0 ? (
            <div className="mx-auto flex min-h-72 w-full max-w-[52rem] flex-col items-center justify-center space-y-3 border border-dashed border-slate-300 bg-[#fffdfa] p-10 text-center text-sm text-slate-500">
              <FileText className="size-7 text-slate-400" aria-hidden="true" />
              <p className="font-medium text-slate-700">
                Ce document ne contient pas encore de texte modifiable.
              </p>
              {!readOnly && onAddBlock && (
                <Button
                  size="sm"
                  onClick={() => onAddBlock(1, false)}
                  className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="size-3.5" />
                  Ajouter un premier paragraphe
                </Button>
              )}
            </div>
          ) : (
            <div
              className="space-y-6 transition-transform duration-150"
              style={{
                transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
                transformOrigin: "top center",
              }}
            >
              {effectivePages.map((page) => (
                <article
                  key={page}
                  aria-label={`Page ${page}`}
                  data-word-page={page}
                  className="print-page mx-auto min-h-[42rem] w-full max-w-[52rem] border border-slate-300 bg-[#fffdfa] px-5 py-8 text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.08)] sm:px-12 sm:py-11 xl:px-16"
                >
                  {/* Page header */}
                  <div className="mb-9 flex items-center justify-between border-b border-slate-200 pb-3 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5 font-medium uppercase tracking-wider">
                      <Rows3 className="size-3.5" /> Page {page}
                    </span>
                    <span className="tracking-wide">
                      {printPreview
                        ? `Aperçu · Page ${page} / ${effectivePages.length}`
                        : "Édition"}
                    </span>
                  </div>

                  {/* Blocks inside this page */}
                  <div className="space-y-5">
                    {blocks.map((block, index) => {
                      if (block.page !== page) return null;

                      // ── Table Block ──
                      if (block.table) {
                        return (
                          <div
                            key={`${block.file}:${block.index}:${index}`}
                            id={`${instanceId}-block-${index}`}
                            className="group relative rounded-md border border-slate-200 bg-white p-3 transition-colors focus-within:border-blue-300"
                          >
                            <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                              <span className="flex items-center gap-1 font-semibold text-slate-700">
                                <Table className="size-3 text-emerald-600" />
                                {block.label || "Tableau"}
                              </span>
                              {!readOnly && !printPreview && onUpdateTable && (
                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-[11px] text-emerald-700 hover:bg-emerald-50"
                                    title="Ajouter une ligne"
                                    onClick={() => {
                                      const table = block.table!;
                                      const newRow = Array(table.headers.length).fill("");
                                      onUpdateTable(index, {
                                        headers: table.headers,
                                        rows: [...table.rows, newRow],
                                      });
                                    }}
                                  >
                                    + Ligne
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-[11px] text-slate-600 hover:bg-slate-100"
                                    disabled={block.table.rows.length <= 1}
                                    title="Supprimer la dernière ligne"
                                    onClick={() => {
                                      const table = block.table!;
                                      if (table.rows.length <= 1) return;
                                      onUpdateTable(index, {
                                        headers: table.headers,
                                        rows: table.rows.slice(0, -1),
                                      });
                                    }}
                                  >
                                    - Ligne
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-[11px] text-blue-700 hover:bg-blue-50"
                                    title="Ajouter une colonne"
                                    onClick={() => {
                                      const table = block.table!;
                                      const nextColNum = table.headers.length + 1;
                                      onUpdateTable(index, {
                                        headers: [...table.headers, `Col ${nextColNum}`],
                                        rows: table.rows.map((r) => [...r, ""]),
                                      });
                                    }}
                                  >
                                    + Colonne
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-[11px] text-slate-600 hover:bg-slate-100"
                                    disabled={block.table.headers.length <= 1}
                                    title="Supprimer la dernière colonne"
                                    onClick={() => {
                                      const table = block.table!;
                                      if (table.headers.length <= 1) return;
                                      onUpdateTable(index, {
                                        headers: table.headers.slice(0, -1),
                                        rows: table.rows.map((r) => r.slice(0, -1)),
                                      });
                                    }}
                                  >
                                    - Colonne
                                  </Button>
                                  {onRemoveTable && (
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      className="size-6 text-red-500 hover:bg-red-50 hover:text-red-700 ml-1"
                                      title="Supprimer le tableau"
                                      onClick={() => onRemoveTable(index)}
                                    >
                                      <Trash2 className="size-3" />
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="overflow-x-auto rounded border border-slate-200">
                              <table className="w-full border-collapse text-left text-xs">
                                <thead className="bg-slate-100">
                                  <tr>
                                    {block.table.headers.map((headingText, colIdx) => (
                                      <th
                                        key={`th:${colIdx}`}
                                        className="border-b border-slate-200 p-1 font-semibold"
                                      >
                                        <input
                                          value={headingText}
                                          readOnly={readOnly}
                                          onChange={(e) => {
                                            if (!onUpdateTable || readOnly) return;
                                            const newHeaders = [...block.table!.headers];
                                            newHeaders[colIdx] = e.target.value;
                                            onUpdateTable(index, {
                                              headers: newHeaders,
                                              rows: block.table!.rows,
                                            });
                                          }}
                                          className="w-full bg-transparent px-1.5 py-1 text-xs font-semibold outline-none hover:bg-white focus:bg-white focus:ring-1 focus:ring-blue-500 rounded"
                                        />
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.table.rows.map((row, rowIdx) => (
                                    <tr key={`tr:${rowIdx}`}>
                                      {row.map((cellValue, colIdx) => (
                                        <td
                                          key={`td:${rowIdx}:${colIdx}`}
                                          className="border-b border-slate-100 p-1"
                                        >
                                          <input
                                            value={cellValue}
                                            readOnly={readOnly}
                                            onChange={(e) => {
                                              if (!onUpdateTable || readOnly) return;
                                              const newRows = block.table!.rows.map((r, ri) =>
                                                ri === rowIdx
                                                  ? r.map((c, ci) =>
                                                      ci === colIdx ? e.target.value : c,
                                                    )
                                                  : r,
                                              );
                                              onUpdateTable(index, {
                                                headers: block.table!.headers,
                                                rows: newRows,
                                              });
                                            }}
                                            className="w-full bg-transparent px-1.5 py-1 text-xs outline-none hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-blue-500 rounded"
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      }

                      // ── Text / Paragraph / Heading Block ──
                      const isFocused = activeBlockIndex === index;

                      return (
                        <div
                          key={`${block.file}:${block.index}:${index}`}
                          id={`${instanceId}-block-${index}`}
                          role="group"
                          className="group relative rounded-md p-1.5 transition-colors hover:bg-slate-50/70 focus-within:bg-blue-50/35"
                          onFocus={() => setActiveBlockIndex(index)}
                        >
                          {/* Formatting Toolbar on Active / Hover */}
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
                            <span className="truncate">{block.label}</span>
                            {!readOnly && !printPreview && (
                              <div
                                className={`flex flex-wrap items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5 transition-opacity sm:group-focus-within:opacity-100 ${
                                  isFocused
                                    ? "opacity-100"
                                    : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                                }`}
                              >
                                {/* Bold */}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  className={`size-5 p-0 ${
                                    block.bold
                                      ? "bg-slate-200 text-blue-700 font-bold"
                                      : "text-slate-600 hover:text-black"
                                  }`}
                                  title="Gras (Bold)"
                                  onClick={() => onToggleStyle?.(index, "bold")}
                                >
                                  <Bold className="size-3" />
                                </Button>

                                {/* Italic */}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  className={`size-5 p-0 ${
                                    block.italic
                                      ? "bg-slate-200 text-blue-700 italic"
                                      : "text-slate-600 hover:text-black"
                                  }`}
                                  title="Italique"
                                  onClick={() => onToggleStyle?.(index, "italic")}
                                >
                                  <Italic className="size-3" />
                                </Button>

                                {/* Underline */}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  className={`size-5 p-0 ${
                                    block.underline
                                      ? "bg-slate-200 text-blue-700 underline"
                                      : "text-slate-600 hover:text-black"
                                  }`}
                                  title="Souligné"
                                  onClick={() => onToggleStyle?.(index, "underline")}
                                >
                                  <Underline className="size-3" />
                                </Button>

                                {/* Strikethrough */}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  className={`size-5 p-0 ${
                                    block.strikethrough
                                      ? "bg-slate-200 text-blue-700 line-through"
                                      : "text-slate-600 hover:text-black"
                                  }`}
                                  title="Barré"
                                  onClick={() => onToggleStyle?.(index, "strikethrough")}
                                >
                                  <Strikethrough className="size-3" />
                                </Button>

                                <span className="h-3 w-px bg-slate-200 mx-0.5" />

                                {/* Heading Toggle */}
                                {onToggleHeading && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    className={`size-5 p-0 ${
                                      block.heading
                                        ? "bg-blue-100 text-blue-700 font-bold"
                                        : "text-slate-600 hover:text-black"
                                    }`}
                                    title={
                                      block.heading
                                        ? "Transformer en paragraphe"
                                        : "Transformer en titre"
                                    }
                                    onClick={() => onToggleHeading(index)}
                                  >
                                    <Heading className="size-3" />
                                  </Button>
                                )}

                                {/* Lists: Bullet / Number */}
                                {onToggleList && (
                                  <>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className={`size-5 p-0 ${
                                        block.listType === "bullet"
                                          ? "bg-blue-100 text-blue-700"
                                          : "text-slate-600 hover:text-black"
                                      }`}
                                      title="Liste à puces"
                                      onClick={() => onToggleList(index, "bullet")}
                                    >
                                      <List className="size-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className={`size-5 p-0 ${
                                        block.listType === "number"
                                          ? "bg-blue-100 text-blue-700"
                                          : "text-slate-600 hover:text-black"
                                      }`}
                                      title="Liste numérotée"
                                      onClick={() => onToggleList(index, "number")}
                                    >
                                      <ListOrdered className="size-3" />
                                    </Button>
                                  </>
                                )}

                                <span className="h-3 w-px bg-slate-200 mx-0.5" />

                                {/* Alignments */}
                                {onChangeAlign && (
                                  <>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className={`size-5 p-0 ${
                                        block.align === "left" || !block.align
                                          ? "text-blue-600 font-bold"
                                          : "text-slate-500"
                                      }`}
                                      title="Aligner à gauche"
                                      onClick={() => onChangeAlign(index, "left")}
                                    >
                                      <AlignLeft className="size-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className={`size-5 p-0 ${
                                        block.align === "center"
                                          ? "text-blue-600 font-bold"
                                          : "text-slate-500"
                                      }`}
                                      title="Centrer"
                                      onClick={() => onChangeAlign(index, "center")}
                                    >
                                      <AlignCenter className="size-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className={`size-5 p-0 ${
                                        block.align === "right"
                                          ? "text-blue-600 font-bold"
                                          : "text-slate-500"
                                      }`}
                                      title="Aligner à droite"
                                      onClick={() => onChangeAlign(index, "right")}
                                    >
                                      <AlignRight className="size-3" />
                                    </Button>
                                  </>
                                )}

                                <span className="h-3 w-px bg-slate-200 mx-0.5" />

                                {/* Color Picker Quick Menus */}
                                {onSetColor && (
                                  <div className="flex items-center gap-0.5">
                                    {/* Text Color dropdown trigger */}
                                    <div className="relative group/color">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="size-5 p-0 text-slate-600 hover:text-black"
                                        title="Couleur du texte"
                                      >
                                        <span
                                          className="text-[11px] font-bold"
                                          style={{ color: block.color || "inherit" }}
                                        >
                                          A
                                        </span>
                                      </Button>
                                      <div className="absolute top-full left-0 z-40 hidden gap-1 rounded border border-slate-200 bg-white p-1 shadow-md group-hover/color:flex group-focus-within/color:flex">
                                        {TEXT_COLORS.map((tc) => (
                                          <button
                                            key={tc.label}
                                            type="button"
                                            className="size-4 rounded-full border border-slate-300 hover:scale-110"
                                            style={{ backgroundColor: tc.color || "#000000" }}
                                            title={tc.label}
                                            onClick={() => onSetColor(index, tc.color, block.fill)}
                                          />
                                        ))}
                                      </div>
                                    </div>

                                    {/* Highlight Color dropdown trigger */}
                                    <div className="relative group/highlight">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="size-5 p-0 text-slate-600 hover:text-black"
                                        title="Surlignage"
                                      >
                                        <Highlighter className="size-3 text-amber-500" />
                                      </Button>
                                      <div className="absolute top-full left-0 z-40 hidden gap-1 rounded border border-slate-200 bg-white p-1 shadow-md group-hover/highlight:flex group-focus-within/highlight:flex">
                                        {HIGHLIGHT_COLORS.map((hc) => (
                                          <button
                                            key={hc.label}
                                            type="button"
                                            className="size-4 rounded border border-slate-300 hover:scale-110"
                                            style={{
                                              backgroundColor: hc.fill || "#ffffff",
                                            }}
                                            title={hc.label}
                                            onClick={() => onSetColor(index, block.color, hc.fill)}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {onRemoveBlock && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    className="size-5 p-0 text-red-500 hover:bg-red-50 hover:text-red-700 ml-1"
                                    title="Supprimer ce bloc"
                                    onClick={() => onRemoveBlock(index)}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Editable Area or Print Preview Typography */}
                          <div
                            className={`rounded transition-colors ${
                              block.fill ? "p-1 rounded" : ""
                            }`}
                            style={{
                              backgroundColor: block.fill || "transparent",
                            }}
                          >
                            {printPreview ? (
                              <div
                                id={`${instanceId}-field-${index}`}
                                aria-label={block.label}
                                className={`w-full px-2 py-1.5 ${
                                  block.heading
                                    ? "text-xl font-bold leading-snug sm:text-2xl text-slate-900"
                                    : "text-[15px] leading-[1.7] text-slate-800"
                                } ${block.bold ? "font-bold" : ""} ${
                                  block.italic ? "italic" : ""
                                } ${block.underline ? "underline" : ""} ${
                                  block.strikethrough ? "line-through" : ""
                                }`}
                                style={{
                                  textAlign: block.align ?? "left",
                                  color: block.color || undefined,
                                }}
                              >
                                {block.text}
                              </div>
                            ) : (
                              <Textarea
                                id={`${instanceId}-field-${index}`}
                                value={block.text}
                                readOnly={readOnly}
                                onChange={(event) => onChange(index, event.target.value)}
                                aria-label={block.label}
                                className={`w-full resize-y border-transparent bg-transparent px-2 py-1.5 shadow-none hover:border-slate-300 focus-visible:border-blue-500 focus-visible:ring-blue-500/20 dark:bg-transparent dark:text-slate-900 ${
                                  block.heading
                                    ? "min-h-12 text-xl font-semibold leading-snug sm:text-2xl"
                                    : "min-h-20 text-[15px] leading-[1.7]"
                                } ${block.bold ? "font-bold" : ""} ${
                                  block.italic ? "italic" : ""
                                } ${block.underline ? "underline" : ""} ${
                                  block.strikethrough ? "line-through" : ""
                                }`}
                                style={{
                                  textAlign: block.align ?? "left",
                                  color: block.color || undefined,
                                }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Page Footer */}
                  <div className="mt-12 flex items-center justify-between border-t border-slate-200 pt-3 text-[11px] text-slate-400">
                    {!readOnly && !printPreview && onAddBlock ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 gap-1 text-[11px] text-blue-600 hover:text-blue-700"
                        onClick={() => onAddBlock(page, false)}
                      >
                        <Plus className="size-3" /> Ajouter un paragraphe sur cette page
                      </Button>
                    ) : (
                      <div />
                    )}
                    <span>
                      Page {page} sur {effectivePages.length}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Bottom Live Statistics Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-1 pt-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                {stats.charCountNoSpaces} caractères sans espaces
              </span>
              <span>·</span>
              <span>Lecture estimée : ~{stats.readingMinutes} min</span>
            </div>
            <div className="flex items-center gap-2">
              <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                Ctrl + F
              </kbd>
              <span>pour rechercher</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
