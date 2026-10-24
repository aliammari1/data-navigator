import { buildDefaultCanalRules } from "@/features/telecom/lib/canal-rules-from-engine";
import type { CanalRule } from "@/features/telecom/types";

/** PFE channel rules mirrored from `report-engine` / `CHANNEL_REGISTRY` for the config UI. */
export const ALL_CANAL_RULES: CanalRule[] = buildDefaultCanalRules();
