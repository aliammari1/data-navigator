"use client";

import { createContext, type ReactNode, useContext } from "react";

/** DuckDB engine descriptor shown by the overview. */
export interface OverviewEngineInfo {
  label: string;
  engine: "native" | "wasm";
}

/** Local-model state; only the fields the overview renders. */
export interface OverviewModelStatus {
  kind: string;
  label: string;
  providerId: string | null;
  model: string | null;
}

/** Collaboration LAN resting state. */
export interface OverviewLanStatus {
  state: string;
  peerCount: number;
}

/** Durable storage quota estimate. */
export interface StorageSnapshot {
  usedMB: number;
  quotaMB: number;
  isPersistent: boolean;
}

/** A dataset cached as Parquet by the query engine. */
export interface CachedDataset {
  id: string;
  displayName?: string;
  viewName: string;
  sourceFormat: string;
  rowCount: number;
  columns: readonly unknown[];
  cachePath?: string;
}

/**
 * Runtime probes and cache operations behind the shell overview. Engine, model, LAN and storage
 * facts come from the host; the overview invents none of them.
 */
export interface ShellOverviewHost {
  useEngineInfo(): OverviewEngineInfo;
  useModelStatus(): OverviewModelStatus;
  useLanStatus(): OverviewLanStatus;
  useOnline(): boolean;
  useDatasetCount(): number;
  useActivityCount(): number;
  useSidebarCollapsed(): boolean;
  getStorageInfo(): Promise<StorageSnapshot>;
  listCachedDatasets(): Promise<CachedDataset[]>;
  deleteCachedDataset(id: string): Promise<void>;
}

const OverviewContext = createContext<ShellOverviewHost | null>(null);

/** Binds host runtime services to the shell overview. */
export function ShellOverviewProvider({
  host,
  children,
}: {
  host: ShellOverviewHost;
  children: ReactNode;
}) {
  return <OverviewContext.Provider value={host}>{children}</OverviewContext.Provider>;
}

/** Reads the explicit overview host binding. */
export function useShellOverviewHost(): ShellOverviewHost {
  const host = useContext(OverviewContext);
  if (!host) {
    throw new Error("Shell overview requires ShellOverviewProvider");
  }
  return host;
}
