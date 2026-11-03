"use client";

import { usePathname } from "next/navigation";
import { useDataStore } from "@/core/stores/data-store";
import { useDataCatalogBootstrap } from "@/core/stores/use-data-catalog-bootstrap";
import {
  isDashboardUploadPath,
  type WorkspaceRevealPhase,
} from "@/features/dashboard-shell/shell/first-import-journey";
import { useShellStore } from "@/features/dashboard-shell/shell/shell-store";

export type ImportScreenLayout = "hero" | "transition" | "standard";

export function layoutForPhase(
  phase: WorkspaceRevealPhase | undefined,
  datasetCount: number,
  catalogBootstrapped: boolean,
): ImportScreenLayout {
  if (!catalogBootstrapped) return "standard";
  if (phase === "celebrating") return "hero";
  if (phase === "revealing") return "transition";
  if (phase === "settled") return "standard";
  if (datasetCount === 0) return "hero";
  return "standard";
}

export function useImportScreenLayout(): {
  layout: ImportScreenLayout;
  /** True only during the post-first-import reveal (enables motion). */
  journeyActive: boolean;
} {
  const pathname = usePathname();
  const datasetCount = useDataStore((s) => s.datasets.length);
  const workspaceReveal = useShellStore((s) => s.workspaceReveal);
  const catalogBootstrapped = useDataCatalogBootstrap();

  if (!isDashboardUploadPath(pathname)) {
    return { layout: "standard", journeyActive: false };
  }

  const journeyActive = workspaceReveal !== null;
  const layout = layoutForPhase(workspaceReveal?.phase, datasetCount, catalogBootstrapped);

  return { layout, journeyActive };
}
