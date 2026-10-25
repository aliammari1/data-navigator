import {
  SEMANTIC_STATUS_HINTS,
  SEMANTIC_STATUS_OPTIONS,
  STATUS_AUTO_SEMANTIC_BY_CODE,
  STATUS_PRESENTATION,
} from "@/features/telecom/lib/status-definitions";
import type { RawStatusRow, StatusMapping, StatusSemantic } from "@/features/telecom/types";

export function mergeStatusMappings(
  existing: StatusMapping[],
  additions: StatusMapping[],
): StatusMapping[] {
  const known = new Set(existing.map((mapping) => mapping.rawCode));
  return [...existing, ...additions.filter((mapping) => !known.has(mapping.rawCode))];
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

export function autoMapStatuses(
  rawStatuses: RawStatusRow[],
  mappings: StatusMapping[],
): StatusMapping[] {
  const known = new Set(mappings.map((mapping) => mapping.rawCode));
  const additions = rawStatuses
    .filter((status) => !known.has(status.rawCode))
    .map((status) => {
      const semantic = STATUS_AUTO_SEMANTIC_BY_CODE[status.rawCode] ?? "other";
      return buildStatusMapping(status.rawCode, STATUS_PRESENTATION[semantic].label, semantic);
    });
  return [...mappings, ...additions];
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

export function removeStatusMapping(mappings: StatusMapping[], code: string): StatusMapping[] {
  return mappings.filter((mapping) => mapping.rawCode !== code);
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
