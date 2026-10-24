export type WorkspaceRuntimeMode = "offline" | "online";

let mode: WorkspaceRuntimeMode = "offline";

export function setWorkspaceRuntimeMode(next: WorkspaceRuntimeMode): void {
  mode = next;
}

export function getWorkspaceRuntimeMode(): WorkspaceRuntimeMode {
  return mode;
}

export function isWorkspaceOnline(): boolean {
  return mode === "online";
}
