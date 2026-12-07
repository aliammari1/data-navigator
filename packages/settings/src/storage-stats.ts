/**
 * Portable storage / cache footprint reader for Settings → Storage.
 *
 * Host runtimes supply the storage quota and OPFS directory primitives via
 * `StorageStatsAdapter`; this module owns the cache namespace metadata,
 * aggregation, error fallback, and clear orchestration.
 */

export type StorageCacheNamespaceId = "parquetCache" | "modelWeights" | "pmtiles" | "pyodide";

export interface StorageInfoSnapshot {
  usedMB: number;
  quotaMB: number;
  pct: number;
  isPersistent: boolean;
  supported: boolean;
}

export interface StorageCacheNamespaceDefinition {
  id: StorageCacheNamespaceId;
  label: string;
  description: string;
}

export interface CacheNamespaceStat extends StorageCacheNamespaceDefinition {
  dir: string;
  bytes: number;
}

export interface StorageStats {
  overall: StorageInfoSnapshot;
  caches: CacheNamespaceStat[];
  opfsAvailable: boolean;
}

export interface StorageStatsAdapter {
  namespaces: Record<StorageCacheNamespaceId, string>;
  getStorageInfo(): Promise<StorageInfoSnapshot>;
  isOpfsAvailable(): boolean;
  dirSize(dir: string): Promise<number>;
  deleteDir(dir: string): Promise<void>;
}

export const DEFAULT_STORAGE_CACHE_NAMESPACES: readonly StorageCacheNamespaceDefinition[] = [
  {
    id: "modelWeights",
    label: "AI models",
    description: "Local LLM / embedding model weights",
  },
  {
    id: "parquetCache",
    label: "Dataset cache",
    description: "Parquet copies of imported datasets",
  },
  {
    id: "pmtiles",
    label: "Map tiles",
    description: "Self-hosted PMTiles for offline maps",
  },
  {
    id: "pyodide",
    label: "Python runtime",
    description: "Pyodide wheels for in-browser stats/ML",
  },
];

export function createStorageStatsService(
  adapter: StorageStatsAdapter,
  definitions: readonly StorageCacheNamespaceDefinition[] = DEFAULT_STORAGE_CACHE_NAMESPACES,
) {
  return {
    async readStorageStats(): Promise<StorageStats> {
      const overall = await adapter.getStorageInfo();
      const opfsAvailable = adapter.isOpfsAvailable();

      if (!opfsAvailable) {
        return {
          overall,
          opfsAvailable,
          caches: definitions.map((ns) => ({
            ...ns,
            dir: adapter.namespaces[ns.id],
            bytes: 0,
          })),
        };
      }

      const caches = await Promise.all(
        definitions.map(async (ns) => {
          const dir = adapter.namespaces[ns.id];
          let bytes = 0;
          try {
            bytes = await adapter.dirSize(dir);
          } catch {
            bytes = 0;
          }
          return { ...ns, dir, bytes };
        }),
      );

      return { overall, caches, opfsAvailable };
    },

    async clearCacheNamespace(id: StorageCacheNamespaceId): Promise<void> {
      if (!adapter.isOpfsAvailable()) return;
      await adapter.deleteDir(adapter.namespaces[id]);
    },
  };
}
