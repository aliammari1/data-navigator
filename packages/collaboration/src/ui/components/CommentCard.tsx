"use client";

import { CheckCircle2, Send, Star } from "lucide-react";
import { useState } from "react";
import type { RoomComment } from "../../client/room.js";

export type CommentType = RoomComment["type"];

const QUICK_EMOJIS = ["👍", "✅", "❓", "🚀"] as const;

export function formatAge(ms: number): string {
  const sec = Math.floor((Date.now() - ms) / 1000);
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function initialsOf(name: string): string {
  const t = name.trim();
  return t ? t[0].toUpperCase() : "?";
}

export function Avatar({
  name,
  color,
  size = "sm",
}: {
  name: string;
  color: string;
  size?: "sm" | "md";
}) {
  const sz = size === "sm" ? "w-7 h-7 text-xs" : "w-9 h-9 text-sm";
  return (
    <div
      className={`${sz} rounded-full flex items-center justify-center text-white font-bold shrink-0`}
      style={{ backgroundColor: color }}
    >
      {initialsOf(name)}
    </div>
  );
}

export interface CommentCardProps {
  comment: RoomComment;
  myId: string;
  canEdit: boolean;
  onResolve: (id: string) => void;
  onReact: (id: string, emoji: string) => void;
  onReply: (id: string, text: string) => void;
  onPin: (id: string) => void;
}

export function CommentCard({
  comment,
  myId,
  canEdit,
  onResolve,
  onReact,
  onReply,
  onPin,
}: CommentCardProps) {
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [expanded, setExpanded] = useState(!comment.resolved);

  const typeStyle: Record<CommentType, { color: string; label: string }> = {
    comment: { color: "text-muted-foreground", label: "comment" },
    suggestion: { color: "text-blue-400", label: "suggestion" },
    question: { color: "text-yellow-400", label: "question" },
    approval: { color: "text-green-400", label: "approval" },
  };
  const ts = typeStyle[comment.type];
  const reactionEntries = Object.entries(comment.reactions);

  const submitReply = () => {
    if (!replyText.trim()) return;
    onReply(comment.id, replyText.trim());
    setReplyText("");
    setShowReply(false);
  };

  return (
    <div
      className={`rounded-xl border overflow-hidden mb-2 ${
        comment.pinned
          ? "border-yellow-500/30 bg-yellow-500/5"
          : comment.resolved
            ? "border-border bg-muted"
            : "border-border bg-card"
      }`}
      style={{ opacity: comment.resolved ? 0.6 : 1 }}
    >
      <button type="button" className="w-full text-left p-3" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-start gap-2">
          <Avatar name={comment.authorName} color={comment.authorColor} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-foreground">{comment.authorName}</span>
              <span className={`text-xs ${ts.color}`}>{ts.label}</span>
              {comment.cell && (
                <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-mono">
                  {comment.cell}
                </span>
              )}
              {comment.pinned && <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />}
              {comment.resolved && <CheckCircle2 className="w-3 h-3 text-green-400" />}
              <span className="text-xs text-muted-foreground ml-auto">
                {formatAge(comment.timestamp)}
              </span>
            </div>
            <p className="text-xs text-foreground mt-1 line-clamp-2">{comment.content}</p>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-border pt-2">
          <p className="text-xs text-foreground">{comment.content}</p>

          {/* Reactions */}
          <div className="flex items-center gap-1 flex-wrap">
            {reactionEntries.map(([emoji, users]) => (
              <button
                key={emoji}
                type="button"
                disabled={!canEdit}
                onClick={() => onReact(comment.id, emoji)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs text-foreground transition-colors disabled:opacity-50 ${
                  users.includes(myId) ? "bg-indigo-500/20" : "bg-muted hover:bg-accent"
                }`}
              >
                {emoji} {users.length}
              </button>
            ))}
            {QUICK_EMOJIS.filter((e) => !comment.reactions[e]).map((emoji) => (
              <button
                key={emoji}
                type="button"
                disabled={!canEdit}
                onClick={() => onReact(comment.id, emoji)}
                className="text-xs px-1.5 py-0.5 rounded-full bg-muted hover:bg-accent text-muted-foreground transition-colors disabled:opacity-50"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Replies */}
          {comment.replies.map((reply) => (
            <div key={reply.id} className="flex gap-2 pl-3 border-l border-border">
              <Avatar name={reply.authorName} color="#64748b" />
              <div className="flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-foreground">{reply.authorName}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatAge(reply.timestamp)}
                  </span>
                </div>
                <p className="text-xs text-foreground mt-0.5">{reply.content}</p>
              </div>
            </div>
          ))}

          {/* Actions */}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setShowReply(!showReply)}
              className="text-xs px-2 py-1 bg-muted hover:bg-accent rounded-lg text-foreground transition-colors disabled:opacity-50"
            >
              Reply
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => onPin(comment.id)}
              className="text-xs px-2 py-1 bg-muted hover:bg-accent rounded-lg text-foreground transition-colors disabled:opacity-50"
            >
              {comment.pinned ? "Unpin" : "Pin"}
            </button>
            {!comment.resolved && (
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => onResolve(comment.id)}
                className="text-xs px-2 py-1 bg-green-500/10 hover:bg-green-500/20 rounded-lg text-green-300 transition-colors disabled:opacity-50"
              >
                Resolve
              </button>
            )}
          </div>

          {showReply && (
            <div className="flex gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitReply();
                }}
                className="flex-1 px-2 py-1.5 bg-muted border border-border rounded-lg text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                aria-label="Send reply"
                onClick={submitReply}
                className="p-1.5 bg-primary hover:bg-primary/90 rounded-lg text-primary-foreground"
              >
                <Send className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
