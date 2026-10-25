"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { useDataStore } from "@/core/stores/data-store";
import { useDataStoreHydrated } from "@/core/stores/use-data-store-hydrated";
import { listRegisteredDatasets } from "@/platform/duckdb/duckdb";

const useCatalogBootstrapStore = create<{
  complete: boolean;
  setComplete: (value: boolean) => void;
}>((set) => ({
  complete: false,
  setComplete: (value) => set({ complete: value }),
}));

/**
 * True after persisted Zustand state has rehydrated and DuckDB catalog sync
 * has finished (success or failure). Gates first-import redirects so reload
 * does not send users to upload while catalog datasets are still loading.
 */
export function useDataCatalogBootstrap(): boolean {
  const storeHydrated = useDataStoreHydrated();
  const bootstrapComplete = useCatalogBootstrapStore((s) => s.complete);
  const setBootstrapComplete = useCatalogBootstrapStore((s) => s.setComplete);
  const replaceDatasetsFromCatalog = useDataStore((s) => s.replaceDatasetsFromCatalog);

  useEffect(() => {
    if (!storeHydrated || bootstrapComplete) return;

    let cancelled = false;

    void (async () => {
      try {
        const catalog = await listRegisteredDatasets();
        if (!cancelled && catalog.length > 0) {
          replaceDatasetsFromCatalog(catalog);
        }
      } catch {
        // DuckDB may not be ready yet; still unblock the shell.
      } finally {
        if (!cancelled) setBootstrapComplete(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bootstrapComplete, replaceDatasetsFromCatalog, setBootstrapComplete, storeHydrated]);

  return storeHydrated && bootstrapComplete;
}

/** Mount once at the dashboard shell root to start catalog bootstrap. */
export function useEnsureDataCatalogBootstrap(): void {
  useDataCatalogBootstrap();
}
