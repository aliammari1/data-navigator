export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DesktopWindow extends WindowRect {
  id: string;
  appId: string;
  title: string;
  z: number;
  minimized: boolean;
  maximized: boolean;
  restore?: WindowRect;
  props?: Record<string, unknown>;
}

export interface DockItem {
  id: string;
  title: string;
  icon?: string;
  isOpen: boolean;
  isActive: boolean;
  onClick: () => void;
}
