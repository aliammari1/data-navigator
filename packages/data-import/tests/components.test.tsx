import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataImportWizard } from "../src/components/DataImportWizard.js";
import { RejectRowsModal } from "../src/components/RejectRowsModal.js";

afterEach(() => {
  cleanup();
});

describe("DataImportWizard", () => {
  it("renders empty state when no candidate", () => {
    render(<DataImportWizard candidate={null} />);
    expect(screen.getByTestId("import-wizard-empty")).toBeDefined();
  });

  it("renders candidate file and triggers delimiter change and import", () => {
    const handleDelimiter = vi.fn();
    const handleStart = vi.fn();
    render(
      <DataImportWizard
        candidate={{ name: "cdr_records.csv", size: 2048, detectedRows: 150 }}
        selectedDelimiter=","
        onSelectDelimiter={handleDelimiter}
        onStartImport={handleStart}
      />,
    );

    expect(screen.getByText("cdr_records.csv")).toBeDefined();
    const tabBtn = screen.getByTestId("delim-btn-tab");
    fireEvent.click(tabBtn);
    expect(handleDelimiter).toHaveBeenCalledWith("\t");

    const startBtn = screen.getByTestId("import-start-btn");
    fireEvent.click(startBtn);
    expect(handleStart).toHaveBeenCalled();
  });
});

describe("RejectRowsModal", () => {
  it("renders rejected rows with line and reason", () => {
    const handleClose = vi.fn();
    render(
      <RejectRowsModal
        isOpen={true}
        rejectedRows={[{ line: 42, reason: "Expected 5 columns, got 3", raw: "a,b,c" }]}
        onClose={handleClose}
      />,
    );

    expect(screen.getByText(/Line 42/i)).toBeDefined();
    expect(screen.getByText(/Expected 5 columns, got 3/i)).toBeDefined();
    expect(screen.getByText("a,b,c")).toBeDefined();

    const closeBtn = screen.getByTestId("reject-close-btn");
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalled();
  });
});
