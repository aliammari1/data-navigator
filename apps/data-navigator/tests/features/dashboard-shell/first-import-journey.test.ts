import { describe, expect, it } from "vitest";
import {
  computeChromeHiddenForFirstImport,
  DASHBOARD_UPLOAD_PATH,
  isDashboardUploadPath,
} from "@/features/dashboard-shell/shell/first-import-journey";
import { useShellStore } from "@/features/dashboard-shell/shell/shell-store";

describe("first-import journey", () => {
  it("hides chrome only for the empty-catalog upload journey", () => {
    expect(
      computeChromeHiddenForFirstImport({
        canUpload: true,
        framed: false,
        desktopActive: false,
        catalogBootstrapped: true,
        datasetCount: 0,
        workspaceRevealPhase: undefined,
      }),
    ).toBe(true);
    expect(
      computeChromeHiddenForFirstImport({
        canUpload: true,
        framed: false,
        desktopActive: false,
        catalogBootstrapped: true,
        datasetCount: 2,
        workspaceRevealPhase: undefined,
      }),
    ).toBe(false);
  });

  it("recognizes the upload route", () => {
    expect(isDashboardUploadPath(DASHBOARD_UPLOAD_PATH)).toBe(true);
    expect(isDashboardUploadPath("/dashboard/upload/extra")).toBe(true);
    expect(isDashboardUploadPath("/dashboard/telecom-report/overview")).toBe(false);
  });

  it("runs workspace reveal without persisting it", () => {
    useShellStore.setState({ workspaceReveal: null });
    useShellStore.getState().beginWorkspaceReveal("/dashboard/telecom-report/overview");
    expect(useShellStore.getState().workspaceReveal).toEqual({
      phase: "celebrating",
      destinationPath: "/dashboard/telecom-report/overview",
    });
    useShellStore.getState().setWorkspaceRevealPhase("revealing");
    expect(useShellStore.getState().workspaceReveal?.phase).toBe("revealing");
    useShellStore.getState().setWorkspaceRevealPhase("settled");
    expect(useShellStore.getState().workspaceReveal?.phase).toBe("settled");
    useShellStore.getState().clearWorkspaceReveal();
    expect(useShellStore.getState().workspaceReveal).toBeNull();
  });
});
