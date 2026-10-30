import { deflateRawSync } from "node:zlib";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFoldersStore } from "@/core/stores/folders-store";
import { WindowProvider } from "@/features/desktop/core/menu/window-context";
import DocumentEditorScreen from "@/features/desktop/screens/DocumentEditorScreen";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

const { renderEditableExport } = vi.hoisted(() => ({
  renderEditableExport: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
}));
vi.mock("@/features/desktop/lib/editable-export", () => ({ renderEditableExport }));

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const readFile = vi.fn<(path: string) => Promise<ArrayBuffer>>();
const writeFile = vi.fn(async (_path: string, _bytes: ArrayBuffer) => {});
const openLocalFile = vi.fn(async (_path: string) => {});

function officeFixture(name: string, xml: string): ArrayBuffer {
  return officeFixtureEntries([[name, xml]]);
}

function officeFixtureEntries(files: Array<[string, string]>): ArrayBuffer {
  const entries = files.map(([name, xml]) => ({
    name: encoder.encode(name),
    content: encoder.encode(xml),
    compressed: deflateRawSync(encoder.encode(xml)),
  }));
  const central = entries.reduce(
    (size, entry) => size + 30 + entry.name.length + entry.compressed.length,
    0,
  );
  const centralSize = entries.reduce((size, entry) => size + 46 + entry.name.length, 0);
  const out = new Uint8Array(central + centralSize + 22);
  const view = new DataView(out.buffer);
  let local = 0;
  let directory = central;
  for (const entry of entries) {
    view.setUint32(local, 0x04034b50, true);
    view.setUint16(local + 4, 20, true);
    view.setUint16(local + 8, 8, true);
    view.setUint32(local + 18, entry.compressed.length, true);
    view.setUint32(local + 22, entry.content.length, true);
    view.setUint16(local + 26, entry.name.length, true);
    out.set(entry.name, local + 30);
    out.set(entry.compressed, local + 30 + entry.name.length);
    view.setUint32(directory, 0x02014b50, true);
    view.setUint16(directory + 4, 20, true);
    view.setUint16(directory + 6, 20, true);
    view.setUint16(directory + 10, 8, true);
    view.setUint32(directory + 20, entry.compressed.length, true);
    view.setUint32(directory + 24, entry.content.length, true);
    view.setUint16(directory + 28, entry.name.length, true);
    view.setUint32(directory + 42, local, true);
    out.set(entry.name, directory + 46);
    local += 30 + entry.name.length + entry.compressed.length;
    directory += 46 + entry.name.length;
  }
  const end = directory;
  view.setUint32(end, 0x06054b50, true);
  view.setUint16(end + 8, entries.length, true);
  view.setUint16(end + 10, entries.length, true);
  view.setUint32(end + 12, centralSize, true);
  view.setUint32(end + 16, central, true);
  return out.buffer;
}

