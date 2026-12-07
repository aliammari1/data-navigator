"use client";

/**
 * Settings → Moudir panel.
 *
 * The systemPrompt overrides the built-in context for new chat sessions.
 * The code sandbox setting controls executable examples in chat.
 *
 * Persistence: settings-store (Electron, SQLite settings.db) via the
 * `electronSettings` IPC bridge. Reads on mount, debounced writes on every
 * edit (250ms). The `systemPrompt` field is intentionally large enough for
 * a real persona description but capped at 4 KiB to keep the IPC payload
 * sane.
 */

import { cn } from "@dn/ui";
import { Bot, Code2, Download, Info, Loader2, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Toggle } from "../../components/ExtraSettingsControls.js";
import { Section } from "../../components/SettingsControls.js";
import { type SettingsPyodideStatus, useSettingsHost } from "../../host.js";

const NS = "moudir";
const SYSTEM_PROMPT_KEY = "systemPrompt";
const DEBOUNCE_MS = 250;
/** 4 KiB caps any one prompt payload — the chat session IPC is happy with
 * multi-KB system contexts but anything bigger is almost certainly paste spam. */
const MAX_PROMPT_CHARS = 4_096;

const DEFAULT_PROMPT =
  "Tu es Moudir, un analyste de données francophone. Tu aides l'utilisateur à explorer, profiler et visualiser ses données tabulaires. Sois concis, factuel, et propose toujours des visualisations pertinentes quand c'est utile.";

interface MoudirPanelProps {
  /** When the parent passes the store getters/setters, the panel participates
   * in the global "Reset defaults" header button. Otherwise it falls back to
   * its own local reset. */
  enableSandbox?: boolean;
  setEnableSandbox?: (value: boolean) => void;
}

