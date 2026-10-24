"use client";

import { useEffect, useState } from "react";
import { useDataStore } from "@/core/stores/data-store";

/** True once persisted catalog state has rehydrated (avoids empty-catalog flash). */
export function useDataStoreHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useDataStore.persist.hasHydrated());

  useEffect(() => {
    if (useDataStore.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return useDataStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });
  }, []);

  return hydrated;
}
