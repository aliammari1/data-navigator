"use client";

import React, { type ReactNode } from "react";
import { CollaborationProvider } from "../hooks/index.js";
import type { CollaborationServices } from "../services/index.js";
import { ActivityFeed } from "./ActivityFeed.js";
import { CommentsPanel } from "./CommentsPanel.js";
import { PresenceAvatars } from "./PresenceAvatars.js";

export interface CollaborationWorkspaceProps {
  workspaceId: string;
  services: CollaborationServices;
  children?: ReactNode;
  showComments?: boolean;
  showActivity?: boolean;
  className?: string;
}

export function CollaborationWorkspace({
  workspaceId,
  services,
  children,
  showComments = true,
  showActivity = true,
  className = "",
}: CollaborationWorkspaceProps) {
  return (
    <CollaborationProvider services={services} workspaceId={workspaceId}>
      <div
        className={`flex flex-col h-full w-full bg-background text-foreground ${className}`}
        data-testid="collaboration-workspace"
      >
        {/* Workspace Top Bar */}
        <header className="flex h-12 items-center justify-between border-b border-border px-4 py-2 bg-card">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-xs tracking-wider text-muted-foreground uppercase">
              Workspace
            </span>
            <span className="rounded bg-muted px-2 py-0.5 text-xs font-mono font-medium text-foreground">
              {workspaceId}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <PresenceAvatars />
          </div>
        </header>

        {/* Workspace Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Main Content Area */}
          <main className="flex-1 overflow-auto p-4">{children}</main>

          {/* Collaboration Sidebar */}
          {(showComments || showActivity) && (
            <aside className="w-80 border-l border-border bg-card/50 p-4 flex flex-col gap-4 overflow-y-auto">
              {showComments && <CommentsPanel />}
              {showActivity && <ActivityFeed />}
            </aside>
          )}
        </div>
      </div>
    </CollaborationProvider>
  );
}
