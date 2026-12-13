"use client";

import { create } from "zustand";
import { broadcast, onBroadcast } from "./broadcast-sync";
import {
  clampPeriodToBounds,
  normalizePeriodRange,
  stepPeriodRange,
  type TelecomPeriodPreset,
  type TelecomPeriodRange,
} from "./period-utils";
import type * as Types from "./types";

type DisplayMode = "scorecard" | "flow" | "modular";

export interface TelecomTimeState {
  // Session identity
  senderId: string;
  isCrossWindowSyncEnabled: boolean;
  peerCount: number;

  // Temporal Time-Travel & Unified Period State
  selectedHour: number | null; // 0..23 or null for whole day
  replayDate: string | null;
  periodRange: TelecomPeriodRange | null; // null = full dataset
  activePreset: TelecomPeriodPreset | "custom";
  comparePrevious: boolean;
  availableDays: string[];
  isPlayingScrubber: boolean;
  playbackSpeed: 1 | 2 | 4;

  // Selected Channel / Node Spotlight
  selectedCanalId: string | null;
  isolatedBranchId: string | null;

  // What-If Simulation
  simulatedSlaMap: Record<string, number>;

  // Synchronized View Mode
  displayMode: DisplayMode;

  // Actions
  setSelectedHour: (hour: number | null, broadcastUpdate?: boolean) => void;
  setReplayDate: (date: string | null, broadcastUpdate?: boolean) => void;
  setPeriodRange: (
    range: TelecomPeriodRange | null,
    broadcastUpdate?: boolean,
    preset?: TelecomPeriodPreset | "custom",
  ) => void;
  stepPeriod: (direction: -1 | 1) => void;
  setComparePrevious: (enabled: boolean) => void;
  resetPeriod: () => void;
  syncDatasetDates: (days: string[]) => void;
  setIsPlayingScrubber: (playing: boolean, broadcastUpdate?: boolean) => void;
  togglePlayScrubber: () => void;
  stepHour: (delta: -1 | 1) => void;
  setPlaybackSpeed: (speed: 1 | 2 | 4) => void;
  setSelectedCanalId: (canalId: string | null, broadcastUpdate?: boolean) => void;
  setIsolatedBranchId: (branchId: string | null, broadcastUpdate?: boolean) => void;
  setSimulatedSla: (nodeId: string, sla: number) => void;
  resetSimulatedSla: () => void;
  setDisplayMode: (mode: DisplayMode, broadcastUpdate?: boolean) => void;
  restoreDisplayMode: () => void;
  setIsCrossWindowSyncEnabled: (enabled: boolean) => void;
  resetTimeTravel: () => void;
  pingPeers: () => void;
}

const localSenderId =
  typeof window !== "undefined"
    ? `win_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36)}`
    : "win_server";

const knownPeers = new Set<string>();
const DISPLAY_MODE_STORAGE_KEY = "telecom-overview-display-mode-v1";

