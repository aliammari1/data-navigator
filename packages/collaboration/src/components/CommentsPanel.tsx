"use client";

import { Button } from "@dn/ui";
import React, { useState } from "react";
import { useComments } from "../hooks/index.js";

export interface CommentsPanelProps {
  className?: string;
}

export function CommentsPanel({ className = "" }: CommentsPanelProps) {
  const { comments, activeComments, addComment, resolveComment } = useComments();
  const [newCommentText, setNewCommentText] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await addComment(null, newCommentText);
      setNewCommentText("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitReply = async (threadId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await addComment(threadId, replyText);
      setReplyText("");
      setReplyingTo(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`flex flex-col gap-4 rounded-lg border border-border bg-card p-4 text-card-foreground shadow-sm ${className}`}
      data-testid="comments-panel"
    >
      <div className="flex items-center justify-between border-b border-border pb-2">
        <h3 className="text-sm font-semibold tracking-tight">Comments ({activeComments.length})</h3>
      </div>

      {/* New Comment Input */}
      <form onSubmit={handleSubmitNew} className="flex flex-col gap-2">
        <textarea
          value={newCommentText}
          onChange={(e) => setNewCommentText(e.target.value)}
          placeholder="Leave a comment..."
          rows={2}
          className="w-full resize-none rounded-md border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!newCommentText.trim() || isSubmitting}>
            Post
          </Button>
        </div>
      </form>

      {/* Threads List */}
      <div className="flex max-h-96 flex-col gap-3 overflow-y-auto">
        {comments.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No comments yet. Start the conversation!
          </p>
        ) : (
          comments.map((thread) => (
            <div
              key={thread.id}
              className={`rounded-md border p-3 text-xs transition-colors ${
                thread.resolved
                  ? "border-muted bg-muted/40 opacity-70"
                  : "border-border bg-background"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{thread.authorName}</span>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(thread.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-foreground">{thread.content}</p>

              {/* Replies */}
              {thread.replies.length > 0 && (
                <div className="mt-2 flex flex-col gap-1.5 border-l-2 border-muted pl-2">
                  {thread.replies.map((reply) => (
                    <div key={reply.id} className="text-[11px]">
                      <span className="font-medium text-foreground">{reply.authorName}: </span>
                      <span className="text-muted-foreground">{reply.content}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Action buttons */}
              <div className="mt-2.5 flex items-center justify-between pt-1 border-t border-border/50">
                {!thread.resolved && (
                  <button
                    type="button"
                    onClick={() => setReplyingTo(replyingTo === thread.id ? null : thread.id)}
                    className="text-[10px] font-medium text-primary hover:underline"
                  >
                    Reply
                  </button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => resolveComment(thread.id)}
                  className="h-6 px-1.5 text-[10px]"
                >
                  {thread.resolved ? "Resolved" : "Resolve"}
                </Button>
              </div>

              {/* Inline Reply Box */}
              {replyingTo === thread.id && (
                <form
                  onSubmit={(e) => handleSubmitReply(thread.id, e)}
                  className="mt-2 flex flex-col gap-1.5 pt-2"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                    className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setReplyingTo(null)}
                      className="h-6 px-2 text-[10px]"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!replyText.trim() || isSubmitting}
                      className="h-6 px-2 text-[10px]"
                    >
                      Reply
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
