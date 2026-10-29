import type { RoomChangeKind, RoomCommentKind } from "./room-commands.js";

/** Transport-independent view models for the production room. */
export interface RoomReply {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  timestamp: number;
}

export interface RoomComment {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  content: string;
  timestamp: number;
  cell: string | null;
  resolved: boolean;
  pinned: boolean;
  type: RoomCommentKind;
  reactions: Record<string, string[]>;
  replies: RoomReply[];
}

export interface RoomChange {
  id: string;
  authorId: string;
  authorName: string;
  timestamp: number;
  type: RoomChangeKind;
  description: string;
  cell?: string;
  oldValue?: string;
  newValue?: string;
  rowsAffected?: number;
  approved?: boolean;
}

export interface RoomChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  text: string;
  ts: number;
}

function reactionsToObject(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, string[]> = {};
  for (const [emoji, users] of Object.entries(value)) {
    if (Array.isArray(users)) out[emoji] = users.map(String);
  }
  return out;
}

function repliesToArray(value: unknown): RoomReply[] {
  if (!Array.isArray(value)) return [];
  return value.map((reply) => {
    const item = reply as Record<string, unknown>;
    return {
      id: String(item.id),
      authorId: String(item.authorId),
      authorName: String(item.authorName ?? item.authorId),
      content: String(item.content),
      timestamp: Number(item.timestamp) || 0,
    };
  });
}

export function normalizeRoomComment(raw: Record<string, unknown>): RoomComment {
  return {
    id: String(raw.id),
    authorId: String(raw.authorId),
    authorName: String(raw.authorName ?? raw.authorId),
    authorColor: String(raw.authorColor ?? "#1E40AF"),
    content: String(raw.content ?? ""),
    timestamp: Number(raw.timestamp) || 0,
    cell: (raw.cell as string | null) ?? null,
    resolved: Boolean(raw.resolved),
    pinned: Boolean(raw.pinned),
    type: (raw.type as RoomCommentKind) ?? "comment",
    reactions: reactionsToObject(raw.reactions),
    replies: repliesToArray(raw.replies),
  };
}

export function normalizeRoomChange(raw: Record<string, unknown>): RoomChange {
  return {
    id: String(raw.id),
    authorId: String(raw.authorId),
    authorName: String(raw.authorName ?? raw.authorId),
    timestamp: Number(raw.timestamp) || 0,
    type: (raw.type as RoomChangeKind) ?? "edit",
    description: String(raw.description ?? ""),
    cell: raw.cell as string | undefined,
    oldValue: raw.oldValue as string | undefined,
    newValue: raw.newValue as string | undefined,
    rowsAffected: raw.rowsAffected as number | undefined,
    approved: raw.approved as boolean | undefined,
  };
}

export function normalizeRoomChat(raw: Record<string, unknown>): RoomChatMessage {
  return {
    id: String(raw.id),
    authorId: String(raw.authorId),
    authorName: String(raw.authorName ?? raw.authorId),
    authorColor: String(raw.authorColor ?? "#1E40AF"),
    text: String(raw.text ?? ""),
    ts: Number(raw.ts) || 0,
  };
}
