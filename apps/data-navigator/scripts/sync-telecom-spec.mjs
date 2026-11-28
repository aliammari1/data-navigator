/**
 * Syncs `telecom-spec.config.yaml` (loaded via `c12`) into the browser-safe
 * `src/features/telecom/lib/telecom-spec-default.ts` module so every UI label,
 * SQL predicate, chart, export, and AI context updates from the single YAML file.
 *
 * Usage:
 *   pnpm --filter @dn/data-navigator run telecom:spec:sync
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "c12";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const outFile = join(root, "src/features/telecom/lib/telecom-spec-default.ts");

const { config: spec, configFile } = await loadConfig({
  name: "telecom-spec",
  cwd: root,
  configFile: "telecom-spec.config",
  dotenv: false,
  packageJson: false,
  rcFile: false,
  globalRc: false,
});

if (!spec || !spec.categories || !spec.dailyReport) {
  console.error("Failed to load telecom-spec.config.yaml via c12");
  process.exit(1);
}

const serialized = JSON.stringify(spec, null, 2);

const content = `// AUTO-GENERATED from \`telecom-spec.config.yaml\` via \`pnpm --filter @dn/data-navigator run telecom:spec:sync\`.
// Edit \`telecom-spec.config.yaml\` and re-run the sync script instead of editing this file by hand.

import type { TelecomSpec } from "@/features/telecom/lib/telecom-spec-schema";

export const DEFAULT_TELECOM_SPEC: TelecomSpec = ${serialized};

/**
 * Authoritative category display labels derived from \`telecom-spec.config.yaml\`.
 * Changing a category \`label\` in YAML updates every UI heading, chart, SQL group,
 * export, and Moudir AI prompt automatically.
 */
export const SPEC_CATEGORY_LABELS = {
  billPayment: DEFAULT_TELECOM_SPEC.categories.billPayment.label,
  creditTransfer: DEFAULT_TELECOM_SPEC.categories.creditTransfer.label,
  voucherForPayment: DEFAULT_TELECOM_SPEC.categories.voucherForPayment.label,
  voucherForRechargeManagement: DEFAULT_TELECOM_SPEC.categories.voucherForRechargeManagement.label,
  voucherForRechargeOverview:
    DEFAULT_TELECOM_SPEC.categories.voucherForRechargeManagement.overviewLabel,
  recharge: DEFAULT_TELECOM_SPEC.categories.recharge.label,
} as const;
`;

writeFileSync(outFile, content, "utf8");
console.log(`Synced ${configFile} (v${spec.version}) → ${outFile}`);
