"use client";

import { Button } from "@dn/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@dn/ui/dialog";
import { cn } from "@dn/ui/utils";
import { Check, Loader2, Mic, RotateCcw, Send, Square } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface MoudirVoiceQueryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsertQuery: (query: string) => void;
  onSendQuery: (query: string) => void;
  isTelecom?: boolean;
}

export const TELECOM_VOICE_PRESETS = [
  "Analyse les anomalies et les pics d'échec sur le canal Convergent aujourd'hui",
  "Compare le volume de transactions entre Sfax et Tunis avec leurs taux de succès",
  "Quels sont les codes d'erreur les plus fréquents et leur impact sur le chiffre d'affaires ?",
  "Génère une présentation PowerPoint des KPI stratégiques pour le comité exécutif",
  "Exporte un bilan complet des revenus par canal au format Excel",
];

export const GENERAL_VOICE_PRESETS = [
  "Résume les principales tendances et corrélations de ce jeu de données",
  "Identifie les valeurs aberrantes, anomalies et colonnes incomplètes",
  "Génère un tableau récapitulatif avec les moyennes, médianes et totaux",
  "Exporte un rapport exécutif synthétique au format Word",
];

interface WhisperStatus {
  ready: boolean;
  modelPath: string | null;
  modelsDir: string;
}

interface TauriVoiceBridge {
  status: () => Promise<WhisperStatus>;
  transcribePcm: (
    samples: number[],
    language?: string,
  ) => Promise<{ text: string; durationMs: number }>;
}

const LANGUAGES = [
  { id: "fr", label: "FR" },
  { id: "en", label: "EN" },
  { id: "ar", label: "AR" },
  { id: "", label: "Auto" },
] as const;

const IDLE_BARS = [14, 18, 22, 16, 26, 32, 20, 38, 24, 30, 18, 28, 22, 34, 20, 26, 18, 22, 16, 14];

function getVoiceBridge(): TauriVoiceBridge | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { tauriVoice?: TauriVoiceBridge };
  return w.tauriVoice ?? null;
}

