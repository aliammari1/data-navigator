"use client";

/**
 * Shared desktop-canvas geometry.
 *
 * The desktop is a flex column: a fixed-height menu bar on top, then the
 * `.dn-desktop-canvas` (`flex-1`) that hosts every window, with the dock
 * floating over the bottom as a `fixed` overlay. Windows are positioned in the
 * canvas's coordinate space (Rnd `bounds="parent"`), so any code that places,
 * clamps or maximises a window needs the same canvas math. Keeping it here is
 * the single source of truth so the store, the window frame and the resize
 * reflow never drift.
 */

import {
  type CanvasBox,
  DESKTOP_DOCK_INSET,
  DESKTOP_MENU_HEIGHT,
  DESKTOP_MIN_WINDOW_HEIGHT,
  DESKTOP_MIN_WINDOW_WIDTH,
  DESKTOP_WINDOW_MARGIN,
  defaultWindowRect,
  fitRectToCanvas,
  maximizedRectForCanvas,
} from "@dn/desktop/model";
import type { WindowRect } from "@/features/desktop/core/types";

export type { CanvasBox } from "@dn/desktop/model";

/** Menu-bar height (`h-7` = 1.75rem). */
export const MENU_BAR_H = DESKTOP_MENU_HEIGHT;
/** Bottom strip reserved for the floating dock so windows stay clear of it. */
export const DOCK_INSET = DESKTOP_DOCK_INSET;
/** Breathing room kept around a window inside the canvas. */
export const WINDOW_MARGIN = DESKTOP_WINDOW_MARGIN;
/** Minimum window size — mirrors the Rnd `minWidth`/`minHeight` in window-frame. */
export const MIN_WIN_W = DESKTOP_MIN_WINDOW_WIDTH;
export const MIN_WIN_H = DESKTOP_MIN_WINDOW_HEIGHT;

const FALLBACK: CanvasBox = {
  w: 1280,
  h: 800 - MENU_BAR_H,
  usableH: 800 - MENU_BAR_H - DOCK_INSET,
};

/**
 * Measure the live desktop canvas. Prefers the real `.dn-desktop-canvas` element
 * (robust to chrome changes); falls back to viewport math, then to a sane SSR
 * default. `usableH` subtracts the dock overlay so maximised/clamped windows do
 * not tuck behind it.
 */
export function getDesktopCanvas(): CanvasBox {
  if (typeof window === "undefined" || typeof document === "undefined") return FALLBACK;
  const el = document.querySelector(".dn-desktop-canvas");
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { w: r.width, h: r.height, usableH: Math.max(MIN_WIN_H, r.height - DOCK_INSET) };
    }
  }
  const h = Math.max(0, window.innerHeight - MENU_BAR_H);
  return { w: window.innerWidth, h, usableH: Math.max(MIN_WIN_H, h - DOCK_INSET) };
}

/** The rect a maximised window fills: the usable canvas minus a small inset. */
export function maximizedRect(canvas: CanvasBox = getDesktopCanvas()): WindowRect {
  return maximizedRectForCanvas(canvas);
}

/**
 * Clamp a window rect so it fits inside — and stays reachable within — the
 * canvas: size is capped to the canvas (never below the minimums), then the
 * position is pulled back so the window is on-screen with its titlebar grabbable.
 */
export function clampRectToCanvas(
  rect: WindowRect,
  canvas: CanvasBox = getDesktopCanvas(),
): WindowRect {
  return fitRectToCanvas(rect, canvas);
}

/**
 * A cascading default rect for a freshly opened window: the app's preferred size
 * shrunk to fit the canvas, offset by the spawn seed, and centred when it would
 * otherwise overflow. Pure given a canvas, so it is deterministic and SSR-safe.
 */
export function defaultRectForCanvas(
  preferred: { w: number; h: number },
  seed: number,
  canvas: CanvasBox = getDesktopCanvas(),
): WindowRect {
  return defaultWindowRect(preferred, seed, canvas);
}
