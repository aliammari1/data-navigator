import type { SnapshotProvenance } from "@dn/analytics";
import type { PersistableCanalSummary } from "./canal-config";
import { type AnalyticsSnapshotHistoryMeta, telecomSettingsHost } from "./host-ports";
import type * as Types from "./types";

export type { AnalyticsSnapshotHistoryMeta, SnapshotProvenance };

const NS = "analytics_snapshot";

/**
 * Frozen provenance attached to a telecom analytics snapshot at compute start.
 * Extends the portable `SnapshotProvenance` contract with telecom mapping hashes
 * and population metadata.
 */
export interface TelecomSnapshotProvenance extends SnapshotProvenance {
  population: string;
  columnMappingHash: string;
  statusMappingHash: string;
}

export interface SQLiteAnalyticsSnapshot {
  tableName: string;
  fileName: string;
  kpi: Types.KPISummary;
  // Never `Types.CanalSummary[]` here — `.icon` is a live React component
  // reference and this crosses the Electron IPC boundary (structured clone
  // rejects functions). Callers re-derive icons via reattachCanalIcons().
  canals: PersistableCanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[];
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
  /**
   * Frozen computation provenance. Optional for backward compatibility with
   * legacy SQLite snapshots persisted before provenance tracking existed.
   */
  provenance?: TelecomSnapshotProvenance | SnapshotProvenance;
  computedAt: number;
}

export async function saveAnalyticsSnapshotToSQLite(
  snapshot: SQLiteAnalyticsSnapshot,
): Promise<void> {
  await telecomSettingsHost.get().putAppSetting(NS, snapshot.tableName, snapshot);
}

export async function loadAnalyticsSnapshotFromSQLite(
  tableName: string,
): Promise<SQLiteAnalyticsSnapshot | null> {
  const { value } = await telecomSettingsHost
    .get()
    .getAppSetting<SQLiteAnalyticsSnapshot>(NS, tableName);
  return value ?? null;
}

// ─── Analytics snapshot history — the "Persister" button + History list ──────
// Backed by the analytics_snapshot_history SQLite table (electron/settings-storage.ts),
// not the KV cache above: this is genuine append-only multi-snapshot history.

interface AnalyticsSnapshotPayload {
  kpi: Types.KPISummary;
  canals: PersistableCanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[];
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}

export interface PersistedAnalyticsSnapshot extends AnalyticsSnapshotPayload {
  label: string;
  fileName: string;
  tableName: string;
  totalTransactions: number;
  successRate: number;
}

/** Save a new history entry. Throws if the SQLite bridge is unavailable — the caller surfaces the error, never a silent no-op. */
export async function saveAnalyticsSnapshot(snapshot: PersistedAnalyticsSnapshot): Promise<number> {
  const meta = await telecomSettingsHost.get().saveSnapshot({
    tableName: snapshot.tableName,
    label: snapshot.label,
    fileName: snapshot.fileName,
    totalTransactions: snapshot.totalTransactions,
    successRate: snapshot.successRate,
    payload: {
      kpi: snapshot.kpi,
      canals: snapshot.canals,
      hourly: snapshot.hourly,
      statusData: snapshot.statusData,
      operators: snapshot.operators,
      regions: snapshot.regions,
      rawStatuses: snapshot.rawStatuses,
      ...(snapshot.leafStats ? { leafStats: snapshot.leafStats } : {}),
    } satisfies AnalyticsSnapshotPayload,
  });

  if (!meta) {
    throw new Error("Analytics snapshot history is unavailable (Electron IPC bridge not present)");
  }
  return meta.id;
}

/**
 * Restore one legacy Dexie-era snapshot into the SQLite history table, keeping
 * its original save time. Used only by the one-time Dexie→SQLite migration —
 * regular saves go through `saveAnalyticsSnapshot`, which always uses "now".
 */
export async function restoreLegacyDexieSnapshot(
  snapshot: PersistedAnalyticsSnapshot & { savedAt: number },
): Promise<number> {
  const meta = await telecomSettingsHost.get().saveSnapshot({
    tableName: snapshot.tableName,
    label: snapshot.label,
    fileName: snapshot.fileName,
    totalTransactions: snapshot.totalTransactions,
    successRate: snapshot.successRate,
    savedAt: snapshot.savedAt,
    payload: {
      kpi: snapshot.kpi,
      canals: snapshot.canals,
      hourly: snapshot.hourly,
      statusData: snapshot.statusData,
      operators: snapshot.operators,
      regions: snapshot.regions,
      rawStatuses: snapshot.rawStatuses,
      ...(snapshot.leafStats ? { leafStats: snapshot.leafStats } : {}),
    } satisfies AnalyticsSnapshotPayload,
  });

  if (!meta) {
    throw new Error("Analytics snapshot history is unavailable (Electron IPC bridge not present)");
  }
  return meta.id;
}

/** Newest-first snapshot metadata across every table, for the Analytics History list. */
export async function listAnalyticsSnapshotMeta(
  limit = 100,
): Promise<AnalyticsSnapshotHistoryMeta[]> {
  return telecomSettingsHost.get().listSnapshots(undefined, limit);
}

/** One full saved snapshot by id, unpacked back into the analytics shape the UI expects. */
export async function getAnalyticsSnapshot(
  id: number,
): Promise<(AnalyticsSnapshotPayload & { tableName: string; fileName: string }) | undefined> {
  const row = await telecomSettingsHost.get().getSnapshot(id);
  if (!row) return undefined;

  const payload = (row.payload ?? {}) as Partial<AnalyticsSnapshotPayload>;
  return {
    tableName: row.tableName,
    fileName: row.fileName ?? row.label,
    kpi: payload.kpi as Types.KPISummary,
    canals: payload.canals ?? [],
    hourly: payload.hourly ?? [],
    statusData: payload.statusData ?? [],
    operators: payload.operators ?? [],
    regions: payload.regions ?? [],
    rawStatuses: payload.rawStatuses ?? [],
    leafStats: payload.leafStats,
  };
}
