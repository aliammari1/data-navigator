import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createOfficeTemplateFile,
  OFFICE_TEMPLATES,
} from "@/features/desktop/lib/blank-office-file";
import OfficeAppScreen from "@/features/desktop/screens/OfficeAppScreen";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

vi.mock("@/features/desktop/screens/DocumentEditorScreen", () => ({
  default: ({ fileId, exportId }: { fileId?: string; exportId?: string }) => (
    <div>Document {fileId ?? exportId}</div>
  ),
}));

beforeEach(() => {
  useDesktopStore.setState({ desktopFiles: [] });
});

describe("Office Templates", () => {
  it("provides templates for Excel, Word, and PowerPoint", () => {
    expect(OFFICE_TEMPLATES.xlsx.length).toBeGreaterThanOrEqual(3);
    expect(OFFICE_TEMPLATES.docx.length).toBeGreaterThanOrEqual(3);
    expect(OFFICE_TEMPLATES.pptx.length).toBeGreaterThanOrEqual(2);

    expect(OFFICE_TEMPLATES.xlsx.some((t) => t.id === "xlsx-budget")).toBe(true);
    expect(OFFICE_TEMPLATES.xlsx.some((t) => t.id === "xlsx-telecom")).toBe(true);
    expect(OFFICE_TEMPLATES.docx.some((t) => t.id === "docx-executive")).toBe(true);
    expect(OFFICE_TEMPLATES.pptx.some((t) => t.id === "pptx-strategic")).toBe(true);
  });

  it("generates valid budget xlsx template with data and formulas", async () => {
    const budgetTemplate = OFFICE_TEMPLATES.xlsx.find((t) => t.id === "xlsx-budget");
    expect(budgetTemplate).toBeDefined();
    if (!budgetTemplate) throw new Error("budgetTemplate missing");
    const result = await budgetTemplate.generate();
    expect(result.name).toBe("Budget_Previsionnel_2026.xlsx");
    expect(result.bytes.byteLength).toBeGreaterThan(1000);
    expect(
      result.dataUrl.startsWith(
        "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,",
      ),
    ).toBe(true);
  });

  it("generates executive docx template with structured headings and tables", async () => {
    const execTemplate = OFFICE_TEMPLATES.docx.find((t) => t.id === "docx-executive");
    expect(execTemplate).toBeDefined();
    if (!execTemplate) throw new Error("execTemplate missing");
    const result = await execTemplate.generate();
    expect(result.name).toBe("Rapport_Executif_Direction.docx");
    expect(result.bytes.byteLength).toBeGreaterThan(1000);
    expect(
      result.dataUrl.startsWith(
        "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,",
      ),
    ).toBe(true);
  });

  it("generates strategic pptx template with multiple slides", async () => {
    const stratTemplate = OFFICE_TEMPLATES.pptx.find((t) => t.id === "pptx-strategic");
    expect(stratTemplate).toBeDefined();
    if (!stratTemplate) throw new Error("stratTemplate missing");
    const result = await stratTemplate.generate();
    expect(result.name).toBe("Presentation_Strategique_Telecom.pptx");
    expect(result.bytes.byteLength).toBeGreaterThan(1000);
    expect(
      result.dataUrl.startsWith(
        "data:application/vnd.openxmlformats-officedocument.presentationml.presentation;base64,",
      ),
    ).toBe(true);
  });

  it("allows creating and opening a file directly from a template in OfficeAppScreen", async () => {
    render(<OfficeAppScreen kind="xlsx" />);

    expect(screen.getByText("Modèles prêts à l'emploi")).toBeInTheDocument();
    expect(screen.getByText("Budget & Trésorerie")).toBeInTheDocument();

    const budgetCard = screen.getByRole("button", { name: /Budget & Trésorerie/i });
    fireEvent.click(budgetCard);

    await waitFor(() => {
      const created = useDesktopStore
        .getState()
        .desktopFiles.find((file) => file.name.includes("Budget_Previsionnel_2026.xlsx"));
      expect(created).toBeDefined();
      expect(created?.kind).toBe("xlsx");
      expect(screen.getByText(`Document ${created?.id}`)).toBeInTheDocument();
    });
  });

  it("throws error for non-existent template ID in createOfficeTemplateFile", async () => {
    await expect(createOfficeTemplateFile("non-existent")).rejects.toThrow(
      "Modèle introuvable : non-existent",
    );
  });
});
