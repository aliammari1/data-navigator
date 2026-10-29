/** Plain command data prepared before a host writes to its room transport. */
export interface RoomAuthor {
  id: string;
  name: string;
  color: string;
}

export type RoomCommentKind = "comment" | "suggestion" | "question" | "approval";

export type RoomChangeKind = "edit" | "add_row" | "delete_row" | "schema" | "filter" | "sort";

export interface RoomCommentInput {
  content: string;
  cell: string | null;
  type: RoomCommentKind;
}

export interface RoomChangeInput {
  type: RoomChangeKind;
  description: string;
  cell?: string;
  oldValue?: string;
  newValue?: string;
  rowsAffected?: number;
}

export function prepareRoomComment(
  author: RoomAuthor,
  input: RoomCommentInput,
  createId: () => string,
  now: () => number,
) {
  const content = input.content.trim();
  if (!content) return null;
  return {
    id: createId(),
    authorId: author.id,
    authorName: author.name,
    authorColor: author.color,
    content,
    timestamp: now(),
    cell: input.cell?.trim() ? input.cell.trim() : null,
    resolved: false,
    pinned: false,
    type: input.type,
  };
}

export function prepareRoomReply(
  author: RoomAuthor,
  text: string,
  createId: () => string,
  now: () => number,
) {
  const content = text.trim();
  if (!content) return null;
  return {
    id: createId(),
    authorId: author.id,
    authorName: author.name,
    content,
    timestamp: now(),
  };
}

export function prepareRoomChat(
  author: RoomAuthor,
  text: string,
  createId: () => string,
  now: () => number,
) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  return {
    id: createId(),
    authorId: author.id,
    authorName: author.name,
    authorColor: author.color,
    text: trimmed,
    ts: now(),
  };
}

export function prepareRoomChange(
  author: RoomAuthor,
  input: RoomChangeInput,
  id: string,
  timestamp: number,
) {
  return {
    id,
    authorId: author.id,
    authorName: author.name,
    timestamp,
    type: input.type,
    description: input.description,
    ...(input.cell ? { cell: input.cell } : {}),
    ...(input.oldValue ? { oldValue: input.oldValue } : {}),
    ...(input.newValue ? { newValue: input.newValue } : {}),
    ...(input.rowsAffected !== undefined ? { rowsAffected: input.rowsAffected } : {}),
  };
}