export function MoudirPanel(props: MoudirPanelProps = {}) {
  const { useSettings, moudir } = useSettingsHost();
  const { remote } = moudir;
  const storeEnableSandbox = useSettings((s) => s.enableMoudirSandbox);
  const storeSetEnableSandbox = useSettings((s) => s.setEnableMoudirSandbox);

  const enableSandbox = props.enableSandbox ?? storeEnableSandbox;
  const setEnableSandbox = props.setEnableSandbox ?? storeSetEnableSandbox;

  const [prompt, setPrompt] = useState<string>(DEFAULT_PROMPT);
  const [draft, setDraft] = useState<string>(DEFAULT_PROMPT);
  const [hydrated, setHydrated] = useState(false);
  const [count, setCount] = useState(Math.min(DEFAULT_PROMPT.length, MAX_PROMPT_CHARS));
  const [saveStatus, setSaveStatus] = useState<"loading" | "ready" | "saving" | "saved" | "error">(
    "loading",
  );
  const promptId = useId();
  const writeTimer = useRef<number | null>(null);
  const pendingDraft = useRef<string | null>(null);
  const writeChain = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(false);

  const savePrompt = useCallback((value: string) => {
    setSaveStatus("saving");
    writeChain.current = writeChain.current.then(async () => {
      try {
        const updatedAt = await remote.put(NS, SYSTEM_PROMPT_KEY, value);
        if (updatedAt === null) throw new Error("Le stockage local est indisponible.");
        if (mounted.current) {
          setPrompt(value);
          setSaveStatus("saved");
        }
      } catch {
        if (mounted.current) setSaveStatus("error");
      }
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (writeTimer.current !== null) window.clearTimeout(writeTimer.current);
      if (pendingDraft.current !== null) savePrompt(pendingDraft.current);
      pendingDraft.current = null;
    };
  }, [savePrompt]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (!remote.isAvailable()) throw new Error("Le stockage local est indisponible.");
        const promptSetting = await remote.get<string>(NS, SYSTEM_PROMPT_KEY);
        if (!alive) return;
        const nextPrompt =
          typeof promptSetting.value === "string" ? promptSetting.value : DEFAULT_PROMPT;
        setPrompt(nextPrompt);
        setDraft(nextPrompt);
        setCount(Math.min(nextPrompt.length, MAX_PROMPT_CHARS));
        setSaveStatus("ready");
      } catch {
        if (alive) setSaveStatus("error");
      } finally {
        if (alive) setHydrated(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (draft === prompt || pendingDraft.current === null) return;
    if (writeTimer.current !== null) window.clearTimeout(writeTimer.current);
    writeTimer.current = window.setTimeout(() => {
      writeTimer.current = null;
      const value = pendingDraft.current;
      pendingDraft.current = null;
      if (value !== null) savePrompt(value);
    }, DEBOUNCE_MS);
  }, [draft, prompt, hydrated, savePrompt]);

  const reset = () => {
    if (writeTimer.current !== null) window.clearTimeout(writeTimer.current);
    writeTimer.current = null;
    pendingDraft.current = null;
    setDraft(DEFAULT_PROMPT);
    setCount(DEFAULT_PROMPT.length);
    savePrompt(DEFAULT_PROMPT);
  };

  const handleChange = (value: string) => {
    const clamped = value.slice(0, MAX_PROMPT_CHARS);
    pendingDraft.current = clamped;
    setDraft(clamped);
    setCount(clamped.length);
    setSaveStatus("saving");
  };

  const handleSandboxChange = (next: boolean) => {
    setEnableSandbox(next);
    void remote
      .put(NS, "enableSandbox", next)
      .then((updatedAt) => {
        if (updatedAt === null) throw new Error("Le stockage local est indisponible.");
        toast.success(next ? "Sandbox Moudir activé" : "Sandbox Moudir désactivé");
      })
      .catch(() => {
        setEnableSandbox(!next);
        toast.error("Impossible d’enregistrer le réglage du sandbox.");
      });
  };

  return (
    <>
      <Section title="Personnalité" icon={Bot}>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <label htmlFor={promptId} className="text-sm text-foreground block">
                Prompt système
              </label>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Définit le rôle, le ton et les consignes de Moudir pour les nouvelles conversations.
              </div>
            </div>
            <button
              type="button"
              onClick={reset}
              className="flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Réinitialiser le prompt par défaut"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Réinitialiser
            </button>
          </div>
          <textarea
            id={promptId}
            value={draft}
            onChange={(e) => handleChange(e.target.value)}
            rows={6}
            spellCheck={false}
            aria-label="Prompt système Moudir"
            className={cn(
              "w-full resize-y rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground",
              "outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
              "font-mono leading-relaxed",
            )}
          />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {count.toLocaleString("fr-FR")} / {MAX_PROMPT_CHARS.toLocaleString("fr-FR")}{" "}
              caractères
            </span>
            {saveStatus === "error" ? (
              <button
                type="button"
                onClick={() => savePrompt(draft)}
                className="text-destructive underline underline-offset-2"
              >
                Échec de l’enregistrement · Réessayer
              </button>
            ) : draft !== prompt || saveStatus === "saving" ? (
              <span className="text-amber-600 dark:text-amber-400">Enregistrement…</span>
            ) : saveStatus === "saved" ? (
              <span className="text-emerald-700 dark:text-emerald-400">Enregistré</span>
            ) : (
              <span>Prêt</span>
            )}
          </div>
        </div>
      </Section>

      <Section title="Sandbox de code" icon={Code2}>
        <Toggle
          checked={enableSandbox}
          onChange={handleSandboxChange}
          label="Autoriser l’exécution de code dans le chat"
          description="Exécutez les exemples JavaScript et Python proposés par Moudir dans un espace isolé, sans envoyer vos données en ligne."
        />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Pour exécuter du Python, téléchargez Pyodide ci-dessous (environ 10 Mo). Sans lui, les
          exemples Python restent lisibles mais ne s’exécutent pas.
        </p>
        <PyodideDownloadCard />
      </Section>
    </>
  );
}

function PyodideDownloadCard() {
  const { moudir, runtime } = useSettingsHost();
  const { pyodide } = moudir;
  const [status, setStatus] = useState<SettingsPyodideStatus | null>(null);
  const [phase, setPhase] = useState<"loading" | "idle" | "downloading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    file: string;
    received: number;
    total: number;
  } | null>(null);
  const [showRemovalHelp, setShowRemovalHelp] = useState(false);

  useEffect(() => {
    let alive = true;
    void pyodide.getStatus().then((s) => {
      if (!alive || !s) {
        setPhase("idle");
        return;
      }
      setStatus(s);
      setPhase(s.ready ? "ready" : s.downloading ? "downloading" : "idle");
    });
    const unsubscribe = pyodide.onProgress((p) => setProgress(p));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const onDownload = async () => {
    setPhase("downloading");
    setError(null);
    setProgress(null);
    try {
      const next = await pyodide.download();
      if (next?.ready) {
        setStatus(next);
        setPhase("ready");
        toast.success("Pyodide installé — Python sandbox prêt.");
      } else {
        setPhase("error");
        setError("Téléchargement incomplet — fichiers manquants.");
      }
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const onCancel = () => {
    void pyodide.cancel();
    setPhase("idle");
    setProgress(null);
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.received / progress.total) * 100))
      : null;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
          Python hors ligne
        </span>
        <span className="text-[10px] text-amber-700 dark:text-amber-300">
          {phase === "ready"
            ? `Prêt · v${status?.version ?? "0.26.2"}`
            : phase === "downloading"
              ? pct !== null
                ? `Téléchargement ${pct}%`
                : "Téléchargement…"
              : phase === "loading"
                ? "Vérification…"
                : phase === "error"
                  ? "Erreur"
                  : "Non installé"}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        {phase === "loading" ? (
          <span className="text-[11px] text-amber-700 dark:text-amber-300">
            <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
            Vérification de l'installation…
          </span>
        ) : phase === "ready" ? (
          <>
            <span className="text-[11px] text-amber-700 dark:text-amber-300">
              Python est installé sur cet appareil. Les exemples de code peuvent s’exécuter hors
              ligne.
            </span>
            <button
              type="button"
              onClick={() => setShowRemovalHelp((value) => !value)}
              className="ml-auto inline-flex items-center gap-1 rounded-md border border-amber-500/40 px-2 py-1 text-[10px] text-amber-700 hover:bg-amber-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:text-amber-300"
            >
              <Info className="h-3 w-3" />
              Comment supprimer
            </button>
          </>
        ) : phase === "downloading" ? (
          <div className="flex flex-1 items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-500/20"
              role="progressbar"
              aria-valuenow={pct ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${pct ?? 0}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            >
              Annuler
            </button>
          </div>
        ) : phase === "error" ? (
          <div className="flex flex-1 items-center gap-2">
            <span className="text-[11px] text-amber-700 dark:text-amber-300">{error}</span>
            <button
              type="button"
              onClick={onDownload}
              className="ml-auto inline-flex items-center gap-1 rounded-md border border-amber-500/40 px-2 py-1 text-[10px] text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            >
              Réessayer
            </button>
          </div>
        ) : (
          <runtime.OnlineModeGate inline>
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            >
              <Download className="h-3 w-3" />
              Télécharger Pyodide (~10 Mo)
            </button>
          </runtime.OnlineModeGate>
        )}
      </div>
      {progress && phase === "downloading" ? (
        <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
          {progress.file} — {(progress.received / 1048576).toFixed(1)} Mo
          {progress.total > 0 ? ` / ${(progress.total / 1048576).toFixed(1)} Mo` : ""}
        </p>
      ) : null}
      {phase === "ready" && showRemovalHelp && (
        <p className="mt-3 border-t border-amber-500/20 pt-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
          La suppression depuis l’application n’est pas encore disponible. Fermez l’application,
          puis supprimez le dossier « pyodide » dans ses données locales.
        </p>
      )}
    </div>
  );
}
