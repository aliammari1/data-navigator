"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useDataStore } from "@/core/stores/data-store";
import { useDataCatalogBootstrap } from "@/core/stores/use-data-catalog-bootstrap";
import { computeChromeHiddenForFirstImport } from "@/features/dashboard-shell/shell/first-import-journey";
import { useShellStore } from "@/features/dashboard-shell/shell/shell-store";
import { useDashboardAccess } from "@/platform/auth/dashboard-access";

/** True when the classic shell hides sidebar/topbar for the empty-catalog journey. */
export function useFirstImportOnboardingChrome(): boolean {
  const pathname = usePathname();
  const datasetCount = useDataStore((s) => s.datasets.length);
  const catalogBootstrapped = useDataCatalogBootstrap();
  const workspaceReveal = useShellStore((s) => s.workspaceReveal);
  const desktopMode = useShellStore((s) => s.desktopMode);
  const { permissions } = useDashboardAccess();
  const [framed, setFramed] = useState(false);

  useEffect(() => {
    try {
      setFramed(window.self !== window.top);
    } catch {
      setFramed(true);
    }
  }, []);

  const desktopActive = desktopMode && pathname === "/dashboard";

  return computeChromeHiddenForFirstImport({
    canUpload: permissions.canUpload,
    framed,
    desktopActive,
    catalogBootstrapped,
    datasetCount,
    workspaceRevealPhase: workspaceReveal?.phase,
  });
}
