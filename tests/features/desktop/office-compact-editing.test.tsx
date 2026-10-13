import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WindowProvider } from "@/features/desktop/core/menu/window-context";
import PowerPointEditingWorkspace from "@/features/desktop/screens/PowerPointEditingWorkspace";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("compact Office editing controls", () => {
  it("keeps Word title and table insertion beside the document and sends them to the current last page", () => {
    const onAddBlock = vi.fn();
    const onAddTable = vi.fn();
    render(
      <WordEditingWorkspace
        blocks={[
          { file: "word/document.xml", index: 0, label: "Paragraph", text: "Hello", page: 2 },
        ]}
        onChange={vi.fn()}
        onAddBlock={onAddBlock}
        onAddTable={onAddTable}
      />,
    );

    const document = screen.getByRole("region", { name: "Pages du document" });
    fireEvent.click(within(document).getByRole("button", { name: "Titre" }));
    fireEvent.click(within(document).getByRole("button", { name: "Tableau (3×3)" }));

    expect(onAddBlock).toHaveBeenCalledWith(2, true);
    expect(onAddTable).toHaveBeenCalledWith(2);
  });

  it("labels Word search and replacement fields for keyboard and assistive technology", () => {
    render(<WordEditingWorkspace blocks={[]} onChange={vi.fn()} />);
    fireEvent.click(
      within(screen.getByRole("region", { name: "Pages du document" })).getByRole("button", {
        name: "Rechercher (Ctrl+F)",
      }),
    );

    expect(
      screen.getByRole("textbox", { name: "Rechercher dans le document" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Remplacer par" })).toBeInTheDocument();
  });

  it("opens Word search only in the frontmost document window", () => {
    const windows = useDesktopStore.getState().windows;
    useDesktopStore.setState({
      windows: [
        {
          id: "word-a",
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
          id: "word-b",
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
    });
    try {
      render(
        <>
          <div data-testid="word-a">
            <WindowProvider windowId="word-a" appId="document-editor">
              <WordEditingWorkspace blocks={[]} onChange={vi.fn()} />
            </WindowProvider>
          </div>
          <div data-testid="word-b">
            <WindowProvider windowId="word-b" appId="document-editor">
              <WordEditingWorkspace blocks={[]} onChange={vi.fn()} />
            </WindowProvider>
          </div>
        </>,
      );

      fireEvent.keyDown(window, { key: "f", ctrlKey: true });
      expect(
        within(screen.getByTestId("word-a")).queryByRole("textbox", {
          name: "Rechercher dans le document",
        }),
      ).not.toBeInTheDocument();
      expect(
        within(screen.getByTestId("word-b")).getByRole("textbox", {
          name: "Rechercher dans le document",
        }),
      ).toBeInTheDocument();
    } finally {
      act(() => useDesktopStore.setState({ windows }));
    }
  });

  it("keeps slide duplication and deletion available from the slide list", () => {
    const onDuplicateSlide = vi.fn();
    const onDeleteSlide = vi.fn();
    render(
      <PowerPointEditingWorkspace
        blocks={[]}
        pageCount={2}
        onChange={vi.fn()}
        onDuplicateSlide={onDuplicateSlide}
        onDeleteSlide={onDeleteSlide}
      />,
    );

    const slideList = screen.getByRole("complementary", { name: "Diapositives" });
    fireEvent.click(within(slideList).getByRole("button", { name: "Dupliquer la diapositive 1" }));
    fireEvent.click(within(slideList).getByRole("button", { name: "Supprimer la diapositive 1" }));

    expect(onDuplicateSlide).toHaveBeenCalledWith(1);
    expect(onDeleteSlide).toHaveBeenCalledWith(1);
  });

  it("keeps a long slide list inside the editor viewport so the slide stays visible", () => {
    render(
      <PowerPointEditingWorkspace
        blocks={[
          {
            file: "ppt/slides/slide1.xml",
            index: 0,
            label: "Title",
            text: "Visible title",
            page: 1,
          },
        ]}
        pageCount={53}
        onChange={vi.fn()}
      />,
    );

    const slide = screen.getByRole("region", { name: "Modification de la diapositive 1" });
    const workspace = slide.parentElement;
    expect(workspace).toHaveClass("h-full");
    expect(screen.getByRole("complementary", { name: "Diapositives" })).toHaveClass(
      "lg:overflow-y-auto",
    );
    const title = within(slide).getByRole("textbox", { name: "Title" });
    expect(title).toHaveValue("Visible title");
    expect(title).toHaveClass("p-0", "leading-none");
  });
});
