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
