import { beforeEach, describe, expect, it } from "vitest";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop Store File Trash & Recovery", () => {
  beforeEach(() => {
    useDesktopStore.setState({ desktopFiles: [], recycleBin: [] });
  });

  it("moves a desktop file to recycle bin when removeDesktopFile is called", () => {
    const file: DesktopFile = {
      id: "f-test-report",
      name: "Rapport_Trimestriel.pdf",
      kind: "pdf",
      size: 4096,
      createdAt: Date.now(),
    };
    useDesktopStore.setState({ desktopFiles: [file] });

    useDesktopStore.getState().removeDesktopFile("f-test-report");

    expect(useDesktopStore.getState().desktopFiles).toHaveLength(0);
    expect(useDesktopStore.getState().recycleBin).toHaveLength(1);
    expect(useDesktopStore.getState().recycleBin[0]).toMatchObject({
      kind: "file",
      name: "Rapport_Trimestriel.pdf",
      payload: { file },
    });
  });

  it("moves a desktop file to recycle bin when moveToTrash is called", () => {
    const file: DesktopFile = {
      id: "f-test-excel",
      name: "Budget_2026.xlsx",
      kind: "xlsx",
      size: 8192,
      createdAt: Date.now(),
    };
    useDesktopStore.setState({ desktopFiles: [file] });

    useDesktopStore.getState().moveToTrash("f-test-excel");

    expect(useDesktopStore.getState().desktopFiles).toHaveLength(0);
    expect(useDesktopStore.getState().recycleBin).toHaveLength(1);
    expect(useDesktopStore.getState().recycleBin[0].name).toBe("Budget_2026.xlsx");
  });

  it("restores file back to desktopFiles when restoreFromBin is called", () => {
    const file: DesktopFile = {
      id: "f-restore",
      name: "Synthese.pptx",
      kind: "pptx",
      size: 10240,
      createdAt: Date.now(),
    };

    useDesktopStore.getState().recycle({
      id: "rb-f-restore",
      kind: "file",
      name: file.name,
      payload: { file },
    });

    expect(useDesktopStore.getState().recycleBin).toHaveLength(1);
    expect(useDesktopStore.getState().desktopFiles).toHaveLength(0);

    const restored = useDesktopStore.getState().restoreFromBin("rb-f-restore");
    expect(restored).toBeDefined();
    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(useDesktopStore.getState().desktopFiles).toContainEqual(file);
  });
});
