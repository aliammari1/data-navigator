"use client";

/**
 * Input payload for the host's import-committed notification.
 */
export interface ImportCommittedInput {
  datasetId: string;
  generation: string;
}

/**
 * Outcome of notifying the operations runtime about a committed dataset import.
 */
export interface RefreshNotificationResult {
  triggered: boolean;
  runIds: string[];
}

/**
 * Host ports for `createRefreshCoordinator`: the operations-runtime notifier and
 * its availability probe are supplied by the app adapter.
 */
export interface RefreshCoordinatorDeps {
  notify: (input: ImportCommittedInput) => Promise<{ runIds?: string[] } | undefined>;
  isAvailable: () => boolean;
}

/**
 * Coordinator that notifies the operations refresh engine after dataset imports
 * commit, deduplicating `(datasetId, generation)` pairs and serializing
 * overlapping notifications.
 */
export interface RefreshCoordinator {
  onImportCommitted: (input: ImportCommittedInput) => Promise<RefreshNotificationResult>;
}

/**
 * Creates a refresh coordinator that:
 * - Deduplicates concurrent and repeated notifications for the same
 *   `${datasetId}:${generation}` key.
 * - Serializes overlapping notifications across distinct imports.
 * - Returns `{ triggered: false, runIds: [] }` cleanly when the desktop runtime
 *   is unavailable, locked, or rejects the notification.
 * - Never infers dataset replacement from filenames or global active dataset.
 */
export function createRefreshCoordinator(deps: RefreshCoordinatorDeps): RefreshCoordinator {
  const { notify, isAvailable } = deps;

  const inFlight = new Map<string, Promise<RefreshNotificationResult>>();
  const completed = new Set<string>();
  let queueTail: Promise<void> = Promise.resolve();

  function onImportCommitted(input: ImportCommittedInput): Promise<RefreshNotificationResult> {
    const datasetId = input.datasetId.trim();
    const generation = input.generation.trim();
    if (!datasetId || !generation) {
      return Promise.resolve({ triggered: false, runIds: [] });
    }

    if (!isAvailable()) {
      return Promise.resolve({ triggered: false, runIds: [] });
    }

    const key = `${datasetId}:${generation}`;
    const existing = inFlight.get(key);
    if (existing) {
      return existing;
    }
    if (completed.has(key)) {
      return Promise.resolve({ triggered: false, runIds: [] });
    }

    const runPromise = queueTail.then(async (): Promise<RefreshNotificationResult> => {
      if (completed.has(key)) {
        return { triggered: false, runIds: [] };
      }
      if (!isAvailable()) {
        return { triggered: false, runIds: [] };
      }
      try {
        const result = await notify({ datasetId, generation });
        completed.add(key);
        return {
          triggered: true,
          runIds: Array.isArray(result?.runIds) ? result.runIds : [],
        };
      } catch {
        return { triggered: false, runIds: [] };
      } finally {
        inFlight.delete(key);
      }
    });

    inFlight.set(key, runPromise);
    queueTail = runPromise.then(
      () => undefined,
      () => undefined,
    );

    return runPromise;
  }

  return { onImportCommitted };
}
