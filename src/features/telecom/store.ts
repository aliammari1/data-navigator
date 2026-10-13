/**
 * Telecom column mapping helpers.
 *
 * Runtime analytics state lives in TanStack Query. UI persistence is handled in
 * use-telecom-ui without subscribing the report provider to an external store.
 */

import { create } from "zustand";
import { createJSONStorage, persist, subscribeWithSelector } from "zustand/middleware";
import { createDrizzleStorage } from "@/platform/storage/drizzle-storage";
import type { CanalRule, ColumnMapping, StatusMapping } from "./types";

export type { ColumnMapping };

export const DEFAULT_MAPPING: ColumnMapping = {
  transactionId: "TRANSACTION_ID",
  transactionDate: "TRANSACTION_DATE",
  transactionTime: "",
  canal: "CHANNEL",
  serviceCode: "SERVICE_CLASS_NAME",
  serviceName: "SERVICE_CLASS_NAME",
  transactionType: "BRAND_D",
  subscriberType: "",
  msisdn: "ACCOUNT_MSISDN",
  amount: "ORIGINAL_AMOUNT",
  status: "TRANSACTION_STATUS",
  errorCode: "REMARK",
  errorMessage: "REMARK",
  operator: "SALES_PERSON",
  region: "ACCOUNT_GROUP_ID",
  processingTimeMs: "",
  previousBalance: "BALANCE_BEFORE",
  newBalance: "BALANCE_AFTER",
  totalAmount: "ORIGINAL_AMOUNT",
  retryCount: "",
};

export function normalizeColumnMapping(mapping?: Partial<ColumnMapping> | null): ColumnMapping {
  const merged = {
    ...DEFAULT_MAPPING,
    ...(mapping ?? {}),
  };

  return {
    ...merged,

    // Critical fields must never become empty.
    transactionId: merged.transactionId || DEFAULT_MAPPING.transactionId,
    transactionDate: merged.transactionDate || DEFAULT_MAPPING.transactionDate,
    canal: merged.canal || DEFAULT_MAPPING.canal,
    serviceCode: merged.serviceCode || DEFAULT_MAPPING.serviceCode,
    serviceName: merged.serviceName || DEFAULT_MAPPING.serviceName,
    transactionType: merged.transactionType || DEFAULT_MAPPING.transactionType,
    msisdn: merged.msisdn || DEFAULT_MAPPING.msisdn,
    amount: merged.amount || DEFAULT_MAPPING.amount,
    status: merged.status || DEFAULT_MAPPING.status,
    errorCode: merged.errorCode || DEFAULT_MAPPING.errorCode,
    errorMessage: merged.errorMessage || DEFAULT_MAPPING.errorMessage,
    operator: merged.operator || DEFAULT_MAPPING.operator,
    region: merged.region || DEFAULT_MAPPING.region,
    previousBalance: merged.previousBalance || DEFAULT_MAPPING.previousBalance,
    newBalance: merged.newBalance || DEFAULT_MAPPING.newBalance,
    totalAmount: merged.totalAmount || DEFAULT_MAPPING.totalAmount,

    // Optional fields may remain empty.
    transactionTime: merged.transactionTime ?? "",
    subscriberType: merged.subscriberType ?? "",
    processingTimeMs: merged.processingTimeMs ?? "",
    retryCount: merged.retryCount ?? "",
  };
}

