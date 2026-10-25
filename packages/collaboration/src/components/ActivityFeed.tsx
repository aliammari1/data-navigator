"use client";

import React, { useEffect, useState } from "react";
import type { CollaborationEvent } from "../domain/index.js";
import { useCollaboration } from "../hooks/index.js";

export interface ActivityFeedProps {
  maxItems?: number;
  className?: string;
}

export function ActivityFeed({ maxItems = 10, className = "" }: ActivityFeedProps) {
  const { services } = useCollaboration();
  const [events, setEvents] = useState<CollaborationEvent[]>([]);

  useEffect(() => {
    const unsub = services.subscribe((event) => {
      setEvents((prev) => [event, ...prev].slice(0, maxItems));
    });
    return unsub;
  }, [services, maxItems]);

  const renderEventDescription = (evt: CollaborationEvent) => {
    switch (evt.type) {
      case "participant_joined":
        return `${evt.participant.name} joined the workspace`;
      case "participant_left":
        return `Participant ${evt.participantId} left`;
      case "presence_updated":
        return `${evt.participant.name} is now ${evt.participant.presence}`;
      case "comment_added":
        return `${evt.comment.authorName} posted a comment`;
      case "comment_resolved":
        return `A comment thread was marked resolved`;
      case "room_updated":
        return `Room '${evt.room.name}' was updated`;
      default:
        return "Workspace event occurred";
    }
  };

  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border border-border bg-card p-3 text-xs text-card-foreground shadow-sm ${className}`}
      data-testid="activity-feed"
    >
      <h4 className="font-semibold text-foreground">Recent Activity</h4>
      {events.length === 0 ? (
        <p className="py-2 text-[11px] text-muted-foreground">No recent activity recorded yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 overflow-hidden">
          {events.map((evt, idx) => (
            <li
              key={`${evt.timestamp}-${idx}`}
              className="flex items-center justify-between text-[11px]"
            >
              <span className="text-foreground">{renderEventDescription(evt)}</span>
              <span className="text-[10px] text-muted-foreground">
                {new Date(evt.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
