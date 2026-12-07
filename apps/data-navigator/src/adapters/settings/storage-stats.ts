/**
 * Host adapter for storage / model-cache stats in Settings → Storage.
 *
 * Portable aggregation, namespace metadata, and error handling live in
 * `@dn/settings`; this thin wrapper binds the app's `@/adapters/storage`
 * primitives lazily so existing consumers and mocks keep working unchanged.
 */

import {
  type CacheNamespaceStat,
  createStorageStatsService,
  type StorageCacheNamespaceId,
  type StorageStats,
} from "@dn/settings";
import { deleteDir, dirSize, getStorageInfo, isOpfsAvailable, OPFS_NS } from "@/adapters/storage";

export type { CacheNamespaceStat, StorageCacheNamespaceId, StorageStats };

const storageStatsService = createStorageStatsService({
  namespaces: OPFS_NS,
  getStorageInfo: () => getStorageInfo(),
  isOpfsAvailable: () => isOpfsAvailable(),
  dirSize: (dir) => dirSize(dir),
  deleteDir: (dir) => deleteDir(dir),
});

/** Read overall quota + per-namespace OPFS sizes. Safe everywhere (returns zeros offline/SSR). */
export function readStorageStats(): Promise<StorageStats> {
  return storageStatsService.readStorageStats();
}

/** Delete one OPFS cache namespace (e.g. clear cached models). */
export function clearCacheNamespace(id: keyof typeof OPFS_NS): Promise<void> {
  return storageStatsService.clearCacheNamespace(id);
}
