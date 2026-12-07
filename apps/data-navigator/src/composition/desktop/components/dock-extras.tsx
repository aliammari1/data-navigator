import { ExternalLink, type LucideIcon, MessageCircle, Table2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { askMoudir as askMoudirBridge } from "@/composition/desktop/core/moudir-bridge";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopActions } from "@/core/stores/desktop-store";

/**
 * Dock extras — three self-contained pieces the dock integration layer mounts:
 *
 *  - `useDockMagnify(ref)` — macOS "fisheye" magnification. Track the cursor over
 *    the dock container and return a per-index scale getter so each dock item can
 *    grow as the pointer approaches it and shrink as it moves away.
 *  - `<DockJumpList />` — a Windows-style right-click jump list anchored to a dock
 *    icon: the app's recent datasets (from `useDataStore`) plus a couple of quick
 *    actions (open the app, ask Moudir about it).
 *  - `<DockProgressRing />` — a circular progress ring + badge drawn around a dock
 *    icon, fed by the ephemeral `dockProgress` slice (`useDockProgress`).
 *
 * Everything is offline, French-first and uses the live glass palette tokens.
 */

// ─── 2) Jump list ───────────────────────────────────────────────────────────────

interface JumpAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

/** How many recent datasets to surface in the jump list. */
const JUMP_RECENT_LIMIT = 6;

/**
 * Right-click "jump list" for a dock icon: the app's recent datasets plus quick
 * actions. Anchored above the dock at the given x; dismisses on outside click,
 * scroll, blur, resize or Escape (same affordances as the icon context menu).
 */
export function DockJumpList({
  app,
  open,
  onClose,
  anchor,
}: {
  /** The dock app this list belongs to (drives the title + quick actions). */
  app: { id: string; title: string };
  open: boolean;
  onClose: () => void;
  /** Screen-space anchor: the centre-x / top of the dock icon. */
  anchor: { x: number; y: number };
}) {
  const datasets = useDataStore((s) => s.datasets);
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);
  const { openApp } = useDesktopActions();

  useEffect(() => {
    if (!open) return;
    const close = () => onClose();
    window.addEventListener("pointerdown", close);
    window.addEventListener("contextmenu", close);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("desktop:close-context-menu", close);
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("contextmenu", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("desktop:close-context-menu", close);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open, onClose]);

  if (!open) return null;

  // Most-recent datasets first (updatedAt desc), capped.
  const recent = [...datasets]
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .slice(0, JUMP_RECENT_LIMIT);

  const openDataset = (id: string) => {
    setActiveDataset(id);
    openApp(app.id);
    onClose();
  };

  const askMoudir = () => {
    askMoudirBridge(`Analyse ${app.title.toLowerCase()} pour moi.`, { openApp });
    onClose();
  };

  const actions: JumpAction[] = [
    {
      label: `Ouvrir ${app.title}`,
      icon: ExternalLink,
      onClick: () => {
        openApp(app.id);
        onClose();
      },
    },
    {
      label: "Demander à Moudir",
      icon: MessageCircle,
      onClick: askMoudir,
    },
  ];

  // Clamp horizontally so the panel stays on-screen; it grows upward from the dock.
  const PANEL_W = 256;
  const vw = typeof window !== "undefined" ? window.innerWidth : 9999;
  const left = Math.max(8, Math.min(anchor.x - PANEL_W / 2, vw - PANEL_W - 8));

  return (
    <AnimatePresence>
      <motion.div
        key="jumplist"
        initial={{ opacity: 0, y: 10, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 460, damping: 30 }}
        // Bottom-anchored so the panel hovers just above the dock icon.
        style={{
          left,
          bottom: typeof window !== "undefined" ? window.innerHeight - anchor.y + 12 : 0,
          width: PANEL_W,
        }}
        className="fixed z-[var(--z-modal)] rounded-xl border border-border bg-popover/95 p-1.5 text-popover-foreground shadow-md backdrop-blur-xl supports-[backdrop-filter]:bg-popover/90"
        onContextMenu={(e) => e.preventDefault()}
        // Keep the global pointerdown dismiss from firing on our own clicks.
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-2.5 pt-1 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {app.title}
        </div>

        {recent.length > 0 ? (
          <>
            <div className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Récents</div>
            {recent.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => openDataset(ds.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <Table2 className="size-3.5 shrink-0 opacity-70" />
                <span className="truncate">{ds.name}</span>
              </button>
            ))}
            <div className="my-1 h-px bg-border" />
          </>
        ) : (
          <div className="px-2.5 py-1.5 text-[12px] text-muted-foreground">
            Aucun jeu de données récent
          </div>
        )}

        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Icon className="size-3.5 shrink-0 opacity-70" />
              <span className="truncate">{a.label}</span>
            </button>
          );
        })}
      </motion.div>
    </AnimatePresence>
  );
}

export type { DockMagnify } from "@dn/desktop/ui";
export { DockProgressRing, useDockMagnify } from "@dn/desktop/ui";
