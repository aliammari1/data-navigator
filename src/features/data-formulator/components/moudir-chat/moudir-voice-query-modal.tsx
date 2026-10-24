"use client";

import { Check, Cpu, Mic, MicOff, Radio, RotateCcw, Send, Sparkles, Volume2 } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/shared/utils";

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

export function MoudirVoiceQueryModal({
  open,
  onOpenChange,
  onInsertQuery,
  onSendQuery,
  isTelecom = false,
}: MoudirVoiceQueryModalProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcription, setTranscription] = useState("");
  const [waveformHeights, setWaveformHeights] = useState<number[]>([
    20, 45, 70, 35, 60, 90, 40, 80, 50, 65, 30, 85, 40, 60, 30,
  ]);

  const presets = useMemo(
    () => (isTelecom ? TELECOM_VOICE_PRESETS : GENERAL_VOICE_PRESETS),
    [isTelecom],
  );

  // Timer & waveform animation when recording
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    let waveInterval: NodeJS.Timeout | null = null;

    if (isRecording) {
      timer = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      waveInterval = setInterval(() => {
        setWaveformHeights(Array.from({ length: 15 }, () => Math.floor(Math.random() * 75) + 20));
      }, 150);
    } else {
      setRecordingSeconds(0);
      setWaveformHeights([20, 30, 40, 25, 35, 45, 30, 40, 35, 30, 25, 35, 30, 25, 20]);
    }

    return () => {
      if (timer) clearInterval(timer);
      if (waveInterval) clearInterval(waveInterval);
    };
  }, [isRecording]);

  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      // If no transcription yet, auto-populate with the first preset as a smart simulated transcription
      if (!transcription.trim()) {
        setTranscription(presets[0]);
      }
    } else {
      setIsRecording(true);
    }
  };

  const handleSelectPreset = (presetText: string) => {
    setTranscription(presetText);
    if (isRecording) {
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
    setIsRecording(false);
    setRecordingSeconds(0);
    setTranscription("");
  };

  const formattedTime = useMemo(() => {
    const mins = Math.floor(recordingSeconds / 60);
    const secs = recordingSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }, [recordingSeconds]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="moudir-voice-modal"
        className="sm:max-w-xl max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Mic className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">
                  Assistant Vocal & Requêtes Exécutives
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Dictée vocale simulée 100% locale pour interroger Moudir sans taper.
                </DialogDescription>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] gap-1 font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
            >
              <Cpu className="size-3" />
              Hors-Ligne
            </Badge>
          </div>
        </DialogHeader>

        {/* Recording / Waveform Box */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-border/60 bg-muted/30 p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "size-3 rounded-full transition-all",
                isRecording ? "bg-rose-500 animate-ping" : "bg-muted-foreground/40",
              )}
            />
            <span
              data-testid="voice-recording-timer"
              className={cn(
                "font-mono text-sm font-semibold tracking-wider",
                isRecording ? "text-rose-500" : "text-muted-foreground",
              )}
            >
              {isRecording ? `Enregistrement… ${formattedTime}` : "Microphone prêt (hors-ligne)"}
            </span>
          </div>

          {/* Animated Waveform Visualizer */}
          <div
            data-testid="voice-waveform-bars"
            className="flex items-end justify-center gap-1.5 h-16 w-full px-8 py-2 bg-background/50 rounded-lg border border-border/40"
          >
            {waveformHeights.map((height, i) => (
              <div
                key={i}
                className={cn(
                  "w-1.5 rounded-full transition-all duration-150",
                  isRecording
                    ? "bg-gradient-to-t from-primary/60 to-primary"
                    : "bg-muted-foreground/30",
                )}
                style={{ height: `${height}%` }}
              />
            ))}
          </div>

          {/* Record Control Toggle */}
          <div className="flex items-center gap-3 pt-1">
            <Button
              type="button"
              data-testid="voice-record-toggle"
              variant={isRecording ? "destructive" : "default"}
              size="sm"
              onClick={toggleRecording}
              className="gap-2 font-medium shadow-sm transition-all"
            >
              {isRecording ? (
                <>
                  <MicOff className="size-4" />
                  Arrêter l'enregistrement
                </>
              ) : (
                <>
                  <Mic className="size-4" />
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
                className="text-xs text-muted-foreground h-8 gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                Effacer
              </Button>
            )}
          </div>
        </div>

        {/* Quick Voice Query Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <Sparkles className="size-3.5 text-amber-500" />
              Requêtes vocales exécutives prêtes à l'emploi :
            </span>
            <span className="text-[11px] text-muted-foreground">
              {isTelecom ? "Spécialisé Télécom" : "Général"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {presets.map((preset, index) => {
              const isSelected = transcription === preset;
              return (
                <button
                  key={index}
                  type="button"
                  data-testid={`voice-preset-${index}`}
                  onClick={() => handleSelectPreset(preset)}
                  className={cn(
                    "w-full text-left p-2.5 rounded-lg border text-xs transition-colors flex items-start gap-2.5",
                    isSelected
                      ? "border-primary/50 bg-primary/10 text-foreground font-medium"
                      : "border-border/50 bg-card hover:bg-muted/50 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Volume2 className="size-3.5 mt-0.5 shrink-0 text-primary" />
                  <span className="flex-1 leading-snug">{preset}</span>
                  {isSelected && <Check className="size-3.5 shrink-0 text-primary mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Transcription / Editable Preview */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground flex items-center justify-between">
            <span>Transcription textuelle (modifiable) :</span>
            <span className="text-[10px] text-muted-foreground">
              {transcription.length} caractères
            </span>
          </label>
          <textarea
            data-testid="voice-transcription-preview"
            rows={3}
            value={transcription}
            onChange={(e) => setTranscription(e.target.value)}
            placeholder="La transcription apparaîtra ici ou choisissez une requête prédéfinie…"
            className="w-full resize-none rounded-lg border border-border/80 bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2 border-t border-border/40">
          <Button
            type="button"
            variant="outline"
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
              disabled={!transcription.trim()}
              onClick={handleInsert}
              className="text-xs gap-1.5"
            >
              <span>Insérer dans le prompt</span>
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="voice-send-btn"
              disabled={!transcription.trim()}
              onClick={handleSend}
              className="text-xs gap-1.5"
            >
              <Send className="size-3.5" />
              <span>Envoyer à Moudir</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
