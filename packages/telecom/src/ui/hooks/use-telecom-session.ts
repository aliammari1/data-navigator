import type { TelecomStore } from "../../domain/session-store";
import { telecomSessionStoreHost } from "../host-shell-ports";

/** Selects from the host-bound telecom session store (same singleton on every import path). */
export function useTelecomSession<T>(selector: (state: TelecomStore) => T): T {
  return telecomSessionStoreHost.get()(selector);
}

/** Non-reactive access to the host-bound telecom session store. */
export function getTelecomSession(): TelecomStore {
  return telecomSessionStoreHost.get().getState();
}
