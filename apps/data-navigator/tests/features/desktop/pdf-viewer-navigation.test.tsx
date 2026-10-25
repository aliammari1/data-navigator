import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("PDF Viewer Multi-Page Navigation and Thumbnail Strip", () => {
  const samplePdf: DesktopFile = {
    id: "pdf-executive-sample",
    name: "Executive_Telecom_Report.pdf",
    kind: "pdf",
    size: 64200,
    createdAt: Date.now(),
    dataUrl: "data:application/pdf;base64,JVBERi0xLjQKJ...",
    metadata: {
      reportDate: "2026-10-18",
      totalTransactions: 28400,
      totalAmount: 112500.0,
      successRate: 99.1,
      pageCount: 4,
      summary: "Executive telecom quarterly digest with 4 distinct sections.",
    },
  };

  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [samplePdf],
      recycleBin: [],
      zCounter: 0,
      spawnSeed: 0,
    });
    vi.clearAllMocks();
  });

  it("renders page thumbnail strip sidebar with miniature cards for all pages", () => {
    render(<PdfViewerScreen file={samplePdf} />);

    const sidebar = screen.getByTestId("pdf-thumbnails-sidebar");
    expect(sidebar).toBeInTheDocument();
    expect(screen.getByText("Pages (4)")).toBeInTheDocument();

    expect(screen.getByTestId("pdf-thumbnail-page-1")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-thumbnail-page-2")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-thumbnail-page-3")).toBeInTheDocument();
    expect(screen.getByTestId("pdf-thumbnail-page-4")).toBeInTheDocument();
  });

  it("toggles thumbnail sidebar visibility with toggle button", () => {
    render(<PdfViewerScreen file={samplePdf} />);

    const toggleBtn = screen.getByTestId("toggle-thumbnails-btn");
    expect(screen.getByTestId("pdf-thumbnails-sidebar")).toBeInTheDocument();

    // Hide sidebar
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId("pdf-thumbnails-sidebar")).not.toBeInTheDocument();

    // Restore sidebar
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("pdf-thumbnails-sidebar")).toBeInTheDocument();
  });

  it("navigates pages when clicking thumbnail cards", () => {
    render(<PdfViewerScreen file={samplePdf} />);

    const page2Thumbnail = screen.getByTestId("pdf-thumbnail-page-2");
    fireEvent.click(page2Thumbnail);

    const pageInput = screen.getByTestId("pdf-current-page-input") as HTMLInputElement;
    expect(pageInput.value).toBe("2");

    const page3Thumbnail = screen.getByTestId("pdf-thumbnail-page-3");
    fireEvent.click(page3Thumbnail);
    expect(pageInput.value).toBe("3");
  });

  it("navigates with next and previous page arrow buttons", () => {
    render(<PdfViewerScreen file={samplePdf} />);

    const prevBtn = screen.getByTestId("pdf-prev-page-btn");
    const nextBtn = screen.getByTestId("pdf-next-page-btn");
    const pageInput = screen.getByTestId("pdf-current-page-input") as HTMLInputElement;

    expect(prevBtn).toBeDisabled();
    expect(pageInput.value).toBe("1");

    fireEvent.click(nextBtn);
    expect(pageInput.value).toBe("2");
    expect(prevBtn).not.toBeDisabled();

    fireEvent.click(prevBtn);
    expect(pageInput.value).toBe("1");
    expect(prevBtn).toBeDisabled();
  });

  it("allows direct numeric page entry with Enter key validation", () => {
    render(<PdfViewerScreen file={samplePdf} />);

    const pageInput = screen.getByTestId("pdf-current-page-input") as HTMLInputElement;

    fireEvent.change(pageInput, { target: { value: "4" } });
    fireEvent.keyDown(pageInput, { key: "Enter" });

    expect(pageInput.value).toBe("4");
    const nextBtn = screen.getByTestId("pdf-next-page-btn");
    expect(nextBtn).toBeDisabled();
  });
});
