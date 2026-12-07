// @vitest-environment jsdom

import {
  buildScreenContextPrompt,
  MascotHostProvider,
  useAnomalyNudge,
  useMascotScope,
  useToastAvoidance,
} from "@dn/desktop/ui";
import { useTelecomTimeStore } from "@dn/telecom/domain/telecom-time-store";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { mascotHost } from "@/adapters/desktop/mascot";
import { type Dataset, useDataStore } from "@/core/stores/data-store";

function wrapper({ children }: { children: ReactNode }) {
  return createElement(MascotHostProvider, { host: mascotHost }, children);
}

function createTestDataset(overrides: Partial<Dataset> = {}): Dataset {
  const id = overrides.id ?? "ds_test_1";
  return {
    id,
    name: overrides.name ?? "Recharge Janvier",
    tableName: overrides.tableName ?? "recharge_janvier",
    viewName: overrides.viewName ?? "recharge_janvier",
    source: overrides.source ?? "upload",
    format: overrides.format ?? "csv",
    rowCount: overrides.rowCount ?? 1000,
    colCount: overrides.colCount ?? 5,
    sizeBytes: overrides.sizeBytes ?? 1024,
    columns: overrides.columns ?? [],
    tags: overrides.tags ?? [],
    description: overrides.description ?? "",
    createdAt: overrides.createdAt ?? "2026-01-01T00:00:00.000Z",
    updatedAt: overrides.updatedAt ?? "2026-01-01T00:00:00.000Z",
    qualityScore: overrides.qualityScore ?? 92,
  };
}

describe("useToastAvoidance", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("returns 0 without toasts, lifts negatively when a Sonner toast appears, and resets on removal", async () => {
    const { result } = renderHook(() =>
      useToastAvoidance({
        enabled: true,
        side: "right",
        inLowerHalf: true,
      }),
    );

    expect(result.current).toBe(0);

    const toast = document.createElement("li");
    toast.setAttribute("data-sonner-toast", "");

    await act(async () => {
      document.body.appendChild(toast);
      await Promise.resolve();
    });

    expect(result.current).toBe(-72);

    await act(async () => {
      toast.remove();
      await Promise.resolve();
    });

    expect(result.current).toBe(0);
  });

  test("stays 0 when disabled, docked left, or in upper half", () => {
    const toast = document.createElement("li");
    toast.setAttribute("data-sonner-toast", "");
    document.body.appendChild(toast);

    const { result, rerender } = renderHook(
      (props: { enabled: boolean; side: "left" | "right"; inLowerHalf: boolean }) =>
        useToastAvoidance(props),
      {
        initialProps: { enabled: false, side: "right", inLowerHalf: true },
      },
    );

    expect(result.current).toBe(0);

    rerender({ enabled: true, side: "left", inLowerHalf: true });
    expect(result.current).toBe(0);

    rerender({ enabled: true, side: "right", inLowerHalf: false });
    expect(result.current).toBe(0);
  });
});

describe("buildScreenContextPrompt", () => {
  test("builds a French prompt with mapped page name, dataset, period, and active filters", () => {
    const prompt = buildScreenContextPrompt({
      pathname: "/dashboard/revenue",
      datasetName: "Transactions Q1",
      periodLabel: "1 janv. – 7 janv. 2026 · 7 j",
      activeFilters: [
        { field: "canal", value: "USSD" },
        { field: "statut", value: "SUCCESS" },
      ],
    });

    expect(prompt).toBe(
      "Contexte actuel : Page « Revenu » ; jeu de données « Transactions Q1 » ; période 1 janv. – 7 janv. 2026 · 7 j ; filtres actifs : canal = USSD, statut = SUCCESS. Explique ce qui est actuellement affiché à l'écran et mets en évidence les points clés ainsi que les anomalies éventuelles.",
    );
  });

  test("maps all known routes and omits missing optional context fields", () => {
    expect(
      buildScreenContextPrompt({
        pathname: "/dashboard/channels/details",
        datasetName: null,
        periodLabel: null,
        activeFilters: [],
      }),
    ).toContain("Page « Canaux »");
    expect(
      buildScreenContextPrompt({
        pathname: "/dashboard/analytics",
        datasetName: null,
        periodLabel: null,
        activeFilters: [],
      }),
    ).toContain("Page « Analyse »");
    expect(
      buildScreenContextPrompt({
        pathname: "/dashboard/data",
        datasetName: null,
        periodLabel: null,
        activeFilters: [],
      }),
    ).toContain("Page « Données brutes »");
    expect(
      buildScreenContextPrompt({
        pathname: "/dashboard/period",
        datasetName: null,
        periodLabel: null,
        activeFilters: [],
      }),
    ).toContain("Page « Période »");
    expect(
      buildScreenContextPrompt({
        pathname: null,
        datasetName: null,
        periodLabel: null,
        activeFilters: [],
      }),
    ).toBe(
      "Contexte actuel : Page « Vue d'ensemble ». Explique ce qui est actuellement affiché à l'écran et mets en évidence les points clés ainsi que les anomalies éventuelles.",
    );
  });
});

