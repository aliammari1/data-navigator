import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";
import { CollaborationWorkspace, InMemoryCollaborationService } from "../src/index.js";

describe("Collaboration UI Components", () => {
  it("renders CollaborationWorkspace with presence and comments panel", async () => {
    const service = new InMemoryCollaborationService({
      currentUser: { id: "u-1", name: "Jane Doe", role: "host" },
    });
    await service.connect("project-test-101");
    await service.addComment(null, "Existing seed comment");

    render(
      <CollaborationWorkspace workspaceId="project-test-101" services={service}>
        <div data-testid="custom-canvas">Custom Canvas Content</div>
      </CollaborationWorkspace>,
    );

    // Verify workspace layout renders
    expect(screen.getByTestId("collaboration-workspace")).toBeDefined();
    expect(screen.getByText("project-test-101")).toBeDefined();
    expect(screen.getByTestId("custom-canvas")).toBeDefined();

    // Verify presence avatars render
    expect(screen.getByTestId("presence-avatars")).toBeDefined();

    // Verify comments panel renders seed comment
    expect(screen.getByTestId("comments-panel")).toBeDefined();
    expect(screen.getByText("Existing seed comment")).toBeDefined();
  });
});
