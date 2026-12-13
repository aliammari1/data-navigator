import type { CollaborationHostPorts } from "../../src/host/index.js";

type HostOverrides = Partial<Omit<CollaborationHostPorts, "lan">> & {
  lan?: Partial<CollaborationHostPorts["lan"]>;
};

const NOOP = () => {};

/** Complete host with inert defaults; tests override only the ports under test. */
export function createTestHost(overrides: HostOverrides = {}): CollaborationHostPorts {
  const { lan, ...rest } = overrides;
  return {
    lan: {
      getLANPeers: () => [],
      getLANStatus: () => "off",
      getActiveLANSettings: () => null,
      readLANSettings: () => ({
        url: "",
        room: "",
        pairingCode: "",
        peer: { id: "me", name: "Me", role: "host", color: "#000000", active: true },
      }),
      saveLANSettings: NOOP,
      connectLAN: async () => {},
      startInAppHub: async () => null,
      makeJoinHttpUrl: async () => "",
      canMutateLAN: () => true,
      fetchPendingGuests: async () => ({ status: 200, guests: [] }),
      resolvePendingGuest: async () => ({ status: 200 }),
      subscribeLAN: () => NOOP,
      subscribeLANRoom: () => NOOP,
      subscribeLANAudit: () => NOOP,
      readLANAudit: () => [],
      publishPresence: NOOP,
      publishCursorChat: NOOP,
      clearCursorChat: NOOP,
      requestFollowMe: NOOP,
      broadcastFollowMe: NOOP,
      acceptFollowMe: NOOP,
      declineFollowMe: NOOP,
      readFollowRequest: () => null,
      ...lan,
    },
    useAccess: () => ({
      sessionRole: null,
      roleLabel: "Host",
      cacheMode: "local",
      permissions: { canEditComments: true, canManageUsers: true, canShareView: true },
    }),
    useCollaborationEnabled: () => true,
    useRouter: () => ({ push: NOOP, replace: NOOP }),
    usePathname: () => "/",
    useAppCommands: NOOP,
    hubPreferences: {
      use: {
        username: () => "Me",
        lastNoteColor: () => "yellow",
        lastNotePriority: () => "normal",
        setLastNoteStyle: () => NOOP,
        shareReport: () => NOOP,
      },
    },
    useWorkspaceCounts: () => ({ datasets: 0, transforms: 0, charts: 0 }),
    loadTelecomWorkspaceStats: async () => ({ analytics: 0, sources: 0 }),
    runReadOnlyQuery: async () => [],
    exportRowsToCsv: NOOP,
    createId: (prefix) => `${prefix ?? "id"}-test`,
    ...rest,
  };
}
