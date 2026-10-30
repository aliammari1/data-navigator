export interface StorageRecord<T = unknown> {
  key: string;
  value: T;
  namespace?: string;
  updatedAt: number;
}

export interface IStorageService {
  get<T = unknown>(key: string, namespace?: string): Promise<T | null>;
  set<T = unknown>(key: string, value: T, namespace?: string): Promise<void>;
  delete(key: string, namespace?: string): Promise<boolean>;
  list(namespace?: string): Promise<string[]>;
  clear(namespace?: string): Promise<void>;
}
