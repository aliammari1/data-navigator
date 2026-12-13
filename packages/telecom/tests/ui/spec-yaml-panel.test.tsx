import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useTelecomSpecStore } from "../../src/domain/active-telecom-spec";
import { SpecYamlPanel } from "../../src/ui/components/spec-yaml-panel";

const initial = useTelecomSpecStore.getState();
afterEach(() => useTelecomSpecStore.setState(initial, true));

describe("YAML editor file changes", () => {
  it("preserves a dirty draft and requires explicitly loading the external revision", () => {
    useTelecomSpecStore.setState({
      overrideYaml: "version: original",
      hasOverride: true,
      loaded: true,
    });
    render(<SpecYamlPanel />);
    const editor = screen.getByRole("textbox");
    fireEvent.change(editor, { target: { value: "# my draft\nversion: draft" } });
    act(() => useTelecomSpecStore.setState({ overrideYaml: "version: external" }));
    expect(editor).toHaveValue("# my draft\nversion: draft");
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Charger le Fichier" }));
    expect(editor).toHaveValue("version: external");
  });

  it("updates a pristine editor and does not disable typing during background reads", () => {
    useTelecomSpecStore.setState({ overrideYaml: "version: original", hasOverride: true });
    render(<SpecYamlPanel />);
    act(() => useTelecomSpecStore.setState({ overrideYaml: "version: external", loading: true }));
    expect(screen.getByRole("textbox")).toHaveValue("version: external");
    expect(screen.getByRole("textbox")).toBeEnabled();
  });

  it("requires confirmation before deleting an override", () => {
    const reset = vi.fn(async () => true);
    useTelecomSpecStore.setState({ overrideYaml: "version: original", hasOverride: true, reset });
    render(<SpecYamlPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rétablir la V4.4" }));
    expect(reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }));
    expect(reset).toHaveBeenCalledWith("version: original");
  });
});