describe("useMascotScope", () => {
  beforeEach(() => {
    useDataStore.setState({ datasets: [], activeDatasetId: null });
    useTelecomTimeStore.setState({ periodRange: null });
  });

  test("combines active dataset and formatted period label and switches active dataset", () => {
    const first = createTestDataset({ id: "ds_1", name: "Dataset A" });
    const second = createTestDataset({ id: "ds_2", name: "Dataset B" });
    useDataStore.setState({ datasets: [first, second], activeDatasetId: "ds_1" });
    useTelecomTimeStore.setState({
      periodRange: { from: "2026-01-01", to: "2026-01-01" },
    });

    const { result } = renderHook(() => useMascotScope(), { wrapper });

    expect(result.current.datasetId).toBe("ds_1");
    expect(result.current.datasetName).toBe("Dataset A");
    expect(result.current.periodLabel).toBe("1 janv. 2026");
    expect(result.current.scopeLabel).toBe("Dataset A · 1 janv. 2026");
    expect(result.current.datasets).toEqual([
      { id: "ds_1", name: "Dataset A" },
      { id: "ds_2", name: "Dataset B" },
    ]);

    act(() => {
      result.current.selectDataset("ds_2");
    });

    expect(result.current.datasetId).toBe("ds_2");
    expect(result.current.scopeLabel).toBe("Dataset B · 1 janv. 2026");
  });
});

describe("useAnomalyNudge", () => {
  beforeEach(() => {
    useDataStore.setState({ datasets: [], activeDatasetId: null });
  });

  test("triggers when qualityScore < 75, stays null for >= 75, and dismisses cleanly", () => {
    const lowQuality = createTestDataset({
      id: "ds_low",
      name: "Recharges Brutes",
      qualityScore: 62.4,
    });
    const highQuality = createTestDataset({
      id: "ds_high",
      name: "Recharges Propres",
      qualityScore: 75,
    });

    useDataStore.setState({
      datasets: [lowQuality, highQuality],
      activeDatasetId: "ds_high",
    });

    const { result } = renderHook(() => useAnomalyNudge({ enabled: true }), { wrapper });

    expect(result.current.anomaly).toBeNull();

    act(() => {
      useDataStore.getState().setActiveDataset("ds_low");
    });

    expect(result.current.anomaly).toEqual({
      id: "ds_low",
      title: "Qualité faible (62%) — analyser ?",
      prompt:
        'Analyse les problèmes de qualité du jeu de données "Recharges Brutes" (score 62%) : valeurs manquantes, anomalies et colonnes à vérifier.',
    });

    act(() => {
      result.current.dismiss();
    });

    expect(result.current.anomaly).toBeNull();
  });

  test("stays null when disabled even for low quality datasets", () => {
    const lowQuality = createTestDataset({
      id: "ds_low",
      name: "Recharges Brutes",
      qualityScore: 40,
    });
    useDataStore.setState({
      datasets: [lowQuality],
      activeDatasetId: "ds_low",
    });

    const { result } = renderHook(() => useAnomalyNudge({ enabled: false }), { wrapper });
    expect(result.current.anomaly).toBeNull();
  });
});
