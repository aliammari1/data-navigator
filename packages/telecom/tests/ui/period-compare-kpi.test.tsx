import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PeriodKPI } from "../../src/domain/period-queries";
import {
  presentPeriodExecutiveKpis,
  previousMonthPeriod,
  previousPeriod,
  previousYearPeriod,
  shiftPeriodDays,
} from "../../src/domain/period-view-model";
import { DEFAULT_MAPPING } from "../../src/domain/session-store";
import type { ColumnMapping } from "../../src/domain/types";
import { PeriodComparePanel } from "../../src/ui/components/period-compare-panel";

// Mock usePeriodKpiCompare for component rendering tests
vi.mock("../../src/ui/hooks/use-period-kpi-compare", () => ({
  usePeriodKpiCompare: vi.fn(),
}));

import { usePeriodKpiCompare } from "../../src/ui/hooks/use-period-kpi-compare";

const mockMapping: ColumnMapping = {
  ...DEFAULT_MAPPING,
  transactionId: "TRANSACTION_ID",
  transactionDate: "TRANSACTION_DATE",
  transactionTime: "TRANSACTION_TIME",
  canal: "CANAL",
  serviceCode: "SERVICE_CODE",
  serviceName: "SERVICE_NAME",
  transactionType: "TRANSACTION_TYPE",
  subscriberType: "SUBSCRIBER_TYPE",
  msisdn: "CUSTOMER_MSISDN",
  amount: "ORIGINAL_AMOUNT",
  status: "TRANSACTION_STATUS",
  errorCode: "ERROR_CODE",
  errorMessage: "ERROR_MESSAGE",
  operator: "OPERATOR",
  region: "REGION",
  processingTimeMs: "PROC_MS",
};

