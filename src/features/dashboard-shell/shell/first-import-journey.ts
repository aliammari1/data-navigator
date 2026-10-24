/** Canonical import route used for the empty-catalog onboarding journey. */
export const DASHBOARD_UPLOAD_PATH = "/dashboard/upload";

export type WorkspaceRevealPhase = "celebrating" | "revealing" | "settled";

/** Shared easing for first-import shell + upload morph animations. */
export const JOURNEY_EASE = [0.16, 1, 0.3, 1] as const;

export const JOURNEY_CELEBRATE_MS = 1200;
export const JOURNEY_REVEAL_MS = 1800;
export const JOURNEY_SETTLED_MS = 1100;

export interface WorkspaceRevealState {
  phase: WorkspaceRevealPhase;
  destinationPath: string;
}

export function isDashboardUploadPath(pathname: string): boolean {
  return pathname === DASHBOARD_UPLOAD_PATH || pathname.startsWith(`${DASHBOARD_UPLOAD_PATH}/`);
}

export function computeChromeHiddenForFirstImport(args: {
  canUpload: boolean;
  framed: boolean;
  desktopActive: boolean;
  catalogBootstrapped: boolean;
  datasetCount: number;
  workspaceRevealPhase: WorkspaceRevealPhase | null | undefined;
}): boolean {
  if (!args.catalogBootstrapped) return false;
  return (
    args.canUpload &&
    !args.framed &&
    !args.desktopActive &&
    (args.datasetCount === 0 || args.workspaceRevealPhase === "celebrating")
  );
}