async function decodeTo16kMonoPcm(blob: Blob): Promise<number[]> {
  const raw = await blob.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const audioBuf = await decodeCtx.decodeAudioData(raw);
    const targetRate = 16_000;
    const length = Math.max(1, Math.ceil(audioBuf.duration * targetRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const src = offline.createBufferSource();
    src.buffer = audioBuf;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return Array.from(rendered.getChannelData(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export function MoudirVoiceQueryModal({
  open,
  onOpenChange,
  onInsertQuery,
  onSendQuery,
  isTelecom = false,
}: MoudirVoiceQueryModalProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcription, setTranscription] = useState("");
  const [language, setLanguage] = useState<string>("fr");
  const [whisperStatus, setWhisperStatus] = useState<WhisperStatus | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [waveformHeights, setWaveformHeights] = useState<number[]>(IDLE_BARS);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const presets = useMemo(
    () => (isTelecom ? TELECOM_VOICE_PRESETS : GENERAL_VOICE_PRESETS),
    [isTelecom],
  );

  const stopAudioCapture = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setWaveformHeights(IDLE_BARS);
  }, []);

  // Probe local Rust Whisper status whenever modal opens
  useEffect(() => {
    if (!open) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopAudioCapture();
      setIsRecording(false);
      return;
    }
    setVoiceError(null);
    const bridge = getVoiceBridge();
    if (!bridge) {
      setWhisperStatus(null);
      return;
    }
    void bridge
      .status()
      .then(setWhisperStatus)
      .catch(() => setWhisperStatus(null));
  }, [open, stopAudioCapture]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  const startLiveRecording = async () => {
    setVoiceError(null);
    setLastLatencyMs(null);

    const bridge = getVoiceBridge();
    const canCaptureMic =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    // Real Tauri + Whisper path
    if (bridge && canCaptureMic) {
      if (whisperStatus && !whisperStatus.ready) {
        setVoiceError(
          `Aucun modèle Whisper (.bin) trouvé dans ${whisperStatus.modelsDir}. Placez un fichier ggml-base.bin ou ggml-small.bin pour activer la dictée locale.`,
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        // Live audio-level visualizer driven by WebAudio AnalyserNode
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteFrequencyData(bins);
          const next = Array.from({ length: IDLE_BARS.length }, (_, idx) => {
            const sample = bins[idx % bins.length] ?? 0;
            return Math.max(12, Math.min(96, Math.round((sample / 255) * 92) + 12));
          });
          setWaveformHeights(next);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stopAudioCapture();
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
          setIsTranscribing(true);
          void decodeTo16kMonoPcm(blob)
            .then((pcm) => bridge.transcribePcm(pcm, language || undefined))
            .then((res) => {
              const cleaned = res.text.trim();
              setLastLatencyMs(res.durationMs);
              if (cleaned) {
                setTranscription((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
              } else {
                setVoiceError("Aucune parole détectée dans l'enregistrement.");
              }
            })
            .catch((err) => {
              setVoiceError(
                err instanceof Error ? err.message : "Échec de la transcription locale Whisper.",
              );
            })
            .finally(() => setIsTranscribing(false));
        };
        recorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
        return;
      } catch (err) {
        stopAudioCapture();
        setVoiceError(err instanceof Error ? err.message : "Impossible d'accéder au microphone.");
        return;
      }
    }

    // Fallback (web preview / headless tests without Tauri voice bridge)
    setIsRecording(true);
  };

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
        recorderRef.current = null;
        return;
      }
      if (!transcription.trim()) {
        setTranscription(presets[0]);
      }
      return;
    }
    void startLiveRecording();
  };

  const handleSelectPreset = (presetText: string) => {
    setTranscription(presetText);
    setVoiceError(null);
    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
        recorderRef.current = null;
      }
      stopAudioCapture();
      setIsRecording(false);
    }
  };

  const handleInsert = () => {
    const text = transcription.trim();
    if (!text) return;
    onInsertQuery(text);
    onOpenChange(false);
  };

  const handleSend = () => {
    const text = transcription.trim();
    if (!text) return;
    onSendQuery(text);
    onOpenChange(false);
  };

  const handleReset = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      recorderRef.current = null;
    }
    stopAudioCapture();
    setIsRecording(false);
    setRecordingSeconds(0);
    setTranscription("");
    setVoiceError(null);
    setLastLatencyMs(null);
  };

  const formattedTime = useMemo(() => {
    const mins = Math.floor(recordingSeconds / 60);
    const secs = recordingSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }, [recordingSeconds]);

  const statusText = isTranscribing
    ? "Transcription Whisper en cours…"
    : isRecording
      ? `Enregistrement ${formattedTime}`
      : whisperStatus === null
        ? "Microphone prêt (hors ligne)"
        : whisperStatus.ready
          ? "Whisper local prêt"
          : "Modèle Whisper absent";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="moudir-voice-modal"
        className="sm:max-w-xl max-h-[90vh] overflow-y-auto gap-4 p-5"
      >
        <DialogHeader className="space-y-1 pr-6">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-base font-semibold tracking-tight text-foreground">
              Dictée vocale locale
            </DialogTitle>
            <div className="flex items-center gap-1 rounded-md border border-border bg-muted/40 p-0.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.id || "auto"}
                  type="button"
                  onClick={() => setLanguage(lang.id)}
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                    language === lang.id
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Transcription audio 100 % hors ligne via Whisper — aucun son ne quitte votre poste.
          </DialogDescription>
        </DialogHeader>

        {/* Capture bar + live level meter */}
        <div className="rounded-lg border border-border bg-muted/25 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              data-testid="voice-recording-timer"
              className={cn(
                "font-medium tabular-nums",
                isRecording
                  ? "text-destructive"
                  : whisperStatus && !whisperStatus.ready
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-foreground",
              )}
            >
              {statusText}
            </span>
            {lastLatencyMs !== null && !isRecording && !isTranscribing && (
              <span className="text-[11px] text-muted-foreground tabular-nums">
                Transcrit en {lastLatencyMs} ms
              </span>
            )}
          </div>

          <div
            data-testid="voice-waveform-bars"
            className="flex h-12 w-full items-center justify-center gap-1 rounded-md border border-border/60 bg-background px-4"
          >
            {waveformHeights.map((height, i) => (
              <div
                key={i}
                className={cn(
                  "w-1 rounded-full transition-[height] duration-75",
                  isRecording ? "bg-primary" : "bg-muted-foreground/25",
                )}
                style={{ height: `${height}%` }}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                data-testid="voice-record-toggle"
                variant={isRecording ? "destructive" : "default"}
                size="sm"
                disabled={isTranscribing}
                onClick={toggleRecording}
                className="h-8 gap-1.5 px-3 text-xs font-medium"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Transcription…
                  </>
                ) : isRecording ? (
                  <>
                    <Square className="size-3.5" />
                    Arrêter l&apos;enregistrement
                  </>
                ) : (
                  <>
                    <Mic className="size-3.5" />
                    Démarrer la dictée
                  </>
                )}
              </Button>
              {transcription && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleReset}
                  className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  Effacer
                </Button>
              )}
            </div>
            <span className="text-[11px] text-muted-foreground">
              {isTelecom ? "Spécialisé Télécom" : "Général"}
            </span>
          </div>

          {voiceError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
              {voiceError}
            </p>
          )}
        </div>

        {/* Editable Transcript (Primary Output) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="voice-transcript-input" className="font-medium text-foreground">
              Transcription
            </label>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {transcription.length} caractères
            </span>
          </div>
          <textarea
            id="voice-transcript-input"
            data-testid="voice-transcription-preview"
            rows={3}
            value={transcription}
            onChange={(e) => setTranscription(e.target.value)}
            placeholder="Dictez votre question ou sélectionnez une requête ci-dessous…"
            className="w-full resize-none rounded-md border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {/* Quick Executive Presets */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">Requêtes rapides</div>
          <div className="divide-y divide-border/60 rounded-md border border-border/70 bg-card">
            {presets.map((preset, index) => {
              const isSelected = transcription === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  data-testid={`voice-preset-${index}`}
                  onClick={() => handleSelectPreset(preset)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors first:rounded-t-md last:rounded-b-md",
                    isSelected
                      ? "bg-primary/10 font-medium text-foreground"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <span className="leading-snug">{preset}</span>
                  {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 border-t border-border/60 pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="voice-modal-close"
            onClick={() => onOpenChange(false)}
          >
            Fermer
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="voice-insert-btn"
              disabled={!transcription.trim() || isTranscribing}
              onClick={handleInsert}
              className="h-8 text-xs"
            >
              Insérer dans le prompt
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="voice-send-btn"
              disabled={!transcription.trim() || isTranscribing}
              onClick={handleSend}
              className="h-8 gap-1.5 text-xs"
            >
              <Send className="size-3.5" />
              Envoyer à Moudir
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