export function inferColumnMapping(
  availableColumns: readonly string[],
  baseMapping?: Partial<ColumnMapping> | null,
): ColumnMapping {
  if (!availableColumns || availableColumns.length === 0) {
    return normalizeColumnMapping(baseMapping);
  }

  const colMap = new Map<string, string>();
  for (const c of availableColumns) {
    if (typeof c === "string") {
      colMap.set(c.trim().toUpperCase(), c.trim());
    }
  }

  const find = (...candidates: string[]): string => {
    for (const cand of candidates) {
      const match = colMap.get(cand.toUpperCase());
      if (match) return match;
    }
    return "";
  };

  const detected: Partial<ColumnMapping> = {
    transactionId:
      find("TRANSACTION_ID", "TX_ID", "ID_TRANSACTION", "ID") || DEFAULT_MAPPING.transactionId,
    transactionDate:
      find("TRANSACTION_DATE", "TX_DATE", "DATE_TRANSACTION", "DATE") ||
      DEFAULT_MAPPING.transactionDate,
    transactionTime: find("TRANSACTION_TIME", "TX_TIME", "HEURE"),
    canal: find("CHANNEL", "CANAL") || DEFAULT_MAPPING.canal,
    serviceCode:
      find("SERVICE_CLASS_NAME", "SERVICE_CLASS_ID", "SERVICE_CODE", "SERVICE") ||
      DEFAULT_MAPPING.serviceCode,
    serviceName:
      find("SERVICE_CLASS_NAME", "SERVICE_NAME", "NOM_SERVICE") || DEFAULT_MAPPING.serviceName,
    transactionType:
      find("BRAND_D", "BRAND_NAME", "TRANSACTION_TYPE", "TYPE") || DEFAULT_MAPPING.transactionType,
    subscriberType: find("SUBSCRIBER_TYPE", "TYPE_ABONNE"),
    // Prioritize CUSTOMER_MSISDN (the real end-user subscriber) over ACCOUNT_MSISDN (distributor/merchant account)
    msisdn:
      find("CUSTOMER_MSISDN", "ACCOUNT_MSISDN", "MSISDN", "PHONE", "ACCOUNT_ID") ||
      DEFAULT_MAPPING.msisdn,
    amount: find("ORIGINAL_AMOUNT", "AMOUNT", "MONTANT", "TOTAL_AMOUNT") || DEFAULT_MAPPING.amount,
    status: find("TRANSACTION_STATUS", "STATUS", "STATUT") || DEFAULT_MAPPING.status,
    errorCode: find("REMARK", "ERROR_CODE", "ERR_CODE", "CODE_ERREUR") || DEFAULT_MAPPING.errorCode,
    errorMessage:
      find("REMARK", "ERROR_MESSAGE", "ERR_MSG", "MESSAGE_ERREUR") || DEFAULT_MAPPING.errorMessage,
    operator: find("SALES_PERSON", "OPERATOR", "OPERATEUR") || DEFAULT_MAPPING.operator,
    region: find("ACCOUNT_GROUP_ID", "REGION", "ZONE") || DEFAULT_MAPPING.region,
    previousBalance: find("BALANCE_BEFORE", "SOLDE_AVANT") || DEFAULT_MAPPING.previousBalance,
    newBalance: find("BALANCE_AFTER", "SOLDE_APRES") || DEFAULT_MAPPING.newBalance,
    totalAmount: find("ORIGINAL_AMOUNT", "TOTAL_AMOUNT", "MONTANT") || DEFAULT_MAPPING.totalAmount,
    retryCount: find("RETRY_COUNT", "NB_TENTATIVES"),
  };

  const procCol = find("PROCESSING_TIME_MS", "DURATION_MS", "PROC_MS", "PROCESSING_TIME");
  if (procCol) {
    detected.processingTimeMs = procCol;
  } else {
    const reqDate = find("REQUEST_DATE", "DATE_DEMANDE");
    const appDate = find("APPROVE_DATE", "DATE_VALIDATION", "DATE_CONFIRMATION");
    if (reqDate && appDate) {
      detected.processingTimeMs = `DATEDIFF('millisecond', COALESCE(TRY_CAST("${reqDate}" AS TIMESTAMP), TRY_STRPTIME(CAST("${reqDate}" AS VARCHAR), '%d/%m/%Y %H:%M:%S'), TRY_STRPTIME(CAST("${reqDate}" AS VARCHAR), '%Y-%m-%d %H:%M:%S')), COALESCE(TRY_CAST("${appDate}" AS TIMESTAMP), TRY_STRPTIME(CAST("${appDate}" AS VARCHAR), '%d/%m/%Y %H:%M:%S'), TRY_STRPTIME(CAST("${appDate}" AS VARCHAR), '%Y-%m-%d %H:%M:%S')))`;
    } else {
      detected.processingTimeMs = "";
    }
  }

  return normalizeColumnMapping({
    ...detected,
    ...(baseMapping ?? {}),
  });
}

interface TelecomStore {
  columnMapping: ColumnMapping;
  statusMapping: StatusMapping[];
  canalRules: CanalRule[];
  fileName: string;
  reportDate: string;
  commandOpen: boolean;
  setColumnMapping: (m: ColumnMapping) => void;
  setStatusMapping: (sm: StatusMapping[]) => void;
  setCanalRules: (rules: CanalRule[]) => void;
  upsertCanalRule: (rule: CanalRule) => void;
  removeCanalRule: (id: string) => void;
  setFileName: (name: string) => void;
  setReportDate: (date: string) => void;
  setCommandOpen: (v: boolean) => void;
  resetSession: () => void;
}

type PersistedTelecomStore = Partial<TelecomStore> & {
  columnMapping?: Partial<ColumnMapping>;
};

export const useTelecomStore = create<TelecomStore>()(
  persist(
    subscribeWithSelector((set) => ({
      columnMapping: DEFAULT_MAPPING,
      statusMapping: [],
      canalRules: [],
      fileName: "",
      reportDate: "",
      commandOpen: false,

      setColumnMapping: (columnMapping) =>
        set({
          columnMapping: normalizeColumnMapping(columnMapping),
        }),

      setStatusMapping: (statusMapping) => set({ statusMapping }),

      setCanalRules: (canalRules) => set({ canalRules }),

      upsertCanalRule: (rule) =>
        set((s) => {
          const existingIndex = s.canalRules.findIndex((r) => r.id === rule.id);
          if (existingIndex >= 0) {
            const next = s.canalRules.slice();
            next[existingIndex] = rule;
            return { canalRules: next };
          }
          return { canalRules: [...s.canalRules, rule] };
        }),

      removeCanalRule: (id) =>
        set((s) => ({
          canalRules: s.canalRules.filter((r) => r.id !== id),
        })),

      setFileName: (fileName) => set({ fileName }),

      setReportDate: (reportDate) => set({ reportDate }),

      setCommandOpen: (commandOpen) => set({ commandOpen }),

      resetSession: () =>
        set({
          fileName: "",
          reportDate: "",
          columnMapping: DEFAULT_MAPPING,
          statusMapping: [],
          canalRules: [],
        }),
    })),
    {
      name: "telecom-session-v1",
      storage: createJSONStorage(() => createDrizzleStorage({ namespace: "store" })),

      partialize: (s) => ({
        columnMapping: normalizeColumnMapping(s.columnMapping),
        statusMapping: s.statusMapping,
        canalRules: s.canalRules,
        fileName: s.fileName,
        reportDate: s.reportDate,
      }),

      merge: (persistedState, currentState) => {
        const persisted = persistedState as PersistedTelecomStore | undefined;

        return {
          ...currentState,
          ...(persisted ?? {}),
          columnMapping: normalizeColumnMapping(persisted?.columnMapping),
          commandOpen: false,
        };
      },
    },
  ),
);
