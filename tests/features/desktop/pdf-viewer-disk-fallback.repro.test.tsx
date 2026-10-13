import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFoldersStore } from "@/core/stores/folders-store";
import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";

vi.mock("@/platform/electron/electron-fs", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/platform/electron/electron-fs")>();
  return {
    ...mod,
    hasElectronFS: () => true,
    readLocalFile: vi.fn(async (_path: string) => new Uint8Array([0x25, 0x50, 0x44, 0x46]).buffer),
  };
});

const { readLocalFile } = await import("@/platform/electron/electron-fs");

describe("PdfViewerScreen disk fallback (repro: path-only entry)", () => {
  const pathOnlyFile: DesktopFile = {
    id: "file-export-abc",
    exportId: "export-abc",
    name: "2.pdf",
    kind: "pdf",
    size: 704 * 1024,
    createdAt: Date.now(),
    path: "/tmp/whatever/2.pdf",
  };

  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [pathOnlyFile],
      recycleBin: [],
      zCounter: 0,
      spawnSeed: 0,
    });
    useFoldersStore.setState({
      catalogExports: [
        {
          id: "export-abc",
          name: "2.pdf",
          kind: "pdf",
          path: "/data/exports/export-abc.pdf",
          size: 704 * 1024,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    vi.clearAllMocks();
  });

  it("loads the binary from disk when the entry has no dataUrl", async () => {
    render(<PdfViewerScreen fileId="file-export-abc" />);

    await waitFor(() => {
      expect(readLocalFile).toHaveBeenCalled();
    });
    const obj = document.querySelector("object[data]");
    expect(obj).not.toBeNull();
    expect(obj?.getAttribute("data")).toMatch(/^blob:/);
    expect(screen.queryByText("Fichier binaire non chargé en mémoire.")).not.toBeInTheDocument();
  });
});