describe("Telecom Executive KPI Comparison Card & Presets", () => {
  describe("Period shifting math", () => {
    it("shifts period days back while maintaining duration", () => {
      const range = { from: "2026-05-10", to: "2026-05-17" };
      const shifted = shiftPeriodDays(range, 7);
      expect(shifted.from).toBe("2026-05-03");
      expect(shifted.to).toBe("2026-05-10");
    });

    it("shifts month period (30 days back)", () => {
      const range = { from: "2026-05-10", to: "2026-05-17" };
      const shifted = previousMonthPeriod(range);
      expect(shifted.from).toBe("2026-04-10");
      expect(shifted.to).toBe("2026-04-17");
    });

    it("shifts year period (365 days back)", () => {
      const range = { from: "2026-05-10", to: "2026-05-17" };
      const shifted = previousYearPeriod(range);
      expect(shifted.from).toBe("2025-05-10");
      expect(shifted.to).toBe("2025-05-17");
    });

    it("computes immediately preceding non-overlapping period", () => {
      const range = { from: "2026-05-10", to: "2026-05-16" };
      const prev = previousPeriod(range);
      expect(prev.to).toBe("2026-05-09");
      expect(prev.from).toBe("2026-05-03");
    });
  });

  describe("presentPeriodExecutiveKpis", () => {
    const kpiA: PeriodKPI = {
      total: 1000000,
      success: 950000,
      declined: 30000,
      refund: 5000,
      submitted: 10000,
      instance: 5000,
      amount: 45000000,
      avgAmount: 45,
      successRate: 95.0,
      uniqueCustomers: 300000,
      uniqueAccounts: 200000,
      uniqueBrands: 15,
    };

    const kpiB: PeriodKPI = {
      total: 800000,
      success: 720000,
      declined: 50000,
      refund: 8000,
      submitted: 12000,
      instance: 10000,
      amount: 36000000,
      avgAmount: 45,
      successRate: 90.0,
      uniqueCustomers: 250000,
      uniqueAccounts: 180000,
      uniqueBrands: 12,
    };

    it("calculates accurate volume, revenue, success rate, and decline cards", () => {
      const cards = presentPeriodExecutiveKpis(kpiA, kpiB);
      expect(cards).toHaveLength(4);

      const [volume, amount, successRate, declined] = cards;

      // Volume: +25% growth (positive tone)
      expect(volume.title).toBe("Volume Total");
      expect(volume.deltaBadge.label).toBe("+25.0%");
      expect(volume.deltaBadge.tone).toBe("positive");
      expect(volume.deltaBadge.direction).toBe("up");

      // Amount: +25% revenue growth (positive tone)
      expect(amount.title).toBe("Chiffre d'Affaires");
      expect(amount.deltaBadge.label).toBe("+25.0%");
      expect(amount.deltaBadge.tone).toBe("positive");

      // Success rate: +5.0 pts (positive tone)
      expect(successRate.title).toBe("Taux de Succès");
      expect(successRate.deltaBadge.label).toBe("+5.0 pts");
      expect(successRate.deltaBadge.tone).toBe("positive");

      // Declined: 30k vs 50k is -40% decline in errors (inverted, so positive tone!)
      expect(declined.title).toBe("Transactions Refusées");
      expect(declined.deltaBadge.label).toBe("40.0%");
      expect(declined.deltaBadge.tone).toBe("positive");
      expect(declined.deltaBadge.direction).toBe("down");
    });
  });

  describe("PeriodComparePanel UI Component", () => {
    it("renders quick preset buttons and triggers setB", () => {
      const setASpy = vi.fn();
      const setBSpy = vi.fn();

      vi.mocked(usePeriodKpiCompare).mockReturnValue({
        a: { from: "2026-05-10", to: "2026-05-16" },
        setA: setASpy,
        b: { from: "2026-05-03", to: "2026-05-09" },
        setB: setBSpy,
        kpiA: null,
        kpiB: null,
        rows: [],
        executiveKpis: [],
        loading: false,
        error: null,
        refresh: vi.fn(),
      });

      render(
        <PeriodComparePanel
          table="daily_transactions"
          mapping={mockMapping}
          initialA={{ from: "2026-05-10", to: "2026-05-16" }}
          initialB={{ from: "2026-05-03", to: "2026-05-09" }}
        />,
      );

      const prevPeriodBtn = screen.getByTestId("preset-prev-period-btn");
      const prevMonthBtn = screen.getByTestId("preset-prev-month-btn");
      const prevYearBtn = screen.getByTestId("preset-prev-year-btn");

      expect(prevPeriodBtn).toBeInTheDocument();
      expect(prevMonthBtn).toBeInTheDocument();
      expect(prevYearBtn).toBeInTheDocument();

      fireEvent.click(prevPeriodBtn);
      expect(setBSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "2026-05-03",
          to: "2026-05-09",
        }),
      );

      fireEvent.click(prevMonthBtn);
      expect(setBSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "2026-04-10",
          to: "2026-04-16",
        }),
      );
    });

    it("renders the 4 executive KPI cards when executiveKpis data is present", () => {
      const kpis = [
        {
          key: "volume",
          title: "Volume Total",
          valueA: "1 000 000",
          valueB: "800 000",
          deltaBadge: {
            tone: "positive" as const,
            className: "bg-emerald-50",
            label: "+25.0%",
            direction: "up" as const,
          },
        },
        {
          key: "amount",
          title: "Chiffre d'Affaires",
          valueA: "45 000 000,00 TND",
          valueB: "36 000 000,00 TND",
          deltaBadge: {
            tone: "positive" as const,
            className: "bg-emerald-50",
            label: "+25.0%",
            direction: "up" as const,
          },
        },
        {
          key: "successRate",
          title: "Taux de Succès",
          valueA: "95,0%",
          valueB: "90,0%",
          deltaBadge: {
            tone: "positive" as const,
            className: "bg-emerald-50",
            label: "+5.0 pts",
            direction: "up" as const,
          },
        },
        {
          key: "declined",
          title: "Transactions Refusées",
          valueA: "30 000",
          valueB: "50 000",
          deltaBadge: {
            tone: "positive" as const,
            className: "bg-emerald-50",
            label: "-40.0%",
            direction: "down" as const,
          },
        },
      ];

      vi.mocked(usePeriodKpiCompare).mockReturnValue({
        a: { from: "2026-05-10", to: "2026-05-16" },
        setA: vi.fn(),
        b: { from: "2026-05-03", to: "2026-05-09" },
        setB: vi.fn(),
        kpiA: null,
        kpiB: null,
        rows: [],
        executiveKpis: kpis,
        loading: false,
        error: null,
        refresh: vi.fn(),
      });

      render(
        <PeriodComparePanel
          table="daily_transactions"
          mapping={mockMapping}
          initialA={{ from: "2026-05-10", to: "2026-05-16" }}
          initialB={{ from: "2026-05-03", to: "2026-05-09" }}
        />,
      );

      const summaryGrid = screen.getByTestId("period-compare-kpi-summary");
      expect(summaryGrid).toBeInTheDocument();

      expect(screen.getByTestId("executive-kpi-card-volume")).toHaveTextContent("1 000 000");
      expect(screen.getByTestId("executive-kpi-card-amount")).toHaveTextContent(
        "45 000 000,00 TND",
      );
      expect(screen.getByTestId("executive-kpi-card-successRate")).toHaveTextContent("95,0%");
      expect(screen.getByTestId("executive-kpi-card-declined")).toHaveTextContent("30 000");
    });
  });
});
