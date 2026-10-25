import { customAlphabet } from "nanoid";

const LOWER_ALPHANUMERIC = "0123456789abcdefghijklmnopqrstuvwxyz";
const defaultGen = customAlphabet(LOWER_ALPHANUMERIC, 10);

/**
 * Standard collision-resistant unique ID generator leveraging `nanoid`.
 *
 * Uses base-36 lowercase alphanumeric alphabet to maintain 100% compatibility
 * with URL slugs, CSS selectors, and regex contracts (e.g. `[a-z0-9]+`), while
 * replacing non-uniform `Math.random().toString(36)` with cryptographic randomness.
 *
 * @param prefix Optional prefix (e.g. "evt_", "dh-", "widget_")
 * @param size Length of the random suffix (default: 10)
 */
export function createId(prefix?: string, size = 10): string {
  const id = size === 10 ? defaultGen() : customAlphabet(LOWER_ALPHANUMERIC, size)();
  if (!prefix) return id;
  if (prefix.endsWith("_") || prefix.endsWith("-")) {
    return `${prefix}${id}`;
  }
  return `${prefix}-${id}`;
}
