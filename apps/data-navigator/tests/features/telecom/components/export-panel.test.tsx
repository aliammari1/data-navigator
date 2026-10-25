import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExportPanel } from "@/features/telecom/components/export-panel";
import type { KPISummary } from "@/features/telecom/types";

const exportDocx = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/features/telecom/export/docx-export", () => ({ exportTelecomDocx: exportDocx }));
vi.mock("@/features/telecom/lib/deck-ai", () => ({ generateTelecomDeckBrief: async () => null }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

vi.mock("@/platform/ai/provider", () => ({
  useAI: () => ({ generateStructured: vi.fn() }),
}));

const kpi: KPISummary = {
  totalTransactions: 100,
  successCount: 80,
  declinedCount: 20,
  refundCount: 0,
  instanceCount: 0,
  submittedCount: 0,
  successRate: 80,
  totalAmount: 2000,
  avgAmount: 25,
  avgProcessingMs: 0,
  uniqueCustomers: 50,
  peakHour: 12,
  topErrorCode: "N/A",
};

describe("ExportPanel formats", () => {
  beforeEach(() => {
    exportDocx.mockReset();
    toastError.mockReset();
  });

  it("offers PDF, Excel, DOCX and PPTX without JSON or CSV downloads", () => {
    render(
      <ExportPanel
        kpi={kpi}
        canals={[]}
        reportDate="2026-04-30"
        selectedKpis={new Set(["totalTransactions"])}
        selectedOverviewSections={new Set()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    for (const format of ["PDF", "Excel", "DOCX", "PPTX"]) {
      expect(screen.getByRole("button", { name: format })).toBeEnabled();
    }
    for (const removed of ["JSON", "CSV Canaux", "CSV KPIs"]) {
      expect(screen.queryByRole("button", { name: removed })).not.toBeInTheDocument();
    }
  });

  it("shows a visible error when a document export fails", async () => {
    exportDocx.mockRejectedValue(new Error("disk full"));
    render(
      <ExportPanel
        kpi={kpi}
        canals={[]}
        reportDate="2026-04-30"
        selectedKpis={new Set(["totalTransactions"])}
        selectedOverviewSections={new Set()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exporter" }));
    fireEvent.click(screen.getByRole("button", { name: "DOCX" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining("DOCX")));
  });
});
