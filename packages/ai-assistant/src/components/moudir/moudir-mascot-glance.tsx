"use client";

import { cn } from "@dn/ui/utils";
import { Eye, Loader2, MessageSquareWarning, Square, Wrench } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ChatMessage } from "../../client/index.js";

/** Props for the compact live glance card displayed beside Moudir. */
export interface MoudirGlanceProps {
  status: "idle" | "loading-model" | "streaming" | "error";
  messages: ChatMessage[];
  pendingQuestions: number;
  side: "left" | "right";
  scopeLabel?: string | null;
  onOpenChat: () => void;
  onStop: () => void;
  onAnswerClarification?: (messageId: string, question: string, answer: string) => void;
}

interface PendingClarification {
  messageId: string;
  question: string;
  options: string[];
}

const TOOL_LABELS: Record<string, string> = {
  run_sql: "Requête SQL",
  get_schema: "Lecture du schéma",
  profile_column: "Profilage de colonne",
  make_chart: "Création de graphique",
  request_clarification: "Demande de précision",
};

function formatToolLabel(name: string): string {
  const mapped = TOOL_LABELS[name];
  if (mapped) {
    return mapped;
  }
  return name.replace(/_/g, " ");
}

function isRunningToolPart(part: ChatMessage["parts"][number]): boolean {
  if (part.kind !== "tool") {
    return false;
  }
  if ("status" in part && (part as { status?: string }).status === "running") {
    return true;
  }
  return false;
}

function findLatestAssistantMessage(messages: ChatMessage[]): ChatMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === "assistant") {
      return message;
    }
  }
  return undefined;
}

function findPendingClarification(messages: ChatMessage[]): PendingClarification | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message) {
      continue;
    }
    for (let partIndex = message.parts.length - 1; partIndex >= 0; partIndex -= 1) {
      const part = message.parts[partIndex];
      if (part?.kind === "clarification" && !part.answer) {
        if (part.question.trim()) {
          return {
            messageId: message.id,
            question: part.question,
            options: part.options,
          };
        }
      }
    }
  }
  return null;
}

function extractActiveToolLabel(message: ChatMessage | undefined): string | null {
  if (!message || message.parts.length === 0) {
    return null;
  }
  let lastToolName: string | null = null;
  for (const part of message.parts) {
    if (part.kind !== "tool") {
      continue;
    }
    if (isRunningToolPart(part)) {
      return formatToolLabel(part.name);
    }
    lastToolName = part.name;
  }
  return lastToolName ? formatToolLabel(lastToolName) : null;
}

function extractPreviewText(message: ChatMessage | undefined): string | null {
  if (!message) {
    return null;
  }
  const direct = message.content.trim();
  if (direct) {
    return direct.replace(/\s+/g, " ");
  }
  if (message.timeline) {
    for (let index = message.timeline.length - 1; index >= 0; index -= 1) {
      const block = message.timeline[index];
      if (block?.kind === "text") {
        const trimmed = block.text.trim();
        if (trimmed) {
          return trimmed.replace(/\s+/g, " ");
        }
      }
    }
  }
  return null;
}

/**
 * Compact live glance card shown beside Moudir while a response streams, a
 * model loads, or a clarification question is waiting for user input.
 */
export function MoudirGlanceCard({
  status,
  messages,
  pendingQuestions,
  side,
  scopeLabel,
  onOpenChat,
  onStop,
  onAnswerClarification,
}: MoudirGlanceProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const isBusy = status === "streaming" || status === "loading-model";
  const latestAssistant = findLatestAssistantMessage(messages);
  const activeToolLabel = isBusy ? extractActiveToolLabel(latestAssistant) : null;
  const pendingClarification = pendingQuestions > 0 ? findPendingClarification(messages) : null;
  const clarificationQuestion = pendingClarification?.question.trim() ?? null;
  const quickOptions =
    pendingClarification && onAnswerClarification && pendingClarification.options.length > 0
      ? pendingClarification.options.slice(0, 4)
      : [];
  const trimmedScopeLabel = scopeLabel?.trim() || null;
  const previewText = extractPreviewText(latestAssistant);

  const heading =
    pendingQuestions > 0 && !isBusy
      ? pendingQuestions > 1
        ? `${pendingQuestions} questions en attente`
        : "Question en attente"
      : status === "loading-model"
        ? "Chargement du modèle…"
        : status === "streaming"
          ? "Moudir travaille…"
          : status === "error"
            ? "Réponse interrompue"
            : "Moudir";

  const bodyText =
    clarificationQuestion ??
    previewText ??
    (status === "loading-model"
      ? "Initialisation du moteur local…"
      : isBusy
        ? "Préparation de la réponse…"
        : pendingQuestions > 0
          ? "Moudir attend votre précision pour continuer."
          : null);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 4 }}
      transition={
        reduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 400, damping: 28 }
      }
      style={{ originX: side === "right" ? 1 : 0, originY: 1 }}
      className={cn(
        "absolute bottom-0 z-10 w-64 rounded-2xl border border-border/70 bg-popover/95 p-3 text-popover-foreground shadow-xl backdrop-blur-xl before:absolute before:inset-y-0 before:w-4 before:content-['']",
        side === "right"
          ? "right-[calc(100%+12px)] rounded-br-md before:-right-4"
          : "left-[calc(100%+12px)] rounded-bl-md before:-left-4",
      )}
    >
      <div className="flex items-center gap-2">
        {isBusy ? (
          <Loader2
            className={cn("size-3.5 shrink-0 text-primary", !reduceMotion && "animate-spin")}
            aria-hidden
          />
        ) : pendingQuestions > 0 ? (
          <MessageSquareWarning className="size-3.5 shrink-0 text-amber-500" aria-hidden />
        ) : (
          <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
        )}
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">{heading}</p>
      </div>

      {trimmedScopeLabel ? (
        <div className="mt-1.5 flex">
          <span
            title={trimmedScopeLabel}
            className="max-w-full truncate rounded-full bg-muted/70 px-2 py-0.5 text-[11px] text-muted-foreground"
          >
            {trimmedScopeLabel}
          </span>
        </div>
      ) : null}

      {activeToolLabel ? (
        <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border/60 bg-muted/60 px-2 py-1 text-[11px] font-medium text-foreground">
          <Wrench className="size-3 shrink-0 text-primary" aria-hidden />
          <span className="truncate">{activeToolLabel}</span>
        </div>
      ) : null}

      {bodyText ? (
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {bodyText}
        </p>
      ) : null}

      {pendingClarification && onAnswerClarification && quickOptions.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {quickOptions.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() =>
                onAnswerClarification(
                  pendingClarification.messageId,
                  pendingClarification.question,
                  option,
                )
              }
              className="max-w-full cursor-pointer truncate rounded-lg border border-border/70 bg-muted/60 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {option}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenChat}
          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Eye className="size-3.5" aria-hidden />
          Voir
        </button>
        {isBusy ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border/70 bg-muted/60 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Square className="size-3 fill-current" aria-hidden />
            Arrêter
          </button>
        ) : null}
      </div>
    </motion.div>
  );
}
