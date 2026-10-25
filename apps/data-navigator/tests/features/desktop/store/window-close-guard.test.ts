import { beforeEach, describe, expect, it } from "vitest";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

const editorWindow = {
  id: "editor-1",
  appId: "document-editor",
  title: "Report",
  x: 0,
  y: 0,
  w: 800,
  h: 600,
  z: 1,
  minimized: false,
  maximized: false,
};

beforeEach(() => {
  useDesktopStore.setState({ windows: [editorWindow], pinnedOnTop: [] });
});

describe("desktop window close guard", () => {
  it("allows an editor with unsaved changes to cancel a window close", () => {
    const block = (event: Event) => {
      if ((event as CustomEvent<{ windowId: string }>).detail.windowId === "editor-1") {
        event.preventDefault();
      }
    };
    window.addEventListener("desktop:before-close-window", block);
    try {
      useDesktopStore.getState().closeWindow("editor-1");
      expect(useDesktopStore.getState().windows).toHaveLength(1);
      useDesktopStore.getState().closeAll();
      expect(useDesktopStore.getState().windows).toHaveLength(1);
    } finally {
      window.removeEventListener("desktop:before-close-window", block);
    }

    useDesktopStore.getState().closeWindow("editor-1");
    expect(useDesktopStore.getState().windows).toHaveLength(0);
  });
});
