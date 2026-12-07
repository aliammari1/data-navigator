"use client";

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import {
  CheckCircle2,
  Database,
  Loader2,
  Mic,
  Play,
  Search,
  ShieldCheck,
  Square,
  Terminal,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from "../../ai-elements/chain-of-thought";
import { CodeBlock } from "../../ai-elements/code-block";
import { Shimmer } from "../../ai-elements/shimmer";
import { Sources, SourcesContent, SourcesTrigger } from "../../ai-elements/sources";

interface SandboxStatus {
  available: boolean;
  backend: string;
  binaryPath: string | null;
  virtualizationAvailable: boolean;
}

interface RalphStep {
  iteration: number;
  sql: string;
  ok: boolean;
  error: string | null;
  rowCount: number;
}

interface RalphLoopResult {
  answer: string;
  verified: boolean;
  steps: RalphStep[];
}

interface RagSearchHit {
  docId: string;
  title: string;
  kind: string;
  snippet: string;
  score: number;
}

interface TauriSandboxBridge {
  status: () => Promise<SandboxStatus>;
  runRalphLoop: (input: {
    goal: string;
    datasetId: string;
    maxIterations?: number;
  }) => Promise<RalphLoopResult>;
}

interface TauriRagBridge {
  search: (query: string, limit?: number) => Promise<RagSearchHit[]>;
}

interface TauriVoiceBridge {
  status: () => Promise<{ ready: boolean; modelPath: string | null; modelsDir: string }>;
  transcribePcm?: (
    samples: number[],
    language?: string,
  ) => Promise<{ text: string; durationMs: number }>;
}

async function blobTo16kMonoPcm(blob: Blob): Promise<number[]> {
  const buf = await blob.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const decoded = await decodeCtx.decodeAudioData(buf);
    const targetRate = 16_000;
    const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return Array.from(rendered.getChannelData(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export function MoudirRustToolsBar({ activeDatasetId }: { activeDatasetId: string | null }) {
  const [sbStatus, setSbStatus] = useState<SandboxStatus | null>(null);
  const [voiceReady, setVoiceReady] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [panel, setPanel] = useState<"none" | "ralph" | "rag">("none");

  const [ralphGoal, setRalphGoal] = useState("");
  const [ralphRunning, setRalphRunning] = useState(false);
  const [ralphResult, setRalphResult] = useState<RalphLoopResult | null>(null);
  const [ralphError, setRalphError] = useState<string | null>(null);

  const [ragQuery, setRagQuery] = useState("");
  const [ragHits, setRagHits] = useState<RagSearchHit[]>([]);
  const [ragLoading, setRagLoading] = useState(false);

  useEffect(() => {
    const sb = (window as Window & { tauriSandbox?: TauriSandboxBridge }).tauriSandbox;
    if (sb) {
      void sb
        .status()
        .then(setSbStatus)
        .catch(() => {});
    }
    const voice = (window as Window & { tauriVoice?: TauriVoiceBridge }).tauriVoice;
    if (voice) {
      void voice
        .status()
        .then((s) => setVoiceReady(s.ready))
        .catch(() => setVoiceReady(false));
    }
  }, []);

  const hasBridge =
    typeof window !== "undefined" &&
    Boolean((window as Window & { tauriSandbox?: unknown; tauriRag?: unknown }).tauriSandbox);

  if (!hasBridge) return null;

  const runRalph = async () => {
    const sb = (window as Window & { tauriSandbox?: TauriSandboxBridge }).tauriSandbox;
    if (!sb || !activeDatasetId || !ralphGoal.trim()) return;
    setRalphRunning(true);
    setRalphError(null);
    setRalphResult(null);
    try {
      const res = await sb.runRalphLoop({
        goal: ralphGoal.trim(),
        datasetId: activeDatasetId,
        maxIterations: 3,
      });
      setRalphResult(res);
    } catch (err) {
      setRalphError(err instanceof Error ? err.message : String(err));
    } finally {
      setRalphRunning(false);
    }
  };

  const runRag = async () => {
    const rag = (window as Window & { tauriRag?: TauriRagBridge }).tauriRag;
    if (!rag || !ragQuery.trim()) return;
    setRagLoading(true);
    try {
      const hits = await rag.search(ragQuery.trim(), 8);
      setRagHits(hits);
    } catch {
      setRagHits([]);
    } finally {
      setRagLoading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    const voice = (window as Window & { tauriVoice?: TauriVoiceBridge }).tauriVoice;
    if (!voice?.transcribePcm) return;

    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!voiceReady) {
      toast.error("Placez un modèle Whisper GGML (*.bin) dans le dossier models/whisper.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setTranscribing(true);
        void blobTo16kMonoPcm(blob)
          .then((pcm) => voice.transcribePcm?.(pcm, "fr"))
          .then((res) => {
            if (res?.text?.trim()) {
              toast.success(`Transcrit en ${res.durationMs} ms`);
              window.dispatchEvent(
                new CustomEvent("moudir:ask", { detail: { prompt: res.text.trim() } }),
              );
            } else {
              toast.info("Aucune parole détectée.");
            }
          })
          .catch((err) => {
            toast.error(err instanceof Error ? err.message : "Échec de la transcription Whisper");
          })
          .finally(() => setTranscribing(false));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Accès microphone refusé");
    }
  };

  return (
    <div className="border-b border-border/60 bg-muted/20 px-4 py-1.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            <Terminal className="h-3 w-3 text-primary" />
            Sandbox : {sbStatus?.available ? "Microsandbox (microVM)" : "Pyodide (iframe)"}
          </span>
          {voiceReady !== null && (
            <button
              type="button"
              onClick={() => void toggleVoiceRecording()}
              disabled={transcribing}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {transcribing ? (
                <Loader2 className="h-3 w-3 animate-spin text-primary" />
              ) : recording ? (
                <Square className="h-3 w-3 text-destructive" />
              ) : (
                <Mic className="h-3 w-3 text-primary" />
              )}
              {transcribing
                ? "Transcription…"
                : recording
                  ? "Arrêter dictée"
                  : voiceReady
                    ? "Dictée Whisper"
                    : "Whisper (modèle absent)"}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={panel === "ralph" ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px]"
            onClick={() => setPanel((p) => (p === "ralph" ? "none" : "ralph"))}
          >
            <ShieldCheck className="mr-1 h-3 w-3" />
            Boucle vérifiée (Ralph)
          </Button>
          <Button
            type="button"
            variant={panel === "rag" ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px]"
            onClick={() => setPanel((p) => (p === "rag" ? "none" : "rag"))}
          >
            <Search className="mr-1 h-3 w-3" />
            Index RAG local
          </Button>
        </div>
      </div>

      {panel === "ralph" && (
        <div className="mt-2 space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex items-center gap-2">
            <Input
              value={ralphGoal}
              onChange={(e) => setRalphGoal(e.target.value)}
              placeholder={
                activeDatasetId
                  ? "Objectif analytique vérifié par DuckDB + sqlparser…"
                  : "Sélectionnez d'abord un dataset actif…"
              }
              disabled={!activeDatasetId || ralphRunning}
              className="h-8 text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") void runRalph();
              }}
            />
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-xs"
              disabled={!activeDatasetId || !ralphGoal.trim() || ralphRunning}
              onClick={() => void runRalph()}
            >
              {ralphRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
          {ralphRunning && (
            <Shimmer className="text-xs">Exécution et vérification SQL dans DuckDB…</Shimmer>
          )}
          {ralphError && <p className="text-xs text-destructive">{ralphError}</p>}
          {ralphResult && (
            <div className="space-y-2.5">
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                {ralphResult.answer}
              </p>
              <ChainOfThought defaultOpen>
                <ChainOfThoughtHeader className="text-xs">
                  {ralphResult.verified
                    ? `Vérifié par DuckDB en ${ralphResult.steps.length} itération(s)`
                    : `Non vérifié (${ralphResult.steps.length} tentative(s))`}
                </ChainOfThoughtHeader>
                <ChainOfThoughtContent>
                  {ralphResult.steps.map((s) => (
                    <ChainOfThoughtStep
                      key={s.iteration}
                      icon={s.ok ? CheckCircle2 : XCircle}
                      status={s.ok ? "complete" : "active"}
                      label={`Itération #${s.iteration} — ${s.ok ? `${s.rowCount} ligne(s)` : "Erreur SQL"}`}
                      description={s.error ?? undefined}
                    >
                      <CodeBlock code={s.sql} language="sql" />
                    </ChainOfThoughtStep>
                  ))}
                </ChainOfThoughtContent>
              </ChainOfThought>
            </div>
          )}
        </div>
      )}

      {panel === "rag" && (
        <div className="mt-2 space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex items-center gap-2">
            <Input
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              placeholder="Rechercher dans l'index local Tantivy (datasets, schémas, notes)…"
              className="h-8 text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") void runRag();
              }}
            />
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-xs"
              disabled={!ragQuery.trim() || ragLoading}
              onClick={() => void runRag()}
            >
              {ragLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
          {ragHits.length > 0 && (
            <Sources className="mb-0 text-foreground" defaultOpen>
              <SourcesTrigger count={ragHits.length} className="text-xs text-muted-foreground">
                <Database className="h-3.5 w-3.5" />
                <span className="font-medium">
                  {ragHits.length} source(s) trouvée(s) dans l&apos;index local
                </span>
              </SourcesTrigger>
              <SourcesContent className="w-full max-h-48 overflow-y-auto">
                {ragHits.map((h) => (
                  <div
                    key={h.docId}
                    className="rounded-md border border-border/70 bg-muted/30 px-2.5 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground truncate">{h.title}</span>
                      <Badge
                        variant="secondary"
                        className="h-4 px-1.5 text-[10px] font-normal tabular-nums"
                      >
                        {h.kind} · {h.score.toFixed(2)}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                      {h.snippet}
                    </p>
                  </div>
                ))}
              </SourcesContent>
            </Sources>
          )}
        </div>
      )}
    </div>
  );
}
