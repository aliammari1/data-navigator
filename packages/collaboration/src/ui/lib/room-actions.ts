"use client";

/**
 * CRDT mutation helpers for the collaboration room.
 *
 * All writes go through a single `doc.transact` so concurrent edits merge as
 * proper CRDT operations (a reaction toggle no longer clobbers a sibling
 * reaction the way the old `.map()` clone-and-replace logic did).
 */

import * as Y from "yjs";
import type { RoomDoc } from "../../client/room.js";
import { createId } from "../../host/index.js";
import {
  prepareRoomChange,
  prepareRoomChat,
  prepareRoomComment,
  prepareRoomReply,
  type RoomAuthor,
  type RoomChangeInput,
  type RoomCommentInput,
} from "../../model/index.js";

export type LocalPeer = RoomAuthor;

function newId(prefix: string): string {
  return createId(prefix);
}

function setRoomFields(map: Y.Map<unknown>, fields: object): void {
  for (const [key, value] of Object.entries(fields)) map.set(key, value);
}

export function addComment(room: RoomDoc, peer: LocalPeer, input: RoomCommentInput): void {
  const fields = prepareRoomComment(peer, input, () => newId("c"), Date.now);
  if (!fields) return;
  room.doc.transact(() => {
    const m = new Y.Map<unknown>();
    setRoomFields(m, fields);
    m.set("reactions", new Y.Map<Y.Array<string>>());
    m.set("replies", new Y.Array<Y.Map<unknown>>());
    room.comments.unshift([m]);
  });
}
function findComment(room: RoomDoc, id: string): Y.Map<unknown> | null {
  for (const m of room.comments) {
    if (m.get("id") === id) return m;
  }
  return null;
}

export function resolveComment(room: RoomDoc, id: string): void {
  room.doc.transact(() => {
    const m = findComment(room, id);
    if (m) m.set("resolved", true);
  });
}

export function togglePin(room: RoomDoc, id: string): void {
  room.doc.transact(() => {
    const m = findComment(room, id);
    if (m) m.set("pinned", !m.get("pinned"));
  });
}

/**
 * Toggle a reaction for the current peer. Reactions are a nested
 * `Y.Map<emoji, Y.Array<peerId>>` so concurrent reactions from different peers
 * merge instead of overwriting each other.
 */
export function toggleReaction(
  room: RoomDoc,
  commentId: string,
  emoji: string,
  peerId: string,
): void {
  room.doc.transact(() => {
    const m = findComment(room, commentId);
    if (!m) return;
    let reactions = m.get("reactions") as Y.Map<Y.Array<string>> | undefined;
    if (!(reactions instanceof Y.Map)) {
      reactions = new Y.Map<Y.Array<string>>();
      m.set("reactions", reactions);
    }
    let users = reactions.get(emoji);
    if (!(users instanceof Y.Array)) {
      users = new Y.Array<string>();
      reactions.set(emoji, users);
    }
    const current = users.toArray();
    const idx = current.indexOf(peerId);
    if (idx >= 0) {
      users.delete(idx, 1);
      if (users.length === 0) reactions.delete(emoji);
    } else {
      users.push([peerId]);
    }
  });
}

export function addReply(room: RoomDoc, peer: LocalPeer, commentId: string, text: string): void {
  if (!text.trim()) return;
  room.doc.transact(() => {
    const m = findComment(room, commentId);
    if (!m) return;
    const fields = prepareRoomReply(peer, text, () => newId("r"), Date.now);
    if (!fields) return;
    let replies = m.get("replies") as Y.Array<Y.Map<unknown>> | undefined;
    if (!(replies instanceof Y.Array)) {
      replies = new Y.Array<Y.Map<unknown>>();
      m.set("replies", replies);
    }
    const reply = new Y.Map<unknown>();
    setRoomFields(reply, fields);
    replies.push([reply]);
  });
}

export function sendChat(room: RoomDoc, peer: LocalPeer, text: string): void {
  const fields = prepareRoomChat(peer, text, () => newId("m"), Date.now);
  if (!fields) return;
  room.doc.transact(() => {
    const m = new Y.Map<unknown>();
    setRoomFields(m, fields);
    room.chat.push([m]);
  });
}

export function recordChange(room: RoomDoc, peer: LocalPeer, input: RoomChangeInput): void {
  const fields = prepareRoomChange(peer, input, newId("ch"), Date.now());
  room.doc.transact(() => {
    const m = new Y.Map<unknown>();
    setRoomFields(m, fields);
    room.changes.unshift([m]);
  });
}
