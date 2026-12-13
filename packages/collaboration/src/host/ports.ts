import type {
  GuestDecision,
  LANAuditEntry,
  LANFollowRequest,
  LANPeer,
  LANRole,
  LANSettings,
  LANStatus,
  PendingGuestRequest,
} from "../model/lan.js";

/** LAN transport operations the portable UI calls. Native transport and auth stay in the host adapter. */
export interface CollaborationLanPort {
  getLANPeers(): LANPeer[];
  getLANStatus(): LANStatus;
  getActiveLANSettings(): LANSettings | null;
  readLANSettings(): LANSettings;
  saveLANSettings(settings: LANSettings): void;
  connectLAN(settings: LANSettings): Promise<void>;
  startInAppHub(input?: {
    pairingCode?: string;
    room?: string;
  }): Promise<{ url: string; pairingCode: string; room: string } | null>;
  makeJoinHttpUrl(settings: LANSettings): Promise<string>;
  canMutateLAN(role: LANRole): boolean;
  /** Host-only: guests waiting for approval. The host adapter authenticates to its own hub. */
  fetchPendingGuests(): Promise<{ status: number; guests: PendingGuestRequest[] }>;
  /** Host-only: approve or deny one pending guest; resolves with the hub's HTTP status. */
  resolvePendingGuest(decision: GuestDecision): Promise<{ status: number }>;
  subscribeLAN(listener: () => void): () => void;
  subscribeLANRoom(listener: () => void): () => void;
  subscribeLANAudit(listener: () => void): () => void;
  readLANAudit(): LANAuditEntry[];
  publishPresence(patch: Partial<LANPeer>): void;
  publishCursorChat(message: string): void;
  clearCursorChat(): void;
  requestFollowMe(targetPeerId: string, toPage: string, toTab?: string): void;
  broadcastFollowMe(toPage: string, toTab?: string): void;
  acceptFollowMe(request: LANFollowRequest): void;
  declineFollowMe(request: LANFollowRequest): void;
  readFollowRequest(): LANFollowRequest | null;
}

/** Session access derived by the host's auth layer; the portable UI only reads it. */
export interface CollaborationAccess {
  sessionRole: LANRole | null;
  roleLabel: string;
  cacheMode: string;
  permissions: { canEditComments: boolean; canManageUsers: boolean; canShareView: boolean };
}

export interface CollaborationHubPreferences {
  use: {
    username: () => string;
    lastNoteColor: () => "yellow" | "blue" | "green" | "pink" | "purple";
    lastNotePriority: () => "normal" | "important" | "urgent";
    setLastNoteStyle: () => (
      color: "yellow" | "blue" | "green" | "pink" | "purple",
      priority: "normal" | "important" | "urgent",
    ) => void;
    shareReport: () => (report: {
      id: string;
      name: string;
      approvedBy: string;
      approvedAt: number;
      url: string;
    }) => void;
  };
}

/** Host bindings for the portable collaboration UI (transport, auth, navigation, workspace data). */
export interface CollaborationHostPorts {
  lan: CollaborationLanPort;
  useAccess: () => CollaborationAccess;
  useCollaborationEnabled: () => boolean;
  useRouter: () => { push: (path: string) => void; replace: (path: string) => void };
  usePathname: () => string;
  useAppCommands: (app: string, commands: Record<string, (payload: unknown) => void>) => void;
  hubPreferences: CollaborationHubPreferences;
  /** Counts of workspace artifacts shown in the overview. */
  useWorkspaceCounts: () => { datasets: number; transforms: number; charts: number };
  loadTelecomWorkspaceStats: () => Promise<{ analytics: number; sources: number }>;
  runReadOnlyQuery: (sql: string) => Promise<Record<string, unknown>[]>;
  exportRowsToCsv: (rows: Record<string, unknown>[], filename: string) => void;
  createId: (prefix?: string) => string;
}
