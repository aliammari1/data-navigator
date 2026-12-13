import type { OperationsCommandInvoker } from "@dn/ai-assistant";
import { invoke as rawInvoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "@/adapters/desktop/tauri-bridge";

/**
 * Tauri implementation of the operations-chat command port. Command names,
 * payloads and revision/conflict semantics belong to `src-tauri` and pass
 * through untouched; only non-`Error` rejections are normalised to `Error`.
 */
export const tauriOperationsCommandInvoker: OperationsCommandInvoker = {
  isAvailable: () => isTauriRuntime(),
  async invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    try {
      return await rawInvoke<T>(command, args);
    } catch (err) {
      if (err instanceof Error) {
        throw err;
      }
      throw new Error(typeof err === "string" ? err : String(err));
    }
  },
};
