"use client";

import { useCollaboration } from "./CollaborationContext.js";

export function useComments() {
  const { comments, addComment, resolveComment } = useCollaboration();

  const activeComments = comments.filter((c) => !c.resolved);
  const resolvedComments = comments.filter((c) => c.resolved);

  return {
    comments,
    activeComments,
    resolvedComments,
    addComment,
    resolveComment,
  };
}