const source = {
  type: "telecom",
  data: {
    reportDate: "2026-10-08",
    fileName: "Transactions.csv",
    kpiRows: [["Volume", 42]],
    statusData: [{ status: "Success", count: 42, amount: 100 }],
    overviewSections: ["status"],
    includeCanalDataset: true,
    inclOperators: false,
    deckBrief: {
      source: "local",
      brief: {
        executiveSummary: "Initial summary",
        keyFindings: [{ title: "Finding", summary: "Before", bullets: [], risk: "low" }],
        recommendedActions: ["Review"],
        speakerNotes: [],
      },
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  useDesktopStore.setState({ desktopFiles: [] });
  readFile.mockResolvedValue(encoder.encode(JSON.stringify(source)).buffer);
  Object.assign(window, {
    electronFS: { readFile, writeFile, openLocalFile },
  });
  useFoldersStore.setState({
    catalogExports: [
      {
        id: "export-1",
        name: "Daily report.pdf",
        kind: "pdf",
        path: "/managed/Daily report.pdf",
        sourcePath: "/managed/Daily report.source.json",
        sourceType: "telecom",
        size: 120,
        createdAt: "2026-10-08T12:00:00.000Z",
      },
    ],
  });
});

describe("DocumentEditorScreen", () => {
  it("routes Office keyboard shortcuts only to the frontmost window", async () => {
    const fixture = officeFixture(
      "word/document.xml",
      '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>Before</w:t></w:r></w:p></w:body></w:document>',
    );
    readFile.mockResolvedValue(fixture);
    useDesktopStore.setState({
      windows: [
        {
          id: "office-a",
          appId: "document-editor",
          title: "A",
          x: 0,
          y: 0,
          w: 800,
          h: 600,
          z: 1,
          minimized: false,
          maximized: false,
        },
        {
          id: "office-b",
          appId: "document-editor",
          title: "B",
          x: 0,
          y: 0,
          w: 800,
          h: 600,
          z: 2,
          minimized: false,
          maximized: false,
        },
      ],
      zCounter: 2,
    });
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    try {
      render(
        <>
          <div data-testid="office-a">
            <WindowProvider windowId="office-a" appId="document-editor">
              <DocumentEditorScreen
                file={{
                  id: "a",
                  name: "A.docx",
                  kind: "docx",
                  path: "/local/A.docx",
                  size: 100,
                  createdAt: Date.now(),
                }}
              />
            </WindowProvider>
          </div>
          <div data-testid="office-b">
            <WindowProvider windowId="office-b" appId="document-editor">
              <DocumentEditorScreen
                file={{
                  id: "b",
                  name: "B.docx",
                  kind: "docx",
                  path: "/local/B.docx",
                  size: 100,
                  createdAt: Date.now(),
                }}
              />
            </WindowProvider>
          </div>
        </>,
      );
      const first = within(screen.getByTestId("office-a"));
      const second = within(screen.getByTestId("office-b"));
      fireEvent.click(await first.findByRole("button", { name: "Modifier le texte" }));
      fireEvent.click(await second.findByRole("button", { name: "Modifier le texte" }));
      fireEvent.change(first.getByLabelText("Paragraphe 1"), { target: { value: "First edit" } });
      fireEvent.change(second.getByLabelText("Paragraphe 1"), { target: { value: "Second edit" } });

      fireEvent.keyDown(window, { key: "z", ctrlKey: true, metaKey: true });
      expect(first.getByLabelText("Paragraphe 1")).toHaveValue("First edit");
      expect(second.getByLabelText("Paragraphe 1")).toHaveValue("Before");
      fireEvent.keyDown(window, { key: "y", ctrlKey: true, metaKey: true });
      expect(second.getByLabelText("Paragraphe 1")).toHaveValue("Second edit");

      fireEvent.keyDown(window, { key: "s", ctrlKey: true, metaKey: true });
      await waitFor(() => expect(writeFile).toHaveBeenCalledTimes(1));
      expect(writeFile).toHaveBeenCalledWith("/local/B.docx", expect.any(ArrayBuffer));
      fireEvent.keyDown(window, { key: "p", ctrlKey: true, metaKey: true });
      expect(print).toHaveBeenCalledTimes(1);

      act(() => useDesktopStore.getState().focusWindow("office-a"));
      fireEvent.keyDown(window, { key: "s", ctrlKey: true, metaKey: true });
      await waitFor(() => expect(writeFile).toHaveBeenCalledTimes(2));
      expect(writeFile).toHaveBeenCalledWith("/local/A.docx", expect.any(ArrayBuffer));
    } finally {
      print.mockRestore();
    }
  });

  it("edits the source and saves regenerated bytes only to the managed catalogue copy", async () => {
    render(<DocumentEditorScreen exportId="export-1" />);

    fireEvent.change(await screen.findByLabelText("Résumé exécutif"), {
      target: { value: "Updated summary" },
    });
    fireEvent.change(screen.getByLabelText("Valeur de Volume"), {
      target: { value: "56" },
    });
    expect(screen.getByText("Modifications non enregistrées")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));

    await waitFor(() =>
      expect(screen.getByText("Enregistré dans le catalogue")).toBeInTheDocument(),
    );
    expect(renderEditableExport).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "telecom",
        data: expect.objectContaining({
          kpiRows: [["Volume", "56"]],
          deckBrief: expect.objectContaining({
            brief: expect.objectContaining({ executiveSummary: "Updated summary" }),
          }),
        }),
      }),
      "pdf",
    );
    expect(writeFile).toHaveBeenCalledWith("/managed/Daily report.pdf", expect.any(ArrayBuffer));
    const sourceWrite = writeFile.mock.calls.find(([path]) => path.endsWith(".source.json"));
    expect(sourceWrite).toBeDefined();
    expect(JSON.parse(decoder.decode(sourceWrite?.[1]))).toEqual(
      expect.objectContaining({ type: "telecom" }),
    );
    expect(useFoldersStore.getState().catalogExports[0]?.size).toBe(3);
  });

  it("keeps a legacy export inside the app without an external-open action", async () => {
    useFoldersStore.setState({
      catalogExports: [
        {
          id: "legacy",
          name: "Legacy.xlsx",
          kind: "xlsx",
          path: "/managed/Legacy.xlsx",
          size: 10,
          createdAt: "2026-10-08T12:00:00.000Z",
        },
      ],
    });
    render(<DocumentEditorScreen exportId="legacy" />);

    expect(screen.getByText(/lecture dans l.application/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enregistrer dans le catalogue" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ouvrir avec l'application système" })).toBeNull();
    expect(openLocalFile).not.toHaveBeenCalled();
  });

  it("retains dirty edits when regeneration fails", async () => {
    renderEditableExport.mockRejectedValueOnce(new Error("generator failed"));
    render(<DocumentEditorScreen exportId="export-1" />);
    fireEvent.change(await screen.findByLabelText("Date du rapport"), {
      target: { value: "2026-10-09" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/generator failed/i));
    expect(screen.getByLabelText("Date du rapport")).toHaveValue("2026-10-09");
    expect(screen.getByText("Modifications non enregistrées")).toBeInTheDocument();
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("previews the managed PDF and refreshes the preview after saving", async () => {
    const pdfBytes = new Uint8Array([37, 80, 68, 70]).buffer;
    readFile.mockImplementation(async (path: string) =>
      path.endsWith(".pdf") ? pdfBytes : encoder.encode(JSON.stringify(source)).buffer,
    );
    const makeUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValueOnce("blob:before")
      .mockReturnValueOnce("blob:after");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    try {
      render(<DocumentEditorScreen exportId="export-1" />);
      expect(await screen.findByTitle("Aperçu PDF du catalogue")).toHaveAttribute(
        "src",
        "blob:before",
      );
      fireEvent.change(screen.getByLabelText("Fichier source"), {
        target: { value: "Updated.csv" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));
      await waitFor(() =>
        expect(screen.getByTitle("Aperçu PDF du catalogue")).toHaveAttribute("src", "blob:after"),
      );
      expect(makeUrl).toHaveBeenCalledTimes(2);
      expect(revokeUrl).toHaveBeenCalledWith("blob:before");
    } finally {
      makeUrl.mockRestore();
      revokeUrl.mockRestore();
    }
  });

  it("edits findings and recommended actions that appear in regenerated reports", async () => {
    render(<DocumentEditorScreen exportId="export-1" />);
    fireEvent.change(await screen.findByLabelText("Résumé du constat 1"), {
      target: { value: "After" },
    });
    fireEvent.change(screen.getByLabelText("Action recommandée 1"), {
      target: { value: "Investigate" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));
    await waitFor(() =>
      expect(screen.getByText("Enregistré dans le catalogue")).toBeInTheDocument(),
    );
    expect(renderEditableExport).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deckBrief: expect.objectContaining({
            brief: expect.objectContaining({
              keyFindings: [expect.objectContaining({ summary: "After" })],
              recommendedActions: ["Investigate"],
            }),
          }),
        }),
      }),
      "pdf",
    );
  });

  it("edits a Moudir presentation title and assistant analysis", async () => {
    useFoldersStore.setState({
      catalogExports: [
        {
          id: "presentation",
          name: "Presentation.pptx",
          kind: "pptx",
          path: "/managed/Presentation.pptx",
          sourcePath: "/managed/Presentation.source.json",
          sourceType: "moudir",
          size: 100,
          createdAt: "2026-10-08T12:00:00.000Z",
        },
      ],
    });
    readFile.mockResolvedValue(
      encoder.encode(
        JSON.stringify({
          type: "moudir",
          data: {
            options: { title: "Old title", subtitle: "Old subtitle" },
            messages: [
              {
                id: "assistant-1",
                role: "assistant",
                content: "Old insight",
                parts: [],
                status: "done",
                createdAt: 1,
              },
            ],
          },
        }),
      ).buffer,
    );
    render(<DocumentEditorScreen exportId="presentation" />);
    fireEvent.change(await screen.findByLabelText("Titre"), { target: { value: "New title" } });
    fireEvent.change(screen.getByLabelText("Analyse"), { target: { value: "New insight" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));
    await waitFor(() =>
      expect(screen.getByText("Enregistré dans le catalogue")).toBeInTheDocument(),
    );
    expect(renderEditableExport).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "moudir",
        data: expect.objectContaining({
          options: expect.objectContaining({ title: "New title" }),
          messages: [expect.objectContaining({ content: "New insight" })],
        }),
      }),
      "pptx",
    );
  });

  it("restores the managed file when writing its source sidecar fails", async () => {
    const originalPdf = new Uint8Array([9, 9, 9]).buffer;
    readFile.mockImplementation(async (path: string) =>
      path.endsWith(".pdf") ? originalPdf : encoder.encode(JSON.stringify(source)).buffer,
    );
    writeFile.mockImplementationOnce(async () => {}).mockRejectedValueOnce(new Error("disk full"));
    render(<DocumentEditorScreen exportId="export-1" />);
    fireEvent.change(await screen.findByLabelText("Date du rapport"), {
      target: { value: "2026-10-09" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("disk full"));
    expect(writeFile).toHaveBeenLastCalledWith("/managed/Daily report.pdf", originalPdf);
    expect(screen.getByText("Modifications non enregistrées")).toBeInTheDocument();
    expect(useFoldersStore.getState().catalogExports[0]?.size).toBe(120);
  });

  it("edits a dataset table cell while keeping numeric cells numeric", async () => {
    render(<DocumentEditorScreen exportId="export-1" />);
    fireEvent.change(await screen.findByLabelText("Statuts 1 · Nombre"), {
      target: { value: "55" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer dans le catalogue" }));
    await waitFor(() =>
      expect(screen.getByText("Enregistré dans le catalogue")).toBeInTheDocument(),
    );
    expect(renderEditableExport).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          statusData: [{ status: "Success", count: 55, amount: 100 }],
        }),
      }),
      "pdf",
    );
  });

  it("cancels desktop close when the user declines to discard changes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      render(
        <WindowProvider windowId="editor-window" appId="document-editor">
          <DocumentEditorScreen exportId="export-1" />
        </WindowProvider>,
      );
      fireEvent.change(await screen.findByLabelText("Date du rapport"), {
        target: { value: "2026-10-09" },
      });
      const event = new CustomEvent("desktop:before-close-window", {
        cancelable: true,
        detail: { windowId: "editor-window" },
      });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(confirm).toHaveBeenCalled();
    } finally {
      confirm.mockRestore();
    }
  });

  it("edits an ordinary Excel file in the app and saves its workbook", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Data").getCell("A1").value = "Before";
    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "local-1",
          name: "Table.xlsx",
          kind: "xlsx",
          path: "/local/Table.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.change(await screen.findByLabelText("Data A1"), { target: { value: "After" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Table.xlsx", expect.any(ArrayBuffer)),
    );
    const output = new ExcelJS.Workbook();
    await output.xlsx.load(writeFile.mock.calls.at(-1)?.[1] as ArrayBuffer);
    expect(output.getWorksheet("Data")?.getCell("A1").value).toBe("After");
    expect(openLocalFile).not.toHaveBeenCalled();
  });

  it("pages through all spreadsheet rows and columns and saves a later cell", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Data").getCell("AE201").value = "Far value";
    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "wide",
          name: "Wide.xlsx",
          kind: "xlsx",
          path: "/local/Wide.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("button", { name: "Lignes suivantes Data" })).toBeEnabled();
    expect(screen.queryByLabelText("Data AE201")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lignes suivantes Data" }));
    fireEvent.click(screen.getByRole("button", { name: "Lignes suivantes Data" }));
    fireEvent.click(screen.getByRole("button", { name: "Colonnes suivantes Data" }));
    fireEvent.click(screen.getByRole("button", { name: "Colonnes suivantes Data" }));
    fireEvent.change(screen.getByLabelText("Data AE201"), {
      target: { value: "Edited far value" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Wide.xlsx", expect.any(ArrayBuffer)),
    );
    const saved = new ExcelJS.Workbook();
    await saved.xlsx.load(writeFile.mock.calls.at(-1)?.[1] as ArrayBuffer);
    expect(saved.getWorksheet("Data")?.getCell("AE201").value).toBe("Edited far value");
  }, 15000);

  it("shows spreadsheet coordinates and zoom as a sheet view", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Budget").getCell("B2").value = "Revenue";
    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "budget",
          name: "Budget.xlsx",
          kind: "xlsx",
          path: "/local/Budget.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("columnheader", { name: "B" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "2" })).toBeInTheDocument();
    expect(screen.getByLabelText("Budget B2")).toHaveValue("Revenue");
    fireEvent.click(screen.getByRole("button", { name: "Zoom avant" }));
    expect(screen.getByText("125 %")).toBeInTheDocument();
  });

  it("keeps a long spreadsheet in a bounded scroll area and resets scroll on paging", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Long").getCell("A120").value = "Last value";
    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "long-sheet",
          name: "Long.xlsx",
          kind: "xlsx",
          path: "/local/Long.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    const firstGrid = await screen.findByRole("region", { name: "Grille de Long" });
    expect(firstGrid).toHaveAttribute("style", "max-height: min(60vh, 36rem);");
    expect(firstGrid).toHaveClass("overflow-auto");
    firstGrid.scrollTop = 300;
    fireEvent.click(screen.getByRole("button", { name: "Lignes suivantes Long" }));
    const nextGrid = screen.getByRole("region", { name: "Grille de Long" });
    expect(nextGrid).not.toBe(firstGrid);
    expect(nextGrid.scrollTop).toBe(0);
    expect(screen.getByLabelText("Long A120")).toHaveValue("Last value");
  });

  it("keeps the first spreadsheet row visible across pages only while the header is frozen", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Long");
    sheet.getCell("A1").value = "Column name";
    sheet.getCell("A120").value = "Last value";
    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "frozen-header",
          name: "Frozen.xlsx",
          kind: "xlsx",
          path: "/local/Frozen.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );

    expect(await screen.findByLabelText("Long A1")).toHaveValue("Column name");
    fireEvent.click(screen.getByRole("button", { name: "Lignes suivantes Long" }));
    expect(screen.getByLabelText("Long A1")).toHaveValue("Column name");
    fireEvent.click(screen.getByRole("button", { name: /En-tête figé/ }));
    expect(screen.queryByLabelText("Long A1")).toBeNull();
  });

  it.each([
    [
      "docx",
      "word/document.xml",
      '<w:document xmlns:w="urn:w"><w:p><w:r><w:t>Original paragraph</w:t></w:r></w:p></w:document>',
      "Paragraphe 1",
    ],
    [
      "pptx",
      "ppt/slides/slide1.xml",
      '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>Original paragraph</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
      "Diapositive 1 · Zone 1",
    ],
  ] as const)("reads and edits %s text inside the app", async (kind, entry, xml, label) => {
    readFile.mockResolvedValue(officeFixture(entry, xml));
    const view = render(
      <DocumentEditorScreen
        file={{
          id: kind,
          name: `File.${kind}`,
          kind,
          path: `/local/File.${kind}`,
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.change(await screen.findByLabelText(label), {
      target: { value: "Updated paragraph" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith(`/local/File.${kind}`, expect.any(ArrayBuffer)),
    );
    expect(decoder.decode(writeFile.mock.calls.at(-1)?.[1])).toContain("Updated paragraph");
    expect(openLocalFile).not.toHaveBeenCalled();
    const savedBytes = writeFile.mock.calls.at(-1)?.[1];
    view.unmount();
    readFile.mockResolvedValue(savedBytes as ArrayBuffer);
    render(
      <DocumentEditorScreen
        file={{
          id: kind,
          name: `File.${kind}`,
          kind,
          path: `/local/File.${kind}`,
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    expect(await screen.findByLabelText(label)).toHaveValue("Updated paragraph");
  });

  it("persists Word paragraph formatting and inserted content", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "word/document.xml",
        '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>Original paragraph</w:t></w:r></w:p></w:body></w:document>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "word-edits",
          name: "Note.docx",
          kind: "docx",
          path: "/local/Note.docx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Gras (Bold)" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Paragraphe" })[0]);
    fireEvent.change(screen.getByLabelText("Paragraphe 2"), {
      target: { value: "Added paragraph" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Tableau (3×3)" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Note.docx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("Added paragraph");
    expect(saved).toContain("<w:b");
    expect(saved).toContain("<w:tbl");
  });

  it("saves bullet and numbered lists for existing and inserted Word paragraphs", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "word/document.xml",
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>First item</w:t></w:r></w:p></w:body></w:document>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ],
        [
          "_rels/.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        ],
      ]),
    );
    const file = {
      id: "word-lists",
      name: "Lists.docx",
      kind: "docx" as const,
      path: "/local/Lists.docx",
      size: 100,
      createdAt: Date.now(),
    };
    const view = render(<DocumentEditorScreen file={file} />);
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Liste à puces" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Paragraphe" })[0]);
    fireEvent.change(screen.getByLabelText("Paragraphe 2"), {
      target: { value: "Second item" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Liste numérotée" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    const savedBytes = writeFile.mock.calls.at(-1)?.[1] as ArrayBuffer;
    const saved = decoder.decode(savedBytes);
    expect(saved).toContain("word/numbering.xml");
    expect(saved).toContain("word/_rels/document.xml.rels");
    expect(saved).toContain('PartName="/word/numbering.xml"');
    expect(saved).toContain('Target="numbering.xml"');
    expect(saved).toContain('w:numFmt w:val="bullet"');
    expect(saved).toContain('w:numFmt w:val="decimal"');
    expect(saved.match(/<w:numPr>/g)).toHaveLength(2);

    view.unmount();
    readFile.mockResolvedValue(savedBytes);
    render(<DocumentEditorScreen file={file} />);
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Liste à puces" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "Liste numérotée" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(writeFile).toHaveBeenCalledTimes(2));
    expect(decoder.decode(writeFile.mock.calls.at(-1)?.[1])).not.toContain("<w:numPr>");
  });

  it("saves a Word paragraph after a table", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "word/document.xml",
        '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>Before</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Extra</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>After</w:t></w:r></w:p><w:p><w:r><w:t>Last</w:t></w:r></w:p></w:body></w:document>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "after-table",
          name: "Table.docx",
          kind: "docx",
          path: "/local/Table.docx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.change(await screen.findByLabelText("Paragraphe 2"), {
      target: { value: "Changed after table" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Paragraphe" })[0]);
    fireEvent.change(screen.getByLabelText("Paragraphe 5"), {
      target: { value: "Inserted after table" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Table.docx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("Changed after table");
    expect(saved).toContain("Cell");
    expect(saved).toContain("Inserted after table");
    expect(saved.indexOf("Changed after table")).toBeLessThan(saved.indexOf("Last"));
  });

  it("persists an added presentation slide", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First slide</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
        ],
        [
          "ppt/_rels/presentation.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        ],
      ]),
    );
    const file = {
      id: "slide-edits",
      name: "Deck.pptx",
      kind: "pptx" as const,
      path: "/local/Deck.pptx",
      size: 100,
      createdAt: Date.now(),
    };
    const view = render(<DocumentEditorScreen file={file} />);
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une diapositive" }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Deck.pptx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("ppt/slides/slide2.xml");
    expect(saved).toContain("Diapositive 2");
    expect(saved).toContain("slides/slide2.xml");
    view.unmount();
    readFile.mockResolvedValue(writeFile.mock.calls.at(-1)?.[1] as ArrayBuffer);
    render(<DocumentEditorScreen file={file} />);
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: /Diapositive 2/ }));
    expect(await screen.findByLabelText("Diapositive 2 · Zone 1")).toHaveValue("Diapositive 2");
  });

  it("persists a new text zone on an existing slide", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "ppt/slides/slide1.xml",
        '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First slide</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "zone-edits",
          name: "Zones.pptx",
          kind: "pptx",
          path: "/local/Zones.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Zone de texte" }));
    fireEvent.change(screen.getByLabelText("Diapositive 1 · Zone 2"), {
      target: { value: "Added zone" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Zones.pptx", expect.any(ArrayBuffer)),
    );
    expect(decoder.decode(writeFile.mock.calls.at(-1)?.[1])).toContain("Added zone");
  });

  it("undoes and redoes presentation text edits", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "ppt/slides/slide1.xml",
        '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>Before</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "ppt-history",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.change(screen.getByLabelText("Diapositive 1 · Zone 1"), {
      target: { value: "After" },
    });
    fireEvent.click(screen.getByTitle("Annuler (Ctrl+Z)"));
    expect(screen.getByLabelText("Diapositive 1 · Zone 1")).toHaveValue("Before");
    fireEvent.click(screen.getByTitle("Rétablir (Ctrl+Y)"));
    expect(screen.getByLabelText("Diapositive 1 · Zone 1")).toHaveValue("After");
  });

  it("undoes and redoes added and duplicated presentation slides", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
        ],
        [
          "ppt/_rels/presentation.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        ],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "ppt-slides-history",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une diapositive" }));
    expect(screen.getByText("Diapositives (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Annuler (Ctrl+Z)"));
    expect(screen.getByText("Diapositives (1)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Rétablir (Ctrl+Y)"));
    expect(screen.getByText("Diapositives (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Dupliquer la diapositive 1"));
    expect(screen.getByText("Diapositives (3)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Annuler (Ctrl+Z)"));
    expect(screen.getByText("Diapositives (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Rétablir (Ctrl+Y)"));
    expect(screen.getByText("Diapositives (3)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Deck.pptx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("ppt/slides/slide3.xml");
    expect(saved).toContain("slides/slide3.xml");
  });

  it("restores a deleted presentation slide in the saved package after undo", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/slides/slide2.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>Second</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>',
        ],
        [
          "ppt/_rels/presentation.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        ],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "ppt-delete-history",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByTitle("Supprimer la diapositive 1"));
    expect(screen.getByText("Diapositives (1)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Annuler (Ctrl+Z)"));
    expect(screen.getByText("Diapositives (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Deck.pptx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("ppt/slides/slide1.xml");
    expect(saved).toContain("ppt/slides/slide2.xml");
  });

  it("duplicates a slide with its image relationship", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r"><p:sp><p:txBody><a:p><a:r><a:t>First slide</a:t></a:r></a:p></p:txBody></p:sp><p:pic><a:blip r:embed="rIdPicture"/></p:pic></p:sld>',
        ],
        [
          "ppt/slides/_rels/slide1.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdPicture" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/photo.png"/></Relationships>',
        ],
        ["ppt/media/photo.png", "image-bytes"],
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
        ],
        [
          "ppt/_rels/presentation.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        ],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "duplicate",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    await screen.findByText("Diapositives (1)");
    fireEvent.click(screen.getByTitle("Dupliquer la diapositive 1"));
    fireEvent.click(screen.getByTitle("Annuler (Ctrl+Z)"));
    expect(screen.getByText("Diapositives (1)")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Rétablir (Ctrl+Y)"));
    expect(screen.getByText("Diapositives (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Deck.pptx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).toContain("ppt/slides/_rels/slide2.xml.rels");
    expect(saved.match(/<p:pic>/g)).toHaveLength(2);
  });

  it("keeps slide edits unsaved when the presentation package cannot be updated", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "ppt/slides/slide1.xml",
        '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "incomplete",
          name: "Incomplete.pptx",
          kind: "pptx",
          path: "/local/Incomplete.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une diapositive" }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/présentation/i);
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("removes a deleted slide from the presentation package", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>First</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/slides/slide2.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:txBody><a:p><a:r><a:t>Second</a:t></a:r></a:p></p:txBody></p:sp></p:sld>',
        ],
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>',
        ],
        [
          "ppt/_rels/presentation.xml.rels",
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>',
        ],
        [
          "[Content_Types].xml",
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
        ],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "delete",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    fireEvent.click((await screen.findAllByTitle("Supprimer la diapositive 1"))[0]);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Deck.pptx", expect.any(ArrayBuffer)),
    );
    const saved = decoder.decode(writeFile.mock.calls.at(-1)?.[1]);
    expect(saved).not.toContain("ppt/slides/slide1.xml");
    expect(saved).toContain("ppt/slides/slide2.xml");
  });

  it("reads and saves a desktop CSV inside the app", async () => {
    readFile.mockResolvedValue(encoder.encode("name,value\nalpha,1").buffer);
    render(
      <DocumentEditorScreen
        file={{
          id: "csv",
          name: "Data.csv",
          kind: "csv",
          path: "/local/Data.csv",
          size: 20,
          createdAt: Date.now(),
        }}
      />,
    );
    fireEvent.change(await screen.findByLabelText("Data A2"), {
      target: { value: "beta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(writeFile).toHaveBeenCalledWith("/local/Data.csv", expect.anything()),
    );
    expect(decoder.decode(writeFile.mock.calls.at(-1)?.[1])).toContain("beta");
  });

  it("clears stale undo history when a saved desktop file reloads its new bytes", async () => {
    useDesktopStore.setState({
      desktopFiles: [
        {
          id: "memory-csv",
          name: "Memory.csv",
          kind: "csv",
          size: 18,
          dataUrl: `data:text/csv;base64,${btoa("name,value\nalpha,1")}`,
          createdAt: Date.now(),
        },
      ],
    });
    render(<DocumentEditorScreen fileId="memory-csv" />);

    fireEvent.change(await screen.findByLabelText("Memory A2"), { target: { value: "beta" } });
    expect(screen.getByTitle("Annuler (Ctrl+Z)")).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer sur le bureau" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Télécharger" })).toBeEnabled());
    await waitFor(() => expect(screen.getByTitle("Annuler (Ctrl+Z)")).toBeDisabled());
    expect(await screen.findByLabelText("Memory A2")).toHaveValue("beta");
  });

  it("resolves a desktop file by fileId for direct in-app navigation", async () => {
    useDesktopStore.setState({
      desktopFiles: [
        {
          id: "direct",
          name: "Direct.csv",
          kind: "csv",
          path: "/local/Direct.csv",
          size: 20,
          createdAt: Date.now(),
        },
      ],
    });
    readFile.mockResolvedValue(encoder.encode("name,value\nalpha,1").buffer);
    render(<DocumentEditorScreen fileId="direct" />);
    expect(await screen.findByLabelText("Direct A2")).toHaveValue("alpha");
  });

  it("keeps an unsaved Office file open when discard is declined", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "word/document.xml",
        '<w:document xmlns:w="urn:w"><w:p><w:t>Before</w:t></w:p></w:document>',
      ),
    );
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      render(
        <WindowProvider windowId="office-window" appId="document-editor">
          <DocumentEditorScreen
            file={{
              id: "doc",
              name: "Note.docx",
              kind: "docx",
              path: "/local/Note.docx",
              size: 100,
              createdAt: Date.now(),
            }}
          />
        </WindowProvider>,
      );
      fireEvent.click(await screen.findByRole("button", { name: "Modifier le texte" }));
      fireEvent.change(await screen.findByLabelText("Paragraphe 1"), {
        target: { value: "After" },
      });
      const event = new CustomEvent("desktop:before-close-window", {
        cancelable: true,
        detail: { windowId: "office-window" },
      });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    } finally {
      confirm.mockRestore();
    }
  });

  it("shows a DOCX as navigable pages with zoom before text editing", async () => {
    readFile.mockResolvedValue(
      officeFixture(
        "word/document.xml",
        '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>First page</w:t><w:br w:type="page"/></w:r></w:p><w:p><w:r><w:t>Second page</w:t></w:r></w:p></w:body></w:document>',
      ),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "pages",
          name: "Pages.docx",
          kind: "docx",
          path: "/local/Pages.docx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("document", { name: "Page 1" })).toHaveTextContent("First page");
    expect(screen.queryByLabelText("Paragraphe 1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Zoom avant" }));
    expect(screen.getByText("125 %")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Page suivante" }));
    expect(screen.getByRole("document", { name: "Page 2" })).toHaveTextContent("Second page");
    expect(screen.queryByText("First page")).toBeNull();
  });

  it("shows PPTX slides as a navigable canvas with positioned text", async () => {
    const slide = (text: string) =>
      `<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="5486400" cy="914400"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:sld>`;
    readFile.mockResolvedValue(
      officeFixtureEntries([
        ["ppt/slides/slide1.xml", slide("Opening slide")],
        ["ppt/slides/slide2.xml", slide("Closing slide")],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "slides",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("img", { name: "Diapositive 1" })).toHaveTextContent(
      "Opening slide",
    );
    expect(screen.queryByLabelText("Diapositive 1 · Zone 1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Diapositive suivante" }));
    expect(screen.getByRole("img", { name: "Diapositive 2" })).toHaveTextContent("Closing slide");
  });

  it("keeps a blank presentation slide reachable", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><a:t>Opening</a:t></p:sp></p:sld>',
        ],
        ["ppt/slides/slide2.xml", '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"/>'],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "blank-slide",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByText("Diapositive 1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Diapositive suivante" }));
    expect(screen.getByRole("img", { name: "Diapositive 2" })).toBeInTheDocument();
  });

  it("shows an embedded slide picture inside the presentation viewer", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r"><p:pic><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="1828800" cy="1828800"/></a:xfrm></p:spPr><a:blip r:embed="rId1"/></p:pic></p:sld>',
        ],
        [
          "ppt/slides/_rels/slide1.xml.rels",
          '<Relationships><Relationship Id="rId1" Target="../media/image1.png"/></Relationships>',
        ],
        ["ppt/media/image1.png", "image bytes"],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "image-slide",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("img", { name: "Visuel 1" })).toHaveAttribute(
      "src",
      expect.stringContaining("data:image/png;base64,"),
    );
  });

  it("uses the presentation's declared slide aspect ratio", async () => {
    readFile.mockResolvedValue(
      officeFixtureEntries([
        [
          "ppt/presentation.xml",
          '<p:presentation xmlns:p="urn:p"><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
        ],
        [
          "ppt/slides/slide1.xml",
          '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><a:t>Four by three</a:t></p:sp></p:sld>',
        ],
      ]),
    );
    render(
      <DocumentEditorScreen
        file={{
          id: "ratio",
          name: "Ratio.pptx",
          kind: "pptx",
          path: "/local/Ratio.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );
    expect(await screen.findByRole("img", { name: "Diapositive 1" })).toHaveStyle({
      aspectRatio: "4 / 3",
    });
  });

  it("renders OpenXML charts inside presentation slides", async () => {
    const chartXml = `
      <c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <c:chart>
          <c:title><c:tx><c:rich><a:body><a:p><a:r><a:t>Performance des canaux</a:t></a:r></a:p></a:body></c:rich></c:tx></c:title>
          <c:plotArea>
            <c:barChart>
              <c:ser>
                <c:tx><c:v>Volume</c:v></c:tx>
                <c:cat>
                  <c:strRef><c:strData><c:pt idx="0"><c:v>USSD</c:v></c:pt><c:pt idx="1"><c:v>Web</c:v></c:pt></c:strData></c:strRef>
                </c:cat>
                <c:val>
                  <c:numRef><c:numData><c:pt idx="0"><c:v>120</c:v></c:pt><c:pt idx="1"><c:v>45</c:v></c:pt></c:numData></c:numRef>
                </c:val>
              </c:ser>
            </c:barChart>
          </c:plotArea>
        </c:chart>
      </c:chartSpace>
    `;
    const slideXml = `
      <p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r">
        <p:graphicFrame>
          <p:xfrm><a:off x="914400" y="914400"/><a:ext cx="5486400" cy="3657600"/></p:xfrm>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
              <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId1"/>
            </a:graphicData>
          </a:graphic>
        </p:graphicFrame>
      </p:sld>
    `;
    const relsXml = `
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Target="../charts/chart1.xml"/>
      </Relationships>
    `;

    readFile.mockResolvedValue(
      officeFixtureEntries([
        ["ppt/slides/slide1.xml", slideXml],
        ["ppt/slides/_rels/slide1.xml.rels", relsXml],
        ["ppt/charts/chart1.xml", chartXml],
      ]),
    );

    render(
      <DocumentEditorScreen
        file={{
          id: "chart-slide",
          name: "Deck.pptx",
          kind: "pptx",
          path: "/local/Deck.pptx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );

    const slideEl = await screen.findByRole("img", { name: "Diapositive 1" });
    expect(slideEl).toHaveTextContent("Performance des canaux");
    expect(slideEl).toHaveTextContent("USSD");
    expect(slideEl).toHaveTextContent("Web");
  });

  it("switches active worksheet using sheet tabs and toggles interactive chart", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet1 = workbook.addWorksheet("Synthese");
    sheet1.addRow(["Canal", "Volume"]);
    sheet1.addRow(["USSD", 500]);
    sheet1.addRow(["Web", 200]);

    const sheet2 = workbook.addWorksheet("Details");
    sheet2.addRow(["Code", "Libelle"]);
    sheet2.addRow(["TX01", "Succes"]);

    readFile.mockResolvedValue((await workbook.xlsx.writeBuffer()) as ArrayBuffer);

    render(
      <DocumentEditorScreen
        file={{
          id: "multi-sheet",
          name: "Telecom.xlsx",
          kind: "xlsx",
          path: "/local/Telecom.xlsx",
          size: 100,
          createdAt: Date.now(),
        }}
      />,
    );

    // Initial sheet is Synthese
    expect(await screen.findByRole("region", { name: "Synthese" })).toBeInTheDocument();
    expect(screen.getByLabelText("Synthese A1")).toHaveValue("Canal");
    expect(screen.queryByLabelText("Details A1")).toBeNull();

    // Switch to Details sheet
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(await screen.findByRole("region", { name: "Details" })).toBeInTheDocument();
    expect(screen.getByLabelText("Details A1")).toHaveValue("Code");
    expect(screen.queryByLabelText("Synthese A1")).toBeNull();

    // Switch back and visualize chart
    fireEvent.click(screen.getByRole("button", { name: "Synthese" }));
    expect(await screen.findByRole("region", { name: "Synthese" })).toBeInTheDocument();

    const chartToggleBtn = screen.getByRole("button", { name: "Visualiser la feuille" });
    fireEvent.click(chartToggleBtn);

    // Chart card appears with title
    const chartTitles = await screen.findAllByText("Visualisation : Synthese");
    expect(chartTitles.length).toBeGreaterThan(0);
  });
});
