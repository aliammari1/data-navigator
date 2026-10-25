import { describe, expect, it } from "vitest";
import { canPerformAction, type ParticipantRole } from "../src/domain/index.js";

describe("Collaboration Domain Permissions", () => {
  it("enforces strict permission boundaries across roles", () => {
    expect(canPerformAction("host", "archive_room")).toBe(true);
    expect(canPerformAction("host", "edit")).toBe(true);
    expect(canPerformAction("host", "comment")).toBe(true);
    expect(canPerformAction("host", "read")).toBe(true);

    expect(canPerformAction("editor", "edit")).toBe(true);
    expect(canPerformAction("editor", "comment")).toBe(true);
    expect(canPerformAction("editor", "manage_users")).toBe(false);
    expect(canPerformAction("editor", "archive_room")).toBe(false);

    expect(canPerformAction("commenter", "comment")).toBe(true);
    expect(canPerformAction("commenter", "edit")).toBe(false);

    expect(canPerformAction("viewer", "read")).toBe(true);
    expect(canPerformAction("viewer", "comment")).toBe(false);
    expect(canPerformAction("viewer", "edit")).toBe(false);
  });
});
