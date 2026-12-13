import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PlainFileViewer from "../src/components/PlainFileViewer.js";
import { type DocumentsHost, DocumentsHostProvider } from "../src/host.js";

afterEach(() => {
  cleanup();
});

const host: DocumentsHost = {
  readLocalFile: async () => new TextEncoder().encode("hello from host").buffer as ArrayBuffer,
  writeLocalFile: async () => undefined,
  copyText: async () => undefined,
  print: () => undefined,
  download: () => undefined,
  useWindowId: () => "window-1",
  useIsActiveWindow: () => true,
  useStoredFile: () => undefined,
  useFileActions: () => ({
    updateContent: () => undefined,
    addVersion: () => undefined,
    restoreVersion: () => false,
  }),
  addFile: () => "file-1",
  hasLocalFileAccess: () => true,
  runReadOnlyQuery: async () => [],
  openApp: () => undefined,
  askMoudir: () => undefined,
  useGenerateText: () => async () => undefined,
  useDesktopFiles: () => [],
  useActiveDataset: () => undefined,
  useCatalogExport: () => undefined,
  useCatalogExports: () => [],
  updateCatalogExport: () => undefined,
};

describe("DocumentsHost", () => {
  it("reads file content through the injected host", async () => {
    render(
      <DocumentsHostProvider host={host}>
        <PlainFileViewer
          file={{ id: "f1", name: "note.json", kind: "json", path: "/tmp/note.json" }}
        />
      </DocumentsHostProvider>,
    );
    expect(await screen.findByDisplayValue("hello from host")).toBeDefined();
  });

  it("fails fast when rendered without a host", () => {
    expect(() =>
      render(<PlainFileViewer file={{ id: "f1", name: "note.json", kind: "json" }} />),
    ).toThrow("useDocumentsHost must be used inside DocumentsHostProvider");
  });
});
