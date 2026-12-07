"use client";

import { cn } from "@dn/ui/utils";
import {
  Eye,
  EyeOff,
  MessageCirclePlus,
  Mic,
  MicOff,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** Props for the right-click / long-press quick menu attached to Moudir. */
export interface MoudirQuickMenuProps {
  side: "left" | "right";
  inLowerHalf: boolean;
  canAsk: boolean;
  calmMode: boolean;
  onSummarizePage: () => void;
  onExplainScreen?: () => void;
  canDictate?: boolean;
  listening?: boolean;
  onToggleDictation?: () => void;
  onNewConversation: () => void;
  onDoTrick: () => void;
  onToggleCalmMode: () => void;
  onHideSession: () => void;
  onClose: () => void;
}

/**
 * Compact right-click / long-press quick menu positioned beside Moudir.
 * Dismisses on Escape or outside pointer interaction.
 */
export function MoudirQuickMenu({
  side,
  inLowerHalf,
  canAsk,
  calmMode,
  onSummarizePage,
  onExplainScreen,
  canDictate,
  listening,
  onToggleDictation,
  onNewConversation,
  onDoTrick,
  onToggleCalmMode,
  onHideSession,
  onClose,
}: MoudirQuickMenuProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) {
        return;
      }
      onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [onClose]);

  const runAction = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <motion.div
      ref={menuRef}
      role="menu"
      aria-label="Actions rapides de Moudir"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: inLowerHalf ? 8 : -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
      transition={
        reduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 420, damping: 28 }
      }
      style={{
        originX: side === "right" ? 1 : 0,
        originY: inLowerHalf ? 1 : 0,
      }}
      className={cn(
        "absolute z-20 w-56 rounded-2xl border border-border/70 bg-popover/95 p-1.5 text-popover-foreground shadow-xl backdrop-blur-xl",
        side === "right" ? "right-[calc(100%+12px)]" : "left-[calc(100%+12px)]",
        inLowerHalf ? "bottom-0" : "top-0",
      )}
    >
      {canAsk ? (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onSummarizePage)}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
          >
            <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden />
            <span className="truncate">Résumer cette page</span>
          </button>
          {onExplainScreen ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onExplainScreen)}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
            >
              <Eye className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">Expliquer ce que je vois</span>
            </button>
          ) : null}
          {canDictate && onToggleDictation ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onToggleDictation)}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
            >
              {listening ? (
                <MicOff className="size-3.5 shrink-0 text-destructive" aria-hidden />
              ) : (
                <Mic className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className="truncate">
                {listening ? "Arrêter la dictée" : "Dicter une question"}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(onNewConversation)}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
          >
            <MessageCirclePlus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">Nouvelle conversation</span>
          </button>
          <div role="separator" className="my-1 h-px bg-border/60" />
        </>
      ) : null}

      <button
        type="button"
        role="menuitem"
        onClick={() => runAction(onDoTrick)}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
      >
        <Wand2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">Faire un tour</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAction(onToggleCalmMode)}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
      >
        {calmMode ? (
          <Volume2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <VolumeX className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <span className="truncate">{calmMode ? "Réactiver les rebonds" : "Mode calme"}</span>
      </button>

      <div role="separator" className="my-1 h-px bg-border/60" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAction(onHideSession)}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none"
      >
        <EyeOff className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Masquer pour la session</span>
      </button>
    </motion.div>
  );
}
