import { describe, expect, it } from "vitest";
import {
  normalizeRoomChange,
  normalizeRoomChat,
  normalizeRoomComment,
} from "../src/model/index.js";

describe("production room records", () => {
  it("normalizes a comment with nested reactions and replies", () => {
    expect(
      normalizeRoomComment({
        id: "c-1",
        authorId: "ada",
        content: "Review",
        timestamp: "42",
        reactions: { "👍": [1, "bo"], "🔥": "invalid" },
        replies: [{ id: "r-1", authorId: "bo", content: "Yes", timestamp: "43" }],
      }),
    ).toEqual({
      id: "c-1",
      authorId: "ada",
      authorName: "ada",
      authorColor: "#1E40AF",
      content: "Review",
      timestamp: 42,
      cell: null,
      resolved: false,
      pinned: false,
      type: "comment",
      reactions: { "👍": ["1", "bo"] },
      replies: [{ id: "r-1", authorId: "bo", authorName: "bo", content: "Yes", timestamp: 43 }],
    });
  });

  it("ignores malformed comment collections", () => {
    const comment = normalizeRoomComment({ id: "c-2", replies: "invalid", reactions: null });
    expect(comment.replies).toEqual([]);
    expect(comment.reactions).toEqual({});
    expect(comment.timestamp).toBe(0);
  });

  it("normalizes change and chat records with existing defaults", () => {
    expect(normalizeRoomChange({ id: "ch-1", authorId: "ada", rowsAffected: 0 })).toEqual({
      id: "ch-1",
      authorId: "ada",
      authorName: "ada",
      timestamp: 0,
      type: "edit",
      description: "",
      cell: undefined,
      oldValue: undefined,
      newValue: undefined,
      rowsAffected: 0,
      approved: undefined,
    });
    expect(normalizeRoomChat({ id: "m-1", authorId: "bo" })).toEqual({
      id: "m-1",
      authorId: "bo",
      authorName: "bo",
      authorColor: "#1E40AF",
      text: "",
      ts: 0,
    });
  });
});
