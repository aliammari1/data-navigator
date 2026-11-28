import { loadConfig, watchConfig } from "c12";
import { DEFAULT_TELECOM_SPEC } from "@/features/telecom/lib/telecom-spec-default";
import { type TelecomSpec, TelecomSpecSchema } from "@/features/telecom/lib/telecom-spec-schema";
import { resolveAppRootDir } from "@/server/dev-data-dir";

export interface LoadedTelecomSpec {
  spec: TelecomSpec;
  configFile: string | undefined;
  layers: number;
}

export interface TelecomSpecLoaderOptions {
  /** Directory to search for `telecom-spec.config.{yaml,yml,json,ts}` (defaults to app root). */
  cwd?: string;
  /** Optional explicit config file path (e.g. a user override in Electron `userData`). */
  configFile?: string;
}

/**
 * Deep-merge config layers where arrays replace rather than concatenate
 * (unlike `defu`'s default behavior, which would duplicate channel/status entries).
 */
function mergeSpecLayers<T>(...layers: Array<Record<string, unknown> | null | undefined>): T {
  const result: Record<string, unknown> = {};
  for (const layer of layers) {
    if (!layer || typeof layer !== "object") continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined) continue;
      const prev = result[key];
      if (
        prev !== null &&
        typeof prev === "object" &&
        !Array.isArray(prev) &&
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
      ) {
        result[key] = mergeSpecLayers(
          prev as Record<string, unknown>,
          value as Record<string, unknown>,
        );
      } else {
        result[key] = value;
      }
    }
  }
  return result as T;
}

/**
 * Load and Zod-validate the Tunisie Télécom specification via `c12`.
 * Supports `.yaml`, `.yml`, `.json`, `.toml`, and layered `extends` overrides.
 */
export async function loadTelecomSpecConfig(
  options: TelecomSpecLoaderOptions = {},
): Promise<LoadedTelecomSpec> {
  const cwd = options.cwd ?? resolveAppRootDir();
  const loaded = await loadConfig<TelecomSpec>({
    name: "telecom-spec",
    cwd,
    configFile: options.configFile ?? "telecom-spec.config",
    defaultConfig: DEFAULT_TELECOM_SPEC,
    merger: (...configs) => mergeSpecLayers(...configs.reverse()),
    dotenv: false,
    packageJson: false,
    rcFile: false,
    globalRc: false,
  });

  const spec = TelecomSpecSchema.parse(loaded.config);
  return {
    spec,
    configFile: loaded.configFile,
    layers: loaded.layers?.length ?? 0,
  };
}

/**
 * Watch `telecom-spec.config.yaml` (and any `extends` layers) for live reloads via `c12`.
 */
export async function watchTelecomSpecConfig(
  onUpdate: (spec: TelecomSpec) => void,
  options: TelecomSpecLoaderOptions = {},
) {
  const cwd = options.cwd ?? resolveAppRootDir();
  return watchConfig<TelecomSpec>({
    name: "telecom-spec",
    cwd,
    configFile: options.configFile ?? "telecom-spec.config",
    defaultConfig: DEFAULT_TELECOM_SPEC,
    merger: (...configs) => mergeSpecLayers(...configs.reverse()),
    dotenv: false,
    packageJson: false,
    rcFile: false,
    globalRc: false,
    onUpdate({ newConfig }) {
      const parsed = TelecomSpecSchema.safeParse(newConfig.config);
      if (parsed.success) {
        onUpdate(parsed.data);
      }
    },
  });
}
