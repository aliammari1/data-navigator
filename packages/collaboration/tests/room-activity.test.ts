import { describe, expect, it } from "vitest";
import {
  contributionCounts,
  hourlyActivity,
  prepareRoomChange,
  prepareRoomChat,
  prepareRoomComment,
  prepareRoomReply,
} from "../src/model/index.js";

const author = { id: "ada", name: "Ada", color: "#123" };

describe("production room commands", () => {
  it("normalizes a comment while retaining the host-provided id and time", () => {
    expect(
      prepareRoomComment(
        author,
        { content: "  review  ", cell: " B2 ", type: "question" },
        () => "c-1",
        () => 10,
      ),
    ).toEqual({
      id: "c-1",
      authorId: "ada",
      authorName: "Ada",
      authorColor: "#123",
      content: "review",
      timestamp: 10,
      cell: "B2",
      resolved: false,
      pinned: false,
      type: "question",
    });
    expect(
      prepareRoomComment(
        author,
        { content: "  ", cell: null, type: "comment" },
        () => "c-2",
        () => 11,
      ),
    ).toBeNull();
  });

  it("prepares replies and chat only for nonempty text", () => {
    expect(
      prepareRoomReply(
        author,
        "  yes  ",
        () => "r-1",
        () => 20,
      ),
    ).toEqual({
      id: "r-1",
      authorId: "ada",
      authorName: "Ada",
      content: "yes",
      timestamp: 20,
    });
    expect(
      prepareRoomReply(
        author,
        "  ",
        () => "r-2",
        () => 21,
      ),
    ).toBeNull();
    expect(
      prepareRoomChat(
        author,
        "  hello  ",
        () => "m-1",
        () => 30,
      ),
    ).toEqual({
      id: "m-1",
      authorId: "ada",
      authorName: "Ada",
      authorColor: "#123",
      text: "hello",
      ts: 30,
    });
    expect(
      prepareRoomChat(
        author,
        "\n",
        () => "m-2",
        () => 31,
      ),
    ).toBeNull();
  });

  it("does not allocate ids or timestamps for empty messages", () => {
    let allocations = 0;
    const createId = () => {
      allocations += 1;
      return "unused";
    };
    const now = () => {
      allocations += 1;
      return 0;
    };
    expect(
      prepareRoomComment(author, { content: " ", cell: null, type: "comment" }, createId, now),
    ).toBeNull();
    expect(prepareRoomReply(author, " ", createId, now)).toBeNull();
    expect(prepareRoomChat(author, " ", createId, now)).toBeNull();
    expect(allocations).toBe(0);
  });

  it("preserves change fields and omits empty optional values", () => {
    expect(
      prepareRoomChange(
        author,
        {
          type: "edit",
          description: "Edited B2",
          cell: "",
          oldValue: "",
          newValue: "2",
          rowsAffected: 0,
        },
        "ch-1",
        40,
      ),
    ).toEqual({
      id: "ch-1",
      authorId: "ada",
      authorName: "Ada",
      timestamp: 40,
      type: "edit",
      description: "Edited B2",
      newValue: "2",
      rowsAffected: 0,
    });
  });
});

describe("production room activity", () => {
  it("counts comments, replies, and chat by author while keeping first-seen identity", () => {
    const counts = contributionCounts(
      [
        {
          authorId: "ada",
          authorName: "Ada",
          authorColor: "#123",
          timestamp: 1,
          replies: [{ authorId: "bo", authorName: "Bo", timestamp: 2 }],
        },
        {
          authorId: "ada",
          authorName: "Ada Later",
          authorColor: "#456",
          timestamp: 3,
          replies: [],
        },
      ],
      [{ authorId: "bo", authorName: "Bo", authorColor: "#789", ts: 4 }],
    );

    expect([...counts]).toEqual([
      ["ada", { name: "Ada", color: "#123", count: 2 }],
      ["bo", { name: "Bo", color: "#64748b", count: 2 }],
    ]);
  });

  it("buckets valid event times in local hours and excludes invalid times", () => {
    const at9 = new Date(2024, 0, 2, 9, 30).getTime();
    const buckets = hourlyActivity(
      [
        {
          authorId: "ada",
          authorName: "Ada",
          authorColor: "#123",
          timestamp: at9,
          replies: [{ authorId: "bo", authorName: "Bo", timestamp: at9 }],
        },
        {
          authorId: "ada",
          authorName: "Ada",
          authorColor: "#123",
          timestamp: Number.NaN,
          replies: [],
        },
      ],
      [{ timestamp: at9 }, { timestamp: -1 }],
      [
        { authorId: "bo", authorName: "Bo", authorColor: "#789", ts: at9 },
        { authorId: "bo", authorName: "Bo", authorColor: "#789", ts: Number.POSITIVE_INFINITY },
      ],
    );

    expect(buckets).toHaveLength(24);
    expect(buckets[9]).toBe(4);
    expect(buckets.reduce((sum, count) => sum + count, 0)).toBe(4);
  });
});
