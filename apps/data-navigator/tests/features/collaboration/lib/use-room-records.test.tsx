import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { RoomDoc } from "@/features/collaboration/lib/room";
import {
  addComment,
  addReply,
  recordChange,
  sendChat,
  toggleReaction,
} from "@/features/collaboration/lib/room-actions";
import { useRoomRecords } from "@/features/collaboration/lib/use-room-records";

function makeRoom(): RoomDoc {
  const doc = new Y.Doc();
  return {
    doc,
    comments: doc.getArray<Y.Map<unknown>>("comments"),
    changes: doc.getArray<Y.Map<unknown>>("changes"),
    chat: doc.getArray<Y.Map<unknown>>("chat"),
  } as RoomDoc;
}

describe("useRoomRecords", () => {
  it("projects Yjs transactions into the production room snapshot", () => {
    const room = makeRoom();
    const { result } = renderHook(() => useRoomRecords(room));
    expect(result.current).toEqual({ comments: [], changes: [], chat: [] });

    act(() => {
      room.doc.transact(() => {
        const comment = new Y.Map<unknown>();
        comment.set("id", "c-1");
        comment.set("authorId", "ada");
        comment.set("content", "Review");
        room.comments.push([comment]);

        const change = new Y.Map<unknown>();
        change.set("id", "ch-1");
        change.set("authorId", "ada");
        change.set("description", "Edited");
        room.changes.push([change]);

        const chat = new Y.Map<unknown>();
        chat.set("id", "m-1");
        chat.set("authorId", "ada");
        chat.set("text", "Hello");
        room.chat.push([chat]);
      });
    });

    expect(result.current.comments[0]).toMatchObject({
      id: "c-1",
      authorName: "ada",
      content: "Review",
      reactions: {},
      replies: [],
    });
    expect(result.current.changes[0]).toMatchObject({ id: "ch-1", description: "Edited" });
    expect(result.current.chat[0]).toMatchObject({ id: "m-1", text: "Hello" });

    act(() => {
      const comment = room.comments.get(0);
      const reactions = new Y.Map<Y.Array<string>>();
      const users = new Y.Array<string>();
      users.push(["bo"]);
      reactions.set("👍", users);
      comment.set("reactions", reactions);
      const replies = new Y.Array<Y.Map<unknown>>();
      const reply = new Y.Map<unknown>();
      reply.set("id", "r-1");
      reply.set("authorId", "bo");
      reply.set("content", "Agreed");
      replies.push([reply]);
      comment.set("replies", replies);
    });

    expect(result.current.comments[0]).toMatchObject({
      reactions: { "👍": ["bo"] },
      replies: [{ id: "r-1", authorName: "bo", content: "Agreed" }],
    });
  });

  it("reads records written by the production Yjs command adapter", () => {
    const room = makeRoom();
    const ada = { id: "ada", name: "Ada", color: "#123456" };
    const bo = { id: "bo", name: "Bo", color: "#654321" };
    const { result } = renderHook(() => useRoomRecords(room));

    act(() => {
      addComment(room, ada, { content: "  Review this  ", cell: " A1 ", type: "question" });
      const commentId = String(room.comments.get(0).get("id"));
      addReply(room, bo, commentId, "  Agreed  ");
      toggleReaction(room, commentId, "👍", "bo");
      recordChange(room, ada, { type: "edit", description: "Adjusted A1", rowsAffected: 0 });
      sendChat(room, bo, "  Ready  ");
    });

    expect(result.current.comments[0]).toMatchObject({
      authorName: "Ada",
      content: "Review this",
      cell: "A1",
      type: "question",
      reactions: { "👍": ["bo"] },
      replies: [{ authorName: "Bo", content: "Agreed" }],
    });
    expect(result.current.changes[0]).toMatchObject({
      description: "Adjusted A1",
      rowsAffected: 0,
    });
    expect(result.current.chat[0]).toMatchObject({ authorName: "Bo", text: "Ready" });
  });

  it("switches to the new room snapshot when the room changes", () => {
    const first = makeRoom();
    const second = makeRoom();
    const ada = { id: "ada", name: "Ada", color: "#123456" };
    addComment(first, ada, { content: "Old room", cell: null, type: "comment" });
    addComment(second, ada, { content: "New room", cell: null, type: "comment" });
    const { result, rerender } = renderHook(({ room }) => useRoomRecords(room), {
      initialProps: { room: first },
    });
    expect(result.current.comments[0].content).toBe("Old room");

    rerender({ room: second });

    expect(result.current.comments[0].content).toBe("New room");
  });
});