export const useTelecomTimeStore = create<TelecomTimeState>((set, get) => ({
  senderId: localSenderId,
  isCrossWindowSyncEnabled: true,
  peerCount: 0,

  selectedHour: null,
  replayDate: null,
  periodRange: null,
  activePreset: "all",
  comparePrevious: false,
  availableDays: [],
  isPlayingScrubber: false,
  playbackSpeed: 1,

  selectedCanalId: null,
  isolatedBranchId: null,

  simulatedSlaMap: {},
  displayMode: "scorecard",

  setSelectedHour: (hour, broadcastUpdate = true) => {
    set({ selectedHour: hour });
    const { isCrossWindowSyncEnabled, senderId, isPlayingScrubber, playbackSpeed } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({
        type: "TIME_TRAVEL_SYNC",
        selectedHour: hour,
        isPlayingScrubber,
        playbackSpeed,
        senderId,
      });
    }
  },

  setReplayDate: (date, broadcastUpdate = true) => {
    const nextRange = date ? { from: date, to: date } : null;
    set({
      replayDate: date,
      periodRange: nextRange,
      activePreset: nextRange ? "custom" : "all",
      selectedHour: null,
      isPlayingScrubber: false,
    });
    const { isCrossWindowSyncEnabled, senderId } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({ type: "REPLAY_DATE_SYNC", replayDate: date, senderId });
    }
  },

  setPeriodRange: (range, broadcastUpdate = true, preset) => {
    const { availableDays, isCrossWindowSyncEnabled, senderId } = get();
    const minDate = availableDays[0] ?? null;
    const maxDate = availableDays[availableDays.length - 1] ?? null;
    const nextRange = range
      ? availableDays.length > 0
        ? clampPeriodToBounds(range, minDate, maxDate)
        : normalizePeriodRange(range)
      : null;
    const nextReplay = nextRange && nextRange.from === nextRange.to ? nextRange.from : null;
    const nextPreset: TelecomPeriodPreset | "custom" = nextRange ? (preset ?? "custom") : "all";
    set({
      periodRange: nextRange,
      activePreset: nextPreset,
      replayDate: nextReplay,
      comparePrevious: nextRange ? get().comparePrevious : false,
      selectedHour: null,
      isPlayingScrubber: false,
    });
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({ type: "REPLAY_DATE_SYNC", replayDate: nextReplay, senderId });
    }
  },

  stepPeriod: (direction) => {
    const { periodRange, availableDays } = get();
    const next = stepPeriodRange(periodRange, direction, availableDays);
    get().setPeriodRange(next, true, "custom");
  },

  setComparePrevious: (enabled) => {
    set({ comparePrevious: enabled });
  },

  resetPeriod: () => {
    get().setPeriodRange(null, true, "all");
  },

  syncDatasetDates: (days) => {
    const sorted = [...new Set(days)].sort();
    const minDate = sorted[0] ?? null;
    const maxDate = sorted[sorted.length - 1] ?? null;
    const { periodRange, activePreset } = get();
    const clamped = clampPeriodToBounds(periodRange, minDate, maxDate);
    const nextReplay = clamped && clamped.from === clamped.to ? clamped.from : null;
    set({
      availableDays: sorted,
      periodRange: clamped,
      activePreset: clamped ? activePreset : "all",
      replayDate: nextReplay,
    });
  },

  setIsPlayingScrubber: (playing, broadcastUpdate = true) => {
    set({ isPlayingScrubber: playing });
    const { isCrossWindowSyncEnabled, senderId, selectedHour, playbackSpeed } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({
        type: "TIME_TRAVEL_SYNC",
        selectedHour,
        isPlayingScrubber: playing,
        playbackSpeed,
        senderId,
      });
    }
  },

  togglePlayScrubber: () => {
    const next = !get().isPlayingScrubber;
    get().setIsPlayingScrubber(next, true);
  },

  stepHour: (delta: -1 | 1) => {
    const curr = get().selectedHour;
    let next: number;
    if (curr === null) {
      next = delta > 0 ? 8 : 20; // default starting point around business hours
    } else {
      next = (curr + delta + 24) % 24;
    }
    get().setSelectedHour(next, true);
  },

  setPlaybackSpeed: (speed) => {
    set({ playbackSpeed: speed });
    const { isCrossWindowSyncEnabled, senderId, selectedHour, isPlayingScrubber } = get();
    if (isCrossWindowSyncEnabled) {
      broadcast({
        type: "TIME_TRAVEL_SYNC",
        selectedHour,
        isPlayingScrubber,
        playbackSpeed: speed,
        senderId,
      });
    }
  },

  setSelectedCanalId: (canalId, broadcastUpdate = true) => {
    set({ selectedCanalId: canalId });
    const { isCrossWindowSyncEnabled, senderId, isolatedBranchId } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({
        type: "CANAL_SELECTION_SYNC",
        selectedCanalId: canalId,
        isolatedBranchId,
        senderId,
      });
    }
  },

  setIsolatedBranchId: (branchId, broadcastUpdate = true) => {
    set({ isolatedBranchId: branchId });
    const { isCrossWindowSyncEnabled, senderId, selectedCanalId } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({
        type: "CANAL_SELECTION_SYNC",
        selectedCanalId,
        isolatedBranchId: branchId,
        senderId,
      });
    }
  },

  setSimulatedSla: (nodeId, sla) => {
    const current = { ...get().simulatedSlaMap, [nodeId]: sla };
    set({ simulatedSlaMap: current });
    const { isCrossWindowSyncEnabled, senderId } = get();
    if (isCrossWindowSyncEnabled) {
      broadcast({
        type: "SIMULATION_SYNC",
        simulatedSlaMap: current,
        senderId,
      });
    }
  },

  resetSimulatedSla: () => {
    set({ simulatedSlaMap: {} });
    const { isCrossWindowSyncEnabled, senderId } = get();
    if (isCrossWindowSyncEnabled) {
      broadcast({
        type: "SIMULATION_SYNC",
        simulatedSlaMap: {},
        senderId,
      });
    }
  },

  setDisplayMode: (mode, broadcastUpdate = true) => {
    set({ displayMode: mode });
    try {
      localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, mode);
    } catch {}
    const { isCrossWindowSyncEnabled, senderId } = get();
    if (broadcastUpdate && isCrossWindowSyncEnabled) {
      broadcast({
        type: "VIEW_MODE_SYNC",
        displayMode: mode,
        senderId,
      });
    }
  },

  restoreDisplayMode: () => {
    try {
      const saved = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY);
      if (saved === "scorecard" || saved === "flow" || saved === "modular") {
        set({ displayMode: saved });
      }
    } catch {}
  },

  setIsCrossWindowSyncEnabled: (enabled) => {
    set({ isCrossWindowSyncEnabled: enabled });
  },

  resetTimeTravel: () => {
    set({
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
      selectedCanalId: null,
      isolatedBranchId: null,
      simulatedSlaMap: {},
    });
    const { isCrossWindowSyncEnabled, senderId } = get();
    if (isCrossWindowSyncEnabled) {
      broadcast({
        type: "TIME_TRAVEL_SYNC",
        selectedHour: null,
        isPlayingScrubber: false,
        playbackSpeed: 1,
        senderId,
      });
      broadcast({
        type: "CANAL_SELECTION_SYNC",
        selectedCanalId: null,
        isolatedBranchId: null,
        senderId,
      });
      broadcast({
        type: "SIMULATION_SYNC",
        simulatedSlaMap: {},
        senderId,
      });
    }
  },

  pingPeers: () => {
    const { senderId, isCrossWindowSyncEnabled } = get();
    if (isCrossWindowSyncEnabled) {
      broadcast({
        type: "PEER_PING",
        senderId,
      });
    }
  },
}));

