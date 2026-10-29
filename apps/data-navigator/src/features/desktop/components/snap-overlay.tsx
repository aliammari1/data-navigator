"use client";

/**
 * Visual guide overlay & translucent preview of the rect a dragged window will snap into.
 *
 * During active window drag:
 *  - Displays perimeter snap guide drop-zones (Maximize top, Left 50%, Right 50%, 4 corners)
 *  - Dynamically highlights hovered zone with glow accent and label
 *  - Draws a glass-accent ghost over the active snap target rect
 */

import { computeSnapZones, type SnapViewport, type SnapZoneName } from "@dn/desktop/model";
import { AnimatePresence, motion } from "motion/react";

export interface SnapOverlayProps {
  /** Resolved zone, or `null` to hide the active preview. */
  zone: SnapZoneName | null;
  /** Viewport the zone rects are computed against. */
  viewport: SnapViewport;
  /** Whether the user is actively dragging a window. When true, perimeter guides appear. */
  isDragging?: boolean;
}

export function SnapOverlay({ zone, viewport, isDragging = false }: SnapOverlayProps) {
  const zones = computeSnapZones(viewport);
  const activeRect = zone ? zones[zone] : null;

  return (
    <AnimatePresence>
      {/* Perimeter Snap Guide Overlays (Visible during active window drag) */}
      {isDragging && (
        <motion.div
          key="snap-guides-overlay"
          data-testid="desktop-snap-guide-overlay"
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none fixed inset-0 z-[var(--z-drawer)]"
        >
          {/* Top Drop-Zone Guide: Maximise / Plein écran */}
          <div
            data-testid="snap-guide-zone-maximize"
            data-active={zone === "maximize"}
            className={`absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium transition-all duration-200 border ${
              zone === "maximize"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-300 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Plein écran (Haut)</span>
          </div>

          {/* Left Drop-Zone Guide: Gauche 50% */}
          <div
            data-testid="snap-guide-zone-left"
            data-active={zone === "left"}
            className={`absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium transition-all duration-200 border ${
              zone === "left"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-300 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Gauche 50%</span>
          </div>

          {/* Right Drop-Zone Guide: Droite 50% */}
          <div
            data-testid="snap-guide-zone-right"
            data-active={zone === "right"}
            className={`absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium transition-all duration-200 border ${
              zone === "right"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-300 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Droite 50%</span>
          </div>

          {/* Top-Left Quadrant Guide */}
          <div
            data-testid="snap-guide-zone-topLeft"
            data-active={zone === "topLeft"}
            className={`absolute top-2 left-2 flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border ${
              zone === "topLeft"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-400 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Coin H-G (25%)</span>
          </div>

          {/* Top-Right Quadrant Guide */}
          <div
            data-testid="snap-guide-zone-topRight"
            data-active={zone === "topRight"}
            className={`absolute top-2 right-2 flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border ${
              zone === "topRight"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-400 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Coin H-D (25%)</span>
          </div>

          {/* Bottom-Left Quadrant Guide */}
          <div
            data-testid="snap-guide-zone-bottomLeft"
            data-active={zone === "bottomLeft"}
            className={`absolute bottom-24 left-2 flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border ${
              zone === "bottomLeft"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-400 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Coin B-G (25%)</span>
          </div>

          {/* Bottom-Right Quadrant Guide */}
          <div
            data-testid="snap-guide-zone-bottomRight"
            data-active={zone === "bottomRight"}
            className={`absolute bottom-24 right-2 flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border ${
              zone === "bottomRight"
                ? "bg-orange-500/80 text-white border-orange-400 shadow-[0_0_15px_rgba(234,88,12,0.6)] scale-105"
                : "bg-stone-900/40 text-stone-400 border-stone-700/50 backdrop-blur-xs"
            }`}
          >
            <span>Coin B-D (25%)</span>
          </div>
        </motion.div>
      )}

      {/* Ghost preview of the target rect for the active hovered zone */}
      {activeRect && (
        <motion.div
          key={`snap-ghost-${zone}`}
          data-testid="snap-active-ghost"
          aria-hidden
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed z-[var(--z-drawer)] rounded-2xl"
          style={{
            left: activeRect.x + 8,
            top: activeRect.y + 8,
            width: Math.max(0, activeRect.w - 16),
            height: Math.max(0, activeRect.h - 16),
            background: "hsl(var(--glass-accent) / 0.16)",
            border: "2px solid hsl(var(--glass-accent) / 0.5)",
            boxShadow:
              "0 8px 40px hsl(var(--glass-accent) / 0.22), inset 0 1px 0 var(--glass-hairline)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
          }}
        />
      )}
    </AnimatePresence>
  );
}
