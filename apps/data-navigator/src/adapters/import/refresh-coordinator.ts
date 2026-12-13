import { isOperationsChatAvailable, notifyImportCommitted } from "@dn/ai-assistant/operations";
import {
  createRefreshCoordinator as createPackageRefreshCoordinator,
  type RefreshCoordinator,
  type RefreshCoordinatorDeps,
} from "@dn/data-import/session";

/**
 * Creates a refresh coordinator bound to the host operations runtime. Tests may
 * override either port.
 */
export function createRefreshCoordinator(
  deps: Partial<RefreshCoordinatorDeps> = {},
): RefreshCoordinator {
  return createPackageRefreshCoordinator({
    notify: deps.notify ?? notifyImportCommitted,
    isAvailable: deps.isAvailable ?? isOperationsChatAvailable,
  });
}

/**
 * Shared refresh coordinator invoked by `import-pipeline.ts` after a dataset
 * import commits.
 */
export const operationsRefreshCoordinator = createRefreshCoordinator();
