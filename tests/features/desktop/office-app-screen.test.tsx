import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFoldersStore } from "@/core/stores/folders-store";
import OfficeAppScreen from "@/features/desktop/screens/OfficeAppScreen";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

vi.mock("@/features/desktop/screens/DocumentEditorScreen", () => ({
  default: ({ fileId, exportId }: { fileId?: string; exportId?: string }) => (
    <div>Document {fileId ?? exportId}</div>
  ),
}));

beforeEach(() => {
  useDesktopStore.setState({
    desktopFiles: [
      {
        id: "b",
        name: "Customers.csv",
        kind: "csv",
        size: 1024,
        path: "/b",
        createdAt: Date.now(),
      },
    ],
  });
  useFoldersStore.setState({
    catalogExports: [
      {
        id: "a",
        name: "Revenue report.xlsx",
        kind: "xlsx",
        size: 2048,
        path: "/a",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  });
});

describe("OfficeAppScreen", () => {
  it("creates and opens a blank spreadsheet from the primary action", async () => {
    render(<OfficeAppScreen kind="xlsx" />);

    fireEvent.click(screen.getAllByRole("button", { name: "Créer un fichier" })[0]);

    await waitFor(() => {
      const created = useDesktopStore
        .getState()
        .desktopFiles.find((file) => file.name.endsWith(".xlsx"));
      expect(created?.kind).toBe("xlsx");
      expect(screen.getByText(`Document ${created?.id}`)).toBeInTheDocument();
    });
  });

  it("keeps a CSV import as CSV in the spreadsheet workspace", async () => {
    const { container } = render(<OfficeAppScreen kind="xlsx" />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, {
      target: { files: [new File(["name,total\nAcme,42"], "customers.csv", { type: "text/csv" })] },
    });

    await waitFor(() => {
      expect(
        useDesktopStore.getState().desktopFiles.find((file) => file.name === "customers.csv")?.kind,
      ).toBe("csv");
    });
  });

  it("rejects a file for another office app instead of opening the wrong editor", async () => {
    const { container } = render(<OfficeAppScreen kind="docx" />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, {
      target: { files: [new File(["slides"], "slides.pptx")] },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/Word/i);
    await waitFor(() => {
      expect(
        useDesktopStore.getState().desktopFiles.some((file) => file.name === "slides.pptx"),
      ).toBe(false);
      expect(screen.queryByText(/Document file-/)).toBeNull();
    });
  });

  it("filters the available files by name and opens the selected result", () => {
    render(<OfficeAppScreen kind="xlsx" />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Rechercher un fichier" }), {
      target: { value: "customers" },
    });

    expect(screen.getByRole("button", { name: /Customers.csv/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revenue report.xlsx/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Customers.csv/ }));
    expect(screen.getByText("Document b")).toBeInTheDocument();
  });
});
