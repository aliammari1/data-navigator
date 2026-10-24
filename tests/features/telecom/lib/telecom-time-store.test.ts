import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deriveEffectiveTemporalData,
  useTelecomTimeStore,
} from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

const STORAGE_KEY = "telecom-overview-display-mode-v1";

describe("telecom overview display mode", () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    useTelecomTimeStore.setState({ displayMode: "scorecard" });
  });

  it("saves a mode change made through the shared store", () => {
    useTelecomTimeStore.getState().setDisplayMode("flow", false);

    expect(localStorage.getItem(STORAGE_KEY)).toBe("flow");
  });

  it("restores the last saved mode when the overview opens", () => {
    localStorage.setItem(STORAGE_KEY, "modular");

    useTelecomTimeStore.getState().restoreDisplayMode();

    expect(useTelecomTimeStore.getState().displayMode).toBe("modular");
  });
});

describe("telecom time travel", () => {
  afterEach(() => {
    useTelecomTimeStore.setState({
      isCrossWindowSyncEnabled: true,
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
      selectedCanalId: null,
      isolatedBranchId: null,
      simulatedSlaMap: {},
      replayDate: null,
    });
  });

  it("resets local playback speed with the rest of the time travel state", () => {
    useTelecomTimeStore.setState({
      isCrossWindowSyncEnabled: false,
      selectedHour: 12,
      isPlayingScrubber: true,
      playbackSpeed: 4,
    });

    useTelecomTimeStore.getState().resetTimeTravel();

    expect(useTelecomTimeStore.getState()).toMatchObject({
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
    });
  });

  it("supports setting and stepping hours", () => {
    const store = useTelecomTimeStore.getState();
    store.setSelectedHour(10, false);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(10);

    store.stepHour(1);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(11);

    store.stepHour(-1);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(10);

    useTelecomTimeStore.setState({ selectedHour: null });
    store.stepHour(1);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(8);

    useTelecomTimeStore.setState({ selectedHour: null });
    store.stepHour(-1);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(20);
  });

  it("toggles scrubber and sets playback speed", () => {
    const store = useTelecomTimeStore.getState();
    expect(useTelecomTimeStore.getState().isPlayingScrubber).toBe(false);

    store.togglePlayScrubber();
    expect(useTelecomTimeStore.getState().isPlayingScrubber).toBe(true);

    store.setPlaybackSpeed(2);
    expect(useTelecomTimeStore.getState().playbackSpeed).toBe(2);
  });

  it("manages channel and simulation states", () => {
    const store = useTelecomTimeStore.getState();
    store.setSelectedCanalId("canal-1", false);
    expect(useTelecomTimeStore.getState().selectedCanalId).toBe("canal-1");

    store.setIsolatedBranchId("branch-1", false);
    expect(useTelecomTimeStore.getState().isolatedBranchId).toBe("branch-1");

    store.setSimulatedSla("node-1", 95);
    expect(useTelecomTimeStore.getState().simulatedSlaMap["node-1"]).toBe(95);

    store.resetSimulatedSla();
    expect(useTelecomTimeStore.getState().simulatedSlaMap).toEqual({});

    store.setReplayDate("2026-03-01", false);
    expect(useTelecomTimeStore.getState().replayDate).toBe("2026-03-01");

    store.setIsCrossWindowSyncEnabled(false);
    expect(useTelecomTimeStore.getState().isCrossWindowSyncEnabled).toBe(false);

    store.pingPeers();
  });

  it("triggers cross-window broadcast when enabled", () => {
    useTelecomTimeStore.setState({ isCrossWindowSyncEnabled: true });
    const store = useTelecomTimeStore.getState();

    store.setSelectedHour(14, true);
    store.setIsPlayingScrubber(true, true);
    store.setPlaybackSpeed(4);
    store.setSelectedCanalId("canal-99", true);
    store.setIsolatedBranchId("branch-99", true);
    store.setSimulatedSla("node-x", 90);
    store.resetSimulatedSla();
    store.setDisplayMode("flow", true);
    store.setReplayDate("2026-03-02", true);
    store.resetTimeTravel();
    store.pingPeers();
  });
});

describe("deriveEffectiveTemporalData", () => {
  const mockKpi: Types.KPISummary = {
    totalTransactions: 100,
    successCount: 80,
    declinedCount: 10,
    instanceCount: 5,
    refundCount: 3,
    submittedCount: 2,
    totalAmount: 1000,
    successRate: 80,
    avgAmount: 12.5,
    uniqueCustomers: 50,
    peakHour: 14,
    healthScore: 90,
  };

  const mockCanals: Types.CanalSummary[] = [
    {
      canal: "USSD",
      total: 60,
      success: 50,
      declined: 5,
      instance: 3,
      refund: 1,
      submitted: 1,
      amount: 600,
      successRate: 83.3,
      avgAmount: 12,
      share: 60,
    },
  ];

  const mockStatusData: Types.StatusRow[] = [
    { status: "SUCCESS", count: 80, amount: 800, percentage: 80 },
    { status: "DECLINED", count: 10, amount: 100, percentage: 10 },
    { status: "INSTANCE", count: 5, amount: 50, percentage: 5 },
    { status: "REFUND", count: 3, amount: 30, percentage: 3 },
    { status: "SUBMITTED", count: 2, amount: 20, percentage: 2 },
    { status: "OTHER", count: 0, amount: 0, percentage: 0 },
  ];

  const mockHourly: Types.HourlyRow[] = [
    { hour: 10, total: 20, success: 16, amount: 200, successRate: 80 },
  ];

  it("returns raw data when selectedHour is null or kpi is null", () => {
    expect(
      deriveEffectiveTemporalData({
        kpi: null,
        selectedHour: 10,
      }),
    ).toEqual({
      effectiveKpi: null,
      effectiveCanals: [],
      effectiveStatusData: [],
    });

    const res = deriveEffectiveTemporalData({
      kpi: mockKpi,
      canals: mockCanals,
      statusData: mockStatusData,
      hourly: mockHourly,
      selectedHour: null,
    });
    expect(res.effectiveKpi).toBe(mockKpi);
    expect(res.effectiveCanals).toBe(mockCanals);
  });

  it("scales kpis and canal data when selectedHour matches an hourly row", () => {
    const res = deriveEffectiveTemporalData({
      kpi: mockKpi,
      canals: mockCanals,
      statusData: mockStatusData,
      hourly: mockHourly,
      selectedHour: 10,
    });

    expect(res.effectiveKpi?.totalTransactions).toBe(20);
    expect(res.effectiveKpi?.successCount).toBe(16);
    expect(res.effectiveKpi?.totalAmount).toBe(200);
    expect(res.effectiveKpi?.uniqueCustomers).toBe(50);
    expect(res.effectiveCanals[0].total).toBe(12); // 60 * (20/100)
    expect(res.effectiveStatusData.find((s) => s.status === "SUCCESS")?.count).toBe(16);
  });

  it("falls back to raw data if selectedHour is not found in hourly rows", () => {
    const res = deriveEffectiveTemporalData({
      kpi: mockKpi,
      canals: mockCanals,
      statusData: mockStatusData,
      hourly: mockHourly,
      selectedHour: 23,
    });
    expect(res.effectiveKpi).toBe(mockKpi);
  });
});
