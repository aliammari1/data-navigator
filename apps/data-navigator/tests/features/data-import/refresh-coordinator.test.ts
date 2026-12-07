import { RefreshAvailabilityBanner } from "@dn/ai-assistant/components";
import {
  BriefRevisionConflictError,
  notifyImportCommitted,
  OperationsChatCapabilityError,
  type RefreshRun,
  saveBriefRevision,
  type TauriCommandInvoker,
} from "@dn/ai-assistant/operations";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRefreshCoordinator } from "@/adapters/import/refresh-coordinator";

afterEach(() => {
  cleanup();
});

function makeRefreshRun(overrides: Partial<RefreshRun> = {}): RefreshRun {
  return {
    id: "run-001",
    savedAnalysisId: "sa-001",
    targetGeneration: "gen-002",
    definitionFingerprint: "sha256:def-001",
    status: "termine",
    resultIds: ["res-002"],
    diff: {
      previousGeneration: "gen-001",
      targetGeneration: "gen-002",
      previousPeriod: "2026-12-01 → 2026-12-02",
      targetPeriod: "2026-12-02 → 2026-12-03",
    },
    errorFr: null,
    startedAt: 1_700_000_000_000,
    finishedAt: 1_700_000_005_000,
    ...overrides,
  };
}

describe("createRefreshCoordinator", () => {
  it("deduplicates concurrent and repeated notifications for the same (datasetId, generation)", async () => {
    let resolveFirst: ((value: { runIds: string[] }) => void) | null = null;
    const notify = vi.fn(
      () =>
        new Promise<{ runIds: string[] }>((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const coordinator = createRefreshCoordinator({
      notify,
      isAvailable: () => true,
    });

    const first = coordinator.onImportCommitted({
      datasetId: "ds-telecom-1",
      generation: "gen-42",
    });
    const concurrentDuplicate = coordinator.onImportCommitted({
      datasetId: "ds-telecom-1",
      generation: "gen-42",
    });

    // Flush one microtask so the serialized queue enters `notify`.
    await Promise.resolve();
    resolveFirst?.({ runIds: ["run-a"] });
    const [r1, r2] = await Promise.all([first, concurrentDuplicate]);

    const sequentialDuplicate = await coordinator.onImportCommitted({
      datasetId: "ds-telecom-1",
      generation: "gen-42",
    });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({
      datasetId: "ds-telecom-1",
      generation: "gen-42",
    });
    expect(r1).toEqual({ triggered: true, runIds: ["run-a"] });
    expect(r2).toEqual({ triggered: true, runIds: ["run-a"] });
    expect(sequentialDuplicate).toEqual({ triggered: false, runIds: [] });
  });

  it("serializes overlapping notifications for distinct (datasetId, generation) keys", async () => {
    const order: string[] = [];
    let releaseFirst: (() => void) | null = null;

    const notify = vi.fn(async (input: { datasetId: string; generation: string }) => {
      order.push(`start:${input.datasetId}:${input.generation}`);
      if (input.generation === "gen-1") {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
      order.push(`end:${input.datasetId}:${input.generation}`);
      return { runIds: [`run-${input.generation}`] };
    });

    const coordinator = createRefreshCoordinator({
      notify,
      isAvailable: () => true,
    });

    const p1 = coordinator.onImportCommitted({ datasetId: "ds-1", generation: "gen-1" });
    const p2 = coordinator.onImportCommitted({ datasetId: "ds-1", generation: "gen-2" });

    // Wait a microtask so p1 enters notify while p2 remains queued.
    await Promise.resolve();
    expect(order).toEqual(["start:ds-1:gen-1"]);

    releaseFirst?.();
    const [res1, res2] = await Promise.all([p1, p2]);

    expect(order).toEqual([
      "start:ds-1:gen-1",
      "end:ds-1:gen-1",
      "start:ds-1:gen-2",
      "end:ds-1:gen-2",
    ]);
    expect(res1).toEqual({ triggered: true, runIds: ["run-gen-1"] });
    expect(res2).toEqual({ triggered: true, runIds: ["run-gen-2"] });
  });

  it("skips cleanly when runtime is unavailable or locked without throwing", async () => {
    const notify = vi.fn();
    const unavailable = createRefreshCoordinator({
      notify,
      isAvailable: () => false,
    });

    const skipped = await unavailable.onImportCommitted({
      datasetId: "ds-1",
      generation: "gen-1",
    });

    expect(skipped).toEqual({ triggered: false, runIds: [] });
    expect(notify).not.toHaveBeenCalled();

    const lockedCoordinator = createRefreshCoordinator({
      isAvailable: () => true,
      notify: vi.fn().mockRejectedValue(new OperationsChatCapabilityError("Session verrouillée")),
    });

    const lockedResult = await lockedCoordinator.onImportCommitted({
      datasetId: "ds-1",
      generation: "gen-2",
    });

    expect(lockedResult).toEqual({ triggered: false, runIds: [] });
  });

  it("invokes refresh_on_import_committed with exact datasetId and generation", async () => {
    const invoker: TauriCommandInvoker = vi.fn(async <T>() => ({ runIds: ["run-99"] }) as T);

    const coordinator = createRefreshCoordinator({
      isAvailable: () => true,
      notify: (input) => notifyImportCommitted(input, invoker),
    });

    const result = await coordinator.onImportCommitted({
      datasetId: "ds-exact-7",
      generation: "gen-exact-20261204",
    });

    expect(invoker).toHaveBeenCalledWith("refresh_on_import_committed", {
      input: {
        datasetId: "ds-exact-7",
        generation: "gen-exact-20261204",
      },
    });
    expect(result).toEqual({ triggered: true, runIds: ["run-99"] });
  });

  it("surfaces revision-conflict clearly in saveBriefRevision", async () => {
    const invoker: TauriCommandInvoker = vi.fn(async () => {
      throw new Error("revision-conflict: brief updated concurrently");
    });

    await expect(
      saveBriefRevision(
        {
          briefId: "brief-1",
          expectedRevision: 2,
          content: {
            situation: "Situation",
            impact: "Impact",
            faitsVerifies: [],
            pointsOuverts: [],
          },
        },
        invoker,
      ),
    ).rejects.toBeInstanceOf(BriefRevisionConflictError);
  });
});

describe("RefreshAvailabilityBanner", () => {
  it("renders provenance summary, unequal-period and incomplete-days warning, and fires onAdopt and onToggleEnabled", () => {
    const onAdopt = vi.fn();
    const onToggleEnabled = vi.fn();
    const run = makeRefreshRun({
      diff: {
        previousPeriod: "2026-12-01 → 2026-12-02",
        targetPeriod: "2026-12-02 → 2026-12-03",
        unequalComparison: true,
        incompleteDays: ["2026-12-03"],
      },
    });

    render(
      createElement(RefreshAvailabilityBanner, {
        run,
        refreshEnabled: true,
        onAdopt,
        onToggleEnabled,
      }),
    );

    expect(screen.getByTestId("refresh-availability-banner")).toHaveTextContent(
      "Nouveaux résultats disponibles",
    );
    expect(screen.getByTestId("refresh-provenance-summary")).toHaveTextContent(
      "2026-12-01 → 2026-12-02 → 2026-12-02 → 2026-12-03",
    );
    expect(screen.getByTestId("refresh-comparability-warning")).toHaveTextContent(
      /Couverture de comparaison inégale/i,
    );
    expect(screen.getByTestId("refresh-comparability-warning")).toHaveTextContent("2026-12-03");

    fireEvent.click(screen.getByTestId("refresh-adopt-button"));
    expect(onAdopt).toHaveBeenCalledWith("run-001");

    fireEvent.click(screen.getByTestId("refresh-toggle-button"));
    expect(onToggleEnabled).toHaveBeenCalledWith(false);
  });

  it("renders cancel and reactivate controls for an in-progress paused refresh run", () => {
    const onCancel = vi.fn();
    const onToggleEnabled = vi.fn();
    const run = makeRefreshRun({
      id: "run-active-2",
      status: "en-cours",
    });

    render(
      createElement(RefreshAvailabilityBanner, {
        run,
        refreshEnabled: false,
        onCancel,
        onToggleEnabled,
      }),
    );

    expect(screen.queryByTestId("refresh-adopt-button")).toBeNull();

    fireEvent.click(screen.getByTestId("refresh-cancel-button"));
    expect(onCancel).toHaveBeenCalledWith("run-active-2");

    const toggleBtn = screen.getByTestId("refresh-toggle-button");
    expect(toggleBtn).toHaveTextContent("Réactiver");
    fireEvent.click(toggleBtn);
    expect(onToggleEnabled).toHaveBeenCalledWith(true);
  });
});
