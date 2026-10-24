import Papa from "papaparse";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { CANAL_CONFIG } from "@/features/telecom/lib/canal-config";
import { generateTelecomDeckBrief } from "@/features/telecom/lib/deck-ai";
import { computeAIInsights } from "@/features/telecom/lib/insights";
import { REVENUE_GROUPS } from "@/features/telecom/lib/revenue-groups";
import { SPEC_STATUS_CODES } from "@/features/telecom/lib/status-definitions";
import type * as Types from "@/features/telecom/types";
import { quoteIdent, runReadOnlyQuery } from "@/platform/duckdb/duckdb";
import { localFileExists, readLocalFile } from "@/platform/electron/electron-fs";

function matchCanalKey(channelName: string): Types.CanalKey {
  const norm = channelName.toLowerCase().trim();
  for (const [key, conf] of Object.entries(CANAL_CONFIG)) {
    if (
      norm === key.toLowerCase() ||
      norm === conf.label.toLowerCase() ||
      norm === conf.shortLabel.toLowerCase()
    ) {
      return key as Types.CanalKey;
    }
  }
  if (norm.includes("convergent")) return "voucher_convergent";
  if (norm.includes("transfer") || norm.includes("solde") || norm.includes("credit"))
    return "credit_transfer";
  if (
    norm.includes("voucher for payment") ||
    norm.includes("vfp") ||
    norm.includes("rédemption") ||
    norm.includes("remboursement")
  ) {
    return "voucher_for_payment";
  }
  if (norm.includes("sabba")) return "data_sabba";
  if (norm.includes("data") && (norm.includes("voucher") || norm.includes("evoucher"))) {
    return "data_evoucher";
  }
  if (norm.includes("fixe") && norm.includes("ttcash")) return "voice_fixed_ttcash";
  if (norm.includes("fixe") && norm.includes("voucher")) return "voice_fixed_voucher";
  if ((norm.includes("mob") || norm.includes("mobile")) && norm.includes("ttcash")) {
    return "voice_mobile_ttcash";
  }
  if ((norm.includes("mob") || norm.includes("mobile")) && norm.includes("voucher")) {
    return "voice_mobile_voucher";
  }
  if (
    norm.includes("facture") ||
    norm.includes("bill") ||
    norm.includes("borne") ||
    norm.includes("izipay") ||
    norm.includes("smt") ||
    norm.includes("endatao") ||
    norm.includes("atb") ||
    norm.includes("poste")
  ) {
    return "bill_payment";
  }
  return "bill_payment";
}

export interface MatchedDateFile {
  found: boolean;
  fileName?: string;
  filePath?: string;
  source: "root" | "dataset" | "desktop" | "catalog";
  content?: string;
  dataUrl?: string;
  viewName?: string;
  datasetId?: string;
  rows?: Record<string, unknown>[];
}

/**
 * Normalizes date input (e.g. "2026-03-01") to compact ("20260301") and variants.
 */
export function getDateVariants(dateStr: string): string[] {
  const clean = dateStr.trim();
  const compact = clean.replace(/[-/]/g, "");
  const parts = clean.split(/[-/]/);
  const variants = new Set<string>();
  if (clean) variants.add(clean);
  if (compact) variants.add(compact);
  if (parts.length === 3) {
    if (parts[0]?.length === 4) {
      // YYYY-MM-DD
      variants.add(`${parts[2]}/${parts[1]}/${parts[0]}`);
      variants.add(`${parts[2]}-${parts[1]}-${parts[0]}`);
      variants.add(`${parts[0]}-${parts[1]}-${parts[2]}`);
      variants.add(`${parts[0]}/${parts[1]}/${parts[2]}`);
      variants.add(`${parts[2]}${parts[1]}${parts[0]}`);
      variants.add(`${parts[0]}${parts[1]}${parts[2]}`);
    } else if (parts[2]?.length === 4) {
      // DD-MM-YYYY
      variants.add(`${parts[0]}/${parts[1]}/${parts[2]}`);
      variants.add(`${parts[0]}-${parts[1]}-${parts[2]}`);
      variants.add(`${parts[2]}-${parts[1]}-${parts[0]}`);
      variants.add(`${parts[2]}/${parts[1]}/${parts[0]}`);
      variants.add(`${parts[0]}${parts[1]}${parts[2]}`);
      variants.add(`${parts[2]}${parts[1]}${parts[0]}`);
    }
  }
  return Array.from(variants);
}

