/** Settings validation is owned by @dn/settings; this path preserves existing app imports. */

export type {
  AccentColorValue,
  DensityModeValue,
  NumericFieldName,
  SettingsBackup,
  SettingsExportEnvelope,
  ThemeValue,
} from "@dn/settings";
export {
  AccentColorSchema,
  clampNumericSetting,
  DensityModeSchema,
  NumericFields,
  parseNullDisplay,
  parseNumericSetting,
  SettingsBackupSchema,
  SettingsExportEnvelopeSchema,
  ThemeSchema,
} from "@dn/settings";
