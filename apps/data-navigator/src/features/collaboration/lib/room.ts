/**
 * Per-room collaboration document for the /dashboard/collaborative screen.
 *
 * This is the single source of truth the screen consumes. Comments, changes,
 * chat (and annotations/approvals/audit) live in Yjs shared types so they:
 *  - merge concurrently across peers/tabs as real CRDTs (no last-write clobber),
 *  - survive reload via durable y-indexeddb persistence (`whenStored`),
 *  - sync same-origin across tabs (BroadcastChannel) and cross-machine over the
 *    LAN y-websocket provider — without the screen touching transport.
 *
 * The heavy lifting (Yjs doc lifecycle, y-indexeddb durability, y-protocols
 * awareness, y-websocket transport, ref-counting) is owned by the platform
 * collaboration substrate `@/platform/collab`. This module is a thin feature
 * adapter: it re-exports the platform room handle and converts Y.Map values
 * into plain records normalized by @dn/collaboration/model. This deletes
 * the old persistence-less BroadcastChannel-only silo that used to live here.
 */

"use client";

import {
  normalizeRoomChange,
  normalizeRoomChat,
  normalizeRoomComment,
  type RoomChange,
  type RoomChangeKind,
  type RoomChatMessage,
  type RoomComment,
  type RoomCommentKind,
  type RoomReply,
} from "@dn/collaboration/model";
import * as Y from "yjs";

export type {
  CollaborationPermission,
  Participant,
  RoomMetadata,
} from "@dn/collaboration";

import {
  acquireRoomDoc,
  type CollabRoomDoc,
  releaseRoom as platformReleaseRoom,
} from "@/platform/collab";

export type CommentKind = RoomCommentKind;
export type ChangeKind = RoomChangeKind;
export type { RoomChange, RoomChatMessage, RoomComment, RoomReply };

/**
 * The feature-facing room handle. This is the platform `CollabRoomDoc` — the
 * screen reads `comments/changes/chat` as `Y.Array<Y.Map<unknown>>`, presence
 * from `awareness`, and gates first render on `whenStored` (durable load).
 */
export type RoomDoc = CollabRoomDoc;

/**
 * Acquire (or create) the shared, durable room document via the platform
 * substrate. Reference-counted: every acquire must be balanced with a
 * `releaseRoom(roomId)` so persistence/awareness/providers tear down when the
 * last consumer (this route) unmounts.
 */
export function acquireRoom(roomId: string): RoomDoc {
  return acquireRoomDoc(roomId);
}

export function releaseRoom(roomId: string): void {
  platformReleaseRoom(roomId);
}

// ─── Yjs → portable room records ───────────────────────────────────────────────

export function commentFromYMap(m: Y.Map<unknown>): RoomComment {
  return normalizeRoomComment(m.toJSON() as Record<string, unknown>);
}

export function changeFromYMap(m: Y.Map<unknown>): RoomChange {
  return normalizeRoomChange(m.toJSON() as Record<string, unknown>);
}

export function chatFromYMap(m: Y.Map<unknown>): RoomChatMessage {
  return normalizeRoomChat(m.toJSON() as Record<string, unknown>);
}
