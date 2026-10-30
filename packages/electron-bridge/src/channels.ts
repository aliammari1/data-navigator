export interface IpcResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export type IpcChannel =
  | "duckdb:query"
  | "duckdb:import"
  | "duckdb:export"
  | "storage:get"
  | "storage:set"
  | "storage:delete"
  | "ai:prompt"
  | "ai:stream"
  | "app:version"
  | "window:minimize"
  | "window:maximize"
  | "window:close";

export interface BridgeContract {
  invoke<T = unknown>(channel: IpcChannel, payload?: unknown): Promise<IpcResponse<T>>;
  on(channel: string, listener: (...args: unknown[]) => void): () => void;
}
