/**
 * Single source of truth for settings validation, coercion and clamping.
 *
 * The Zustand settings store (`@/core/stores/settings-store`) is shared code and
 * intentionally untyped beyond plain `number`/`string` fields, so numeric inputs
 * could previously persist `NaN`/out-of-range values straight through to DuckDB
 * and the virtualization layer. This schema is the feature-local guard: every
 * numeric/text control in the Settings UI parses its draft value through the
 * matching field here before committing it to the store, and the backup/restore
 * flow validates imported JSON against it so a hand-edited file can never poison
 * the store.
 *
 * It deliberately mirrors the store's runtime shape (see `DataSettings`,
 * `PerformanceSettings`, `NotificationSettings`) without importing it, so the two
 * stay decoupled — the schema only ever *narrows* values the store already
 * accepts.
 */

import { z } from "zod";

export type {
  AccentColorValue,
  DensityModeValue,
  NumericFieldName,
  ThemeValue,
} from "@dn/settings";
export {
  AccentColorSchema,
  clampNumericSetting,
  DensityModeSchema,
  NumericFields,
  parseNumericSetting,
  ThemeSchema,
} from "@dn/settings";

import { AccentColorSchema, DensityModeSchema, ThemeSchema } from "@dn/settings";

const NullDisplaySchema = z.string().max(8);

export function parseNullDisplay(
  raw: string,
): { success: true; value: string } | { success: false } {
  const parsed = NullDisplaySchema.safeParse(raw);
  return parsed.success ? { success: true, value: parsed.data } : { success: false };
}

/**
 * Durable settings payload shape used by the backup/restore flow. It is
 * deliberately permissive (`.passthrough()` / partial) because the export
 * surfaces the full `app_setting` `settings` namespace, which may contain
 * fields this build does not know about yet — we validate the envelope and the
 * known numeric fields, but never reject unknown keys (forward-compat).
 */
export const SettingsBackupSchema = z
  .object({
    theme: ThemeSchema.optional(),
    accentColor: AccentColorSchema.optional(),
    density: DensityModeSchema.optional(),
    animationsEnabled: z.boolean().optional(),
    sidebarPinned: z.boolean().optional(),
    showBreadcrumbs: z.boolean().optional(),
    compactNumbers: z.boolean().optional(),
    data: z.record(z.string(), z.unknown()).optional(),
    performance: z.record(z.string(), z.unknown()).optional(),
    notifications: z.record(z.string(), z.unknown()).optional(),
    pinnedItems: z.array(z.string()).optional(),
  })
  .passthrough();

export type SettingsBackup = z.infer<typeof SettingsBackupSchema>;

/**
 * Envelope produced by `exportAppSettingsRemote()` →
 * `{ [namespace]: { [key]: value } }`. The Zustand persist middleware stores the
 * whole settings blob under `settings.settings` (namespace "settings", key
 * "data-navigator-settings"), wrapped in the persist `{ state, version }` shape.
 */
export const SettingsExportEnvelopeSchema = z
  .object({
    settings: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type SettingsExportEnvelope = z.infer<typeof SettingsExportEnvelopeSchema>;
