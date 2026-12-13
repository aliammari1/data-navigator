import { describe, expect, it, vi } from "vitest";
import type { SQLiteAnalyticsSnapshot } from "../src/domain/analytics-sqlite-snapshot";
import { telecomDatasetHost } from "../src/domain/host-ports";
import { useTelecomTimeStore } from "../src/domain/telecom-time-store";

let datasets: Array<{ id: string; viewName: string; tableName: string }> = [];
function setDatasets(
  next: Array<{ id: string; viewName: string; tableName: string; columns?: unknown[] }>,
) {
  datasets = next;
}
telecomDatasetHost.bind({
  getDatasetTableName: (id) => {
    const dataset = datasets.find((candidate) => candidate.id === id);
    return dataset?.viewName || dataset?.tableName;
  },
});

const { mockLoadSnapshot } = vi.hoisted(() => ({ mockLoadSnapshot: vi.fn() }));
vi.mock("../src/domain/analytics-sqlite-snapshot", () => ({
  loadAnalyticsSnapshotFromSQLite: (...args: unknown[]) => mockLoadSnapshot(...args),
}));

import {
  formatTelecomReportContext,
  loadTelecomReportContextForMoudir,
  publishTelecomReportContext,
} from "../src/domain/moudir-report-context";

function snapshot(tableName: string, totalTransactions: number): SQLiteAnalyticsSnapshot {
  return {
    tableName,
    fileName: `${tableName}.csv`,
    computedAt: 1_780_000_000_000,
    kpi: {
      totalTransactions,
      successCount: 75,
      declinedCount: 25,
      refundCount: 0,
      instanceCount: 0,
      submittedCount: 0,
      successRate: 75,
      totalAmount: 5000,
      avgAmount: 50,
      avgProcessingMs: 10,
      uniqueCustomers: 40,
      peakHour: 12,
      topErrorCode: "ERR",
    },
    canals: [
      {
        key: "bill_payment",
        label: "Bill payment",
        color: "blue",
        bgColor: "blue",
        borderColor: "blue",
        total: 60,
        success: 45,
        declined: 15,
        refund: 0,
        instance: 0,
        submitted: 0,
        amount: 3000,
        avgAmount: 50,
        successRate: 75,
        share: 60,
      },
    ],
    statusData: [{ status: "SUCCESS", count: 75, amount: 3750 }],
    hourly: [{ hour: 12, total: 50, success: 40, declined: 10, amount: 2500 }],
    operators: [],
    regions: [],
    rawStatuses: [{ rawCode: "00", count: 75, amount: 3750 }],
  };
}

