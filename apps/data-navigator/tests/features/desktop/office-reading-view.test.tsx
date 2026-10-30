import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import OfficeReadingView from "@/features/desktop/screens/OfficeReadingView";

beforeEach(() => window.localStorage.clear());

it("keeps page shortcuts from changing pages while an action button has focus", () => {
  render(
    <OfficeReadingView
      kind="docx"
      blocks={[
        { file: "word/document.xml", index: 0, label: "First", text: "First page", page: 1 },
        { file: "word/document.xml", index: 1, label: "Second", text: "Second page", page: 2 },
      ]}
    />,
  );

  const searchButton = screen.getByRole("button", { name: "Rechercher dans le document" });
  searchButton.focus();
  fireEvent.keyDown(searchButton, { key: "ArrowRight" });

  expect(screen.getByRole("document", { name: "Page 1" })).toHaveTextContent("First page");
});

it("uses page shortcuts when the reading canvas has focus", () => {
  render(
    <OfficeReadingView
      kind="docx"
      blocks={[
        { file: "word/document.xml", index: 0, label: "First", text: "First page", page: 1 },
        { file: "word/document.xml", index: 1, label: "Second", text: "Second page", page: 2 },
      ]}
    />,
  );

  const canvas = screen.getByRole("main", { name: "Zone de lecture du document" });
  canvas.focus();
  fireEvent.keyDown(canvas, { key: "ArrowRight" });

  expect(screen.getByRole("document", { name: "Page 2" })).toHaveTextContent("Second page");
});

it("shows real slide content and images in the filmstrip preview", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[
        {
          file: "slide1.xml",
          index: 0,
          label: "Title",
          text: "Revenue 2026",
          page: 1,
          box: { left: 10, top: 12, width: 70, height: 20 },
        },
        {
          file: "slide1.xml",
          index: 1,
          label: "Metric",
          text: "42% growth",
          page: 1,
          box: { left: 10, top: 53, width: 60, height: 15 },
        },
      ]}
      images={[
        {
          page: 1,
          src: "data:image/png;base64,aGVsbG8=",
          box: { left: 75, top: 50, width: 15, height: 20 },
        },
      ]}
    />,
  );

  const slide = screen.getByRole("button", { name: "Afficher la diapositive 1 : Revenue 2026" });
  expect(slide).toHaveAttribute("aria-current", "page");
  expect(within(slide).getByText("42% growth")).toBeInTheDocument();
  expect(within(slide).getByRole("img", { name: "Visuel de la diapositive 1" })).toHaveAttribute(
    "src",
    "data:image/png;base64,aGVsbG8=",
  );
});

it("keeps a focused slide preview beside its thumbnail and inside the viewport", () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 800 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 500 });
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("aria-label")?.startsWith("Afficher la diapositive")) {
        return DOMRect.fromRect({ x: 670, y: 430, width: 110, height: 50 });
      }
      return DOMRect.fromRect({ x: 0, y: 0, width: 320, height: 220 });
    });
  try {
    render(
      <OfficeReadingView
        kind="pptx"
        blocks={[{ file: "s1", index: 0, label: "One", text: "Opening", page: 1 }]}
      />,
    );
    fireEvent.focus(screen.getByRole("button", { name: /Afficher la diapositive 1/ }));
    const preview = screen.getByRole("dialog", { name: "Aperçu de la diapositive 1" });
    expect(Number.parseFloat(preview.style.left)).toBeGreaterThanOrEqual(12);
    expect(Number.parseFloat(preview.style.left)).toBeLessThanOrEqual(468);
    expect(Number.parseFloat(preview.style.top)).toBeGreaterThanOrEqual(12);
    expect(Number.parseFloat(preview.style.top)).toBeLessThanOrEqual(268);
    expect(Number.parseFloat(preview.style.left)).toBeLessThan(670);
  } finally {
    rect.mockRestore();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: originalHeight });
  }
});

