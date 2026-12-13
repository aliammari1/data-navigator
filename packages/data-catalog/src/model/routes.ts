import type { CatalogTargetApp } from "../types.js";

export const CATALOG_ROUTE_BY_APP: Record<CatalogTargetApp, string> = {
  upload: "/dashboard/upload",
  telecom: "/dashboard/telecom-report/overview",
  moudir: "/dashboard/data-formulator",
  "moudir-chat": "/dashboard/moudir",
  "pdf-viewer": "/dashboard/telecom-report/overview",
  "document-editor": "/dashboard/folders",
};

export function getCatalogExportDestination(kind: string, id: string) {
  const isPdf = kind === "pdf";
  return {
    appId: isPdf ? ("pdf-viewer" as const) : ("document-editor" as const),
    route: `/dashboard/${isPdf ? "pdf" : "document"}/${encodeURIComponent(id)}`,
  };
}

export function getDesktopFileApp(kind: string): "pdf-viewer" | "document-editor" {
  return kind === "pdf" ? "pdf-viewer" : "document-editor";
}

export function getDesktopFileRoute(id: string): string {
  return `/dashboard/file/${encodeURIComponent(id)}`;
}
