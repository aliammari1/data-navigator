import type { WindowRect } from "../contracts/index.js";

export const MENU_BAR_HEIGHT = 28;
export const DOCK_RESERVE_HEIGHT = 80;
export const MIN_WINDOW_WIDTH = 360;
export const MIN_WINDOW_HEIGHT = 240;
export const WINDOW_MARGIN = 8;
export const CASCADE_OFFSET = 32;

export interface CanvasBoundary {
  width: number;
  height: number;
}

export function computeMaximizedRect(boundary: CanvasBoundary): WindowRect {
  const usableHeight = Math.max(
    MIN_WINDOW_HEIGHT,
    boundary.height - MENU_BAR_HEIGHT - DOCK_RESERVE_HEIGHT,
  );
  return {
    x: 0,
    y: 0,
    w: boundary.width,
    h: usableHeight,
  };
}

export function clampWindowRect(rect: WindowRect, boundary: CanvasBoundary): WindowRect {
  const w = Math.max(MIN_WINDOW_WIDTH, Math.min(rect.w, boundary.width));
  const maxAllowedH = Math.max(
    MIN_WINDOW_HEIGHT,
    boundary.height - MENU_BAR_HEIGHT - DOCK_RESERVE_HEIGHT,
  );
  const h = Math.max(MIN_WINDOW_HEIGHT, Math.min(rect.h, maxAllowedH));

  const maxX = Math.max(0, boundary.width - w);
  const maxY = Math.max(0, maxAllowedH - h);

  const x = Math.max(0, Math.min(rect.x, maxX));
  const y = Math.max(0, Math.min(rect.y, maxY));

  return { x, y, w, h };
}

export function cascadeWindowPosition(
  existingCount: number,
  boundary: CanvasBoundary,
  defaultWidth = 640,
  defaultHeight = 440,
): WindowRect {
  const step = existingCount % 8;
  const initialX = 40 + step * CASCADE_OFFSET;
  const initialY = 30 + step * CASCADE_OFFSET;

  return clampWindowRect(
    {
      x: initialX,
      y: initialY,
      w: defaultWidth,
      h: defaultHeight,
    },
    boundary,
  );
}