it("shows a slide preview outside a transformed desktop window", () => {
  const { container } = render(
    <div style={{ transform: "translate(400px, 100px)" }}>
      <OfficeReadingView
        kind="pptx"
        blocks={[{ file: "s1", index: 0, label: "One", text: "Opening", page: 1 }]}
      />
    </div>,
  );
  fireEvent.mouseEnter(screen.getByRole("button", { name: /Afficher la diapositive 1/ }));
  const preview = screen.getByRole("dialog", { name: "Aperçu de la diapositive 1" });
  expect(container.contains(preview)).toBe(false);
  expect(preview.parentElement).toBe(document.body);
  expect(preview.style.visibility).toBe("visible");
  expect(Number.isFinite(Number.parseFloat(preview.style.left))).toBe(true);
});

it("lets the filmstrip width be adjusted from the divider", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[{ file: "slide1.xml", index: 0, label: "Title", text: "First slide", page: 1 }]}
    />,
  );

  const divider = screen.getByRole("separator", {
    name: "Redimensionner le volet des diapositives",
  });
  const startingWidth = Number(divider.getAttribute("aria-valuenow"));
  fireEvent.keyDown(divider, { key: "ArrowRight" });
  expect(Number(divider.getAttribute("aria-valuenow"))).toBeGreaterThan(startingWidth);
});

it("opens a slide overview and returns to the selected slide", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[
        { file: "slide1.xml", index: 0, label: "One", text: "Opening", page: 1 },
        { file: "slide2.xml", index: 0, label: "Two", text: "Closing", page: 2 },
      ]}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Vue d’ensemble des diapositives" }));
  expect(
    screen.getByRole("region", { name: "Vue d’ensemble des diapositives" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Afficher la diapositive 2 : Closing" }));
  expect(screen.getByRole("img", { name: "Diapositive 2" })).toHaveTextContent("Closing");
});

it("returns to the slide when the overview is closed", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[{ file: "slide1.xml", index: 0, label: "One", text: "Opening", page: 1 }]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Vue d’ensemble des diapositives" }));
  fireEvent.click(screen.getByRole("button", { name: "Fermer les miniatures des diapositives" }));
  expect(screen.queryByRole("region", { name: "Vue d’ensemble des diapositives" })).toBeNull();
  expect(screen.getByRole("img", { name: "Diapositive 1" })).toBeInTheDocument();
});

it("offers slide density, hover preview, jump, scrub, and comparison", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[
        { file: "s1", index: 0, label: "One", text: "Opening", page: 1 },
        { file: "s2", index: 0, label: "Two", text: "Results", page: 2 },
        { file: "s3", index: 0, label: "Three", text: "Closing", page: 3 },
      ]}
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Taille des miniatures" }), {
    target: { value: "compact" },
  });
  expect(screen.getByRole("region", { name: "Miniatures des diapositives" })).toHaveAttribute(
    "data-density",
    "compact",
  );
  fireEvent.mouseEnter(screen.getByRole("button", { name: /Afficher la diapositive 2/ }));
  expect(screen.getByRole("dialog", { name: "Aperçu de la diapositive 2" })).toHaveTextContent(
    "Results",
  );
  fireEvent.click(screen.getByRole("button", { name: "Épingler la diapositive 1" }));
  expect(screen.getByRole("region", { name: "Comparer avec la diapositive 1" })).toHaveTextContent(
    "Opening",
  );
  fireEvent.change(screen.getByRole("spinbutton", { name: "Aller à la diapositive" }), {
    target: { value: "3" },
  });
  fireEvent.keyDown(screen.getByRole("spinbutton", { name: "Aller à la diapositive" }), {
    key: "Enter",
  });
  expect(screen.getByRole("img", { name: "Diapositive 3" })).toHaveTextContent("Closing");
  fireEvent.change(screen.getByRole("slider", { name: "Parcourir les diapositives" }), {
    target: { value: "2" },
  });
  expect(screen.getByRole("img", { name: "Diapositive 2" })).toHaveTextContent("Results");
});

