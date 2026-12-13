import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useShellStore } from "@/core/stores/shell-store";

export const Route = createFileRoute("/dashboard/")({
  component: DashboardIndexPage,
});

/**
 * Dashboard index.
 *
 * There is no standalone Accueil/home screen for the CLASSIC shell — the
 * telecom report's Vue d'ensemble tab is its landing page, so this route
 * redirects there. It already has its own empty state ("Aucun rapport
 * télécom chargé" + an Upload CTA) for the no-dataset case.
 *
 * The windowed "Bureau" desktop workspace is the OTHER thing that lives at
 * this exact route (`DashboardLayout` renders it whenever
 * `desktopMode && pathname === "/dashboard"` — see `dashboard-layout.tsx`).
 * This must therefore only redirect when Bureau mode is NOT the active
 * surface — an unconditional server-side `redirect()` here (the previous
 * shape of this file) fires regardless of `desktopMode`, which made it
 * structurally impossible for Bureau mode to ever stay active: clicking
 * "Mode bureau" would flash the windowed workspace for an instant and then
 * bounce straight back to the classic shell as this route's redirect
 * resolved. `desktopMode` is client-only (persisted zustand state), so the
 * check has to happen client-side, after hydration.
 */
function DashboardIndexPage() {
  const navigate = useNavigate();
  const desktopMode = useShellStore((s) => s.desktopMode);

  useEffect(() => {
    if (!desktopMode) {
      void navigate({ to: "/dashboard/telecom-report/overview", replace: true });
    }
  }, [desktopMode, navigate]);

  return null;
}
