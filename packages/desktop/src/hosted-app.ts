import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";

/** Registry metadata needed by reusable window, launcher, dock and command chrome. */
export interface HostedDesktopApp {
  id: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
  hue: number;
  Component?: ComponentType<Record<string, unknown>>;
  route?: string;
}