it("shows a discreet slideshow progress indicator", () => {
  render(
    <OfficeReadingView
      kind="pptx"
      blocks={[
        { file: "s1", index: 0, label: "One", text: "Opening", page: 1 },
        { file: "s2", index: 0, label: "Two", text: "Closing", page: 2 },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Diaporama/ }));
  expect(screen.getByRole("progressbar", { name: "Progression du diaporama" })).toHaveAttribute(
    "aria-valuenow",
    "1",
  );
});

it("supports following outline, bookmarks, reading ruler, and narrow focus view", () => {
  render(
    <OfficeReadingView
      kind="docx"
      blocks={[
        { file: "doc", index: 0, label: "Heading", text: "Introduction", page: 1, heading: true },
        { file: "doc", index: 1, label: "Body", text: "First paragraph", page: 1 },
        { file: "doc", index: 2, label: "Heading", text: "Analysis", page: 2, heading: true },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Plan du document" }));
  expect(screen.getByRole("button", { name: "Introduction" })).toHaveAttribute(
    "aria-current",
    "location",
  );
  fireEvent.click(screen.getByRole("button", { name: "Ajouter un signet à cette page" }));
  expect(screen.getByRole("button", { name: "Page 1 · Introduction" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Activer la règle de lecture" }));
  expect(screen.getByRole("document", { name: "Page 1" })).toHaveAttribute(
    "data-reading-ruler",
    "on",
  );
  fireEvent.click(screen.getByRole("button", { name: "Vue lecture étroite" }));
  expect(screen.getByRole("document", { name: "Page 1" })).toHaveAttribute(
    "data-narrow-reading",
    "on",
  );
  fireEvent.click(screen.getByRole("button", { name: "Page suivante" }));
  fireEvent.click(screen.getByRole("button", { name: "Vue lecture étroite" }));
  fireEvent.click(screen.getByRole("button", { name: "Plan du document" }));
  expect(screen.getByRole("button", { name: "Analysis" })).toHaveAttribute(
    "aria-current",
    "location",
  );
  expect(screen.getByText("Page 2 · Analysis")).toBeInTheDocument();
});

it("remembers the file view and lets the reader return to a visited slide", () => {
  const props = {
    kind: "pptx" as const,
    fileName: "quarterly.pptx",
    blocks: [
      { file: "s1", index: 0, label: "One", text: "Opening", page: 1 },
      { file: "s2", index: 0, label: "Two", text: "Results", page: 2 },
      { file: "s3", index: 0, label: "Three", text: "Closing", page: 3 },
    ],
  };
  const view = render(<OfficeReadingView {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Diapositive suivante" }));
  fireEvent.click(screen.getByRole("button", { name: "Diapositive suivante" }));
  fireEvent.click(screen.getByRole("button", { name: "Position précédente" }));
  expect(screen.getByRole("img", { name: "Diapositive 2" })).toHaveTextContent("Results");
  fireEvent.change(screen.getByRole("combobox", { name: "Densité de l’affichage" }), {
    target: { value: "compact" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Activer le mode concentration" }));
  expect(screen.queryByRole("region", { name: "Miniatures des diapositives" })).toBeNull();
  expect(screen.getByRole("img", { name: "Diapositive 2" })).toBeInTheDocument();
  view.unmount();
  render(<OfficeReadingView {...props} />);
  expect(screen.getByRole("img", { name: "Diapositive 2" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Quitter le mode concentration" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Densité de l’affichage" })).toHaveValue("compact");
});

it("bookmarks a specific paragraph and offers it as a saved place", () => {
  render(
    <OfficeReadingView
      kind="docx"
      blocks={[
        { file: "doc", index: 0, label: "Heading", text: "Introduction", page: 1, heading: true },
        { file: "doc", index: 1, label: "Body", text: "Key finding", page: 1 },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Ajouter un signet à Key finding" }));
  fireEvent.click(screen.getByRole("button", { name: "Plan du document" }));
  expect(screen.getByRole("button", { name: "Page 1 · Key finding" })).toBeInTheDocument();
});
