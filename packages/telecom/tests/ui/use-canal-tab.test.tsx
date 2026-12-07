import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const detectAvailableColumns = vi.hoisted(() => vi.fn());
const fetchSpecChannelStats = vi.hoisted(() => vi.fn());
const fetchSpecUnitAmountStats = vi.hoisted(() => vi.fn());
const fetchChannelStatusStats = vi.hoisted(() => vi.fn());
const fetchChannelStatusMatrix = vi.hoisted(() => vi.fn());

vi.mock("../../src/domain/queries", () => ({
  detectAvailableColumns: (...a: unknown[]) => detectAvailableColumns(...a),
  fetchSpecChannelStats: (...a: unknown[]) => fetchSpecChannelStats(...a),
  fetchSpecUnitAmountStats: (...a: unknown[]) => fetchSpecUnitAmountStats(...a),
}));
vi.mock("../../src/domain/canal-analytics", () => ({
  fetchChannelStatusStats: (...a: unknown[]) => fetchChannelStatusStats(...a),
  fetchChannelStatusMatrix: (...a: unknown[]) => fetchChannelStatusMatrix(...a),
}));
vi.mock("../../src/domain/period-queries", () => ({
  fetchAvailableDays: vi.fn().mockResolvedValue([]),
}));

import { DEFAULT_MAPPING } from "../../src/domain/session-store";
import { useCanalTab } from "../../src/ui/hooks/use-canal-tab";

const channels = [{ name: "ATB", condition: "TRY_CAST(BRAND_D AS INT) = 35" }];

describe("useCanalTab — column detection", () => {
  it("passes the detected column set to every spec query so layer/group canals are not blanked", async () => {
    detectAvailableColumns.mockResolvedValue(["BRAND_D", "account_layer_id", "ACCOUNT_GROUP_ID"]);
    fetchSpecChannelStats.mockResolvedValue({ rows: [], total: {} });
    fetchSpecUnitAmountStats.mockResolvedValue({ rows: [], total: {} });
    fetchChannelStatusStats.mockResolvedValue({ rows: [], total: {} });
    fetchChannelStatusMatrix.mockResolvedValue([]);

    const getTableName = () => "DailyTransactions";
    const { result } = renderHook(() => useCanalTab(getTableName, DEFAULT_MAPPING));

    await result.current.fetchSpecChannelStats(channels, "", "");
    await result.current.fetchSpecStatusStats(channels, "", "");
    await result.current.fetchSpecUnitAmountStats(channels, "", "");
    await result.current.fetchSpecCanalStatusMatrix(channels, "", "");

    const cols = fetchSpecChannelStats.mock.calls[0][5] as Set<string>;
    expect(cols).toBeInstanceOf(Set);
    expect(cols.has("ACCOUNT_LAYER_ID")).toBe(true);
    expect(cols.has("ACCOUNT_GROUP_ID")).toBe(true);
    expect(fetchChannelStatusStats.mock.calls[0][5]).toBe(cols);
    expect(fetchSpecUnitAmountStats.mock.calls[0][5]).toBe(cols);
    expect(fetchChannelStatusMatrix.mock.calls[0][5]).toBe(cols);
    // Detected once and shared, not once per table on screen.
    expect(detectAvailableColumns).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.daysLoading).toBe(false));
  });
});
