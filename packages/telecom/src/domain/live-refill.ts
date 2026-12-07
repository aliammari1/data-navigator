/**
 * Replaces an array's contents in place, so every module that captured the array
 * reference at load time reads the rules compiled from the active telecom spec.
 */
export function refillArray<T>(target: T[], source: readonly T[]): void {
  target.splice(0, target.length, ...source);
}

/** Replaces a plain record's entries in place (see {@link refillArray}). */
export function refillRecord<T extends object>(target: T, source: T): void {
  for (const key of Object.keys(target)) {
    if (!(key in source)) {
      delete (target as Record<string, unknown>)[key];
    }
  }
  Object.assign(target, source);
}
