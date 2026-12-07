"use client";

import { Button } from "@dn/ui/button";
import { cn } from "@dn/ui/utils";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Undo2,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import { toSpecYaml } from "../../domain/telecom-spec-yaml";

const LINE_HEIGHT_PX = 24;
const EDITOR_PADDING_PX = 12;
const VALIDATION_DELAY_MS = 400;
const OUTLINE_KEY = /^(?<indent> {0,4})(?<key>[A-Za-z][\w-]*):/;

interface OutlineEntry {
  key: string;
  line: number;
  depth: number;
}

function buildOutline(yaml: string): OutlineEntry[] {
  return yaml.split("\n").flatMap((text, line) => {
    const match = OUTLINE_KEY.exec(text)?.groups;
    if (!match?.key) {
      return [];
    }
    return [{ key: match.key, line, depth: (match.indent?.length ?? 0) / 2 }];
  });
}

type Validation = { state: "idle" | "checking" | "valid" } | { state: "invalid"; message: string };

/**
 * Edits the whole spec file. The configuration tabs write to this same file, so
 * what is shown here is always the spec every report uses.
 */
export const SpecYamlPanel = memo(function SpecYamlPanel() {
  const spec = useTelecomSpecStore((s) => s.spec);
  const overrideYaml = useTelecomSpecStore((s) => s.overrideYaml);
  const hasOverride = useTelecomSpecStore((s) => s.hasOverride);
  const filePath = useTelecomSpecStore((s) => s.filePath);
  const parseError = useTelecomSpecStore((s) => s.parseError);
  const storeError = useTelecomSpecStore((s) => s.error);
  const loading = useTelecomSpecStore((s) => s.loading);
  const saving = useTelecomSpecStore((s) => s.saving);
  const refresh = useTelecomSpecStore((s) => s.refresh);
  const saveYaml = useTelecomSpecStore((s) => s.saveYaml);
  const validateYaml = useTelecomSpecStore((s) => s.validateYaml);
  const reset = useTelecomSpecStore((s) => s.reset);

  // The file when one exists, otherwise the built-in spec written out in full.
  const fileText = useMemo(
    () => (hasOverride ? overrideYaml : toSpecYaml(spec)),
    [hasOverride, overrideYaml, spec],
  );
  const diskRevision = hasOverride ? overrideYaml : null;
  const [editor, setEditor] = useState({ draft: fileText, base: fileText, expected: diskRevision });
  const [validation, setValidation] = useState<Validation>({ state: "idle" });
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState<"path" | "yaml" | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const draft = editor.draft;
  const isDirty = draft !== editor.base;
  const hasConflict = isDirty && editor.expected !== diskRevision;
  const lines = draft.split("\n");
  const outline = useMemo(() => buildOutline(draft), [draft]);

  // Follow the file while there is nothing unsaved, e.g. after another tab saved it.
  useEffect(() => {
    setEditor((current) =>
      current.draft === current.base
        ? { draft: fileText, base: fileText, expected: diskRevision }
        : current,
    );
  }, [fileText, diskRevision]);

  useEffect(() => {
    if (!isDirty) {
      setValidation({ state: "idle" });
      return;
    }
    let cancelled = false;
    setValidation({ state: "checking" });
    const timer = setTimeout(() => {
      void validateYaml(draft).then((message) => {
        if (!cancelled) {
          setValidation(message ? { state: "invalid", message } : { state: "valid" });
        }
      });
    }, VALIDATION_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draft, isDirty, validateYaml]);

  const canSave = isDirty && !hasConflict && !saving && validation.state !== "invalid";

  async function handleSave() {
    if (!canSave) {
      return;
    }
    if (await saveYaml(draft, editor.expected)) {
      const saved = useTelecomSpecStore.getState();
      setEditor({
        draft: saved.overrideYaml,
        base: saved.overrideYaml,
        expected: saved.hasOverride ? saved.overrideYaml : null,
      });
      toast.success("Spécification enregistrée", {
        id: "telecom-spec-saved",
        description: "Tous les rapports et onglets de configuration la suivent.",
      });
    } else {
      toast.error("Impossible d'enregistrer la spécification", {
        id: "telecom-spec-save-err",
        description: useTelecomSpecStore.getState().error ?? undefined,
      });
    }
  }

  async function handleReset() {
    setConfirmReset(false);
    if (await reset(editor.expected)) {
      toast.info("Spécification V4.4 rétablie", {
        id: "telecom-spec-reset",
        description: "L'ancien fichier est conservé en .yaml.bak.",
      });
    }
  }

  function discard() {
    setEditor({ draft: fileText, base: fileText, expected: diskRevision });
  }

  function jumpTo(line: number) {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    const offset = lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(offset, offset);
    scrollRef.current?.scrollTo({ top: Math.max(0, (line - 2) * LINE_HEIGHT_PX) });
  }

  function copy(text: string, what: "path" | "yaml") {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    });
  }

  const problem =
    (validation.state === "invalid" && validation.message) || storeError || parseError;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="size-4 flex-none text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Spécification active</h3>
            <span className="rounded-md bg-muted px-1.5 py-px font-mono text-[11px] text-muted-foreground">
              V{spec.version} · {spec.specDate}
            </span>
            {isDirty && (
              <span className="rounded-md bg-amber-500/10 px-1.5 py-px text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Non enregistré
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Source unique : les onglets Statuts, Règles et Revenu écrivent dans ce fichier, et les
            modifications faites dans un autre éditeur sont relues automatiquement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={discard}
              className="h-8 gap-1.5 text-xs"
            >
              <Undo2 className="size-3.5" /> Annuler
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Recharger
          </Button>
          {hasOverride && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmReset(true)}
              disabled={loading}
              className="h-8 gap-1.5 text-xs"
            >
              <RotateCcw className="size-3.5" /> Rétablir la V4.4
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave()}
            disabled={!canSave}
            className="h-8 gap-1.5 text-xs"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Enregistrer
          </Button>
        </div>
      </header>

      {(hasConflict || confirmReset) && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-5 py-2.5 text-xs"
        >
          <AlertTriangle className="size-4 flex-none text-amber-600 dark:text-amber-400" />
          <p className="min-w-0 flex-1 text-foreground">
            {hasConflict
              ? "Le fichier a changé pendant votre modification. Copiez votre brouillon, puis chargez la nouvelle version."
              : "Remplacer le fichier par la spécification V4.4 intégrée ? L'ancien fichier est gardé en .yaml.bak."}
          </p>
          {hasConflict ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => copy(draft, "yaml")}
              >
                Copier Mon Brouillon
              </Button>
              <Button type="button" size="sm" className="h-7 text-xs" onClick={discard}>
                Charger le Fichier
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setConfirmReset(false)}
              >
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs"
                disabled={isDirty || loading}
                onClick={() => void handleReset()}
              >
                Rétablir
              </Button>
            </>
          )}
        </div>
      )}

      <div className="grid md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="Plan de la spécification"
          className="hidden max-h-[65vh] overflow-y-auto border-r border-border py-2 md:block"
        >
          {outline.map((entry) => (
            <button
              key={`${entry.key}-${entry.line}`}
              type="button"
              onClick={() => jumpTo(entry.line)}
              style={{ paddingLeft: `${0.75 + entry.depth * 0.75}rem` }}
              className={cn(
                "block w-full truncate py-1 pr-3 text-left font-mono text-xs transition-colors hover:bg-muted/50 hover:text-foreground",
                entry.depth === 0 ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {entry.key}
            </button>
          ))}
        </nav>

        <div
          ref={scrollRef}
          className="flex max-h-[65vh] overflow-auto bg-background focus-within:ring-2 focus-within:ring-primary/15 focus-within:ring-inset"
        >
          <div
            aria-hidden="true"
            className="sticky left-0 h-fit select-none whitespace-pre border-r border-border bg-muted/40 px-3 py-3 text-right font-mono text-xs leading-6 text-muted-foreground tabular-nums"
          >
            {lines.map((_, index) => index + 1).join("\n")}
          </div>
          <textarea
            ref={textareaRef}
            aria-label="Spécification télécom (YAML)"
            value={draft}
            disabled={saving}
            onChange={(event) =>
              setEditor((current) => ({ ...current, draft: event.target.value }))
            }
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                event.preventDefault();
                void handleSave();
                return;
              }
              if (event.key === "Tab") {
                event.preventDefault();
                const el = event.currentTarget;
                const start = el.selectionStart;
                const next = `${draft.slice(0, start)}  ${draft.slice(el.selectionEnd)}`;
                setEditor((current) => ({ ...current, draft: next }));
                requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
              }
            }}
            spellCheck={false}
            wrap="off"
            rows={lines.length}
            // Sized to its content so the outer box scrolls it with the line numbers;
            // stretching to that box would clip every line below its height.
            style={{ height: lines.length * LINE_HEIGHT_PX + EDITOR_PADDING_PX * 2 }}
            className="min-w-0 flex-1 self-start resize-none overflow-x-auto overflow-y-hidden bg-background p-3 font-mono text-xs leading-6 whitespace-pre text-foreground focus:outline-none"
          />
        </div>
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
        <span
          role="status"
          className={cn(
            "flex min-w-0 items-center gap-1.5",
            problem
              ? "text-destructive"
              : validation.state === "valid" && "text-emerald-700 dark:text-emerald-300",
          )}
        >
          {problem ? (
            <AlertTriangle className="size-3.5 flex-none" />
          ) : validation.state === "checking" ? (
            <Loader2 className="size-3.5 flex-none animate-spin" />
          ) : (
            <CheckCircle2 className="size-3.5 flex-none" />
          )}
          <span className="break-words">
            {problem ??
              (validation.state === "checking"
                ? "Vérification…"
                : validation.state === "valid"
                  ? "YAML valide — prêt à enregistrer"
                  : hasOverride
                    ? "Fichier valide et appliqué"
                    : "Aucun fichier : la V4.4 intégrée s'applique")}
          </span>
        </span>
        <span className="ml-auto hidden sm:inline">Tab : 2 espaces · Ctrl+S : enregistrer</span>
        <button
          type="button"
          onClick={() => copy(filePath, "path")}
          disabled={!filePath}
          title={filePath}
          className="flex min-w-0 items-center gap-1 font-mono transition-colors hover:text-foreground"
        >
          {copied === "path" ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span className="max-w-80 truncate">{filePath || "telecom-spec.config.yaml"}</span>
        </button>
      </footer>
    </div>
  );
});
