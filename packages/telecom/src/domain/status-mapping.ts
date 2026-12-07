import {
  DEFAULT_STATUS_MAPPINGS,
  SEMANTIC_STATUS_HINTS,
  SEMANTIC_STATUS_OPTIONS,
  STATUS_PRESENTATION,
} from "./status-definitions";
import type { RawStatusRow, StatusMapping, StatusSemantic } from "./types";

export function mergeStatusMappings(
  existing: StatusMapping[],
  additions: StatusMapping[],
): StatusMapping[] {
  const known = new Set(existing.map((mapping) => mapping.rawCode));
  return [...existing, ...additions.filter((mapping) => !known.has(mapping.rawCode))];
}

/**
 * Effective status mapping: every code the active spec classifies, plus the
 * session's own mappings for codes outside the spec. The spec always wins.
 */
export function withSpecStatusMappings(session: StatusMapping[]): StatusMapping[] {
  const specCodes = new Set(DEFAULT_STATUS_MAPPINGS.map((mapping) => mapping.rawCode));
  const extras = session.filter((mapping) => !specCodes.has(mapping.rawCode));
  return extras.length === 0 ? DEFAULT_STATUS_MAPPINGS : [...DEFAULT_STATUS_MAPPINGS, ...extras];
}

export function hasUnmappedStatuses(
  rawStatuses: RawStatusRow[],
  mappings: StatusMapping[],
): boolean {
  const known = new Set(mappings.map((mapping) => mapping.rawCode));
  return rawStatuses.some((status) => !known.has(status.rawCode));
}

export function pendingStatusKey(pending: StatusMapping[]): string {
  return pending
    .map((mapping) => mapping.rawCode)
    .sort()
    .join("\0");
}

export function emptyStatusAssignments(
  pending: StatusMapping[],
): Record<string, StatusSemantic | ""> {
  return Object.fromEntries(pending.map((mapping) => [mapping.rawCode, ""]));
}

export function getUnknownStatusView(
  pending: StatusMapping[],
  rawStatuses: RawStatusRow[],
  assignments: Record<string, StatusSemantic | "">,
) {
  const countByCode = new Map(rawStatuses.map((status) => [status.rawCode, status.count]));
  const sortedPending = [...pending].sort(
    (a, b) => (countByCode.get(b.rawCode) ?? 0) - (countByCode.get(a.rawCode) ?? 0),
  );
  const totalVolume = rawStatuses.reduce((sum, status) => sum + status.count, 0);
  const unassigned = sortedPending.filter((mapping) => !assignments[mapping.rawCode]).length;

  return {
    rows: sortedPending.map((mapping) => ({
      mapping,
      count: countByCode.get(mapping.rawCode) ?? 0,
      percentage:
        totalVolume > 0 ? ((countByCode.get(mapping.rawCode) ?? 0) / totalVolume) * 100 : 0,
    })),
    totalVolume,
    unassigned,
    doneCount: sortedPending.length - unassigned,
    progress: sortedPending.length
      ? ((sortedPending.length - unassigned) / sortedPending.length) * 100
      : 0,
    canConfirm: unassigned === 0,
  };
}

export function confirmStatusAssignments(
  pending: StatusMapping[],
  assignments: Record<string, StatusSemantic | "">,
): StatusMapping[] {
  return pending.map((mapping) => {
    const semantic = assignments[mapping.rawCode] || "other";
    const presentation = STATUS_PRESENTATION[semantic];
    return {
      rawCode: mapping.rawCode,
      label: presentation.label,
      semantic,
      color: presentation.color,
      badgeClass: presentation.badgeClass,
    };
  });
}

export function getStatusConfigView(rawStatuses: RawStatusRow[], mappings: StatusMapping[]) {
  const mappedByCode = new Map(mappings.map((mapping) => [mapping.rawCode, mapping]));
  const totalVolume = rawStatuses.reduce((sum, status) => sum + status.count, 0);
  const rows = rawStatuses.map((status) => {
    const percentage = totalVolume > 0 ? (status.count / totalVolume) * 100 : 0;
    return {
      status,
      mapping: mappedByCode.get(status.rawCode),
      percentage,
      barWidth: Math.min(Math.max(percentage, 0), 100),
    };
  });

  return {
    rows,
    detectedCount: rawStatuses.length,
    mappedCount: mappings.length,
    unmappedCount: rows.filter((row) => !row.mapping).length,
  };
}

export function buildStatusMapping(
  code: string,
  label: string,
  semantic: StatusSemantic,
): StatusMapping {
  const presentation = STATUS_PRESENTATION[semantic];
  return {
    rawCode: code,
    label: label || code,
    semantic,
    color: presentation.color,
    badgeClass: presentation.badgeClass,
  };
}

export function upsertStatusMapping(
  mappings: StatusMapping[],
  code: string,
  label: string,
  semantic: StatusSemantic,
): StatusMapping[] {
  return [
    ...mappings.filter((mapping) => mapping.rawCode !== code),
    buildStatusMapping(code, label, semantic),
  ];
}

export function filterSemanticStatusOptions(search: string) {
  const q = search.trim().toLowerCase();
  if (!q) return SEMANTIC_STATUS_OPTIONS;
  return SEMANTIC_STATUS_OPTIONS.filter(
    (opt) =>
      opt.label.toLowerCase().includes(q) ||
      opt.value.includes(q) ||
      SEMANTIC_STATUS_HINTS[opt.value].toLowerCase().includes(q),
  );
}
