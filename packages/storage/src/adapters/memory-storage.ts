import type { IStorageService, StorageRecord } from "../contracts/storage-service.js";

export class InMemoryStorageAdapter implements IStorageService {
  private store = new Map<string, StorageRecord>();

  private buildKey(key: string, namespace?: string): string {
    return namespace ? `${namespace}::${key}` : key;
  }

  async get<T = unknown>(key: string, namespace?: string): Promise<T | null> {
    const fullKey = this.buildKey(key, namespace);
    const rec = this.store.get(fullKey);
    return rec ? (rec.value as T) : null;
  }

  async set<T = unknown>(key: string, value: T, namespace?: string): Promise<void> {
    const fullKey = this.buildKey(key, namespace);
    this.store.set(fullKey, {
      key,
      value,
      namespace,
      updatedAt: Date.now(),
    });
  }

  async delete(key: string, namespace?: string): Promise<boolean> {
    const fullKey = this.buildKey(key, namespace);
    return this.store.delete(fullKey);
  }

  async list(namespace?: string): Promise<string[]> {
    const prefix = namespace ? `${namespace}::` : "";
    const keys: string[] = [];

    for (const [fullKey, record] of this.store.entries()) {
      if (!namespace || fullKey.startsWith(prefix)) {
        keys.push(record.key);
      }
    }

    return keys;
  }

  async clear(namespace?: string): Promise<void> {
    if (!namespace) {
      this.store.clear();
      return;
    }

    const prefix = `${namespace}::`;
    for (const fullKey of Array.from(this.store.keys())) {
      if (fullKey.startsWith(prefix)) {
        this.store.delete(fullKey);
      }
    }
  }
}
