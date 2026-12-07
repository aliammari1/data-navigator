"use client";

import { Button } from "@dn/ui/button";
import {
  Check,
  CheckSquare,
  Copy,
  FileDown,
  ListTodo,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useDesktopChrome } from "../chrome-host.js";
import { useDesktopFilesHost } from "../files-host.js";
import type { StickyNoteItem } from "../store/desktop-store.js";

const COLOR_CLASSES: Record<
  StickyNoteItem["color"],
  {
    bg: string;
    border: string;
    accent: string;
    card: string;
    label: string;
  }
> = {
  yellow: {
    bg: "bg-amber-500/10 dark:bg-amber-500/15",
    border: "border-amber-500/30",
    accent: "#f59e0b",
    card: "bg-amber-100/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-100",
    label: "Jaune",
  },
  rose: {
    bg: "bg-rose-500/10 dark:bg-rose-500/15",
    border: "border-rose-500/30",
    accent: "#f43f5e",
    card: "bg-rose-100/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60 text-rose-950 dark:text-rose-100",
    label: "Rose",
  },
  emerald: {
    bg: "bg-emerald-500/10 dark:bg-emerald-500/15",
    border: "border-emerald-500/30",
    accent: "#10b981",
    card: "bg-emerald-100/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-950 dark:text-emerald-100",
    label: "Vert",
  },
  cyan: {
    bg: "bg-cyan-500/10 dark:bg-cyan-500/15",
    border: "border-cyan-500/30",
    accent: "#06b6d4",
    card: "bg-cyan-100/90 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-700/60 text-cyan-950 dark:text-cyan-100",
    label: "Bleu ciel",
  },
  violet: {
    bg: "bg-purple-500/10 dark:bg-purple-500/15",
    border: "border-purple-500/30",
    accent: "#8b5cf6",
    card: "bg-purple-100/90 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700/60 text-purple-950 dark:text-purple-100",
    label: "Violet",
  },
  orange: {
    bg: "bg-orange-500/10 dark:bg-orange-500/15",
    border: "border-orange-500/30",
    accent: "#f97316",
    card: "bg-orange-100/90 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/60 text-orange-950 dark:text-orange-100",
    label: "Pêche",
  },
};

interface ParsedTodoLine {
  lineIndex: number;
  raw: string;
  text: string;
  done: boolean;
  isTodo: boolean;
}

