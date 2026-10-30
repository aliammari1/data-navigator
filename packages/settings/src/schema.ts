import { z } from "zod";

export const AccentColorSchema = z.enum([
  "blue",
  "indigo",
  "violet",
  "cyan",
  "emerald",
  "amber",
  "rose",
]);
export type AccentColorValue = z.infer<typeof AccentColorSchema>;

export const DensityModeSchema = z.enum(["compact", "comfortable", "spacious"]);
export type DensityModeValue = z.infer<typeof DensityModeSchema>;

export const ThemeSchema = z.enum(["light", "dark", "system"]);
export type ThemeValue = z.infer<typeof ThemeSchema>;

interface NumericFieldSpec {
  schema: z.ZodType<number>;
  fallback: number;
}

export const NumericFields = {
  defaultRowLimit: {
    schema: z.coerce.number().int().min(100).max(1_000_000),
    fallback: 10_000,
  },
  autoRefreshInterval: {
    schema: z.coerce.number().int().min(0).max(3600),
    fallback: 0,
  },
  duckdbWorkers: {
    schema: z.coerce.number().int().min(1).max(8),
    fallback: 4,
  },
  maxMemoryMB: {
    schema: z.coerce.number().int().min(256).max(4096),
    fallback: 512,
  },
  virtualizeThreshold: {
    schema: z.coerce.number().int().min(50).max(5000),
    fallback: 500,
  },
} satisfies Record<string, NumericFieldSpec>;

export type NumericFieldName = keyof typeof NumericFields;

export function clampNumericSetting(field: NumericFieldName, raw: string | number): number {
  const { schema, fallback } = NumericFields[field];
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : fallback;
}

export function parseNumericSetting(
  field: NumericFieldName,
  raw: string | number,
): { success: true; value: number } | { success: false } {
  const parsed = NumericFields[field].schema.safeParse(raw);
  return parsed.success ? { success: true, value: parsed.data } : { success: false };
}

const NullDisplaySchema = z.string().max(8);

export function parseNullDisplay(
  raw: string,
): { success: true; value: string } | { success: false } {
  const parsed = NullDisplaySchema.safeParse(raw);
  return parsed.success ? { success: true, value: parsed.data } : { success: false };
}

/** The known settings payload fields; unknown future fields remain valid. */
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

export const SettingsExportEnvelopeSchema = z
  .object({ settings: z.record(z.string(), z.unknown()).optional() })
  .passthrough();

export type SettingsExportEnvelope = z.infer<typeof SettingsExportEnvelopeSchema>;
