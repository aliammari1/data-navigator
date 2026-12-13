import type { AgentGenerateStructured } from "../domain/ai-agent";
import { createHostPort } from "../domain/host-ports";

/** A pinned desktop widget as the telecom report UI needs to see it. */
export interface TelecomDesktopWidget {
  id: string;
  type: string;
  config: Record<string, unknown>;
  x: number;
  y: number;
}

/** Desktop pinning services the overview cards use. The host binds its stores here. */
export interface TelecomWidgetHost {
  useWidgets(): TelecomDesktopWidget[];
  usePinActions(): {
    pinWidget(
      type: string,
      config: Record<string, unknown>,
      x: number,
      y: number,
      label: string,
    ): void;
    removeWidget(
      id: string,
      type: string,
      config: Record<string, unknown>,
      x: number,
      y: number,
      label: string,
    ): void;
    pinFormulatorWidget(widgetId: string, title: string): void;
    unpinFormulatorWidget(widgetId: string, title: string): void;
  };
}

export const telecomWidgetHost = createHostPort<TelecomWidgetHost>("widget pinning");

/** Resolved app theme for chart colouring. */
export interface TelecomThemeHost {
  useResolvedTheme(): string | undefined;
}

export const telecomThemeHost = createHostPort<TelecomThemeHost>("theme");

/** AI provider access for the export panel's narrative generation. */
export interface TelecomAiHost {
  useGenerateStructured(): AgentGenerateStructured | undefined;
}

export const telecomAiHost = createHostPort<TelecomAiHost>("ai");

/** Permissions the telecom report runtime reads from the dashboard access model. */
export interface TelecomAccess {
  role: string;
  permissions: { canExport: boolean; canUpload: boolean };
}
