import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MAPPING } from "../../src/domain/session-store";
import type { ColumnMapping } from "../../src/domain/types";
import { AnomalyDetectorPanel } from "../../src/ui/components/anomaly-detector-panel";

const mockAnomalies = [
  {
    canal: "Convergent",
    hour: 18,
    z: 4.5,
    total: 1250,
    successRate: 94.2,
    reason: "Pic d'échecs sur l'heure de pointe",
  },
  {
    canal: "Solde",
    hour: 14,
    z: 3.2,
    total: 450,
    successRate: 96.1,
    reason: "Écarts modérés par rapport à la moyenne",
  },
  {
    canal: "Factures",
    hour: 2,
    z: 2.3,
    total: 40,
    successRate: 98.0,
    reason: "Légère baisse de volume nocturne",
  },
];

vi.mock("../../src/ui/hooks/use-anomalies", () => ({
  useAnomaliesPresentation: () => ({
    items: mockAnomalies.map((r) => ({
      ...r,
      key: `${r.canal}-${r.hour}`,
      hourLabel: `${String(r.hour).padStart(2, "0")}h`,
      severityClass:
        r.z >= 4 ? "border-red-500" : r.z >= 3 ? "border-amber-500" : "border-yellow-500",
      successClass: "text-emerald-500",
    })),
    rows: mockAnomalies,
    loading: false,
    refresh: vi.fn(),
  }),
}));

describe("AnomalyDetectorPanel Component", () => {
  const dummyMapping: ColumnMapping = {
    ...DEFAULT_MAPPING,
    amount: "AMOUNT",
    transactionDate: "TRANSACTION_DATE",
  };

  it("renders the anomaly panel with count badges and list items", () => {
    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    expect(screen.getByTestId("anomaly-detector-panel")).toBeInTheDocument();
    expect(screen.getByText("3 / 3 cas")).toBeInTheDocument();
    expect(screen.getByText("Toutes (3)")).toBeInTheDocument();
    expect(screen.getByText("Critiques z≥4 (1)")).toBeInTheDocument();
    expect(screen.getByText("Élevées z≥3 (1)")).toBeInTheDocument();
  });

  it("filters anomalies by severity when clicking filter chips", () => {
    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    const criticalBtn = screen.getByTestId("filter-critical");
    fireEvent.click(criticalBtn);

    expect(screen.getByTestId("anomaly-row-Convergent-18")).toBeInTheDocument();
    expect(screen.queryByTestId("anomaly-row-Solde-14")).not.toBeInTheDocument();
    expect(screen.queryByTestId("anomaly-row-Factures-2")).not.toBeInTheDocument();
  });

  it("filters out low volume anomalies when toggling minimum volume", () => {
    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    const volumeBtn = screen.getByTestId("filter-min-volume");
    fireEvent.click(volumeBtn);

    expect(screen.getByTestId("anomaly-row-Convergent-18")).toBeInTheDocument();
    expect(screen.getByTestId("anomaly-row-Solde-14")).toBeInTheDocument();
    // Factures has only 40 tx (< 100 tx)
    expect(screen.queryByTestId("anomaly-row-Factures-2")).not.toBeInTheDocument();
  });

  it("filters anomalies by channel name in search input", () => {
    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    const searchInput = screen.getByTestId("anomaly-channel-search");
    fireEvent.change(searchInput, { target: { value: "Solde" } });

    expect(screen.getByTestId("anomaly-row-Solde-14")).toBeInTheDocument();
    expect(screen.queryByTestId("anomaly-row-Convergent-18")).not.toBeInTheDocument();
    expect(screen.queryByTestId("anomaly-row-Factures-2")).not.toBeInTheDocument();
  });

  it("exports filtered anomalies to CSV", () => {
    const createObjectURLMock = vi.fn().mockReturnValue("blob:fake-url");
    const revokeObjectURLMock = vi.fn();
    window.URL.createObjectURL = createObjectURLMock;
    window.URL.revokeObjectURL = revokeObjectURLMock;

    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    const exportBtn = screen.getByTestId("export-anomalies-btn");
    fireEvent.click(exportBtn);

    expect(createObjectURLMock).toHaveBeenCalled();
    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:fake-url");
  });

  it("opens automated root cause diagnostic card and displays remediation runbook when row or diagnose button is clicked", async () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });

    render(
      <AnomalyDetectorPanel
        table="telecom_tx"
        mapping={dummyMapping}
        dateFrom="2026-10-01"
        dateTo="2026-10-31"
      />,
    );

    // Diagnostic card initially not rendered
    expect(screen.queryByTestId("anomaly-diagnostic-card")).not.toBeInTheDocument();

    // Click diagnose button on Convergent-18
    const diagnoseBtn = screen.getByTestId("diagnose-anomaly-btn-Convergent-18");
    fireEvent.click(diagnoseBtn);

    // Diagnostic card now visible
    const card = screen.getByTestId("anomaly-diagnostic-card");
    expect(card).toBeInTheDocument();
    expect(screen.getByTestId("diagnostic-severity-badge")).toHaveTextContent("P1 - Critique");
    expect(screen.getByTestId("diagnostic-root-cause")).toHaveTextContent("API Gateway");
    expect(screen.getByTestId("diagnostic-impact-metric")).toHaveTextContent(
      "transactions compromises",
    );
    expect(screen.getByTestId("diagnostic-recommended-action")).toBeInTheDocument();

    // Runbook steps present
    expect(screen.getByTestId("diagnostic-runbook-step-0")).toBeInTheDocument();
    expect(screen.getByTestId("diagnostic-runbook-step-1")).toBeInTheDocument();

    // Copy incident report
    const copyBtn = screen.getByTestId("copy-incident-report-btn");
    fireEvent.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalled();
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Fiche Copiée !");
    });

    // Close diagnostic card
    const closeBtn = screen.getByTestId("close-diagnostic-card-btn");
    fireEvent.click(closeBtn);
    expect(screen.queryByTestId("anomaly-diagnostic-card")).not.toBeInTheDocument();
  });
});
