/**
 * Host storage adapters — public surface.
 *
 * Re-exports host-specific persistence adapters (Dexie, OPFS, TanStack Query
 * persister, navigator.storage, settings DOM applier, Zustand selector/drizzle
 * adapters) alongside canonical portable storage contracts from `@dn/storage`.
 */

// Portable storage contracts & helpers
export { durablePersist, STORAGE_KEYS } from "@dn/storage";
// Central Dexie DB + accessors
export * from "./app-db";
// Settings application
export { applySettings } from "./apply-settings";
// Zustand selector discipline
export { createSelectors } from "./create-selectors";
// Existing settings storage adapter
export { createDrizzleStorage } from "./drizzle-storage";
// OPFS big-blob store
export {
  deleteDir,
  dirSize,
  isOpfsAvailable,
  OPFS_NS,
} from "./opfs-handles";
// TanStack Query persister
export {
  persistQueryClient,
  restoreQueryClient,
} from "./query-persister";
// Storage quota / persistence
export {
  ensurePersistentStorage,
  getStorageInfo,
  type StorageInfo,
} from "./storage-info";
