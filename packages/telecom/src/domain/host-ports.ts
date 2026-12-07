/**
 * Host ports for everything the telecom domain needs from the product shell
 * besides SQL execution (see `host-port.ts`). The app binds each port once from
 * `apps/data-navigator/src/adapters/telecom`; the package never imports the app.
 */

import type { saveBytes } from "@dn/visualization/ui";

type SaveBytesSource = Parameters<typeof saveBytes>[3];

export function createHostPort<T>(name: string) {
  let bound: T | null = null;
  return {
    /** Installs the host implementation. Rebinding replaces the previous one. */
    bind(implementation: T): void {
      bound = implementation;
    },
    /** Returns the bound host implementation; throws when the app has not bound it. */
    get(): T {
      if (!bound) {
        throw new Error(`@dn/telecom: ${name} host not bound. Bind it at composition time.`);
      }
      return bound;
    },
  };
}

/** Metadata row of one saved analytics snapshot in the durable history table. */
export interface AnalyticsSnapshotHistoryMeta {
  id: number;
  tableName: string;
  label: string;
  fileName: string | null;
  savedAt: number;
  sizeBytes: number;
  totalTransactions: number;
  successRate: number;
}

/** One saved snapshot including its payload. */
export type AnalyticsSnapshotHistoryRow = AnalyticsSnapshotHistoryMeta & { payload: unknown };

/** Input for saving a new history snapshot. */
export interface SaveAnalyticsSnapshotInput {
  tableName: string;
  label: string;
  fileName?: string | null;
  payload: unknown;
  totalTransactions?: number;
  successRate?: number;
  /** Preserve an original save time (used only by the legacy-Dexie migration). */
  savedAt?: number;
}

/** Durable key/value settings plus the analytics snapshot history table. */
export interface TelecomSettingsHost {
  getAppSetting<T>(namespace: string, key: string): Promise<{ value: T | null }>;
  putAppSetting<T>(namespace: string, key: string, value: T): Promise<unknown>;
  saveSnapshot(input: SaveAnalyticsSnapshotInput): Promise<AnalyticsSnapshotHistoryMeta | null>;
  listSnapshots(
    tableName?: string,
    limit?: number,
    offset?: number,
  ): Promise<AnalyticsSnapshotHistoryMeta[]>;
  getSnapshot(id: number): Promise<AnalyticsSnapshotHistoryRow | undefined>;
}

export const telecomSettingsHost = createHostPort<TelecomSettingsHost>("settings");

/** Resolves the queryable table/view name of a registered dataset. */
export interface TelecomDatasetHost {
  getDatasetTableName(datasetId: string): string | undefined;
}

export const telecomDatasetHost = createHostPort<TelecomDatasetHost>("dataset");

/** One legacy (pre-SQLite) analytics snapshot row. */
export interface LegacyAnalyticsSnapshotRow {
  tableName: string;
  label: string;
  fileName: string;
  kpi: unknown;
  canals: unknown;
  hourly: unknown;
  statusData: unknown;
  operators: unknown;
  regions: unknown;
  rawStatuses: unknown;
  totalTransactions: number;
  successRate: number;
  savedAt: number;
}

/** Read/clear access to the legacy local snapshot store. */
export interface TelecomLegacySnapshotHost {
  readAll(): Promise<LegacyAnalyticsSnapshotRow[]>;
  clear(): Promise<void>;
}

export const telecomLegacySnapshotHost =
  createHostPort<TelecomLegacySnapshotHost>("legacy snapshot");

/** Branding fields the report exports consume. */
export interface ExportBranding {
  companyName: string;
  primaryColor: string;
  footerText: string;
  logoBytes?: ArrayBuffer;
  logoMime?: string;
}

/**
 * Moudir deck snapshot as the editor sees it: the assistant's full snapshot
 * (extra deck options included) satisfies this and is round-tripped untouched.
 */
export interface MoudirExportSnapshot {
  messages: { id: string; role: string; content: string }[];
  options: { title: string; subtitle?: string };
}

/** Export-time host services: active branding and the editable-export source capture. */
export interface TelecomExportHost {
  getExportBranding(): Promise<ExportBranding | null>;
  captureTelecomExport(options: object): SaveBytesSource;
  /** Renders a saved Moudir deck snapshot to PPTX-compatible bytes (assistant-owned renderer). */
  renderMoudirExport(snapshot: MoudirExportSnapshot): Promise<ArrayBuffer>;
}

export const telecomExportHost = createHostPort<TelecomExportHost>("export");

/** Where a dated report can find its source rows: files the product shell already tracks. */
export interface TelecomDateReportHost {
  localFileExists(name: string): Promise<boolean>;
  readLocalFile(path: string): Promise<ArrayBuffer>;
  listDesktopFiles(): { name: string; path?: string; dataUrl?: string }[];
  listDatasets(): {
    id: string;
    name: string;
    tableName: string;
    sourcePath?: string;
    viewName?: string;
  }[];
  listCatalogExports(): { name: string; path: string }[];
}

export const telecomDateReportHost = createHostPort<TelecomDateReportHost>("date report");