/**
 * Verifies if there is any file containing the selected date in its name.
 */
export async function verifyFileForDate(dateStr: string): Promise<MatchedDateFile> {
  const variants = getDateVariants(dateStr);
  if (!variants.length) return { found: false, source: "root" };

  // 1. Check known workspace root CSV files (e.g. DailyTransactions_20260301.csv)
  for (const v of variants) {
    const candidateName = `DailyTransactions_${v}.csv`;
    if (typeof window !== "undefined") {
      try {
        const exists = await localFileExists(candidateName);
        if (exists) {
          return {
            found: true,
            fileName: candidateName,
            filePath: candidateName,
            source: "root",
          };
        }
      } catch {
        // Ignore electron fs check failure
      }
    }
  }

  // 2. Check Desktop files in desktop store
  const desktopFiles = useDesktopStore.getState().desktopFiles;
  for (const file of desktopFiles) {
    for (const v of variants) {
      if (file.name.includes(v)) {
        return {
          found: true,
          fileName: file.name,
          filePath: file.path,
          dataUrl: file.dataUrl,
          source: "desktop",
        };
      }
    }
  }

  // 3. Check Datasets in data store
  const datasets = useDataStore.getState().datasets;
  for (const ds of datasets) {
    for (const v of variants) {
      if (
        ds.name.toLowerCase().includes(v.toLowerCase()) ||
        (ds.sourcePath && ds.sourcePath.toLowerCase().includes(v.toLowerCase())) ||
        (ds.viewName && ds.viewName.toLowerCase().includes(v.toLowerCase()))
      ) {
        return {
          found: true,
          fileName: ds.name,
          filePath: ds.sourcePath,
          viewName: ds.viewName || ds.tableName || ds.id,
          datasetId: ds.id,
          source: "dataset",
        };
      }
    }
  }

  // 4. Check Catalog exports in folders store
  const catalogExports = useFoldersStore.getState().catalogExports;
  for (const exp of catalogExports) {
    for (const v of variants) {
      if (exp.name.includes(v)) {
        return {
          found: true,
          fileName: exp.name,
          filePath: exp.path,
          source: "catalog",
        };
      }
    }
  }

  return { found: false, source: "root" };
}

/**
 * Loads CSV text for the matched file (from DuckDB, Electron FS, fetch, or dataUrl).
 */
async function loadCsvText(matched: MatchedDateFile): Promise<string> {
  if (matched.content) return matched.content;
  if (matched.dataUrl) {
    const base64 = matched.dataUrl.split(",")[1];
    if (base64) return atob(base64);
  }

  // 1. If dataset or viewName, query DuckDB directly to avoid untrusted filesystem path issues
  const targetView =
    matched.viewName || (matched.source === "dataset" ? matched.fileName : undefined);
  if (targetView) {
    try {
      const rows = await runReadOnlyQuery(`SELECT * FROM ${quoteIdent(targetView)}`);
      if (rows && rows.length > 0) {
        return Papa.unparse(rows);
      }
    } catch (err) {
      console.warn("DuckDB query in loadCsvText failed:", err);
    }
  }

  // 2. Try Electron FS if path is trusted
  if (matched.filePath) {
    try {
      const buffer = await readLocalFile(matched.filePath);
      return new TextDecoder().decode(buffer);
    } catch {
      // Untrusted path or reading error, fall through
    }
  }

  // 3. Try fetch for static assets
  if (matched.fileName && typeof window !== "undefined") {
    try {
      const resp = await fetch(`/${matched.fileName}`);
      if (resp.ok) return await resp.text();
    } catch {
      // Fall through
    }
  }

  // 4. Fallback search among registered datasets
  try {
    const datasets = useDataStore.getState().datasets;
    const ds = datasets.find(
      (d) =>
        d.name === matched.fileName ||
        d.sourcePath === matched.filePath ||
        d.id === matched.fileName ||
        d.tableName === matched.fileName ||
        d.viewName === matched.fileName,
    );
    if (ds && (ds.viewName || ds.tableName)) {
      const target = ds.viewName || ds.tableName;
      const rows = await runReadOnlyQuery(`SELECT * FROM ${quoteIdent(target)}`);
      if (rows && rows.length > 0) {
        return Papa.unparse(rows);
      }
    }
  } catch (err) {
    console.warn("Fallback dataset search failed:", err);
  }

  throw new Error(`Impossible de lire le contenu du fichier ${matched.fileName || "inconnu"}`);
}

