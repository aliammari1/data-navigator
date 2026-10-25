export type SortDir = "asc" | "desc";

export interface ColumnMapping {
  transactionId: string;
  transactionDate: string;
  transactionTime: string;
  canal: string;
  serviceCode: string;
  serviceName: string;
  transactionType: string;
  subscriberType: string;
  msisdn: string;
  amount: string;
  status: string;
  errorCode: string;
  errorMessage: string;
  operator: string;
  region: string;
  processingTimeMs: string;
  previousBalance: string;
  newBalance: string;
  totalAmount: string;
  retryCount: string;
}

export interface KPISummary {
  totalTransactions: number;
  successCount: number;
  declinedCount: number;
  refundCount: number;
  instanceCount: number;
  submittedCount: number;
  successRate: number;
  totalAmount: number;
  avgAmount: number;
  avgProcessingMs: number;
  uniqueCustomers: number;
  peakHour: number;
}
