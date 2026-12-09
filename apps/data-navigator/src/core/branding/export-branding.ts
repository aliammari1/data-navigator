import { getActiveBranding } from "./db";
import type { BrandingProfile } from "./types";

export async function getExportBranding(): Promise<BrandingProfile | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const profile = await getActiveBranding();
    return profile.applyToAll ? profile : null;
  } catch {
    // A blocked local profile store should not prevent the report itself.
    return null;
  }
}
