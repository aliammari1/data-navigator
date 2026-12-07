"use client";

/**
 * Live multiplayer cursors + presence page sync.
 *
 * While a LAN session is connected this component:
 *  1. publishes the local pointer over awareness (`cursor` field, throttled in
 *     the host LAN transport) in CONTENT coordinates — x as a fraction of
 *     the `#main-content` width, y as px from the top of the scrollable
 *     content — so peers with different window sizes and scroll positions see
 *     the cursor anchored to the same content;
 *  2. publishes the current route into the durable `user.page` presence field
 *     on navigation, so "where is everyone" stays fresh app-wide;
 *  3. renders remote peers' cursors that are on the SAME page, with the peer's
 *     name and color, fading out after a few idle seconds.
 *  4. publishes the local text selection (trimmed) and renders each peer's
 *     current selection under their cursor flag.
 *
 * Security posture: awareness is client-asserted broadcast. Names are rendered
 * as text (never HTML) and colors are validated against a hex pattern before
 * being injected into styles. Roles shown elsewhere are server-stamped.
 */

import { MousePointer2 } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { Awareness } from "y-protocols/awareness";
import { type CollabPeer, readPeers, subscribePeers } from "../../crdt/index.js";
/** Host transport and route bindings for LAN presence. */
export interface LiveCursorsHost {
  getAwareness: () => Awareness | null;
  getStatus: () => string;
  subscribe: (callback: () => void) => () => void;
  publishPointer: (x: number, y: number) => void;
  clearPointer: () => void;
  publishPage: (page: string) => void;
  publishSelection: (selection: string) => void;
}

const MAIN_CONTENT_SELECTOR = "#main-content";
/** Hide a remote cursor after this long without movement. */
const CURSOR_IDLE_MS = 6_000;
/** Untrusted awareness color — only plain hex may reach the style attribute. */
const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;
/** Delay before clearing a touch-based pointer so touches don't remain frozen. */
const TOUCH_CLEAR_DELAY_MS = 1_500;

function mainContent(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return (
    document.querySelector<HTMLElement>(MAIN_CONTENT_SELECTOR) ??
    document.querySelector<HTMLElement>("main")
  );
}

// ─── Awareness peers (with cursors) as an external store ─────────────────────

let peersCache: CollabPeer[] = [];

function subscribeToPeers(host: LiveCursorsHost, onChange: () => void): () => void {
  const awareness = host.getAwareness();
  if (!awareness) return () => {};
  const update = () => {
    peersCache = readPeers(awareness).filter((p) => p.clientId !== awareness.clientID);
    onChange();
  };
  update();
  const unsubPeers = subscribePeers(awareness, update);
  const unsubLan = host.subscribe(update);
  // Periodic pruner so idle remote cursors fade/unmount even without incoming network awareness packets
  const pruneTimer = setInterval(update, 1000);
  return () => {
    unsubPeers();
    unsubLan();
    clearInterval(pruneTimer);
  };
}

function peersSnapshot(): CollabPeer[] {
  return peersCache;
}

const EMPTY_PEERS: CollabPeer[] = [];

function emptyPeers(): CollabPeer[] {
  return EMPTY_PEERS;
}

// ─── Local pointer publishing ─────────────────────────────────────────────────

function usePointerPublisher(connected: boolean, host: LiveCursorsHost) {
  useEffect(() => {
    if (!connected) return;

    let touchClearTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPointerType = "mouse";

    const clearTouchTimer = () => {
      if (touchClearTimer) {
        clearTimeout(touchClearTimer);
        touchClearTimer = null;
      }
    };

    const emitPointer = (event: PointerEvent) => {
      const container = mainContent();
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      // Content coordinates: x scales with width, y rides the scroll offset —
      // a peer scrolled elsewhere still sees the cursor on the same content.
      const x = (event.clientX - rect.left) / rect.width;
      const y = event.clientY - rect.top + container.scrollTop;
      if (x < 0 || x > 1 || y < 0) return; // outside the shared surface (sidebar, panels, topbar)
      host.publishPointer(x, y);
    };

    const onPointerMove = (event: PointerEvent) => {
      clearTouchTimer();
      lastPointerType = event.pointerType;
      emitPointer(event);
    };

    const onPointerDown = (event: PointerEvent) => {
      clearTouchTimer();
      lastPointerType = event.pointerType;
      emitPointer(event);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.pointerType === "pen") {
        clearTouchTimer();
        touchClearTimer = setTimeout(() => {
          host.clearPointer();
          touchClearTimer = null;
        }, TOUCH_CLEAR_DELAY_MS);
      }
    };

    const onTouchEnd = () => {
      clearTouchTimer();
      touchClearTimer = setTimeout(() => {
        host.clearPointer();
        touchClearTimer = null;
      }, TOUCH_CLEAR_DELAY_MS);
    };

    const onScroll = () => {
      if (lastPointerType === "touch" || lastPointerType === "pen") {
        clearTouchTimer();
        touchClearTimer = setTimeout(() => {
          host.clearPointer();
          touchClearTimer = null;
        }, TOUCH_CLEAR_DELAY_MS);
      }
    };

    const onLeave = () => {
      clearTouchTimer();
      host.clearPointer();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });

    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);

    return () => {
      clearTouchTimer();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      host.clearPointer();
    };
  }, [connected, host]);
}

// ─── Presence page sync ───────────────────────────────────────────────────────

function usePresencePageSync(connected: boolean, pathname: string, host: LiveCursorsHost) {
  useEffect(() => {
    if (!connected || !pathname) return;
    host.publishPage(pathname);
  }, [connected, pathname, host]);
}

