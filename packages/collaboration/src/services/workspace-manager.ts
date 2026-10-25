import type {
  CollaborationEvent,
  CommentItem,
  CommentThread,
  Participant,
} from "../domain/index.js";
import type { CollaborationServices } from "./collaboration-service.js";

export interface InMemoryServiceOptions {
  currentUser?: Partial<Participant>;
  initialParticipants?: Participant[];
}

export class InMemoryCollaborationService implements CollaborationServices {
  private activeWorkspaceId: string | null = null;
  private currentUser: Participant;
  private workspaceParticipants = new Map<string, Map<string, Participant>>();
  private workspaceComments = new Map<string, Map<string, CommentThread>>();
  private listeners = new Set<(event: CollaborationEvent) => void>();

  constructor(options: InMemoryServiceOptions = {}) {
    this.currentUser = {
      id: options.currentUser?.id ?? "user-local-1",
      name: options.currentUser?.name ?? "Local Explorer",
      avatarUrl: options.currentUser?.avatarUrl,
      color: options.currentUser?.color ?? "#3B82F6",
      role: options.currentUser?.role ?? "editor",
      presence: "active",
      lastSeen: Date.now(),
    };

    if (options.initialParticipants) {
      // Seed default workspace if any
      const seedMap = new Map<string, Participant>();
      for (const p of options.initialParticipants) {
        seedMap.set(p.id, p);
      }
      this.workspaceParticipants.set("default", seedMap);
    }
  }

  async connect(workspaceId: string): Promise<void> {
    if (this.activeWorkspaceId === workspaceId) return;

    if (this.activeWorkspaceId) {
      await this.disconnect();
    }

    this.activeWorkspaceId = workspaceId;

    if (!this.workspaceParticipants.has(workspaceId)) {
      this.workspaceParticipants.set(workspaceId, new Map());
    }
    if (!this.workspaceComments.has(workspaceId)) {
      this.workspaceComments.set(workspaceId, new Map());
    }

    const participants = this.workspaceParticipants.get(workspaceId)!;
    participants.set(this.currentUser.id, {
      ...this.currentUser,
      presence: "active",
      lastSeen: Date.now(),
    });

    this.emit({
      type: "participant_joined",
      participant: participants.get(this.currentUser.id)!,
      timestamp: Date.now(),
    });
  }

  async disconnect(): Promise<void> {
    if (!this.activeWorkspaceId) return;

    const currentId = this.activeWorkspaceId;
    const participants = this.workspaceParticipants.get(currentId);
    if (participants) {
      participants.delete(this.currentUser.id);
    }

    this.emit({
      type: "participant_left",
      participantId: this.currentUser.id,
      timestamp: Date.now(),
    });

    this.activeWorkspaceId = null;
  }

  getWorkspaceId(): string | null {
    return this.activeWorkspaceId;
  }

  getCurrentUser(): Participant {
    return { ...this.currentUser };
  }

  getParticipants(): Participant[] {
    if (!this.activeWorkspaceId) return [];
    const map = this.workspaceParticipants.get(this.activeWorkspaceId);
    return map ? Array.from(map.values()) : [];
  }

  getCommentThreads(): CommentThread[] {
    if (!this.activeWorkspaceId) return [];
    const map = this.workspaceComments.get(this.activeWorkspaceId);
    return map ? Array.from(map.values()) : [];
  }

  async addComment(threadId: string | null, content: string): Promise<void> {
    if (!this.activeWorkspaceId) {
      throw new Error("Cannot add comment without an active workspace connection.");
    }

    const trimmed = content.trim();
    if (!trimmed) return;

    const commentsMap = this.workspaceComments.get(this.activeWorkspaceId)!;
    const now = Date.now();

    if (!threadId) {
      const newThreadId = `thread-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const commentItem: CommentItem = {
        id: `comment-${now}`,
        threadId: newThreadId,
        authorId: this.currentUser.id,
        authorName: this.currentUser.name,
        content: trimmed,
        createdAt: now,
      };

      const newThread: CommentThread = {
        id: newThreadId,
        workspaceId: this.activeWorkspaceId,
        authorId: this.currentUser.id,
        authorName: this.currentUser.name,
        content: trimmed,
        createdAt: now,
        resolved: false,
        replies: [],
      };

      commentsMap.set(newThreadId, newThread);

      this.emit({
        type: "comment_added",
        comment: commentItem,
        timestamp: now,
      });
      return;
    }

    const thread = commentsMap.get(threadId);
    if (!thread) {
      throw new Error(`Comment thread not found: ${threadId}`);
    }

    const reply: CommentItem = {
      id: `reply-${now}`,
      threadId,
      authorId: this.currentUser.id,
      authorName: this.currentUser.name,
      content: trimmed,
      createdAt: now,
    };

    thread.replies.push(reply);

    this.emit({
      type: "comment_added",
      comment: reply,
      timestamp: now,
    });
  }

  async resolveComment(threadId: string): Promise<void> {
    if (!this.activeWorkspaceId) return;
    const commentsMap = this.workspaceComments.get(this.activeWorkspaceId);
    const thread = commentsMap?.get(threadId);
    if (!thread) return;

    thread.resolved = true;
    this.emit({
      type: "comment_resolved",
      threadId,
      timestamp: Date.now(),
    });
  }

  updatePresence(presence: Partial<Pick<Participant, "presence" | "cursor">>): void {
    if (!this.activeWorkspaceId) return;
    const participants = this.workspaceParticipants.get(this.activeWorkspaceId);
    if (!participants) return;

    const user = participants.get(this.currentUser.id);
    if (!user) return;

    if (presence.presence) user.presence = presence.presence;
    if (presence.cursor) user.cursor = presence.cursor;
    user.lastSeen = Date.now();

    this.emit({
      type: "presence_updated",
      participant: { ...user },
      timestamp: user.lastSeen,
    });
  }

  subscribe(listener: (event: CollaborationEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: CollaborationEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("Error in collaboration event listener", err);
      }
    }
  }
}
