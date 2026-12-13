import { STATUS_PRESENTATION } from "./status-definitions";
import type { TelecomSpec } from "./telecom-spec-schema";
import type { StatusMapping, StatusSemantic } from "./types";

type StatusBucketKey = keyof TelecomSpec["dailyReport"]["statuses"];

/** One status list of the spec (§1 Daily report), with the report category it feeds. */
export interface StatusBucket {
  key: StatusBucketKey;
  /** Name used in the specification document. */
  specName: string;
  label: string;
  semantic: StatusSemantic;
}

/** The spec status lists, in report order. */
export const STATUS_BUCKETS: readonly StatusBucket[] = [
  {
    key: "success",
    specName: "SUCCESS",
    label: STATUS_PRESENTATION.success.label,
    semantic: "success",
  },
  {
    key: "declined",
    specName: "DECLINED",
    label: STATUS_PRESENTATION.declined.label,
    semantic: "declined",
  },
  {
    key: "refund",
    specName: "REFUND",
    label: STATUS_PRESENTATION.refund.label,
    semantic: "refund",
  },
  {
    key: "hold",
    specName: "HOLD",
    label: `${STATUS_PRESENTATION.instance.label} · Hold`,
    semantic: "instance",
  },
  {
    key: "doubt",
    specName: "DOUBT",
    label: `${STATUS_PRESENTATION.instance.label} · Doubt`,
    semantic: "instance",
  },
  {
    key: "submitted",
    specName: "SUBMITTED",
    label: STATUS_PRESENTATION.submitted.label,
    semantic: "submitted",
  },
];

/** Returns the spec status list that holds `code`, if any. */
export function statusBucketOf(spec: TelecomSpec, code: string): StatusBucket | undefined {
  return STATUS_BUCKETS.find((bucket) => spec.dailyReport.statuses[bucket.key].includes(code));
}

/** Picks the spec status list a report category is written to; instance codes go to HOLD. */
export function statusBucketForSemantic(semantic: StatusSemantic): StatusBucket | undefined {
  return STATUS_BUCKETS.find((bucket) => bucket.semantic === semantic);
}

/**
 * Moves `code` into the `target` status list of a copy of `spec`, or out of the
 * spec when `target` is null. Fails when that would leave a list empty, which the
 * spec schema forbids.
 */
export function moveStatusCode(
  spec: TelecomSpec,
  code: string,
  target: StatusBucketKey | null,
): { spec: TelecomSpec; error: null } | { spec: null; error: string } {
  const next = structuredClone(spec);
  const statuses = next.dailyReport.statuses;
  for (const bucket of STATUS_BUCKETS) {
    if (bucket.key === target) {
      continue;
    }
    const kept = statuses[bucket.key].filter((value) => value !== code);
    if (kept.length === 0) {
      return {
        spec: null,
        error: `La liste ${bucket.specName} doit garder au moins un code.`,
      };
    }
    statuses[bucket.key] = kept;
  }
  if (target && !statuses[target].includes(code)) {
    statuses[target] = [...statuses[target], code];
  }
  return { spec: next, error: null };
}

/**
 * Adds confirmed status mappings to the matching spec lists of a copy of `spec`.
 * Mappings with no spec list (category "other") are returned in `outside`.
 */
export function addStatusMappingsToSpec(
  spec: TelecomSpec,
  mappings: readonly StatusMapping[],
): { spec: TelecomSpec; outside: StatusMapping[] } {
  let next = spec;
  const outside: StatusMapping[] = [];
  for (const mapping of mappings) {
    const bucket = statusBucketForSemantic(mapping.semantic);
    const moved = bucket ? moveStatusCode(next, mapping.rawCode, bucket.key).spec : null;
    if (moved) {
      next = moved;
    } else {
      outside.push(mapping);
    }
  }
  return { spec: next, outside };
}