// Setup listener for cross-window BroadcastChannel synchronization
if (typeof window !== "undefined") {
  onBroadcast((msg) => {
    const state = useTelecomTimeStore.getState();
    if (!state.isCrossWindowSyncEnabled) return;

    if ("senderId" in msg && msg.senderId === state.senderId) {
      return; // Ignore own messages
    }

    switch (msg.type) {
      case "TIME_TRAVEL_SYNC": {
        useTelecomTimeStore.setState({
          selectedHour: msg.selectedHour,
          isPlayingScrubber: msg.isPlayingScrubber,
          playbackSpeed: msg.playbackSpeed as 1 | 2 | 4,
        });
        break;
      }
      case "CANAL_SELECTION_SYNC": {
        useTelecomTimeStore.setState({
          selectedCanalId: msg.selectedCanalId,
          isolatedBranchId: msg.isolatedBranchId,
        });
        break;
      }
      case "SIMULATION_SYNC": {
        useTelecomTimeStore.setState({
          simulatedSlaMap: msg.simulatedSlaMap,
        });
        break;
      }
      case "VIEW_MODE_SYNC": {
        state.setDisplayMode(msg.displayMode, false);
        break;
      }
      case "REPLAY_DATE_SYNC": {
        state.setReplayDate(msg.replayDate, false);
        break;
      }
      case "PEER_PING": {
        knownPeers.add(msg.senderId);
        useTelecomTimeStore.setState({ peerCount: knownPeers.size });
        broadcast({
          type: "PEER_PONG",
          senderId: state.senderId,
        });
        break;
      }
      case "PEER_PONG": {
        knownPeers.add(msg.senderId);
        useTelecomTimeStore.setState({ peerCount: knownPeers.size });
        break;
      }
    }
  });

  // Ping other windows on startup
  setTimeout(() => {
    useTelecomTimeStore.getState().pingPeers();
  }, 300);
}

