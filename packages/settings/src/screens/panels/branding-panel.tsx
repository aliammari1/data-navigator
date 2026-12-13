"use client";

import { Loader2 } from "lucide-react";
import { BrandingForm } from "../../components/BrandingForm.js";
import { useSettingsHost } from "../../host.js";

/**
 * Global export branding — applied to generated PDF/XLSX telecom reports.
 * Centralized here since "applyToAll" makes it an app-wide default, not a
 * per-report setting.
 */
export function BrandingPanel() {
  const { branding, loaded, saveStatus, update, retrySave, setLogoFromFile, clearLogo } =
    useSettingsHost().useBranding();

  if (!loaded) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 px-1 py-8 text-sm text-muted-foreground"
      >
        <Loader2 className="size-4 animate-spin" /> Chargement de l'image de marque…
      </div>
    );
  }

  return (
    <BrandingForm
      branding={branding}
      saveStatus={saveStatus}
      update={update}
      retrySave={retrySave}
      setLogoFromFile={setLogoFromFile}
      clearLogo={clearLogo}
    />
  );
}