const SELECTION_MAX_CHARS = 140;

function useSelectionPublisher(connected: boolean, host: LiveCursorsHost) {
  useEffect(() => {
    if (!connected) return;
    const onChange = () => {
      const text = document.getSelection()?.toString().trim() ?? "";
      host.publishSelection(text.slice(0, SELECTION_MAX_CHARS));
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      document.removeEventListener("selectionchange", onChange);
      host.publishSelection("");
    };
  }, [connected, host]);
}

// ─── Remote cursor rendering ──────────────────────────────────────────────────

function RemoteCursor({ peer, containerWidth }: { peer: CollabPeer; containerWidth: number }) {
  const cursor = peer.cursor;
  if (!cursor || typeof cursor.x !== "number" || typeof cursor.y !== "number") return null;
  if (containerWidth <= 0) return null;

  const now = Date.now();
  const age = now - cursor.at;
  const chatMessage = cursor.chatMessage?.trim();
  const chatAge = cursor.chatAt ? now - cursor.chatAt : age;
  const isChatFresh = Boolean(chatMessage && chatAge < 10_000);

  if (!isChatFresh && age > CURSOR_IDLE_MS) return null;

  // Smoothly fade out during the final 1.5 seconds before idle timeout
  const FADE_WINDOW_MS = 1_500;
  const fadeStart = CURSOR_IDLE_MS - FADE_WINDOW_MS;
  const opacity = isChatFresh
    ? 1
    : age > fadeStart
      ? Math.max(0, 1 - (age - fadeStart) / FADE_WINDOW_MS)
      : 1;

  const color = SAFE_COLOR.test(peer.color) ? peer.color : "#3b82f6";
  const selection = cursor.selection?.trim() ? cursor.selection.trim() : null;

  const clampedX = Math.max(0, Math.min(1, cursor.x));
  const posX = clampedX * containerWidth;
  const posY = cursor.y;

  // When cursor is near the right edge of viewport, align badge to the left to avoid screen overflow
  const isNearRightEdge = clampedX > 0.8;

  return (
    <div
      className="pointer-events-none absolute left-0 top-0 z-50 transition-[transform,opacity] duration-150 ease-out will-change-transform"
      style={{
        transform: `translate3d(${posX}px, ${posY}px, 0)`,
        opacity,
      }}
    >
      <div className="relative">
        <MousePointer2
          className="size-4.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)] -translate-x-0.5 -translate-y-0.5"
          style={{ color }}
          fill={color}
          stroke="#ffffff"
          strokeWidth={1.5}
        />
        <div
          className={`absolute top-3 flex flex-col gap-0.5 ${
            isNearRightEdge ? "right-1 items-end" : "left-3 items-start"
          }`}
        >
          <span
            className="block w-max max-w-32 sm:max-w-44 truncate rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight text-white shadow-md ring-1 ring-black/10 select-none"
            style={{ backgroundColor: color }}
          >
            {peer.name || "Pair"}
          </span>
          {isChatFresh && (
            <div
              className="relative mt-0.5 rounded-xl rounded-tl-xs px-2.5 py-1 text-xs font-medium text-white shadow-lg backdrop-blur-xs max-w-56 sm:max-w-72 border border-white/20 select-none animate-in fade-in zoom-in-95 duration-150"
              style={{ backgroundColor: color }}
            >
              <span className="break-words leading-tight">{chatMessage}</span>
            </div>
          )}
          {selection && !isChatFresh && (
            <span className="block w-max max-w-36 sm:max-w-56 truncate rounded-md bg-zinc-900/90 backdrop-blur-xs px-1.5 py-0.5 text-[10px] leading-tight text-zinc-100 shadow-sm border border-white/10 select-none">
              {selection}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function CursorsOverlay({ peers, pathname }: { peers: CollabPeer[]; pathname: string }) {
  const [container, setContainer] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" ? mainContent() : null,
  );
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof document !== "undefined" ? (mainContent()?.clientWidth ?? 0) : 0,
  );

  useEffect(() => {
    const el = mainContent();
    setContainer(el);
    if (!el) return;

    const measure = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setContainerWidth(width);
      }
    };
    measure();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width || el.clientWidth;
        if (width > 0) {
          setContainerWidth(width);
        }
      }
    });
    ro.observe(el);
    window.addEventListener("resize", measure, { passive: true });

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Only peers pointing at THIS page render; others appear via presence UI.
  const samePagePeers = peers.filter((p) => {
    const page = p.cursor?.page ?? "";
    return page === pathname || page.startsWith(`${pathname}?`);
  });
  if (!container || samePagePeers.length === 0 || containerWidth <= 0) return null;

  // Anchor the overlay to the scrollable content so cursors move with it.
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative";
  }

  return createPortal(
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {samePagePeers.map((peer) => (
        <RemoteCursor key={peer.clientId} peer={peer} containerWidth={containerWidth} />
      ))}
    </div>,
    container,
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export function LiveCursors({ host, pathname }: { host: LiveCursorsHost; pathname: string }) {
  const connected =
    useSyncExternalStore(host.subscribe, host.getStatus, () => "off") === "connected";
  const subscribe = useCallback((onChange: () => void) => subscribeToPeers(host, onChange), [host]);
  const peers = useSyncExternalStore(subscribe, peersSnapshot, emptyPeers);

  usePointerPublisher(connected, host);
  usePresencePageSync(connected, pathname, host);
  useSelectionPublisher(connected, host);

  if (!connected) return null;

  return peers.length > 0 ? <CursorsOverlay peers={peers} pathname={pathname} /> : null;
}
