"use client";

import type * as Y from "yjs";
import {
  changeFromYMap,
  chatFromYMap,
  commentFromYMap,
  type RoomChange,
  type RoomChatMessage,
  type RoomComment,
  type RoomDoc,
} from "./room.js";
import { shallowArrayEqual, useYArray } from "./use-y.js";

/** Project the live Yjs room into portable collaboration read models. */
export function useRoomRecords(room: RoomDoc): {
  comments: RoomComment[];
  changes: RoomChange[];
  chat: RoomChatMessage[];
} {
  const comments = useYArray<Y.Map<unknown>, RoomComment[]>(
    room.comments,
    (items) => items.map(commentFromYMap),
    shallowArrayEqual,
    true,
  );
  const changes = useYArray<Y.Map<unknown>, RoomChange[]>(
    room.changes,
    (items) => items.map(changeFromYMap),
    shallowArrayEqual,
    true,
  );
  const chat = useYArray<Y.Map<unknown>, RoomChatMessage[]>(
    room.chat,
    (items) => items.map(chatFromYMap),
    shallowArrayEqual,
    true,
  );
  return { comments, changes, chat };
}
