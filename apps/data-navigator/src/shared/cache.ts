/**
 * Generic bounded LRU (Least Recently Used) cache.
 *
 * Backed by JavaScript Map key insertion-order semantics:
 * - On get: if found, deletes and re-inserts to refresh recency to newest.
 * - On set: updates or inserts, evicting the oldest key if capacity is exceeded.
 */
export class LRUCache<K, V> {
  private readonly map = new Map<K, V>();

  constructor(public readonly maxSize: number) {
    if (maxSize <= 0) {
      throw new RangeError("LRUCache maxSize must be greater than 0");
    }
  }

  get size(): number {
    return this.map.size;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxSize) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  /** Read value without updating its LRU recency. */
  peek(key: K): V | undefined {
    return this.map.get(key);
  }

  keys(): IterableIterator<K> {
    return this.map.keys();
  }

  values(): IterableIterator<V> {
    return this.map.values();
  }

  entries(): IterableIterator<[K, V]> {
    return this.map.entries();
  }
}
