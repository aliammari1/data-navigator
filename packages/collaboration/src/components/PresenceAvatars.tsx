"use client";

import React from "react";
import type { Participant } from "../domain/index.js";
import { usePresence } from "../hooks/index.js";

export interface PresenceAvatarsProps {
  maxVisible?: number;
  className?: string;
}

export function PresenceAvatars({ maxVisible = 5, className = "" }: PresenceAvatarsProps) {
  const { participants, currentUser } = usePresence();

  const all = [currentUser, ...participants.filter((p) => p.id !== currentUser.id)];

  const visible = all.slice(0, maxVisible);
  const remaining = all.length - maxVisible;

  return (
    <div
      className={`flex items-center -space-x-2 overflow-hidden ${className}`}
      data-testid="presence-avatars"
    >
      {visible.map((p) => {
        const initials = p.name
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
          .toUpperCase();

        const isOnline = p.presence === "active";

        return (
          <div
            key={p.id}
            title={`${p.name} (${p.role}) - ${p.presence}`}
            className="relative inline-block"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-background shadow-sm"
              style={{ backgroundColor: p.color || "#6B7280" }}
            >
              {initials || "?"}
            </div>
            <span
              className={`absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                isOnline ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
          </div>
        );
      })}

      {remaining > 0 && (
        <div
          title={`${remaining} more participant(s)`}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium text-zinc-700 ring-2 ring-background"
        >
          +{remaining}
        </div>
      )}
    </div>
  );
}
