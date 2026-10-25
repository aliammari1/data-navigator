import type { CollaborationEvent, CommentThread, Participant } from "../domain/index.js";

export interface CollaborationServices {
  connect(workspaceId: string): Promise<void>;
  disconnect(): Promise<void>;
  getWorkspaceId(): string | null;
  getCurrentUser(): Participant;
  getParticipants(): Participant[];
  getCommentThreads(): CommentThread[];
  addComment(threadId: string | null, content: string): Promise<void>;
  resolveComment(threadId: string): Promise<void>;
  updatePresence(presence: Partial<Pick<Participant, "presence" | "cursor">>): void;
  subscribe(listener: (event: CollaborationEvent) => void): () => void;
}
