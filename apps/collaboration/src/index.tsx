import {
  type CollaborationServices,
  CollaborationWorkspace,
  InMemoryCollaborationService,
} from "@dn/collaboration";
import { formatBytes } from "@dn/core";
import { Button } from "@dn/ui";
import { useMemo, useState } from "react";

export interface StandaloneCollaborationAppProps {
  initialWorkspaceId?: string;
  customService?: CollaborationServices;
}

/**
 * Standalone Collaboration Platform
 *
 * Demonstrates a complete, functional standalone application that consumes
 * @dn/collaboration, @dn/ui, and @dn/core with ZERO imports from Data Navigator desktop.
 */
export function StandaloneCollaborationApp({
  initialWorkspaceId = "room-team-sync",
  customService,
}: StandaloneCollaborationAppProps) {
  const [workspaceId, setWorkspaceId] = useState(initialWorkspaceId);

  // Injected capability service: can be swapped with Yjs, WebSocket, or LAN adapter
  const services = useMemo(() => {
    return (
      customService ??
      new InMemoryCollaborationService({
        currentUser: {
          id: "external-lead",
          name: "Team Lead",
          role: "host",
          color: "#8B5CF6",
        },
      })
    );
  }, [customService]);

  return (
    <CollaborationWorkspace
      workspaceId={workspaceId}
      services={services}
      className="min-h-screen border border-zinc-200"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900">
              Standalone Collaboration Platform
            </h1>
            <p className="text-sm text-zinc-500">
              Running independently via @dn/collaboration and @dn/ui
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setWorkspaceId(
                  workspaceId === "room-team-sync" ? "room-design-review" : "room-team-sync",
                )
              }
            >
              Switch Workspace
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center bg-zinc-50/50">
          <p className="text-sm font-medium text-zinc-700">
            Shared Document Surface (Document Buffer: {formatBytes(1024 * 42)})
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            All participants, real-time cursor awareness, and comment threads are managed by the
            isolated @dn/collaboration package.
          </p>
        </div>
      </div>
    </CollaborationWorkspace>
  );
}
