"use client";

import { ChevronLeft, ChevronRight, Copy, Plus, Presentation, Trash2, Type } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  type ReadingBlock,
  type ReadingImage,
  SvgSlideChart,
} from "@/features/desktop/screens/OfficeReadingView";

interface PowerPointEditingWorkspaceProps {
  blocks: ReadingBlock[];
  images?: ReadingImage[];
  pageCount?: number;
  onChange: (index: number, text: string) => void;
  onAddSlide?: () => void;
  onDuplicateSlide?: (page: number) => void;
  onDeleteSlide?: (page: number) => void;
  onAddTextBlock?: (page: number, heading: boolean) => void;
  onDeleteBlock?: (index: number) => void;
  readOnly?: boolean;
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
  onAddTextBlock,
  onDeleteBlock,
  readOnly = false,
}: PowerPointEditingWorkspaceProps) {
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

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-background dark:border-stone-800 lg:flex-row">
      <aside
        aria-label="Diapositives"
        className="flex min-h-0 shrink-0 flex-col border-b border-stone-200 bg-[#faf8f5] dark:border-stone-800 dark:bg-stone-950/40 lg:w-56 lg:border-r lg:border-b-0"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-stone-200/80 px-3 py-2.5 dark:border-stone-800">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-600 dark:text-stone-400">
            Diapositives{" "}
            <span className="ml-1 font-normal tabular-nums">{effectivePages.length}</span>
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
          {effectivePages.map((page) => {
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
                    className={`flex aspect-video w-full flex-col justify-center gap-1.5 overflow-hidden rounded-sm border px-3 ${active ? "border-orange-500" : "border-stone-300"} bg-white text-slate-800`}
                  >
                    <span className="line-clamp-2 text-[10px] font-semibold leading-tight">
                      {slideTitle(blocks, page)}
                    </span>
                    <span className="h-0.5 w-4/5 rounded-full bg-slate-200" />
                    <span className="h-0.5 w-3/5 rounded-full bg-slate-200" />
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
                    {onDuplicateSlide && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="h-6 w-6 p-0 text-stone-500 hover:text-stone-900 dark:text-stone-400"
                        aria-label={`Dupliquer la diapositive ${page}`}
                        title={`Dupliquer la diapositive ${page}`}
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
                  onClick={() => onAddTextBlock(selectedPage, false)}
                >
                  <Type className="size-3.5" /> Ajouter du texte
                </Button>
              </div>
            )}
          </div>
          <span className="text-stone-500 dark:text-stone-400">
            {readOnly ? "Lecture seule" : "Sélectionnez une zone de texte pour la modifier"}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#f2eee8] p-4 dark:bg-[#24211d] sm:p-8">
          <div className="relative aspect-video w-full max-w-5xl shrink-0 overflow-hidden border border-stone-300 bg-white text-slate-900 shadow-[0_8px_32px_-20px_rgba(51,43,32,0.45)] dark:border-stone-700">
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
    </div>
  );
}
