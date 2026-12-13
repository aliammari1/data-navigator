import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoudirCanvas, usePyodideSandbox } from "../src/components/ui-hooks.js";
import { chatUi, configureMoudirChatUi, resetMoudirChatUi } from "../src/services/ui-host.js";

afterEach(() => {
  cleanup();
  resetMoudirChatUi();
});

describe("chat UI host boundary", () => {
  it("reports an explicit unavailable host before installation", () => {
    expect(() => chatUi("desktop")).toThrowError(
      expect.objectContaining({ code: "E_HOST_UNAVAILABLE", port: "ui.desktop" }),
    );
  });

  it("runs Python through the injected host sandbox", async () => {
    const run = vi.fn(async () => ({
      stdout: "2",
      stderr: "",
      value: null,
      durationMs: 1,
      timedOut: false,
      error: null,
    }));
    configureMoudirChatUi({
      pyodide: {
        getStatus: async () => null,
        download: async () => null,
        cancelDownload: async () => {},
        onDownloadProgress: () => () => {},
        useSandbox: () => ({ run, isRunning: false }),
      },
    });
    function Sandbox() {
      const sandbox = usePyodideSandbox();
      return (
        <button type="button" onClick={() => void sandbox.run("print(1 + 1)")}>
          Run
        </button>
      );
    }
    render(<Sandbox />);
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(run.mock.calls).toEqual([["print(1 + 1)"]]));
  });

  it("renders and closes an artifact through the host desktop canvas", () => {
    const close = vi.fn();
    configureMoudirChatUi({
      desktop: {
        useWindowId: () => null,
        useAppCommands: () => {},
        readDrag: () => null,
        windowDropEvent: "synthetic-window-drop",
        Canvas: ({ artifact, onClose }) => (
          <button type="button" onClick={() => onClose()}>
            {artifact.title}
          </button>
        ),
      },
    });
    render(
      <MoudirCanvas
        artifact={{ kind: "sql", title: "Synthetic Query", query: "SELECT 1", dataset: null }}
        onClose={close}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Synthetic Query" }));
    expect(close.mock.calls).toEqual([[]]);
  });
});
