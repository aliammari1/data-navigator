"use client";

// FACTS: the Moudir chat transcript, scrolled by AI Elements' Conversation
// (use-stick-to-bottom): stick-to-bottom while streaming, self-rendering
// jump-to-latest button.
//
// Jump-to-message has ONE owner: the screen writes store.pendingScrollToMessageId,
// this component reacts and calls consumePendingScroll() so the jump fires
// exactly once per request. Conversation exposes no imperative scroll API, so
// targets are tracked in a ref map and jumped to with scrollIntoView.
//
// Empty/loading states live OUTSIDE Conversation so an empty thread does not
// mount a viewport that immediately auto-scrolls.

import { Skeleton } from "@dn/ui/skeleton";
import { cn } from "@dn/ui/utils";
import { isTelecomDataset } from "@dn/visualization";
import {
  ArrowDown,
  BookOpen,
  Clock,
  type LucideIcon,
  ShieldCheck,
  Sparkles,
  Sunrise,
  TrendingUp,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "../../ai-elements/conversation";
import { useMoudirChatStore } from "../../client/moudir-chat-store";
import { MoudirMark } from "../moudir/moudir-kit";
import { useActiveDatasetId, useDatasets } from "../ui-hooks";
import { MoudirMessageBubble } from "./message-bubble";
import { basenameModel, humanizeModel } from "./utils";

/** How long a jumped-to message stays highlighted. */
const HIGHLIGHT_MS = 1600;

function LoadingSkeleton() {
  return (
    <div
      aria-label="Chargement de la conversation"
      aria-busy="true"
      className="dn-delayed-reveal mx-auto w-full max-w-3xl space-y-6 px-4 py-6"
      role="status"
    >
      {[0, 1, 2].map((row) => (
        <div className="flex gap-3" key={row}>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

type StarterCard = {
  icon: LucideIcon;
  /** Chart token tinting the icon tile — keeps the four cards distinct but calm. */
  tone: string;
  title: string;
  desc: string;
  prompt: string;
};

const GENERAL_STARTERS: readonly StarterCard[] = [
  {
    icon: BookOpen,
    tone: "var(--chart-1)",
    title: "Que contiennent ces données\u202F?",
    desc: "Un tour d'horizon simple, sans jargon",
    prompt:
      "Présente-moi simplement ce que contient ce jeu de données et ce qu'il permet de suivre.",
  },
  {
    icon: Sparkles,
    tone: "var(--chart-3)",
    title: "Qu'est-ce qui ressort\u202F?",
    desc: "Les trois points à retenir",
    prompt:
      "Quels sont les trois points les plus marquants de ces données ? Explique-les simplement.",
  },
  {
    icon: TrendingUp,
    tone: "var(--chart-4)",
    title: "Comment cela évolue-t-il\u202F?",
    desc: "La tendance dans le temps, en un graphique",
    prompt:
      "Montre-moi l'évolution dans le temps avec un graphique simple et commente la tendance.",
  },
  {
    icon: ShieldCheck,
    tone: "var(--chart-5)",
    title: "Puis-je m'y fier\u202F?",
    desc: "Données manquantes ou inhabituelles",
    prompt:
      "Ces données sont-elles fiables ? Signale simplement les valeurs manquantes ou inhabituelles.",
  },
];

const TELECOM_STARTERS: readonly StarterCard[] = [
  {
    icon: Sunrise,
    tone: "var(--chart-4)",
    title: "Comment s'est passée la journée\u202F?",
    desc: "Les chiffres clés en un coup d'œil",
    prompt:
      "Fais-moi un résumé simple de la journée : volume, montant réussi et taux de réussite, avec les points marquants.",
  },
  {
    icon: TrendingUp,
    tone: "var(--chart-1)",
    title: "Quels canaux portent l'activité\u202F?",
    desc: "Volumes et montants par canal",
    prompt: "Quels canaux réalisent le plus de transactions et le plus de montant réussi ?",
  },
  {
    icon: Clock,
    tone: "var(--chart-3)",
    title: "Quelles sont les heures de pointe\u202F?",
    desc: "Le rythme de la journée, heure par heure",
    prompt: "Montre-moi l'activité heure par heure et indique le moment le plus chargé.",
  },
  {
    icon: ShieldCheck,
    tone: "var(--chart-5)",
    title: "Y a-t-il quelque chose à surveiller\u202F?",
    desc: "Échecs, anomalies et signaux faibles",
    prompt:
      "Y a-t-il des échecs ou des anomalies à surveiller ? Explique simplement leur importance.",
  },
];

/** Time-aware salutation: the first word sets the tone of the whole screen. */
function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 18) {
    return "Bonjour";
  }
  return "Bonsoir";
}

function EmptyState({
  onAsk,
  composerSlot,
}: {
  onAsk: (question: string) => void;
  composerSlot?: ReactNode;
}) {
  const activeDatasetId = useActiveDatasetId();
  const datasets = useDatasets();
  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? null,
    [datasets, activeDatasetId],
  );
  const starters = isTelecomDataset(activeDataset) ? TELECOM_STARTERS : GENERAL_STARTERS;
  // Resolved after mount so server and client render the same first frame.
  const [greeting, setGreeting] = useState<string | null>(null);
  useEffect(() => {
    setGreeting(greetingFor(new Date().getHours()));
  }, []);

  return (
    <div className="relative isolate mx-auto flex h-full w-full max-w-2xl flex-col items-center justify-center-safe gap-7 overflow-y-auto px-4 py-10 sm:px-6">
      <div className="flex flex-col items-center gap-4 text-center motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
        <div className="relative">
          <span
            aria-hidden
            className="absolute inset-0 -z-10 scale-[3.2] rounded-full bg-primary/40 blur-3xl motion-safe:animate-pulse motion-safe:[animation-duration:5s]"
          />
          <MoudirMark size={56} className="bg-background" />
        </div>
        <div className="space-y-2">
          <h2 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            <span className="text-muted-foreground">{greeting ?? "Bonjour"}.</span> Que{" "}
            <span className="whitespace-nowrap">voulez-vous</span> comprendre&#8239;?
          </h2>
          <p className="mx-auto max-w-xl text-pretty text-base text-muted-foreground">
            Posez votre question avec vos mots, Moudir vous répond simplement.
          </p>
        </div>
      </div>

      {composerSlot && (
        <div className="w-full motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:delay-100 motion-safe:fill-mode-both">
          {composerSlot}
        </div>
      )}

      <ul aria-label="Pour commencer" className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {starters.map((card, index) => {
          const Icon = card.icon;
          return (
            <li
              key={card.title}
              className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-both"
              style={{ animationDelay: `${200 + index * 60}ms` }}
            >
              <button
                type="button"
                onClick={() => onAsk(card.prompt)}
                className="group flex h-full w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-border/60 bg-card/40 px-4 py-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-card hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0"
              >
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    color: card.tone,
                    backgroundColor: `color-mix(in oklch, ${card.tone} 14%, transparent)`,
                  }}
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 space-y-0.5">
                  <span className="block text-sm font-medium text-foreground">{card.title}</span>
                  <span className="block text-xs text-muted-foreground">{card.desc}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MessageThread() {
  const messages = useMoudirChatStore((s) => s.messages);
  const pendingScrollToMessageId = useMoudirChatStore((s) => s.pendingScrollToMessageId);
  const consumePendingScroll = useMoudirChatStore((s) => s.consumePendingScroll);

  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimer = useRef<number | null>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());

  const registerItem = useCallback(
    (id: string) =>
      (el: HTMLDivElement | null): void => {
        if (el) itemRefs.current.set(id, el);
        else itemRefs.current.delete(id);
      },
    [],
  );

  // Single owner of "jump to this message": the store flag set by the screen.
  useEffect(() => {
    if (pendingScrollToMessageId == null) return;

    const targetId = String(pendingScrollToMessageId);
    // Wait one frame so a freshly opened conversation has its items mounted.
    const frame = requestAnimationFrame(() => {
      itemRefs.current.get(targetId)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    setHighlightedId(targetId);
    if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => {
      setHighlightedId((current) => (current === targetId ? null : current));
    }, HIGHLIGHT_MS);

    consumePendingScroll();
    return () => cancelAnimationFrame(frame);
  }, [pendingScrollToMessageId, consumePendingScroll]);

  useEffect(
    () => () => {
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    },
    [],
  );

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const message = messages[i];
      if (message?.role === "assistant") return message.id;
    }
    return null;
  }, [messages]);

  return (
    <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 py-6">
      {messages.map((message, index) => {
        const id = String(message.id);
        // Divider when the answering model changed mid-thread.
        let modelSeparator: string | null = null;
        if (message.role === "assistant" && message.model) {
          const current = basenameModel(message.model);
          for (let i = index - 1; i >= 0; i -= 1) {
            const prev = messages[i];
            if (prev?.role === "assistant" && prev.model) {
              const prevName = basenameModel(prev.model);
              if (prevName !== current) modelSeparator = message.model;
              break;
            }
          }
        }
        return (
          <div
            className={cn(
              "rounded-lg transition-colors",
              highlightedId === id && "bg-ai/10 ring-1 ring-ai/30",
            )}
            key={message.id}
            ref={registerItem(id)}
          >
            {modelSeparator ? (
              <div
                className="mb-4 flex items-center gap-3"
                role="separator"
                aria-label={`Modèle : ${humanizeModel(modelSeparator)}`}
              >
                <span aria-hidden className="h-px flex-1 bg-border/60" />
                <span className="text-[11px] text-muted-foreground">
                  Modèle : {humanizeModel(modelSeparator)}
                </span>
                <span aria-hidden className="h-px flex-1 bg-border/60" />
              </div>
            ) : null}
            <MoudirMessageBubble
              isLastAssistant={message.id === lastAssistantId}
              message={message}
            />
          </div>
        );
      })}
    </ConversationContent>
  );
}

export function MoudirMessageList({ composerSlot }: { composerSlot?: ReactNode } = {}) {
  const activeId = useMoudirChatStore((s) => s.activeId);
  const loadingConversation = useMoudirChatStore((s) => s.loadingConversation);
  const messageCount = useMoudirChatStore((s) => s.messages.length);
  const send = useMoudirChatStore((s) => s.send);

  if (loadingConversation) return <LoadingSkeleton />;
  if (messageCount === 0) {
    return <EmptyState onAsk={(question) => void send(question)} composerSlot={composerSlot} />;
  }

  return (
    // Remount per conversation so scroll state never leaks across threads.
    <Conversation key={activeId ?? "new"} aria-label="Conversation" className="h-full">
      <MessageThread />
      {/* Renders itself only while the viewport is not at the bottom. */}
      <ConversationScrollButton
        aria-label="Aller au dernier message"
        className="bottom-3 left-auto right-4 translate-x-0 rounded-full shadow-sm backdrop-blur"
        title="Aller au dernier message"
      >
        <ArrowDown className="size-4" />
      </ConversationScrollButton>
    </Conversation>
  );
}