export function bytesToDataUrl(bytes: Uint8Array, kind: string): string {
  const mime: Record<string, string> = {
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    pdf: "application/pdf",
  };
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${mime[kind] || "application/octet-stream"};base64,${btoa(binary)}`;
}

/**
 * Processes the matched date file and generates an executive report (docx, xlsx, pptx, or pdf)
 * matching the exact formatting of the Telecom Export Panel.
 */
export async function createDateReport({
  dateStr,
  kind,
  matchedFile,
}: {
  dateStr: string;
  kind: "docx" | "xlsx" | "pptx" | "pdf";
  matchedFile: MatchedDateFile;
}): Promise<{ bytes: ArrayBuffer; fileName: string; dataUrl: string }> {
  let rows: Record<string, any>[] = [];

  // Direct DuckDB query if view/dataset is present
  if (matchedFile.rows && matchedFile.rows.length > 0) {
    rows = matchedFile.rows;
  } else if (matchedFile.viewName || matchedFile.source === "dataset") {
    const target = matchedFile.viewName || matchedFile.fileName;
    if (target) {
      try {
        const variants = getDateVariants(dateStr);
        let queried = false;
        if (variants.length > 0) {
          const dateConditions = variants
            .map((v) => `CAST(TRANSACTION_DATE AS VARCHAR) LIKE '%${v}%'`)
            .join(" OR ");
          try {
            const dateFiltered = await runReadOnlyQuery(
              `SELECT * FROM ${quoteIdent(target)} WHERE ${dateConditions}`,
            );
            rows = dateFiltered ?? [];
            queried = true;
          } catch {
            // Field might have different name or view error, continue
          }
        }
        if (!queried) {
          rows = await runReadOnlyQuery(`SELECT * FROM ${quoteIdent(target)}`);
        }
      } catch (err) {
        console.warn("DuckDB query in createDateReport failed:", err);
      }
    }
  }

  if (rows.length === 0) {
    const csvText = await loadCsvText(matchedFile);
    const parsed = Papa.parse<Record<string, any>>(csvText, {
      header: true,
      skipEmptyLines: true,
    });
    rows = parsed.data;
  }

  // Case-insensitive field resolver
  const getVal = (r: Record<string, any>, ...keys: string[]): any => {
    const rKeys = Object.keys(r);
    for (const k of keys) {
      if (r[k] !== undefined && r[k] !== null && r[k] !== "") return r[k];
      const found = rKeys.find((rk) => rk.toLowerCase() === k.toLowerCase());
      if (found && r[found] !== undefined && r[found] !== null && r[found] !== "") return r[found];
    }
    return "";
  };

  // Filter for matching date if multi-day dataset
  const variants = getDateVariants(dateStr);
  const hasDateColumns = rows.some((r) =>
    Boolean(getVal(r, "TRANSACTION_DATE", "date", "date_time", "TRANSACTIONDATE")),
  );
  let targetRows = rows;
  if (variants.length > 0 && hasDateColumns) {
    targetRows = rows.filter((r) => {
      const dt = String(
        getVal(r, "TRANSACTION_DATE", "date", "date_time", "TRANSACTIONDATE") || "",
      );
      return variants.some((v) => dt.includes(v));
    });
  }

  // Compute analytics
  let totalAmount = 0;
  let successCount = 0;
  let declinedCount = 0;
  let instanceCount = 0;
  let refundCount = 0;
  let totalDurationMs = 0;
  let durationCount = 0;
  const errorMap = new Map<string, number>();
  const channelMap = new Map<
    string,
    {
      count: number;
      amount: number;
      success: number;
      declined: number;
      refund: number;
      instance: number;
      submitted: number;
    }
  >();
  const hourlyMap = new Map<
    number,
    { count: number; amount: number; success: number; declined: number }
  >();
  const operatorMap = new Map<string, { count: number; amount: number; success: number }>();
  const regionMap = new Map<string, { count: number; amount: number; success: number }>();
  const statusMap = new Map<string, { count: number; amount: number }>();
  const accounts = new Set<string>();

  for (const r of targetRows) {
    const rawAmt = getVal(
      r,
      "ORIGINAL_AMOUNT",
      "amount",
      "montant",
      "total_amount",
      "ORIGINALAMOUNT",
    );
    const amt =
      typeof rawAmt === "number"
        ? rawAmt
        : parseFloat(String(rawAmt || "0").replace(/,/g, ".")) || 0;
    const rawStatus = String(
      getVal(r, "TRANSACTION_STATUS", "status", "statut", "TRANSACTIONSTATUS") || "",
    )
      .toUpperCase()
      .trim();
    const ch = String(getVal(r, "CHANNEL", "canal", "channel_name", "channel") || "Autre").trim();
    const dt = String(getVal(r, "TRANSACTION_DATE", "date", "date_time", "TRANSACTIONDATE") || "");
    const acct = String(
      getVal(r, "ACCOUNT_ID", "account_id", "ACCOUNT_MSISDN", "msisdn", "account") || "",
    );
    if (acct) accounts.add(acct);

    const rawDuration = getVal(
      r,
      "PROCESSING_TIME_MS",
      "DURATION_MS",
      "PROC_MS",
      "PROCESSING_TIME",
      "DURATION",
    );
    const duration =
      typeof rawDuration === "number"
        ? rawDuration
        : parseFloat(String(rawDuration || "0").replace(/,/g, ".")) || 0;
    if (duration > 0) {
      totalDurationMs += duration;
      durationCount++;
    }

    totalAmount += amt;
    const isSuccess =
      SPEC_STATUS_CODES.success.includes(rawStatus) ||
      rawStatus.includes("SUCCESS") ||
      rawStatus.includes("SUCC") ||
      rawStatus === "REUSSI" ||
      rawStatus.startsWith("PST") ||
      rawStatus === "OK";
    const isDeclined =
      SPEC_STATUS_CODES.declined.includes(rawStatus) ||
      rawStatus.includes("DECLIN") ||
      rawStatus.includes("FAIL") ||
      rawStatus.includes("ECHEC") ||
      rawStatus.includes("REFUS") ||
      rawStatus.startsWith("DCL") ||
      rawStatus.startsWith("DCT") ||
      rawStatus.startsWith("DCA") ||
      rawStatus.startsWith("SDL") ||
      rawStatus.startsWith("PDL");
    const isRefund =
      SPEC_STATUS_CODES.refund.includes(rawStatus) ||
      rawStatus.includes("REFUND") ||
      rawStatus.includes("REMBOUR") ||
      rawStatus.includes("ANNUL") ||
      rawStatus.startsWith("RFD");

    if (isSuccess) {
      successCount++;
    } else if (isDeclined) {
      declinedCount++;
      const errCode = String(
        getVal(r, "REMARK", "ERROR_CODE", "ERR_CODE", "CODE_ERREUR", "REMARK_NAME", "ERROR") || "",
      ).trim();
      if (errCode) {
        errorMap.set(errCode, (errorMap.get(errCode) || 0) + 1);
      }
    } else if (isRefund) {
      refundCount++;
    } else {
      instanceCount++;
    }

    // Channel
    const chData = channelMap.get(ch) || {
      count: 0,
      amount: 0,
      success: 0,
      declined: 0,
      refund: 0,
      instance: 0,
      submitted: 0,
    };
    chData.count++;
    chData.amount += amt;
    chData.submitted++;
    if (isSuccess) {
      chData.success++;
    } else if (isDeclined) {
      chData.declined++;
    } else if (isRefund) {
      chData.refund++;
    } else {
      chData.instance++;
    }
    channelMap.set(ch, chData);

    // Operator
    const op = String(getVal(r, "SALES_PERSON", "operator", "operateur", "OPERATOR") || "").trim();
    if (op && op !== "null" && op !== "N/A" && op !== "-") {
      const opData = operatorMap.get(op) || { count: 0, amount: 0, success: 0 };
      opData.count++;
      opData.amount += amt;
      if (isSuccess) opData.success++;
      operatorMap.set(op, opData);
    }

    // Region
    const reg = String(getVal(r, "ACCOUNT_GROUP_ID", "region", "zone", "REGION") || "").trim();
    if (reg && reg !== "null" && reg !== "N/A" && reg !== "-") {
      const regData = regionMap.get(reg) || { count: 0, amount: 0, success: 0 };
      regData.count++;
      regData.amount += amt;
      if (isSuccess) regData.success++;
      regionMap.set(reg, regData);
    }

    // Hourly
    const hourMatch = dt.match(/\b(\d{1,2}):/);
    const hour = hourMatch ? parseInt(hourMatch[1] ?? "0", 10) : 12;
    const hData = hourlyMap.get(hour) || { count: 0, amount: 0, success: 0, declined: 0 };
    hData.count++;
    hData.amount += amt;
    if (isSuccess) {
      hData.success++;
    } else if (isDeclined) {
      hData.declined++;
    }
    hourlyMap.set(hour, hData);

    // Status
    const cleanStatus = isSuccess
      ? "SUCCESS"
      : isDeclined
        ? "DECLINED"
        : isRefund
          ? "REFUND"
          : "INSTANCE";
    const stData = statusMap.get(cleanStatus) || { count: 0, amount: 0 };
    stData.count++;
    stData.amount += amt;
    statusMap.set(cleanStatus, stData);
  }

  const totalTx = targetRows.length;
  const successRate = totalTx > 0 ? (successCount / totalTx) * 100 : 0;
  const avgAmount = totalTx > 0 ? totalAmount / totalTx : 0;
  const avgProcessingMs = durationCount > 0 ? Math.round(totalDurationMs / durationCount) : 0;

  let peakHour = 0;
  let peakCount = 0;
  for (const [h, val] of hourlyMap.entries()) {
    if (val.count > peakCount) {
      peakCount = val.count;
      peakHour = h;
    }
  }

  let topErrorCode = "-";
  let maxErrCount = 0;
  for (const [err, cnt] of errorMap.entries()) {
    if (cnt > maxErrCount) {
      maxErrCount = cnt;
      topErrorCode = err;
    }
  }

  const kpi: Types.KPISummary = {
    totalTransactions: totalTx,
    totalAmount,
    successCount,
    declinedCount,
    instanceCount,
    refundCount,
    submittedCount: totalTx,
    successRate,
    avgAmount,
    avgProcessingMs,
    uniqueCustomers: accounts.size || totalTx,
    peakHour,
    topErrorCode,
  };

  const kpiRows: [string, string | number][] = [
    ["Transactions Totales", totalTx],
    ["Taux de Réussite (%)", `${successRate.toFixed(1)}%`],
    ["Montant Total (TND)", totalAmount.toFixed(3)],
    ["Montant Moyen (TND)", avgAmount.toFixed(3)],
    ["Abonnés Uniques", accounts.size || totalTx],
    ["Heure de Pointe", `${peakHour}:00`],
    ["Transactions Réussies", successCount],
    ["Transactions Refusées", declinedCount],
    ["Transactions en Instance", instanceCount],
    ["Annulations", refundCount],
  ];

  // Canals
  const canals: Types.CanalSummary[] = Array.from(channelMap.entries()).map(([name, data]) => {
    const key = matchCanalKey(name);
    const conf = CANAL_CONFIG[key] ?? CANAL_CONFIG.bill_payment;
    return {
      key,
      label: name,
      icon: conf.icon ?? (() => null),
      color: conf.color,
      bgColor: conf.bg,
      borderColor: conf.border,
      total: data.count,
      success: data.success,
      declined: data.declined,
      refund: data.refund,
      instance: data.instance,
      submitted: data.submitted,
      amount: data.amount,
      successRate: data.count > 0 ? (data.success / data.count) * 100 : 0,
      avgAmount: data.count > 0 ? data.amount / data.count : 0,
      share: totalTx > 0 ? (data.count / totalTx) * 100 : 0,
    };
  });

  // Hourly
  const hourly: Types.HourlyRow[] = Array.from({ length: 24 }, (_, i) => {
    const data = hourlyMap.get(i) || { count: 0, amount: 0, success: 0, declined: 0 };
    return {
      hour: i,
      total: data.count,
      success: data.success,
      declined: data.declined,
      amount: data.amount,
    };
  });

  // Status
  const statusData: Types.StatusRow[] = Array.from(statusMap.entries()).map(([label, data]) => ({
    status: label,
    count: data.count,
    amount: data.amount,
  }));

  // Revenue Groups
  const revenueGroupRows = Object.entries(REVENUE_GROUPS).map(([group, { keys }]) => {
    const matching = canals.filter((c) => keys.includes(c.key));
    const total = matching.reduce((sum, c) => sum + c.total, 0);
    const success = matching.reduce((sum, c) => sum + c.success, 0);
    const amount = matching.reduce((sum, c) => sum + c.amount, 0);
    return {
      group,
      total,
      success,
      amount,
      successRate: total > 0 ? (success / total) * 100 : 0,
    };
  });

  const insights = computeAIInsights(kpi, canals, hourly, statusData);

  const deckBrief = await generateTelecomDeckBrief({
    reportDate: dateStr,
    fileName: matchedFile.fileName || `DailyTransactions_${dateStr}.csv`,
    kpi,
    canals,
    hourly,
    statusData,
    revenueGroups: revenueGroupRows,
    selectedKpis: kpiRows.map(([label, value]) => ({ label, value })),
  });

  const dateTrendMap = new Map<
    string,
    { total: number; success: number; declined: number; amount: number }
  >();
  for (const r of rows) {
    const rawDt = String(
      getVal(r, "TRANSACTION_DATE", "date", "date_time", "TRANSACTIONDATE") || "",
    ).trim();
    const dayKey = rawDt.slice(0, 10);
    if (dayKey) {
      const cur = dateTrendMap.get(dayKey) || { total: 0, success: 0, declined: 0, amount: 0 };
      cur.total++;
      const rawAmt = getVal(
        r,
        "ORIGINAL_AMOUNT",
        "amount",
        "montant",
        "total_amount",
        "ORIGINALAMOUNT",
      );
      const amt =
        typeof rawAmt === "number"
          ? rawAmt
          : parseFloat(String(rawAmt || "0").replace(/,/g, ".")) || 0;
      cur.amount += amt;
      const rawStatus = String(
        getVal(r, "TRANSACTION_STATUS", "status", "statut", "TRANSACTIONSTATUS") || "",
      )
        .toUpperCase()
        .trim();
      const isSuccess =
        SPEC_STATUS_CODES.success.includes(rawStatus) ||
        rawStatus.includes("SUCCESS") ||
        rawStatus.includes("SUCC") ||
        rawStatus === "REUSSI" ||
        rawStatus.startsWith("PST") ||
        rawStatus === "OK";
      if (isSuccess) {
        cur.success++;
      } else {
        cur.declined++;
      }
      dateTrendMap.set(dayKey, cur);
    }
  }

  const dailyTrend: Types.DailyTrendRow[] =
    dateTrendMap.size > 0
      ? Array.from(dateTrendMap.entries())
          .map(([day, d]) => ({
            day,
            total: d.total,
            success: d.success,
            declined: d.declined,
            amount: d.amount,
          }))
          .sort((a, b) => a.day.localeCompare(b.day))
      : [
          {
            day: dateStr,
            total: totalTx,
            success: successCount,
            declined: declinedCount,
            amount: totalAmount,
          },
        ];

  const operators: Types.OperatorRow[] = Array.from(operatorMap.entries())
    .map(([name, data]) => ({
      operator: name,
      accountType: "source" as const,
      total: data.count,
      success: data.success,
      amount: data.amount,
      successRate: data.count > 0 ? (data.success / data.count) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const regions: Types.RegionRow[] = Array.from(regionMap.entries())
    .map(([name, data]) => ({
      region: name,
      total: data.count,
      success: data.success,
      amount: data.amount,
    }))
    .sort((a, b) => b.total - a.total);

  const exportOptions = {
    kpi,
    kpiRows,
    reportDate: dateStr,
    fileName: matchedFile.fileName || `DailyTransactions_${dateStr}.csv`,
    deckBrief,
    insights,
    includeAssistantDataset: true,
    revenueGroupRows,
    hasOverviewSection: () => true,
    canals,
    includeCanalDataset: true,
    statusData,
    includeStatusDataset: true,
    operators,
    inclOperators: operators.length > 0,
    regions,
    inclRegions: regions.length > 0,
    hourly,
    includeHourlyDataset: true,
    dailyTrend,
    download: false,
  };

  let buffer: ArrayBuffer | undefined;
  if (kind === "xlsx") {
    const { exportTelecomExcel } = await import("@/features/telecom/export/excel-export");
    buffer = await exportTelecomExcel(exportOptions);
  } else if (kind === "docx") {
    const { exportTelecomDocx } = await import("@/features/telecom/export/docx-export");
    buffer = await exportTelecomDocx(exportOptions);
  } else if (kind === "pptx") {
    const { exportTelecomPptx } = await import("@/features/telecom/export/pptx-export");
    buffer = await exportTelecomPptx(exportOptions);
  } else if (kind === "pdf") {
    const { exportTelecomPdf } = await import("@/features/telecom/export/pdf-export");
    buffer = await exportTelecomPdf(exportOptions);
  }

  if (!buffer) {
    throw new Error(`La génération du rapport ${kind} a échoué.`);
  }

  const outFileName = `Rapport_Telecom_${dateStr}.${kind}`;
  const dataUrl = bytesToDataUrl(new Uint8Array(buffer), kind);

  return {
    bytes: buffer,
    fileName: outFileName,
    dataUrl,
  };
}