export function deriveEffectiveTemporalData({
  kpi,
  canals = [],
  statusData = [],
  hourly = [],
  selectedHour,
}: {
  kpi: Types.KPISummary | null;
  canals?: Types.CanalSummary[];
  statusData?: Types.StatusRow[];
  hourly?: Types.HourlyRow[];
  selectedHour: number | null;
}): {
  effectiveKpi: Types.KPISummary | null;
  effectiveCanals: Types.CanalSummary[];
  effectiveStatusData: Types.StatusRow[];
} {
  if (!kpi || selectedHour === null) {
    return {
      effectiveKpi: kpi,
      effectiveCanals: canals,
      effectiveStatusData: statusData,
    };
  }

  const activeRow = hourly.find((h) => h.hour === selectedHour);
  if (!activeRow) {
    return {
      effectiveKpi: kpi,
      effectiveCanals: canals,
      effectiveStatusData: statusData,
    };
  }

  const hourTotal = activeRow.total;
  const hourSuccess = activeRow.success;
  const hourAmount = activeRow.amount;
  const hourAvgAmount = hourSuccess > 0 ? hourAmount / hourSuccess : 0;
  const hourSuccessRate = hourTotal > 0 ? (hourSuccess / hourTotal) * 100 : 0;

  const baseTotal = kpi.totalTransactions > 0 ? kpi.totalTransactions : 1;
  const ratio = hourTotal / baseTotal;

  const effTotal = hourTotal;
  const effSuccess = hourSuccess;
  const effAmount = hourAmount;
  const effAvgAmount = hourAvgAmount;
  const effRate = hourSuccessRate;

  const effDeclined = Math.round(kpi.declinedCount * ratio);
  const effRefund = Math.round(kpi.refundCount * ratio);
  const effSubmitted = Math.round(kpi.submittedCount * ratio);
  const effInstance = Math.max(0, effTotal - effSuccess - effDeclined - effRefund - effSubmitted);
  const nextKpi: Types.KPISummary = {
    ...kpi,
    totalTransactions: effTotal,
    successCount: effSuccess,
    declinedCount: effDeclined,
    instanceCount: effInstance,
    refundCount: effRefund,
    submittedCount: effSubmitted,
    totalAmount: effAmount,
    successRate: effRate,
    avgAmount: effAvgAmount,
    // Distinct subscribers cannot be estimated from an hourly volume ratio.
    uniqueCustomers: kpi.uniqueCustomers,
    peakHour: kpi.peakHour,
  };

  const nextCanals: Types.CanalSummary[] = canals.map((c) => {
    const cTotal = Math.round(c.total * ratio);
    const cSuccess = Math.round(c.success * ratio);
    const cDeclined = Math.round(c.declined * ratio);
    const cInstance = Math.round(c.instance * ratio);
    const cRefund = Math.round(c.refund * ratio);
    const cSubmitted = Math.round(c.submitted * ratio);
    const cAmount = Math.round(c.amount * ratio * 100) / 100;
    const cRate = cTotal > 0 ? (cSuccess / cTotal) * 100 : c.successRate;
    const cAvg = cSuccess > 0 ? cAmount / cSuccess : c.avgAmount;
    return {
      ...c,
      total: cTotal,
      success: cSuccess,
      declined: cDeclined,
      instance: cInstance,
      refund: cRefund,
      submitted: cSubmitted,
      amount: cAmount,
      successRate: cRate,
      avgAmount: cAvg,
      share: c.share,
    };
  });

  const nextStatusData: Types.StatusRow[] = statusData.map((s) => {
    if (s.status === "SUCCESS") {
      return { ...s, count: effSuccess, amount: effAmount };
    }
    if (s.status === "DECLINED") {
      return { ...s, count: effDeclined, amount: 0 };
    }
    if (s.status === "INSTANCE") {
      return {
        ...s,
        count: effInstance,
        amount: Math.round(s.amount * ratio * 100) / 100,
      };
    }
    if (s.status === "REFUND") {
      return {
        ...s,
        count: effRefund,
        amount: Math.round(s.amount * ratio * 100) / 100,
      };
    }
    if (s.status === "SUBMITTED") {
      return {
        ...s,
        count: effSubmitted,
        amount: Math.round(s.amount * ratio * 100) / 100,
      };
    }
    return {
      ...s,
      count: Math.round(s.count * ratio),
      amount: Math.round(s.amount * ratio * 100) / 100,
    };
  });

  return {
    effectiveKpi: nextKpi,
    effectiveCanals: nextCanals,
    effectiveStatusData: nextStatusData,
  };
}
