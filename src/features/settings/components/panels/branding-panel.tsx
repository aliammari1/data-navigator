"use client";

import { Loader2 } from "lucide-react";
import { useBranding } from "@/core/branding/use-branding";
import { BrandingForm } from "../branding-form";

/**
 * Global export branding — applied to generated PDF/XLSX telecom reports.
 * Centralized here since "applyToAll" makes it an app-wide default, not a
 * per-report setting.
 */
export function BrandingPanel() {
  const { branding, loaded, update, setLogoFromFile, clearLogo } = useBranding();

  if (!loaded) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 px-1 py-8 text-sm text-muted-foreground"
      >
        <Loader2 className="size-4 animate-spin" /> Loading export branding…
      </div>
    );
  }

  return (
    <BrandingForm
      branding={branding}
      update={update}
      setLogoFromFile={setLogoFromFile}
      clearLogo={clearLogo}
    />
  );
}
