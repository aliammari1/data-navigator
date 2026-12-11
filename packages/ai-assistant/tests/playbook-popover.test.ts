import { describe, expect, it } from "vitest";
import {
  applyPlaybook,
  detectPlaybookQuery,
} from "../src/components/moudir-chat/playbook-popover.js";

describe("playbook slash detection", () => {
  it("detects a leading playbook token at the caret", () => {
    expect(detectPlaybookQuery("/bi", 3)).toEqual({ query: "bi", start: 0 });
    expect(detectPlaybookQuery("/", 1)).toEqual({ query: "", start: 0 });
    expect(detectPlaybookQuery("  /qu", 5)).toEqual({ query: "qu", start: 2 });
  });

  it("returns null outside a leading letters-only token", () => {
    // Not leading, already past the token, or not letters-only: no popover.
    expect(detectPlaybookQuery("Bonjour /bi", 11)).toBeNull();
    expect(detectPlaybookQuery("/bilan journée", 15)).toBeNull();
    expect(detectPlaybookQuery("/bilan2", 7)).toBeNull();
    expect(detectPlaybookQuery("texte", 5)).toBeNull();
    expect(detectPlaybookQuery("/bilan", 0)).toBeNull();
  });

  it("applyPlaybook splices the full command over the typed token", () => {
    expect(applyPlaybook("/bi", 0, 3, "/bilan")).toEqual({
      value: "/bilan ",
      caret: 7,
    });
    expect(applyPlaybook("  /qu", 2, 5, "/qualite")).toEqual({
      value: "  /qualite ",
      caret: 11,
    });
  });
});
