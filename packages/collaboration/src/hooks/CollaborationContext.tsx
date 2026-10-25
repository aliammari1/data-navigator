"use client";

import React, { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import type { CollaborationEvent, CommentThread, Participant } from "../domain/index.js";
import type { CollaborationServices } from "../services/index.js";

export interface CollaborationContextValue {
  services: CollaborationServices;
  workspaceId: string | null;
  currentUser: Participant;
  participants: Participant[];
  comments: CommentThread[];
  isConnected: boolean;
  addComment: (threadId: string | null, content: string) => Promise<void>;
  resolveComment: (threadId: string) => Promise<void>;
  updatePresence: (presence: Partial<Pick<Participant, "presence" | "cursor">>) => void;
}

const CollaborationContext = createContext<CollaborationContextValue | null>(null);

export interface CollaborationProviderProps {
  services: CollaborationServices;
  workspaceId?: string;
  children: ReactNode;
}

export function CollaborationProvider({
  services,
  workspaceId,
  children,
}: CollaborationProviderProps) {
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(
    services.getWorkspaceId(),
  );
  const [currentUser, setCurrentUser] = useState<Participant>(() => services.getCurrentUser());
  const [participants, setParticipants] = useState<Participant[]>(() => services.getParticipants());
  const [comments, setComments] = useState<CommentThread[]>(() => services.getCommentThreads());

  useEffect(() => {
    let mounted = true;

    const syncState = () => {
      if (!mounted) return;
      setActiveWorkspaceId(services.getWorkspaceId());
      setCurrentUser(services.getCurrentUser());
      setParticipants(services.getParticipants());
      setComments(services.getCommentThreads());
    };

    if (workspaceId && workspaceId !== services.getWorkspaceId()) {
      services.connect(workspaceId).then(syncState);
    } else {
      syncState();
    }

    const unsubscribe = services.subscribe((event: CollaborationEvent) => {
      syncState();
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [services, workspaceId]);

  const value: CollaborationContextValue = {
    services,
    workspaceId: activeWorkspaceId,
    currentUser,
    participants,
    comments,
    isConnected: !!activeWorkspaceId,
    addComment: (threadId, content) => services.addComment(threadId, content),
    resolveComment: (threadId) => services.resolveComment(threadId),
    updatePresence: (p) => services.updatePresence(p),
  };

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
}

export function useCollaboration(): CollaborationContextValue {
  const ctx = useContext(CollaborationContext);
  if (!ctx) {
    throw new Error("useCollaboration must be used within a CollaborationProvider.");
  }
  return ctx;
}
