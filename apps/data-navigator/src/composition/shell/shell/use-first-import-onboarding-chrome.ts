import { computeChromeHiddenForFirstImport } from "@dn/desktop";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { useDataStore } from "@/core/stores/data-store";
import { useShellStore } from "@/core/stores/shell-store";
import { useDataCatalogBootstrap } from "@/core/stores/use-data-catalog-bootstrap";

/** True when the classic shell hides sidebar/topbar for the empty-catalog journey. */
export function useFirstImportOnboardingChrome(): boolean {
  const pathname = useLocation({ select: (location) => location.pathname });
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
