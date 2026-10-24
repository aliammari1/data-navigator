import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StickyNotesApp from "@/features/desktop/apps/StickyNotesApp";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop Sticky Notes App", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [],
      stickyNotes: [
        {
          id: "note-1",
          title: "Réunion Télécom Q4",
          content: "Revoir les anomalies sur le canal Convergent.",
          color: "yellow",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        {
          id: "note-2",
          title: "Idées Moudir",
          content: "Ajouter un filtre d'heures de pointe.",
          color: "emerald",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      recycleBin: [],
      zCounter: 0,
    });
    vi.clearAllMocks();
  });

  it("renders the sticky notes app with list of existing notes", () => {
    render(<StickyNotesApp />);

    expect(screen.getByTestId("sticky-notes-app")).toBeInTheDocument();
    expect(screen.getByText("Réunion Télécom Q4")).toBeInTheDocument();
    expect(screen.getByText("Idées Moudir")).toBeInTheDocument();
    expect(screen.getByTestId("sticky-title-input")).toHaveValue("Réunion Télécom Q4");
    expect(screen.getByTestId("sticky-content-input")).toHaveValue(
      "Revoir les anomalies sur le canal Convergent.",
    );
  });

  it("creates a new sticky note when clicking the plus button", () => {
    render(<StickyNotesApp />);

    const addBtn = screen.getByTestId("add-sticky-note-btn");
    fireEvent.click(addBtn);

    const notes = useDesktopStore.getState().stickyNotes;
    expect(notes.length).toBe(3);
    expect(notes[0].title).toBe("Nouveau pense-bête");
    expect(screen.getByTestId("sticky-title-input")).toHaveValue("Nouveau pense-bête");
  });

  it("updates note title, content, and color palette", () => {
    render(<StickyNotesApp />);

    const titleInput = screen.getByTestId("sticky-title-input");
    fireEvent.change(titleInput, { target: { value: "Audit Mensuel Validé" } });

    const contentInput = screen.getByTestId("sticky-content-input");
    fireEvent.change(contentInput, { target: { value: "Toutes les métriques sont conformes." } });

    const roseColorBtn = screen.getByTestId("color-picker-rose");
    fireEvent.click(roseColorBtn);

    const updatedNote = useDesktopStore.getState().stickyNotes.find((n) => n.id === "note-1");
    expect(updatedNote?.title).toBe("Audit Mensuel Validé");
    expect(updatedNote?.content).toBe("Toutes les métriques sont conformes.");
    expect(updatedNote?.color).toBe("rose");
  });

  it("filters notes list via search bar", () => {
    render(<StickyNotesApp />);

    const searchInput = screen.getByTestId("sticky-search-input");
    fireEvent.change(searchInput, { target: { value: "Moudir" } });

    expect(screen.getByText("Idées Moudir")).toBeInTheDocument();
    expect(screen.queryByText("Réunion Télécom Q4")).not.toBeInTheDocument();
  });

  it("exports note as a desktop text report file", () => {
    render(<StickyNotesApp />);

    const exportBtn = screen.getByTestId("export-txt-btn");
    fireEvent.click(exportBtn);

    const desktopFiles = useDesktopStore.getState().desktopFiles;
    expect(desktopFiles.length).toBe(1);
    expect(desktopFiles[0].name).toContain("Réunion Télécom Q4");
    expect(desktopFiles[0].kind).toBe("report");
  });

  it("deletes active sticky note", () => {
    render(<StickyNotesApp />);

    const deleteBtn = screen.getByTestId("delete-sticky-btn");
    fireEvent.click(deleteBtn);

    const notes = useDesktopStore.getState().stickyNotes;
    expect(notes.length).toBe(1);
    expect(notes.some((n) => n.id === "note-1")).toBe(false);
  });

  it("selects the orange pêche pastel color theme", () => {
    render(<StickyNotesApp />);

    const orangeBtn = screen.getByTestId("color-picker-orange");
    expect(orangeBtn).toBeInTheDocument();
    fireEvent.click(orangeBtn);

    const updatedNote = useDesktopStore.getState().stickyNotes.find((n) => n.id === "note-1");
    expect(updatedNote?.color).toBe("orange");
  });

  it("toggles checklist mode, checks tasks, and adds new todos with progress tracking", () => {
    useDesktopStore.setState({
      stickyNotes: [
        {
          id: "note-todo-1",
          title: "Tâches Audit",
          content:
            "- [ ] Vérifier les anomalies Sousse\n- [x] Exporter le rapport Excel\n- [ ] Valider avec le manager",
          color: "cyan",
          mode: "checklist",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
    });

    render(<StickyNotesApp />);

    // Check checklist view is rendered
    expect(screen.getByTestId("sticky-checklist-view")).toBeInTheDocument();

    // Check progress badge: 1/3 done (33%)
    const badge = screen.getByTestId("todo-progress-badge");
    expect(badge).toHaveTextContent("1/3 terminées (33%)");

    // Toggle the first checkbox (line 0)
    const check0 = screen.getByTestId("todo-checkbox-0");
    fireEvent.click(check0);

    // Now 2/3 done (67%)
    expect(screen.getByTestId("todo-progress-badge")).toHaveTextContent("2/3 terminées (67%)");

    // Add new todo via input
    const input = screen.getByTestId("new-todo-input");
    fireEvent.change(input, { target: { value: "Archiver les logs" } });

    const addBtn = screen.getByTestId("add-todo-btn");
    fireEvent.click(addBtn);

    // Now 2/4 done (50%)
    expect(screen.getByTestId("todo-progress-badge")).toHaveTextContent("2/4 terminées (50%)");

    // Toggle back to text mode
    const modeToggle = screen.getByTestId("sticky-mode-toggle");
    fireEvent.click(modeToggle);

    // Verify textarea is back and contains all tasks
    const textarea = screen.getByTestId("sticky-content-input") as HTMLTextAreaElement;
    expect(textarea).toBeInTheDocument();
    expect(textarea.value).toContain("Archiver les logs");
  });
});
