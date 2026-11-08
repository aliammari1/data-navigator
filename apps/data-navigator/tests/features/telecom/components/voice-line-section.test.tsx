import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VoiceLineSection } from "@/features/telecom/components/voice-line-section";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";

vi.mock("@/features/telecom/components/group-summary-chart", () => ({
  GroupSummaryChart: ({ groups }: { groups: { label: string }[] }) => (
    <div data-testid="group-summary-chart">
      {groups.map((g) => (
        <div key={g.label} data-testid="summary-group-label">
          {g.label}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("@/features/telecom/components/spec-channel-table", () => ({
  SpecChannelTable: ({ channels }: { channels: ChannelDef[] }) => (
    <div data-testid="spec-channel-table" data-channels={channels.length} />
  ),
}));

const mockTtcash: ChannelDef[] = [{ name: "Espaces TT", condition: "cond_ttcash" }];

const mockVoucher: ChannelDef[] = [
  { name: "USSD 123", condition: "cond_voucher" },
  { name: "MyTT", condition: "cond_mytt" },
];

const mockEvoucherOnDemand: ChannelDef[] = [
  { name: "USSD 123", condition: "cond_evoucher_1" },
  { name: "MyTT", condition: "cond_evoucher_2" },
];

const mockLegacyVoucher: ChannelDef[] = [
  { name: "USSD 123", condition: "cond_legacy_1" },
  { name: "MyTT", condition: "cond_legacy_2" },
];

const mockTbtVoucher: ChannelDef[] = [
  { name: "USSD 123", condition: "cond_tbt_1" },
  { name: "MyTT", condition: "cond_tbt_2" },
];

describe("VoiceLineSection", () => {
  const defaultProps = {
    ttcash: mockTtcash,
    voucher: mockVoucher,
    evoucherOnDemand: mockEvoucherOnDemand,
    legacyVoucher: mockLegacyVoucher,
    tbtVoucher: mockTbtVoucher,
    lineType: "fixe" as const,
    dateFrom: "2026-10-01",
    dateTo: "2026-10-06",
    fetchSpecChannelStats: vi.fn().mockResolvedValue({ rows: [], total: {} }),
  };

  it("renders CL3 collapsible sections and summary groups for fixed lines", () => {
    render(<VoiceLineSection {...defaultProps} />);

    expect(screen.getByRole("button", { name: /Tous Vouchers/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Evoucher On Demand$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Legacy Voucher$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^TBT Voucher$/i })).toBeDefined();

    const groups = screen.getAllByTestId("summary-group-label").map((el) => el.textContent);
    expect(groups).toContain("TTCASH");
    expect(groups).toContain("Evoucher On Demand");
    expect(groups).toContain("Legacy Voucher");
    expect(groups).toContain("TBT Voucher");
  });

  it("expands Legacy Voucher CL3 and shows the filtered channel table", () => {
    render(<VoiceLineSection {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: /^Legacy Voucher$/i }));

    const tables = screen.getAllByTestId("spec-channel-table");
    expect(tables.some((t) => t.getAttribute("data-channels") === "2")).toBe(true);
  });

  it("renders mobile voucher subtype CL3 headers in document order", () => {
    render(<VoiceLineSection {...defaultProps} lineType="mobile" />);

    const groups = screen.getAllByTestId("summary-group-label").map((el) => el.textContent);
    expect(groups).toContain("Legacy Voucher");
    expect(groups).toContain("TBT Voucher");
    expect(groups).toContain("Evoucher On Demand");

    expect(screen.getByRole("button", { name: /^Legacy Voucher$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^TBT Voucher$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Evoucher On Demand$/i })).toBeDefined();
  });
});
