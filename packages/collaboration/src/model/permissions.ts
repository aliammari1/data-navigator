import type { ParticipantRole } from "./participant.js";

export type CollaborationPermission =
  | "read"
  | "comment"
  | "edit"
  | "manage_users"
  | "export"
  | "archive_room";

const ROLE_PERMISSIONS: Record<ParticipantRole, readonly CollaborationPermission[]> = {
  host: ["read", "comment", "edit", "manage_users", "export", "archive_room"],
  editor: ["read", "comment", "edit", "export"],
  commenter: ["read", "comment", "export"],
  viewer: ["read"],
};

export function canPerformAction(
  role: ParticipantRole,
  permission: CollaborationPermission,
): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
