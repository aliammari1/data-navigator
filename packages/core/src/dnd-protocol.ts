/** What can be dragged across the desktop. */
export type DesktopDragKind = "dataset" | "folder" | "column" | "chart" | "kpi" | "file";

/** Self-describing drag payload carried on the dataTransfer object. */
export interface DesktopDragPayload {
  kind: DesktopDragKind;
  id: string;
  label?: string;
  /** Underlying DuckDB/SQL table name when the item is data-backed. */
  tableName?: string;
  meta?: Record<string, unknown>;
}

/** Private MIME type identifying a data-navigator desktop drag. */
export const DESKTOP_DND_MIME = "application/x-data-navigator";

/** CustomEvent name a hosted screen can listen for to react to dropped items. */
export const WINDOW_DROP_EVENT = "desktop:window-drop";

/** Payload carried on the window drop event. */
export interface WindowDropDetail {
  windowId?: string;
  appId?: string;
  payload?: DesktopDragPayload | null;
  files?: File[];
}
