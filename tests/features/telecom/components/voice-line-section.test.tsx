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
  SpecChannelTable: ({
    title,
    description,
    channels,
  }: {
    title: string;
    description?: string;
    channels: ChannelDef[];
  }) => (
    <div data-testid="spec-channel-table">
      <div data-testid="table-title">{title}</div>
      {description && <div data-testid="table-description">{description}</div>}
      <div data-testid="table-channels-count">{channels.length}</div>
    </div>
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

  it("renders subtype filter buttons and summary groups for fixed lines", () => {
    render(<VoiceLineSection {...defaultProps} />);

    expect(screen.getByRole("button", { name: /Tous Vouchers/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Evoucher On Demand/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Legacy Voucher/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /TBT Voucher/i })).toBeDefined();

    const groups = screen.getAllByTestId("summary-group-label").map((el) => el.textContent);
    expect(groups).toContain("TTCASH (1.1.1.1)");
    expect(groups).toContain("Evoucher On Demand (1.1.1.2.1)");
    expect(groups).toContain("Legacy Voucher (1.1.1.2.2)");
    expect(groups).toContain("TBT Voucher (1.1.1.2.3)");
  });

  it("switches to Evoucher On Demand view when clicked", () => {
    render(<VoiceLineSection {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: /Evoucher On Demand/i }));

    const titles = screen.getAllByTestId("table-title").map((el) => el.textContent);
    expect(
      titles.some(
        (t) =>
          t?.includes("1.1.1.2.1") &&
          t?.includes("Evoucher On Demand") &&
          t?.includes("Longueur code: 12, série: 15"),
      ),
    ).toBe(true);
  });

  it("switches to Legacy Voucher view when clicked", () => {
    render(<VoiceLineSection {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: /Legacy Voucher/i }));

    const titles = screen.getAllByTestId("table-title").map((el) => el.textContent);
    expect(
      titles.some(
        (t) =>
          t?.includes("1.1.1.2.2") &&
          t?.includes("Legacy Voucher") &&
          t?.includes("Longueur code: 14, série: 11"),
      ),
    ).toBe(true);
  });

  it("switches to TBT Voucher view when clicked", () => {
    render(<VoiceLineSection {...defaultProps} />);

    fireEvent.click(screen.getByRole("button", { name: /TBT Voucher/i }));

    const titles = screen.getAllByTestId("table-title").map((el) => el.textContent);
    expect(
      titles.some(
        (t) =>
          t?.includes("1.1.1.2.3") &&
          t?.includes("TBT Voucher") &&
          t?.includes("Longueur code: 13/15, série: 8-12/13"),
      ),
    ).toBe(true);
  });

  it("renders mobile line labels and numbering when lineType='mobile'", () => {
    render(<VoiceLineSection {...defaultProps} lineType="mobile" />);

    const groups = screen.getAllByTestId("summary-group-label").map((el) => el.textContent);
    expect(groups).toContain("TTCASH (1.1.2.1)");
    expect(groups).toContain("Legacy Voucher (1.1.2.2)");
    expect(groups).toContain("TBT Voucher (1.1.2.3)");

    fireEvent.click(screen.getByRole("button", { name: /Legacy Voucher/i }));
    const titles = screen.getAllByTestId("table-title").map((el) => el.textContent);
    expect(titles.some((t) => t?.includes("1.1.2.2") && t?.includes("Legacy Voucher"))).toBe(true);
  });
});