export default function StickyNotesApp() {
  const { useStickyNotes, useDesktopActions } = useDesktopChrome().desktop;
  const { copyText } = useDesktopFilesHost();
  const notes = useStickyNotes();
  const { addStickyNote, updateStickyNote, removeStickyNote, openApp, addDesktopFile } =
    useDesktopActions();

  const [selectedId, setSelectedId] = useState<string>(() => notes[0]?.id ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [newTodoText, setNewTodoText] = useState("");

  const activeNote = useMemo(() => {
    return notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;
  }, [notes, selectedId]);

  const parsedTodos: ParsedTodoLine[] = useMemo(() => {
    if (!activeNote) return [];
    const lines = activeNote.content.split("\n");
    return lines.map((line, lineIndex) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("- [ ]") || trimmed.startsWith("* [ ]")) {
        return {
          lineIndex,
          raw: line,
          text: trimmed.replace(/^[-*]\s*\[\s*\]\s*/, ""),
          done: false,
          isTodo: true,
        };
      }
      if (
        trimmed.startsWith("- [x]") ||
        trimmed.startsWith("- [X]") ||
        trimmed.startsWith("* [x]") ||
        trimmed.startsWith("* [X]")
      ) {
        return {
          lineIndex,
          raw: line,
          text: trimmed.replace(/^[-*]\s*\[[xX]\]\s*/, ""),
          done: true,
          isTodo: true,
        };
      }
      return {
        lineIndex,
        raw: line,
        text: line,
        done: false,
        isTodo: false,
      };
    });
  }, [activeNote]);

  const todoStats = useMemo(() => {
    const todos = parsedTodos.filter((t) => t.isTodo);
    const done = todos.filter((t) => t.done).length;
    const total = todos.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { done, total, pct };
  }, [parsedTodos]);

  const isChecklist = activeNote?.mode === "checklist";

  const handleToggleMode = () => {
    if (!activeNote) return;
    const nextMode = isChecklist ? "text" : "checklist";
    updateStickyNote(activeNote.id, { mode: nextMode });
  };

  const toggleTodo = (lineIndex: number) => {
    if (!activeNote) return;
    const lines = activeNote.content.split("\n");
    const target = lines[lineIndex];
    if (target === undefined) return;

    if (/^(\s*[-*]\s*\[)\s*(\].*)$/.test(target)) {
      lines[lineIndex] = target.replace(/^(\s*[-*]\s*\[)\s*(\].*)$/, "$1x$2");
    } else if (/^(\s*[-*]\s*\[)[xX](\].*)$/.test(target)) {
      lines[lineIndex] = target.replace(/^(\s*[-*]\s*\[)[xX](\].*)$/, "$1 $2");
    } else {
      lines[lineIndex] = `- [x] ${target.replace(/^[-*]\s*/, "")}`;
    }
    updateStickyNote(activeNote.id, { content: lines.join("\n") });
  };

  const handleAddTodo = () => {
    if (!activeNote || !newTodoText.trim()) return;
    const item = `- [ ] ${newTodoText.trim()}`;
    const newContent = activeNote.content.trim() ? `${activeNote.content}\n${item}` : item;
    updateStickyNote(activeNote.id, { content: newContent });
    setNewTodoText("");
  };

  const handleDeleteTodoLine = (lineIndex: number) => {
    if (!activeNote) return;
    const lines = activeNote.content.split("\n");
    lines.splice(lineIndex, 1);
    updateStickyNote(activeNote.id, { content: lines.join("\n") });
  };

  const handleInsertCheckbox = () => {
    if (!activeNote) return;
    const item = `- [ ] `;
    const newContent = activeNote.content ? `${activeNote.content}\n${item}` : item;
    updateStickyNote(activeNote.id, { content: newContent });
  };

  const filteredNotes = useMemo(() => {
    if (!searchQuery.trim()) return notes;
    const q = searchQuery.toLowerCase();
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q),
    );
  }, [notes, searchQuery]);

  const handleCreateNote = () => {
    const id = addStickyNote({
      title: "Nouveau pense-bête",
      content: "",
      color: "yellow",
      mode: "text",
    });
    setSelectedId(id);
    toast.success("Pense-bête créé");
  };

  const handleDeleteActive = () => {
    if (!activeNote) return;
    removeStickyNote(activeNote.id);
    toast.success("Pense-bête supprimé");
  };

  const handleCopy = async () => {
    if (!activeNote) return;
    const fullText = `${activeNote.title}\n\n${activeNote.content}`;
    try {
      await copyText(fullText);
      setCopied(true);
      toast.success("Note copiée dans le presse-papiers");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      toast.error("Impossible de copier la note.");
    }
  };

  const handleSendToMoudir = () => {
    if (!activeNote) return;
    const prompt = `Voici une note de travail à analyser :\n« ${activeNote.title} »\n${activeNote.content}`;
    openApp("moudir-chat", {
      title: "Moudir — Assistant IA",
      props: { initialPrompt: prompt },
    });
    toast.info("Transféré à Moudir Copilot");
  };

  const handleExportTxt = () => {
    if (!activeNote) return;
    const fullText = `${activeNote.title}\n\n${activeNote.content}`;
    const bytes = new TextEncoder().encode(fullText);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const dataUrl = `data:text/plain;charset=utf-8;base64,${btoa(binary)}`;
    const fileName = `${activeNote.title.replace(/[^a-zA-Z0-9_\u00C0-\u017F\s-]/g, "").trim() || "Note"}.txt`;

    addDesktopFile({
      name: fileName,
      kind: "report",
      size: bytes.byteLength,
      dataUrl,
    });
    toast.success(`Exporté sous « ${fileName} » sur le bureau`);
  };

  const activeColor = activeNote?.color ?? "yellow";
  const colorMeta = COLOR_CLASSES[activeColor] ?? COLOR_CLASSES.yellow;

  return (
    <div
      data-testid="sticky-notes-app"
      className="flex h-full w-full overflow-hidden bg-background/95 text-foreground backdrop-blur-xl"
    >
      {/* Sidebar: Notes List & Search */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-border/60 bg-muted/20">
        <div className="flex items-center justify-between border-b border-border/60 p-3">
          <div className="flex items-center gap-2">
            <StickyNote className="size-4 text-amber-500" />
            <span className="font-semibold text-sm">Pense-bêtes</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
              {notes.length}
            </span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            data-testid="add-sticky-note-btn"
            onClick={handleCreateNote}
            className="h-7 w-7 p-0"
            title="Nouveau pense-bête"
          >
            <Plus className="size-4 text-primary" />
          </Button>
        </div>

        {/* Search Input */}
        <div className="p-2 border-b border-border/40">
          <div className="relative flex items-center">
            <Search className="absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              type="text"
              data-testid="sticky-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher…"
              className="w-full rounded-md border border-border/60 bg-background/80 pl-8 pr-2 py-1 text-xs outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Notes Items List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {filteredNotes.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              Aucun pense-bête trouvé.
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = note.id === (activeNote?.id ?? "");
              const noteColor = COLOR_CLASSES[note.color] ?? COLOR_CLASSES.yellow;
              return (
                <button
                  key={note.id}
                  type="button"
                  data-testid={`sticky-item-${note.id}`}
                  onClick={() => setSelectedId(note.id)}
                  className={`w-full text-left rounded-lg p-2.5 transition-all border cursor-pointer ${
                    isSelected
                      ? `${noteColor.card} shadow-xs ring-2 ring-primary/40`
                      : "border-border/60 bg-background/60 hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs truncate max-w-[140px]">
                      {note.title || "Sans titre"}
                    </span>
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: noteColor.accent }}
                    />
                  </div>
                  <p className="text-[11px] opacity-80 line-clamp-2 leading-relaxed">
                    {note.content || "Note vide…"}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Area: Active Note Editor */}
      <main className="flex flex-1 flex-col overflow-hidden bg-background">
        {activeNote ? (
          <>
            {/* Top Toolbar */}
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-2 bg-muted/10">
              {/* Color Picker Chips */}
              <div className="flex items-center gap-1.5" data-testid="sticky-color-picker">
                {(Object.keys(COLOR_CLASSES) as Array<StickyNoteItem["color"]>).map((c) => {
                  const active = activeNote.color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      data-testid={`color-picker-${c}`}
                      onClick={() => updateStickyNote(activeNote.id, { color: c })}
                      className={`size-5 rounded-full transition-all cursor-pointer ${
                        active ? "scale-125 ring-2 ring-foreground" : "opacity-70 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: COLOR_CLASSES[c].accent }}
                      title={COLOR_CLASSES[c].label}
                    />
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={isChecklist ? "default" : "ghost"}
                  data-testid="sticky-mode-toggle"
                  onClick={handleToggleMode}
                  className="h-7 gap-1 px-2 text-xs"
                  title={isChecklist ? "Basculer en texte libre" : "Basculer en liste de tâches"}
                >
                  <ListTodo className="size-3.5" />
                  <span className="hidden sm:inline">{isChecklist ? "Checklist" : "Texte"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="send-to-moudir-btn"
                  onClick={handleSendToMoudir}
                  className="h-7 gap-1 px-2 text-xs text-purple-600 dark:text-purple-400 hover:bg-purple-500/10"
                  title="Analyser avec Moudir Copilot"
                >
                  <Sparkles className="size-3.5" />
                  <span className="hidden sm:inline">Moudir</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="export-txt-btn"
                  onClick={handleExportTxt}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  title="Exporter sur le bureau"
                >
                  <FileDown className="size-3.5" />
                  <span className="hidden sm:inline">Exporter</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="copy-sticky-btn"
                  onClick={handleCopy}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  title="Copier la note"
                >
                  {copied ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  <span className="hidden sm:inline">{copied ? "Copié" : "Copier"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="delete-sticky-btn"
                  onClick={handleDeleteActive}
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                  title="Supprimer la note"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>

            {/* Note Canvas Sheet */}
            <div className="flex flex-1 flex-col p-4 overflow-hidden">
              <div
                className={`flex flex-1 flex-col rounded-xl border p-4 shadow-sm transition-all ${colorMeta.card}`}
              >
                {/* Title Input */}
                <input
                  type="text"
                  data-testid="sticky-title-input"
                  value={activeNote.title}
                  onChange={(e) => updateStickyNote(activeNote.id, { title: e.target.value })}
                  placeholder="Titre du pense-bête…"
                  className="w-full bg-transparent border-none outline-none font-bold text-lg placeholder:opacity-50 pb-2 border-b border-black/10 dark:border-white/10"
                />

                {/* Content View: Checklist vs Text */}
                {isChecklist ? (
                  <div
                    data-testid="sticky-checklist-view"
                    className="flex flex-1 flex-col overflow-hidden pt-3 gap-2"
                  >
                    {/* Progress Bar & Counter */}
                    {todoStats.total > 0 && (
                      <div className="flex items-center justify-between text-xs pb-2 border-b border-black/10 dark:border-white/10">
                        <span className="font-semibold text-[11px] opacity-75">Tâches</span>
                        <span
                          data-testid="todo-progress-badge"
                          className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10"
                        >
                          {todoStats.done}/{todoStats.total} terminées ({todoStats.pct}%)
                        </span>
                      </div>
                    )}

                    {/* Todo List Items */}
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                      {parsedTodos.length === 0 ? (
                        <p className="text-xs opacity-60 italic py-2">
                          Aucune tâche pour l'instant. Ajoutez une tâche ci-dessous.
                        </p>
                      ) : (
                        parsedTodos.map((item) => {
                          if (item.isTodo) {
                            return (
                              <div
                                key={item.lineIndex}
                                className="group flex items-center justify-between gap-2 p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                              >
                                <button
                                  type="button"
                                  data-testid={`todo-checkbox-${item.lineIndex}`}
                                  onClick={() => toggleTodo(item.lineIndex)}
                                  className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                                >
                                  {item.done ? (
                                    <CheckSquare className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Square className="size-4 shrink-0 opacity-60 hover:opacity-100" />
                                  )}
                                  <span
                                    data-testid={`todo-text-${item.lineIndex}`}
                                    className={`text-xs select-none ${
                                      item.done
                                        ? "line-through opacity-60 font-normal"
                                        : "font-medium"
                                    }`}
                                  >
                                    {item.text || "Tâche sans nom"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`delete-todo-${item.lineIndex}`}
                                  onClick={() => handleDeleteTodoLine(item.lineIndex)}
                                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity size-5 flex items-center justify-center rounded cursor-pointer"
                                  title="Supprimer la ligne"
                                >
                                  <X className="size-3" />
                                </button>
                              </div>
                            );
                          }
                          return (
                            <p key={item.lineIndex} className="text-xs opacity-80 py-1">
                              {item.text}
                            </p>
                          );
                        })
                      )}
                    </div>

                    {/* Quick Add Todo Input */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-black/10 dark:border-white/10">
                      <input
                        type="text"
                        data-testid="new-todo-input"
                        value={newTodoText}
                        onChange={(e) => setNewTodoText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTodo();
                          }
                        }}
                        placeholder="Ajouter une tâche (Entrée pour valider)…"
                        className="flex-1 rounded-md border border-black/15 dark:border-white/15 bg-background/50 px-2.5 py-1 text-xs outline-none focus:border-primary"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        data-testid="add-todo-btn"
                        onClick={handleAddTodo}
                        disabled={!newTodoText.trim()}
                        className="h-7 px-2 text-xs gap-1"
                      >
                        <Plus className="size-3.5" />
                        Ajouter
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <textarea
                      data-testid="sticky-content-input"
                      value={activeNote.content}
                      onChange={(e) => updateStickyNote(activeNote.id, { content: e.target.value })}
                      placeholder="Écrivez vos notes, listes à puces (- [ ] tâche) ou points clés ici…"
                      className="flex-1 w-full bg-transparent border-none outline-none resize-none pt-3 text-sm leading-relaxed placeholder:opacity-50 font-normal font-sans"
                    />
                    <div className="flex items-center gap-2 pb-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        data-testid="insert-checkbox-btn"
                        onClick={handleInsertCheckbox}
                        className="h-6 px-1.5 text-[11px] gap-1 opacity-70 hover:opacity-100"
                        title="Ajouter une case à cocher"
                      >
                        <CheckSquare className="size-3" />+ Case à cocher
                      </Button>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10 text-[10px] opacity-60">
                  <span>
                    Dernière modification :{" "}
                    {new Date(activeNote.updatedAt).toLocaleTimeString("fr-FR")}
                  </span>
                  <span>{activeNote.content.length} caractères</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-muted-foreground">
            <StickyNote className="size-12 mb-3 text-muted-foreground/40" />
            <h3 className="font-semibold text-base text-foreground mb-1">
              Aucune note sélectionnée
            </h3>
            <p className="text-xs max-w-xs mb-4">
              Créez un nouveau pense-bête pour conserver vos mémos et données d'analyse.
            </p>
            <Button onClick={handleCreateNote} size="sm" className="gap-1.5">
              <Plus className="size-4" />
              Nouveau pense-bête
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
