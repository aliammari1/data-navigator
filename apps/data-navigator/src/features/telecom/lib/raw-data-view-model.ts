import type * as Types from "@/features/telecom/types";

export function uniqueFieldValues<T>(rows: T[], pick: (row: T) => string): string[] {
  return [...new Set(rows.map(pick))];
}

/** Column order for the raw transaction grid (mapping-driven). */
export function rawDataGridDisplayCols(m: Types.ColumnMapping, rows: Types.RawRow[]): string[] {
  if (rows.length === 0) return [];
  const all = Object.keys(rows[0]);
  const priority = [
    m.transactionDate,
    m.transactionTime,
    m.msisdn,
    m.canal,
    m.serviceName,
    m.transactionType,
    m.amount,
    m.status,
    m.errorCode,
    m.operator,
    m.region,
  ];
  return [
    ...priority.filter((c) => all.includes(c)),
    ...all.filter((c) => !priority.includes(c)),
  ].slice(0, 13);
}
