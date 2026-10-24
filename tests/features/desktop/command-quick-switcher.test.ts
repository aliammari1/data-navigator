import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveCommands } from "@/features/desktop/core/commands";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Spotlight Quick-Switcher — Windows and Desktop Files", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [],
    });
  });

  it("surfaces matching open windows and focuses/restores them when executed", () => {
    const focusSpy = vi.fn();
    const restoreSpy = vi.fn();

    useDesktopStore.setState({
      windows: [
        {
          id: "win-1",
          appId: "telecom",
          title: "Rapport Télécom — Avril 2026",
          x: 0,
          y: 0,
          w: 800,
          h: 600,
          z: 2,
          minimized: true,
          maximized: false,
        },
        {
          id: "win-2",
          appId: "folders",
          title: "Dossiers",
          x: 50,
          y: 50,
          w: 600,
          h: 400,
          z: 1,
          minimized: false,
          maximized: false,
        },
      ],
      focusWindow: focusSpy,
      restoreWindow: restoreSpy,
    });

    const results = resolveCommands("telecom");
    const windowResult = results.find((r) => r.id === "window:win-1");

    expect(windowResult).toBeDefined();
    expect(windowResult?.title).toBe("Rapport Télécom — Avril 2026");
    expect(windowResult?.kind).toBe("window");
    expect(windowResult?.subtitle).toContain("minimisée");

    // Execute run()
    windowResult?.run();

    expect(restoreSpy).toHaveBeenCalledWith("win-1");
    expect(focusSpy).toHaveBeenCalledWith("win-1");
  });

  it("surfaces matching desktop files and opens them directly", () => {
    const openAppMock = vi.fn();

    useDesktopStore.setState({
      desktopFiles: [
        {
          id: "file-budget",
          name: "Budget 2026.xlsx",
          kind: "xlsx",
          x: 20,
          y: 20,
          dataUrl: "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,",
        },
        {
          id: "file-report",
          name: "Rapport Annuel.pdf",
          kind: "pdf",
          x: 20,
          y: 100,
          dataUrl: "data:application/pdf;base64,",
        },
      ],
    });

    const results = resolveCommands("budget", { openApp: openAppMock });
    const fileResult = results.find((r) => r.id === "file:file-budget");

    expect(fileResult).toBeDefined();
    expect(fileResult?.title).toBe("Budget 2026.xlsx");
    expect(fileResult?.kind).toBe("file");
    expect(fileResult?.subtitle).toContain("XLSX");

    // Execute run()
    fileResult?.run();

    expect(openAppMock).toHaveBeenCalledWith(
      "document-editor",
      expect.objectContaining({
        props: expect.objectContaining({ fileId: "file-budget" }),
      }),
    );
  });
});
