import { create } from "zustand";
import { DEFAULT_TELECOM_SPEC } from "./telecom-spec-default";
import { type TelecomSpec, TelecomSpecSchema } from "./telecom-spec-schema";
import { toSpecYaml } from "./telecom-spec-yaml";

export interface TelecomSpecClientState {
  spec: TelecomSpec;
  overrideYaml: string;
  filePath: string;
  hasOverride: boolean;
  parseError: string | null;
  loaded: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  saveYaml: (yaml: string, expectedYaml: string | null) => Promise<boolean>;
  /** Writes a complete spec to the file; every configuration tab saves through this. */
  saveSpec: (spec: TelecomSpec) => Promise<boolean>;
  /** Parses and schema-checks YAML without writing it; resolves to the error, or null. */
  validateYaml: (yaml: string) => Promise<string | null>;
  reset: (expectedYaml: string | null) => Promise<boolean>;
}

export interface TauriTelecomSpecResponse {
  overrideYaml: string;
  overrideJson: unknown;
  filePath: string;
  hasOverride: boolean;
  parseError: string | null;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return patch === undefined ? base : patch;
  }
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = k in out ? deepMerge(out[k], v) : v;
  }
  return out;
}

function mergeSpec(overrideJson: unknown): { spec: TelecomSpec; parseError: string | null } {
  if (!overrideJson || !isPlainObject(overrideJson)) {
    return { spec: DEFAULT_TELECOM_SPEC, parseError: null };
  }
  const merged = deepMerge(DEFAULT_TELECOM_SPEC, overrideJson);
  const parsed = TelecomSpecSchema.safeParse(merged);
  if (!parsed.success) {
    return {
      spec: DEFAULT_TELECOM_SPEC,
      parseError: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    };
  }
  return { spec: parsed.data, parseError: null };
}

/** Native file access; kept injectable so tests never touch a user's configuration. */
export interface TelecomSpecBridge {
  load: () => Promise<TauriTelecomSpecResponse>;
  preview: (rawYaml: string) => Promise<unknown>;
  save: (rawYaml: string, expectedYaml: string | null) => Promise<TauriTelecomSpecResponse>;
  reset: (expectedYaml: string | null) => Promise<TauriTelecomSpecResponse>;
}

function getBridge(): TelecomSpecBridge | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { tauriTelecomSpec?: TelecomSpecBridge }).tauriTelecomSpec ?? null;
}

function applyResponse(res: TauriTelecomSpecResponse, previous: TelecomSpec) {
  const { spec, parseError: schemaErr } = res.parseError
    ? { spec: DEFAULT_TELECOM_SPEC, parseError: res.parseError }
    : mergeSpec(res.overrideJson);
  return {
    spec: res.parseError || schemaErr ? previous : spec,
    overrideYaml: res.overrideYaml,
    filePath: res.filePath,
    hasOverride: res.hasOverride,
    parseError: res.parseError ?? schemaErr,
    loaded: true,
    loading: false,
    saving: false,
    error: null,
  };
}

/** Creates the spec state with serialized file operations and last-valid rule retention. */
export function createTelecomSpecStore(bridge: () => TelecomSpecBridge | null = getBridge) {
  // File operations run one at a time, so a background reload never races a save.
  let queue: Promise<unknown> = Promise.resolve();
  const serialized = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = queue.then(operation, operation);
    queue = next.catch(() => undefined);
    return next;
  };

  return create<TelecomSpecClientState>((set, get) => ({
    spec: DEFAULT_TELECOM_SPEC,
    overrideYaml: "",
    filePath: "",
    hasOverride: false,
    parseError: null,
    loaded: false,
    loading: false,
    saving: false,
    error: null,

    refresh: async () => {
      const api = bridge();
      if (!api || get().loading) return;
      await serialized(async () => {
        set({ loading: true });
        try {
          const res = await api.load();
          const current = get();
          if (
            current.loaded &&
            res.overrideYaml === current.overrideYaml &&
            res.hasOverride === current.hasOverride &&
            res.filePath === current.filePath &&
            !res.parseError
          ) {
            // Unchanged files must not invalidate analytics caches on every poll.
            set({ loading: false });
            return;
          }
          set(applyResponse(res, current.spec));
        } catch (err) {
          set({
            loading: false,
            error: err instanceof Error ? err.message : "Failed to load telecom spec",
          });
        }
      });
    },

    saveYaml: async (yaml, expectedYaml) => {
      const api = bridge();
      if (!api) {
        set({ error: "L'enregistrement de la spécification nécessite l'application de bureau." });
        return false;
      }
      return serialized(async () => {
        set({ loading: true, saving: true, error: null });
        try {
          const parsed = await api.preview(yaml);
          const validated = mergeSpec(parsed);
          if (validated.parseError) throw new Error(validated.parseError);
          const res = await api.save(yaml, expectedYaml);
          set(applyResponse(res, get().spec));
          return get().parseError === null;
        } catch (err) {
          set({
            loading: false,
            saving: false,
            error: err instanceof Error ? err.message : "Failed to save telecom spec YAML",
          });
          return false;
        }
      });
    },

    saveSpec: async (spec) => {
      const { hasOverride, overrideYaml } = get();
      return get().saveYaml(toSpecYaml(spec), hasOverride ? overrideYaml : null);
    },

    validateYaml: async (yaml) => {
      const api = bridge();
      if (!api) return null;
      try {
        return mergeSpec(await api.preview(yaml)).parseError;
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
    },

    reset: async (expectedYaml) => {
      const api = bridge();
      if (!api) return false;
      return serialized(async () => {
        set({ loading: true, saving: true, error: null });
        try {
          const res = await api.reset(expectedYaml);
          set(applyResponse(res, get().spec));
          return true;
        } catch (err) {
          set({
            loading: false,
            saving: false,
            error: err instanceof Error ? err.message : "Failed to reset telecom spec",
          });
          return false;
        }
      });
    },
  }));
}

export const useTelecomSpecStore = createTelecomSpecStore();

/** Reload manual edits (including atomic editor renames), with no overlapping reads. */
export function watchTelecomSpec(store = useTelecomSpecStore): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const poll = async () => {
    await store.getState().refresh();
    if (!stopped) timer = setTimeout(() => void poll(), 2_000);
  };
  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
