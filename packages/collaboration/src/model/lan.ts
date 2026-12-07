/** LAN session identity and permission vocabulary shared by the transport adapter and the UI. */

export type LANRole = "host" | "editor" | "reviewer" | "viewer";

/**
 * Capabilities the host can grant to a guest independently of role. The set is
 * closed (additive only) — unknown values are rejected at the approve boundary
 * so a tampered JWT can't smuggle permissions the host never granted.
 */
export const GUEST_PERMISSIONS = [
  "viewReports",
  "uploadData",
  "exportData",
  "editComments",
  "useAI",
  "manageUsers",
  "accessSettings",
] as const;

export type GuestPermission = (typeof GUEST_PERMISSIONS)[number];

export function isGuestPermission(value: unknown): value is GuestPermission {
  return typeof value === "string" && (GUEST_PERMISSIONS as readonly string[]).includes(value);
}

export type LANStatus = "off" | "connecting" | "connected" | "error";

export interface LANCursor {
  sectionId: string;
  row?: number;
  x?: number;
  y?: number;
  selectionStart?: number;
  selectionEnd?: number;
  ts: number;
}

export interface LANFollowRequest {
  fromPeerId: string;
  fromPeerName: string;
  toPage: string;
  toTab?: string;
  ts: number;
  expiresAt: number;
}

export interface LANPeer {
  id: string;
  name: string;
  role: LANRole;
  color: string;
  active: boolean;
  page?: string;
  tab?: string;
  sectionId?: string;
  cursor?: LANCursor;
  lastSeenAt?: number;
}

/** A guest waiting for the host's decision. */
export interface PendingGuestRequest {
  id: string;
  name: string;
  role: "viewer" | "editor" | "reviewer";
  requestedAt: number;
}

export type GuestDecision =
  | {
      id: string;
      decision: "approve";
      role: "viewer" | "editor" | "reviewer";
      permissions: string[];
    }
  | { id: string; decision: "deny" };

export interface LANSettings {
  url: string;
  room: string;
  pairingCode: string;
  peer: LANPeer;
}

export interface LANAuditEntry {
  id: string;
  at: number | string;
  event: string;
  peerId?: string;
  peerName?: string;
  role?: string;
  room?: string;
  detail?: string;
}
