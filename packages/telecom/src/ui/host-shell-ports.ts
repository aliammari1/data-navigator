import type { ComponentType, ReactNode, RefObject } from "react";
import { createHostPort } from "../domain/host-ports";
import type { createTelecomStore } from "../domain/session-store";

/** Telecom session store hook as produced by `createTelecomStore`; the host binds its singleton. */
export type TelecomSessionStoreHook = ReturnType<typeof createTelecomStore>;

/** The one persisted telecom session store (frozen key `telecom-session-v1`), owned by the host. */
export const telecomSessionStoreHost = createHostPort<TelecomSessionStoreHook>("session store");

/** Minimal observable string map the shared CRDT document exposes. */
export interface TelecomSharedMap {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
  observe(listener: () => void): void;
  unobserve(listener: () => void): void;
}

/** Cross-tab / cross-peer CRDT sync surface (filter mapping and the presenter's overview). */
export interface TelecomCollabSync {
  sharedOverview: TelecomSharedMap;
  sharedMapping: TelecomSharedMap;
  transact(run: () => void): void;
  startCollabSync(): () => void;
}

/** Collaboration services the report shell uses; components and transport are owned by the host. */
export interface TelecomCollabHost {
  PeerPresenceOnSection: ComponentType<{ sectionId: string; className?: string }>;
  /** Renders every remote peer's cursor for the section inside `containerRef`. */
  RemoteCursorOverlay: ComponentType<{
    sectionId: string;
    containerRef: RefObject<HTMLElement | null>;
  }>;
  useCurrentPage(tab: string, sectionId?: string): void;
  useCollaborationEnabled(): boolean;
  readLocalPeer(): { id: string; name: string };
  publishPresence(patch: { sectionId: string; page: string }): void;
  publishSectionCursor(patch: { sectionId: string; row: number }): void;
  clearSectionCursor(): void;
  loadCollabSync(): Promise<TelecomCollabSync>;
}

export const telecomCollabHost = createHostPort<TelecomCollabHost>("collaboration");

/** Product surfaces and activity logging the report shell delegates to the app. */
export interface TelecomShellHost {
  /** Native dataset-cache management panel (local files, routing); app composition. */
  StorageInfoPanel: ComponentType<{ tableName?: string | null; datasetId?: string | null }>;
  /** Report runtime provider for a desktop-window screen: tab state is owned by the window, not the URL. */
  ReportRuntimeProvider: ComponentType<{
    activeTab: string;
    onTabChange: (tab: string) => void;
    windowDatasetId?: string;
    children: ReactNode;
  }>;
  /** Opens a host app in a desktop window. */
  openApp(appId: string, options?: { props?: Record<string, unknown> }): void;
  /** Sends a question, optionally scoped to a dataset, to the assistant. */
  askMoudir(prompt: string, options?: { datasetId?: string | null }): void;
  /** Makes a dataset the active one in the host data store. */
  setActiveDataset(datasetId: string): void;
  useRecordAnalysisSaved(): (input: {
    fileName: string;
    tableName: string;
    totalTransactions: number;
    successRate: number;
  }) => void;
}

export const telecomShellHost = createHostPort<TelecomShellHost>("shell");
