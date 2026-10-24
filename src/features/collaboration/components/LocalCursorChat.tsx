"use client";

import { MessageSquare, MousePointer2, Radio, Send, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  isCollabSoundEnabled,
  playCollabSound,
  subscribeCollabSound,
  toggleCollabSound,
} from "@/features/collaboration/lib/collab-audio";
import { openCollabLanPanel } from "@/features/collaboration/lib/collab-ui-events";
import { useCursorChatStore } from "@/features/collaboration/stores/cursor-chat-store";
import {
  clearCursorChat,
  getLANStatus,
  publishCursorChat,
  readLANSettings,
  subscribeLAN,
} from "@/platform/lan/lan-collab";
import { useCollaborationEnabled } from "@/platform/runtime-mode";

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;

const QUICK_REACTIONS = [
  { emoji: "👍", label: "D'accord" },
  { emoji: "👀", label: "En cours" },
  { emoji: "🚀", label: "Validé" },
  { emoji: "⚠️", label: "Attention" },
  { emoji: "❓", label: "Question" },
] as const;

export function LocalCursorChat() {
  const collaborationEnabled = useCollaborationEnabled();
  const isOpen = useCursorChatStore((s) => s.isOpen);
  const message = useCursorChatStore((s) => s.message);
  const setMessage = useCursorChatStore((s) => s.setMessage);
  const closeChat = useCursorChatStore((s) => s.closeChat);
  const openChat = useCursorChatStore((s) => s.openChat);
  const storePos = useCursorChatStore((s) => s.cursorPos);

  const inputRef = useRef<HTMLInputElement>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      return {
        x: Math.round(window.innerWidth / 2),
        y: Math.round(window.innerHeight / 2),
      };
    }
    return { x: 300, y: 300 };
  });

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const status = useSyncExternalStore(subscribeLAN, getLANStatus, () => "off" as const);
  const isConnected = status === "connected";
  const isSoundOn = useSyncExternalStore(subscribeCollabSound, isCollabSoundEnabled, () => true);

  useEffect(() => {
    if (!isConnected) return;
    const onMove = (e: MouseEvent | PointerEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("mousemove", onMove);
    };
  }, [isConnected]);

  const wasConnectedRef = useRef(isConnected);
  useEffect(() => {
    if (wasConnectedRef.current && !isConnected) {
      setSubmittedMessage(null);
      clearCursorChat();
      closeChat();
    }
    wasConnectedRef.current = isConnected;
  }, [isConnected, closeChat]);

  useEffect(() => {
    if (!collaborationEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = Boolean(
        target?.closest?.("input, textarea, select, [contenteditable='true'], [role='textbox']") ||
          target?.isContentEditable,
      );

      const isAltC = e.altKey && (e.key === "c" || e.key === "C" || e.code === "KeyC");
      const isPlainC =
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        (e.key === "c" || e.key === "C" || e.code === "KeyC");
      const isSlash =
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === "/" ||
          e.key === "\\" ||
          e.key === "Divide" ||
          e.code === "Slash" ||
          e.code === "NumpadDivide");

      if (isAltC || ((isPlainC || isSlash) && !isInput)) {
        e.preventDefault();
        if (!isConnected) {
          openCollabLanPanel();
          return;
        }
        openChat();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collaborationEnabled, isConnected, openChat]);

  useEffect(() => {
    if (!collaborationEnabled || !isOpen || !isConnected) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [collaborationEnabled, isOpen, isConnected]);

  useEffect(() => {
    if (!isConnected && isOpen) closeChat();
  }, [isConnected, isOpen, closeChat]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) return;
    if (!message.trim()) {
      clearCursorChat();
      closeChat();
      return;
    }
    const text = message.trim();
    setSubmittedMessage(text);
    publishCursorChat(text);
    playCollabSound("send");
    closeChat();

    setTimeout(() => {
      setSubmittedMessage(null);
      clearCursorChat();
    }, 5000);
  };

  const handleCancel = () => {
    setSubmittedMessage(null);
    clearCursorChat();
    closeChat();
  };

  const sendReaction = (text: string) => {
    if (!isConnected) return;
    setSubmittedMessage(text);
    publishCursorChat(text);
    playCollabSound("reaction");
    closeChat();
    setTimeout(() => {
      setSubmittedMessage(null);
      clearCursorChat();
    }, 5000);
  };

  const settings = typeof window !== "undefined" ? readLANSettings() : null;
  const peerColor =
    settings?.peer?.color && SAFE_COLOR.test(settings.peer.color) ? settings.peer.color : "#3b82f6";
  const peerName = settings?.peer?.name || "Moi";

  if (!collaborationEnabled || !mounted || typeof document === "undefined") return null;

  const activeX = storePos?.x ?? mousePos.x;
  const activeY = storePos?.y ?? mousePos.y;

  const posX =
    typeof window !== "undefined"
      ? Math.max(16, Math.min(window.innerWidth - 340, activeX + 14))
      : activeX;
  const posY =
    typeof window !== "undefined"
      ? Math.max(16, Math.min(window.innerHeight - 100, activeY + 14))
      : activeY;

  const showCursorPortal = isConnected && (isOpen || submittedMessage);

  return (
    <>
      {showCursorPortal &&
        createPortal(
          <div
            data-testid="local-cursor-chat-portal"
            className="fixed left-0 top-0 z-[var(--z-toast)] pointer-events-auto select-none transition-[transform] duration-75 ease-out"
            style={{
              transform: `translate3d(${posX}px, ${posY}px, 0)`,
            }}
          >
            {submittedMessage && !isOpen ? (
              <div
                className="relative rounded-2xl rounded-tl-xs px-3.5 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-md max-w-72 break-words animate-in fade-in zoom-in-95 duration-150"
                style={{
                  backgroundColor: peerColor,
                  boxShadow: `0 12px 28px -4px ${peerColor}55, 0 4px 12px rgba(0,0,0,0.2)`,
                }}
              >
                <div className="flex items-center gap-1.5 mb-1 text-[10px] text-white/90 font-normal">
                  <Radio className="size-2.5 animate-pulse text-emerald-300" />
                  <span>En direct aux collaborateurs</span>
                </div>
                <p className="leading-snug text-white font-medium">{submittedMessage}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-100">
                <div className="flex items-center gap-1.5 pl-1">
                  <MousePointer2
                    className="size-3.5 drop-shadow-sm -translate-x-0.5"
                    style={{ color: peerColor }}
                    fill={peerColor}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm ring-1 ring-black/10 select-none"
                    style={{ backgroundColor: peerColor }}
                  >
                    {peerName}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded-full border border-emerald-500/25">
                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    En direct
                  </span>
                </div>

                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-1.5 rounded-2xl border-2 bg-background/98 backdrop-blur-md px-3 py-1.5 shadow-2xl"
                  style={{
                    borderColor: peerColor,
                    boxShadow: `0 12px 28px -4px ${peerColor}40, 0 4px 12px rgba(0,0,0,0.15)`,
                  }}
                >
                  <div
                    className="flex items-center justify-center size-5 rounded-full text-white shrink-0"
                    style={{ backgroundColor: peerColor }}
                  >
                    <MessageSquare className="size-2.5" />
                  </div>
                  <input
                    ref={inputRef}
                    data-testid="local-cursor-chat-input"
                    type="text"
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      publishCursorChat(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        handleCancel();
                      }
                    }}
                    placeholder="Message pour les autres postes… (Entrée, Échap)"
                    className="w-56 text-xs bg-transparent border-none outline-none text-foreground placeholder:text-muted-foreground font-medium"
                  />
                  <button
                    type="submit"
                    title="Envoyer (Entrée)"
                    className="text-white p-1 rounded-full hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                    style={{ backgroundColor: peerColor }}
                  >
                    <Send className="size-2.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="cursor-chat-sound-toggle"
                    onClick={() => {
                      toggleCollabSound();
                    }}
                    aria-label={isSoundOn ? "Désactiver les sons" : "Activer les sons"}
                    title={
                      isSoundOn
                        ? "Effets sonores activés (Cliquer pour couper)"
                        : "Effets sonores coupés (Cliquer pour activer)"
                    }
                    className="text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-muted transition-colors cursor-pointer shrink-0"
                  >
                    {isSoundOn ? (
                      <Volume2 className="size-3 text-muted-foreground hover:text-foreground" />
                    ) : (
                      <VolumeX className="size-3 text-muted-foreground/60" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    aria-label="Fermer le chat curseur"
                    className="text-muted-foreground hover:text-foreground p-0.5 rounded-full hover:bg-muted transition-colors cursor-pointer shrink-0"
                  >
                    <X className="size-3" />
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-1 pl-1 max-w-[340px]">
                  {QUICK_REACTIONS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      data-testid={`quick-reaction-${item.label}`}
                      onClick={() => sendReaction(`${item.emoji} ${item.label}`)}
                      className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/95 px-2 py-0.5 text-[10px] font-medium text-foreground shadow-xs transition hover:bg-muted hover:border-primary/50 cursor-pointer"
                    >
                      <span>{item.emoji}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
