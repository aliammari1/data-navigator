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

export function brandingColor(profile: BrandingProfile | null, fallback: string): string {
  const color = profile?.primaryColor?.trim();
  return color && /^#[\da-fA-F]{6}$/.test(color) ? color.slice(1).toUpperCase() : fallback;
}

export function brandingLogo(profile: BrandingProfile | null): {
  bytes: Uint8Array;
  dataUri: string;
  type: "png" | "jpg";
} | null {
  const mime = profile?.logoMime;
  if (!profile?.logoBytes || (mime !== "image/png" && mime !== "image/jpeg")) return null;
  const bytes = new Uint8Array(profile.logoBytes);
  if (!bytes.length) return null;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return {
    bytes,
    dataUri: `data:${mime};base64,${btoa(binary)}`,
    type: mime === "image/png" ? "png" : "jpg",
  };
}

export async function fitBrandingLogo(
  dataUri: string,
  maxWidth: number,
  maxHeight: number,
): Promise<{ width: number; height: number }> {
  if (typeof Image === "undefined") return { width: maxWidth, height: maxHeight };
  const dimensions = await new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ width: maxWidth, height: maxHeight });
    image.src = dataUri;
  });
  const scale = Math.min(maxWidth / dimensions.width, maxHeight / dimensions.height);
  return { width: dimensions.width * scale, height: dimensions.height * scale };
}
