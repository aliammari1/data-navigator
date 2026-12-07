import type { ComponentType, ReactNode } from "react";
import { createHostPort } from "../domain/host-ports";
import type { TelecomActiveDatasetCandidate } from "./hooks/use-telecom-active-dataset";
import type { TelecomAccess } from "./host-ui-ports";

/** Dataset record the report runtime reads; the host passes its full catalog record. */
export interface TelecomHostDataset extends TelecomActiveDatasetCandidate {
  tableName: string;
  rowCount: number;
}

/** Session fields the host shell mirrors for other surfaces (assistant context, window restore). */
export interface TelecomHostSession {
  tableName: string;
  fileName: string;
  reportDate: string;
}

/** Locally stored dataset file as listed by the native cache. */
export interface TelecomLocalDataset {
  id: string;
  viewName?: string;
  displayName?: string;
}

/** Parquet version archive entry reported by the native DuckDB bridge. */
export interface TelecomDatasetVersion {
  version: number;
  path: string;
  sizeBytes: number;
}

/** Native dataset-version bridge; absent in plain browsers. */
export interface TelecomVersionsBridge {
  snapshot(datasetId: string): Promise<TelecomDatasetVersion>;
  list(datasetId: string): Promise<TelecomDatasetVersion[]>;
}

/** Native office-export bridge; absent in plain browsers. */
export interface TelecomOfficeBridge {
  exportDatasetToExcel(
    datasetId: string,
    targetPath: string,
  ): Promise<{ path: string; rowsWritten: number }>;
  exportTypstPdf?(input: {
    title: string;
    subtitle?: string;
    sections: Array<{ heading: string; body: string }>;
    targetPath: string;
  }): Promise<{ path: string; bytes: number; pages: number }>;
}

/** Everything the telecom report runtime and storage panel need from the app, bound once at startup. */
export interface TelecomRuntimeHost {
  /** Router location and push; the host owns URL navigation. */
  useNavigation(): { pathname: string; push(path: string): void };
  Link: ComponentType<{
    href: string;
    className?: string;
    "aria-current"?: "page";
    children?: ReactNode;
  }>;
  /** Collaboration "follow this tab" trigger rendered next to each tab. */
  TabCollabTrigger: ComponentType<{
    href: string;
    title: string;
    active?: boolean;
    compact?: boolean;
    className?: string;
  }>;
  /** Role and permissions after the host's session, guest and device-role rules. */
  useAccess(): TelecomAccess;
  useDatasets(): TelecomHostDataset[];
  useActiveDatasetId(): string | null;
  /** Stable setter that makes a dataset the active one. */
  useSetActiveDataset(): (datasetId: string) => void;
  recordActivity(event: {
    type: "dataset_selected" | "telecom_opened";
    message: string;
    tableName?: string;
  }): void;
  /** Mirrors the loaded report into the host session and assistant context. */
  useSyncSession(): {
    setSession(session: TelecomHostSession): void;
    setContext(context: { datasetId: string | null; tableName: string | null }): void;
  };
  exportDatasetSnapshot(input: { datasetId: string; defaultPath: string }): Promise<void>;
  listLocalDatasets(): Promise<TelecomLocalDataset[]>;
  /**
   * Deletes a locally stored dataset, drops it from the host catalog and caches,
   * resets the telecom session and returns the number of remaining datasets.
   */
  useRemoveLocalDataset(): (datasetId: string) => Promise<number>;
  nativeBridges(): { versions?: TelecomVersionsBridge; office?: TelecomOfficeBridge };
  pickSavePath(options: {
    title: string;
    defaultPath: string;
    filters: Array<{ name: string; extensions: string[] }>;
  }): Promise<string | null>;
}

export const telecomRuntimeHost = createHostPort<TelecomRuntimeHost>("runtime");
