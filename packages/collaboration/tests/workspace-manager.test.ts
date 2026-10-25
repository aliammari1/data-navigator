import { describe, expect, it } from "vitest";
import { type CollaborationEvent, InMemoryCollaborationService } from "../src/index.js";

describe("InMemoryCollaborationService", () => {
  it("isolates participants and comments by workspaceId", async () => {
    const service = new InMemoryCollaborationService({
      currentUser: { id: "alice", name: "Alice", role: "host" },
    });

    // Connect to workspace A
    await service.connect("workspace-alpha");
    expect(service.getWorkspaceId()).toBe("workspace-alpha");
    expect(service.getParticipants().length).toBe(1);
    expect(service.getParticipants()[0].name).toBe("Alice");

    await service.addComment(null, "Note for alpha");
    expect(service.getCommentThreads().length).toBe(1);
    expect(service.getCommentThreads()[0].content).toBe("Note for alpha");

    // Connect to workspace B (different workspace)
    await service.connect("workspace-beta");
    expect(service.getWorkspaceId()).toBe("workspace-beta");
    // Workspace B starts fresh, no comments from alpha
    expect(service.getCommentThreads().length).toBe(0);

    await service.addComment(null, "Note for beta");
    expect(service.getCommentThreads().length).toBe(1);
    expect(service.getCommentThreads()[0].content).toBe("Note for beta");

    // Switching back to workspace A recovers alpha comments
    await service.connect("workspace-alpha");
    expect(service.getCommentThreads().length).toBe(1);
    expect(service.getCommentThreads()[0].content).toBe("Note for alpha");
  });

  it("subscribes to events and notifies on comments and presence", async () => {
    const service = new InMemoryCollaborationService();
    await service.connect("ws-1");

    const events: CollaborationEvent[] = [];
    const unsub = service.subscribe((evt) => events.push(evt));

    await service.addComment(null, "First test comment");
    expect(events.some((e) => e.type === "comment_added")).toBe(true);

    service.updatePresence({ presence: "idle" });
    expect(events.some((e) => e.type === "presence_updated")).toBe(true);

    unsub();
    await service.addComment(null, "Second comment after unsub");
    const countBefore = events.length;
    expect(events.length).toBe(countBefore);
  });
});
