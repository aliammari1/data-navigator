import type { Participant } from "./participant.js";
import type { RoomMetadata } from "./room.js";

export interface CommentItem {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
}

export interface CommentThread {
  id: string;
  workspaceId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
  resolved: boolean;
  replies: CommentItem[];
}

export type CollaborationEvent =
  | { type: "participant_joined"; participant: Participant; timestamp: number }
  | { type: "participant_left"; participantId: string; timestamp: number }
  | { type: "presence_updated"; participant: Participant; timestamp: number }
  | { type: "comment_added"; comment: CommentItem; timestamp: number }
  | { type: "comment_resolved"; threadId: string; timestamp: number }
  | { type: "room_updated"; room: RoomMetadata; timestamp: number };
