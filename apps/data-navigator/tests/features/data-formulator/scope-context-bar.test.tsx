import type { OperationalScope } from "@dn/ai-assistant";
import { type ChatMessage, useMoudirChatStore } from "@dn/ai-assistant/client";
import { ScopeContextBar } from "@dn/ai-assistant/components";
import {
  addAnalysisResultRef,
  ChatScopeRevisionConflictError,
  getChatScope,
  removeAnalysisResultRef,
  setChatScope,
  type TauriCommandInvoker,
} from "@dn/ai-assistant/operations";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { useDataStore } from "@/core/stores/data-store";

installMoudirChatHost();

const SYNTHETIC_SCOPE: OperationalScope = {
  v: 1,
  datasetId: "ds-ops-1",
  datasetGeneration: "gen-001",
  period: {
    start: "2026-04-01",
    end: "2026-04-02",
    timezone: "Africa/Tunis",
  },
  comparison: {
    rule: "previous-day",
  },
  population: "Transactions réussies",
  filters: [{ dimensionId: "canal", op: "in", values: ["M-Money", "USSD"] }],
  specFingerprint: "sha256:synthetic",
  metricVariants: {
    "successful-amount": "gross-tnd",
  },
};

describe("ScopeContextBar & Slice 3 renderer scope state", () => {
  beforeEach(() => {
    useDataStore.setState({
      datasets: [],
      activeDatasetId: null,
    });
    useMoudirChatStore.setState({
      activeId: "conv-1",
      messages: [],
      activeFilters: [],
      scopeRevision: 1,
      conversationScope: null,
      scopeStatus: "idle",
      pendingSelection: null,
    });
  });

  it("renders dataset, period, comparison, population, variant, filter, and selection chips with accessible button roles and aria-labels", () => {
    useDataStore.setState({
      datasets: [
        {
          id: "ds-ops-1",
          name: "DailyTransactions_20260401.csv",
          tableName: "daily_transactions",
          viewName: "v_daily_transactions",
          columns: [],
          rowCount: 1200,
          sizeBytes: 64000,
          format: "csv",
          source: "upload",
          createdAt: Date.now(),
        },
      ],
      activeDatasetId: "ds-ops-1",
    });

    useMoudirChatStore.setState({
      conversationScope: SYNTHETIC_SCOPE,
      pendingSelection: {
        resultId: "res-42",
        fieldId: "canal",
        value: "M-Money",
        action: "comparer",
      },
    });

    render(<ScopeContextBar />);

    const datasetBtn = screen.getByRole("button", { name: /Source de données/i });
    const periodBtn = screen.getByRole("button", {
      name: /Période : 2026-04-01 → 2026-04-02 \(Africa\/Tunis\)/i,
    });
    const comparisonBtn = screen.getByRole("button", {
      name: /Comparaison : Veille \(J-1\)/i,
    });
    const removeFilterBtn = screen.getByRole("button", {
      name: /Retirer le filtre canal/i,
    });
    const removeSelectionBtn = screen.getByRole("button", {
      name: /Retirer la sélection canal M-Money/i,
    });

    expect(datasetBtn).toBeInTheDocument();
    expect(periodBtn).toBeInTheDocument();
    expect(comparisonBtn).toBeInTheDocument();
    expect(removeFilterBtn).toBeInTheDocument();
    expect(removeSelectionBtn).toBeInTheDocument();
    expect(screen.getByTestId("scope-population-chip")).toHaveTextContent("Transactions réussies");
    expect(screen.getByTestId("scope-variant-chip-successful-amount")).toHaveTextContent(
      "gross-tnd",
    );
    expect(screen.getByTestId("scope-selection-chip")).toHaveTextContent(
      "Comparer · canal : M-Money",
    );
  });

  it("calls setPendingSelection(null) when removing a staged chart selection chip", () => {
    const spy = vi.spyOn(useMoudirChatStore.getState(), "setPendingSelection");
    useMoudirChatStore.setState({
      pendingSelection: {
        resultId: "res-99",
        fieldId: "region",
        value: "Tunis",
        action: "decomposer",
      },
    });

    render(<ScopeContextBar />);

    const removeBtn = screen.getByRole("button", {
      name: /Retirer la sélection region Tunis/i,
    });
    fireEvent.click(removeBtn);

    expect(spy).toHaveBeenCalledWith(null);
    expect(useMoudirChatStore.getState().pendingSelection).toBeNull();
    expect(screen.queryByTestId("scope-selection-chip")).toBeNull();
    spy.mockRestore();
  });

  it("renders unavailable state clearly when no dataset or scope is set", () => {
    useMoudirChatStore.setState({
      conversationScope: null,
      scopeStatus: "unavailable",
    });

    render(<ScopeContextBar />);

    const datasetChip = screen.getByTestId("scope-dataset-chip");
    expect(datasetChip).toHaveAttribute("data-unavailable", "true");
    expect(datasetChip).toHaveTextContent("Aucune source");
    expect(datasetChip).toHaveAttribute(
      "aria-label",
      "Source de données : Aucune source (indisponible)",
    );
    expect(screen.getByTestId("scope-period-chip")).toHaveTextContent("Période libre");
    expect(screen.getByTestId("scope-comparison-chip")).toHaveTextContent("Sans comparaison");
  });

  it("renders a conflict banner with a 1-click refresh button when scopeStatus is conflict", () => {
    const loadSpy = vi.fn().mockResolvedValue(undefined);
    useMoudirChatStore.setState({
      activeId: "conv-conflict",
      scopeStatus: "conflict",
      loadConversationScope: loadSpy,
    });

    render(<ScopeContextBar />);

    expect(screen.getByRole("alert")).toHaveTextContent(/périmètre a été modifié/i);
    const refreshBtn = screen.getByRole("button", { name: /Actualiser le périmètre/i });
    fireEvent.click(refreshBtn);

    expect(loadSpy).toHaveBeenCalledWith("conv-conflict");
  });

  it("applyChartPresentation updates a chart part locally without invoking IPC or the model", () => {
    const initialMessage: ChatMessage = {
      id: "msg-chart-1",
      role: "assistant",
      content: "Voici la répartition par canal.",
      status: "done",
      createdAt: 1_700_000_000_000,
      parts: [
        {
          kind: "chart",
          chartType: "bar",
          x: "canal",
          y: "amount",
          aggregate: "sum",
          title: "Montant par canal",
          datasetId: "ds-ops-1",
          sourceKind: "verified-result",
          resultId: "res-42",
        },
      ],
    };

    useMoudirChatStore.setState({ messages: [initialMessage] });

    useMoudirChatStore.getState().applyChartPresentation("msg-chart-1", 0, {
      chartType: "line",
      sort: "desc",
      limit: 5,
      showValues: true,
    });

    const updatedPart = useMoudirChatStore.getState().messages[0]?.parts[0];
    expect(updatedPart).toMatchObject({
      kind: "chart",
      chartType: "line",
      sort: "desc",
      limit: 5,
      sourceKind: "verified-result",
      resultId: "res-42",
      presentation: {
        chartType: "line",
        sort: "desc",
        limit: 5,
        showValues: true,
      },
    });
  });

  it("operations-chat-client scope and result-ref helpers invoke expected Tauri commands and surface revision-conflict", async () => {
    const calls: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
    const invoker: TauriCommandInvoker = async <T,>(
      cmd: string,
      args?: Record<string, unknown>,
    ) => {
      calls.push({ cmd, args });
      if (cmd === "chat_scope_get") {
        return { revision: 3, scope: SYNTHETIC_SCOPE, status: "ready" } as T;
      }
      if (cmd === "chat_scope_set") {
        throw new Error("revision-conflict: expected 2, actual 3");
      }
      return undefined as T;
    };

    const scopeRes = await getChatScope("conv-1", invoker);
    expect(scopeRes).toEqual({ revision: 3, scope: SYNTHETIC_SCOPE, status: "ready" });

    await expect(
      setChatScope(
        { conversationId: "conv-1", expectedRevision: 2, scope: SYNTHETIC_SCOPE },
        invoker,
      ),
    ).rejects.toBeInstanceOf(ChatScopeRevisionConflictError);

    await addAnalysisResultRef(
      { resultId: "res-42", ownerKind: "message", ownerId: "msg-1" },
      invoker,
    );
    await removeAnalysisResultRef(
      { resultId: "res-42", ownerKind: "message", ownerId: "msg-1" },
      invoker,
    );

    expect(calls.map((c) => c.cmd)).toEqual([
      "chat_scope_get",
      "chat_scope_set",
      "analysis_result_ref_add",
      "analysis_result_ref_remove",
    ]);
  });
});