describe("Moudir telecom report context", () => {
  it("uses report percentages directly and derives status share from the same total", () => {
    const text = formatTelecomReportContext(snapshot("telecom_a", 100));
    const report = JSON.parse(
      text.split("<telecom_report_context>\n")[1].split("\n</telecom_report_context>")[0],
    );
    expect(report.kpi.successRate).toBe(75);
    expect(report.statuses[0]).toMatchObject({ status: "SUCCESS", sharePercent: 75 });
    expect(report.canals[0]).toMatchObject({ successRatePercent: 75, sharePercent: 60 });
    expect(report.rawStatuses[0]).toMatchObject({ rawCode: "00", count: 75 });
    expect(text).not.toContain('"icon"');
  });

  it("includes the VFP cancellation split in report context", () => {
    const data = snapshot("telecom_vfp", 100);
    data.canals[0] = {
      ...data.canals[0],
      key: "voucher_for_payment",
      label: "Voucher For Payment",
      annulationGeneration: 3,
      annulationRedemption: 2,
    };
    const text = formatTelecomReportContext(data);
    expect(text).toContain('"annulationGeneration":3');
    expect(text).toContain('"annulationRedemption":2');
  });

  it("selects the report belonging to the active dataset, even with two report windows", async () => {
    setDatasets([
      { id: "ds-a", viewName: "telecom_a", tableName: "telecom_a", columns: [] },
      { id: "ds-b", viewName: "telecom_b", tableName: "telecom_b", columns: [] },
    ]);
    publishTelecomReportContext(snapshot("telecom_a", 100));
    publishTelecomReportContext(snapshot("telecom_b", 200));

    expect(await loadTelecomReportContextForMoudir("ds-a")).toContain('"totalTransactions":100');
    expect(await loadTelecomReportContextForMoudir("ds-b")).toContain('"totalTransactions":200');
    expect(await loadTelecomReportContextForMoudir(null)).toBeNull();
  });

  it("loads a previously saved report when no report window is open", async () => {
    setDatasets([
      { id: "ds-saved", viewName: "telecom_saved", tableName: "telecom_saved", columns: [] },
    ]);
    mockLoadSnapshot.mockResolvedValueOnce(snapshot("telecom_saved", 300));

    expect(await loadTelecomReportContextForMoudir("ds-saved")).toContain(
      '"totalTransactions":300',
    );
    expect(mockLoadSnapshot).toHaveBeenCalledWith("telecom_saved");
  });

  it("handles missing dataset, missing table name, and SQLite load failures", async () => {
    setDatasets([{ id: "ds-no-table", viewName: "", tableName: "", columns: [] }]);

    expect(await loadTelecomReportContextForMoudir("ds-missing")).toBeNull();
    expect(await loadTelecomReportContextForMoudir("ds-no-table")).toBeNull();

    setDatasets([{ id: "ds-err", viewName: "telecom_err", tableName: "telecom_err", columns: [] }]);
    mockLoadSnapshot.mockRejectedValueOnce(new Error("Disk error"));
    expect(await loadTelecomReportContextForMoudir("ds-err")).toBeNull();
  });

  it("compacts NaN and handles zero total transactions", () => {
    const s = snapshot("telecom_zero", 0);
    s.kpi.successRate = Number.NaN;
    const text = formatTelecomReportContext(s);
    expect(text).toContain('"successRate":0');
    expect(text).toContain('"sharePercent":0');
  });

  it("formats operators and regions in compact summary", () => {
    const s = snapshot("telecom_rich", 100);
    s.operators = [
      {
        operator: "Ooredoo",
        accountType: "source",
        total: 50,
        success: 40,
        amount: 2500,
        successRate: 80,
      },
    ];
    s.regions = [
      {
        region: "Tunis",
        total: 60,
        success: 50,
        amount: 3000,
      },
    ];
    const text = formatTelecomReportContext(s);
    expect(text).toContain('"operator":"Ooredoo"');
    expect(text).toContain('"region":"Tunis"');
  });

  it("never relabels a cached snapshot when the mutable UI period store changes", async () => {
    setDatasets([
      { id: "ds-frozen", viewName: "telecom_frozen", tableName: "telecom_frozen", columns: [] },
    ]);
    const frozen = snapshot("telecom_frozen", 420);
    frozen.provenance = {
      v: 1,
      reportId: "telecom_frozen",
      specFingerprint: "spec_fp_abc",
      datasetId: "ds-frozen",
      datasetGeneration: "gen_001",
      period: {
        start: "2026-04-01",
        end: "2026-04-02",
        timezone: "Africa/Tunis",
      },
      capturedAt: 1_780_000_000_000,
      population: "all-transactions",
      columnMappingHash: "col_hash_1",
      statusMappingHash: "status_hash_1",
    };
    publishTelecomReportContext(frozen);

    // Mutate global time store to a completely different date range after snapshot was captured.
    useTelecomTimeStore.setState({
      periodRange: { from: "2026-04-10", to: "2026-04-15" },
    });

    const text = await loadTelecomReportContextForMoudir("ds-frozen");
    expect(text).not.toBeNull();
    const report = JSON.parse(
      (text as string)
        .split("<telecom_report_context>\n")[1]
        .split("\n</telecom_report_context>")[0],
    );

    expect(report.provenanceStatus).toBe("verified");
    expect(report.activePeriod).toEqual({
      from: "2026-04-01",
      to: "2026-04-01",
      timezone: "Africa/Tunis",
      label: "1 avr. 2026",
    });
    expect(report.provenance.specFingerprint).toBe("spec_fp_abc");
    expect(report.provenance.datasetGeneration).toBe("gen_001");
  });

  it("marks legacy snapshots without provenance as legacy-historical and does not apply the mutable store period", async () => {
    setDatasets([
      { id: "ds-legacy", viewName: "telecom_legacy", tableName: "telecom_legacy", columns: [] },
    ]);
    useTelecomTimeStore.setState({
      periodRange: { from: "2026-05-01", to: "2026-05-07" },
    });
    mockLoadSnapshot.mockResolvedValueOnce(snapshot("telecom_legacy", 250));

    const text = await loadTelecomReportContextForMoudir("ds-legacy");
    expect(text).not.toBeNull();
    const report = JSON.parse(
      (text as string)
        .split("<telecom_report_context>\n")[1]
        .split("\n</telecom_report_context>")[0],
    );

    expect(report.provenanceStatus).toBe("legacy-historical");
    expect(report.activePeriod).toBeUndefined();
    expect(text).not.toContain("2026-05-01");
  });
});
