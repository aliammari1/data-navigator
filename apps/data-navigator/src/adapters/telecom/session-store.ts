import { createTelecomStore } from "@dn/telecom/domain/session-store";
import { createDrizzleStorage } from "@/adapters/storage/drizzle-storage";

/**
 * Telecom session store singleton. Persisted under the frozen key
 * `telecom-session-v1` (namespace `store`); old and new import paths resolve
 * here, so they share one instance.
 */
export const useTelecomStore = createTelecomStore(createDrizzleStorage({ namespace: "store" }));
