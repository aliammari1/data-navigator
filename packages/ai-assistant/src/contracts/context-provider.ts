export interface TableColumnDef {
  name: string;
  type: string;
  nullable?: boolean;
}

export interface TableSchema {
  name: string;
  columns: TableColumnDef[];
  rowCount?: number;
}

export interface DataContextProvider {
  getAvailableTables(): Promise<TableSchema[]>;
  querySummary?(tableName: string): Promise<Record<string, unknown>>;
}
