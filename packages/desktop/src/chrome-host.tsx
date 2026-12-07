"use client";

import type { LucideIcon } from "lucide-react";
import { type ComponentType, createContext, type ReactNode, type Ref, useContext } from "react";
import type { CommandResult, ResolveCommandsOptions } from "./command/commands.js";
import type { HostedDesktopApp } from "./hosted-app.js";
import type { MenuGroup } from "./menu/types.js";
import type { createDesktopStore, DesktopSnapshot, DesktopWidget } from "./store/desktop-store.js";

/** Runtime-bound store hooks; every screen receives the same host instance. */
export type DesktopStoreBindings = ReturnType<typeof createDesktopStore>;

export type { HostedDesktopApp };

/** Animation handle supplied by the host's icon library. */
export interface DockIconHandle {
  startAnimation(): void;
  stopAnimation(): void;
}

/** Animated icon component supplied by product composition. */
export type DockAnimatedIcon = ComponentType<{
  size?: number;
  className?: string;
  ref?: Ref<DockIconHandle>;
}>;

/** Product-specific recent-document menu slot; chrome owns its positioning. */
export interface DockJumpListProps {
  app: { id: string; title: string };
  open: boolean;
  anchor: { x: number; y: number };
  onClose(): void;
}

/** Local inference and Moudir hand-off used by hover-explain and select-to-ask. */
export interface DesktopAssistantHost {
  useAI(): {
    generate(request: {
      system: string;
      prompt: string;
      maxTokens: number;
      temperature: number;
      signal: AbortSignal;
    }): Promise<{ text: string }>;
  };
  askMoudir(
    prompt: string,
    options: {
      openApp?: (appId: string, options?: { props?: Record<string, unknown> }) => unknown;
      datasetId?: string | null;
      file?: {
        id: string;
        name: string;
        url?: string;
        format?: string;
        metadata?: Record<string, unknown>;
      };
      autoSend?: boolean;
    },
  ): void;
}

/** Dependencies bound at the component boundary, never a second store or registry. */
export interface DesktopChromeHost {
  desktop: DesktopStoreBindings;
  assistant: DesktopAssistantHost;
  /** Product slots rendered on the canvas: space-bar quick look and the widget layer. */
  QuickLook: ComponentType;
  WidgetsLayer: ComponentType;
  /** Light/dark/system theme control shared with the settings store. */
  useTheme(): { theme: string | undefined; setTheme(theme: "light" | "dark" | "system"): void };
  /** Formatted success-rate headline of the freshest telecom report, null until one is ready. */
  useHeadlineMetric(): { value: string; source: string } | null;
  /** App-aware menu groups for the focused window. */
  useMenuGroups(): { groups: MenuGroup[] };
  /** Switches between the classic dashboard and the windowed desktop workspace. */
  setDesktopMode(enabled: boolean): void;
  /** Default footprint of a desktop widget type. */
  widgetSize(type: DesktopWidget["type"]): { w: number; h: number };
  getApp(id: string): HostedDesktopApp | undefined;
  pinnedApps: HostedDesktopApp[];
  launcherApps: HostedDesktopApp[];
  useOnline(): boolean;
  captureSnapshot(
    snapshot: Omit<DesktopSnapshot, "id" | "createdAt" | "x" | "y" | "w" | "h"> &
      Partial<DesktopSnapshot>,
  ): string;
  /** Ranks runnable Spotlight commands for a query using the host registry, stores and Moudir bridge. */
  resolveCommands(query: string, options?: ResolveCommandsOptions): CommandResult[];
  JumpList: ComponentType<DockJumpListProps>;
  animatedIcons: Record<string, DockAnimatedIcon>;
  launchIcon: DockAnimatedIcon;
  trashIcon: DockAnimatedIcon;
}

const ChromeContext = createContext<DesktopChromeHost | null>(null);

/** Binds host storage, enabled app registrations and product slots to portable chrome. */
export function DesktopChromeProvider({
  host,
  children,
}: {
  host: DesktopChromeHost;
  children: ReactNode;
}) {
  return <ChromeContext.Provider value={host}>{children}</ChromeContext.Provider>;
}

/** Reads the component's explicit host binding. */
export function useDesktopChrome(): DesktopChromeHost {
  const host = useContext(ChromeContext);
  if (!host) {
    throw new Error("Desktop chrome requires DesktopChromeProvider");
  }
  return host;
}
