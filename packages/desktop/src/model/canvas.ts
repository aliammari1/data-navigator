import type { WindowRect } from "../contracts/index.js";

export const DESKTOP_MENU_HEIGHT = 28;
export const DESKTOP_DOCK_INSET = 96;
export const DESKTOP_WINDOW_MARGIN = 8;
export const DESKTOP_MIN_WINDOW_WIDTH = 420;
export const DESKTOP_MIN_WINDOW_HEIGHT = 280;
const TITLE_VISIBLE = 80;

export interface CanvasBox {
  w: number;
  h: number;
  usableH: number;
}

export function maximizedRectForCanvas(canvas: CanvasBox): WindowRect {
  return {
    x: DESKTOP_WINDOW_MARGIN,
    y: DESKTOP_WINDOW_MARGIN,
    w: Math.max(DESKTOP_MIN_WINDOW_WIDTH, canvas.w - DESKTOP_WINDOW_MARGIN * 2),
    h: Math.max(DESKTOP_MIN_WINDOW_HEIGHT, canvas.usableH - DESKTOP_WINDOW_MARGIN * 2),
  };
}

export function fitRectToCanvas(rect: WindowRect, canvas: CanvasBox): WindowRect {
  const maxW = Math.max(DESKTOP_MIN_WINDOW_WIDTH, canvas.w - DESKTOP_WINDOW_MARGIN * 2);
  const maxH = Math.max(DESKTOP_MIN_WINDOW_HEIGHT, canvas.h - DESKTOP_WINDOW_MARGIN * 2);
  const w = Math.min(rect.w, maxW);
  const h = Math.min(rect.h, maxH);
  const maxX = Math.max(DESKTOP_WINDOW_MARGIN, canvas.w - w - DESKTOP_WINDOW_MARGIN);
  const maxY = Math.max(DESKTOP_WINDOW_MARGIN, canvas.usableH - TITLE_VISIBLE);
  const x = Math.min(Math.max(DESKTOP_WINDOW_MARGIN, rect.x), maxX);
  const y = Math.min(Math.max(DESKTOP_WINDOW_MARGIN, rect.y), maxY);
  return { x, y, w, h };
}

export function defaultWindowRect(
  preferred: { w: number; h: number },
  seed: number,
  canvas: CanvasBox,
): WindowRect {
  const w = Math.max(
    DESKTOP_MIN_WINDOW_WIDTH,
    Math.min(preferred.w, canvas.w - DESKTOP_WINDOW_MARGIN * 2),
  );
  const h = Math.max(
    DESKTOP_MIN_WINDOW_HEIGHT,
    Math.min(preferred.h, canvas.usableH - DESKTOP_WINDOW_MARGIN * 2),
  );
  const offset = (seed % 6) * 28;
  const baseX = Math.max(DESKTOP_WINDOW_MARGIN, Math.round((canvas.w - w) / 2));
  const baseY = Math.max(DESKTOP_WINDOW_MARGIN, Math.round((canvas.usableH - h) / 3));
  return fitRectToCanvas({ x: baseX + offset, y: baseY + offset, w, h }, canvas);
}
