"use client";

import type { CollaborationHostPorts } from "./ports.js";

export type * from "./ports.js";

let hostPorts: CollaborationHostPorts | null = null;

/** Install the host bindings once at startup. Reconfiguring replaces them (tests, hot reload). */
export function configureCollaborationHost(ports: CollaborationHostPorts): void {
  hostPorts = ports;
}

function host(): CollaborationHostPorts {
  if (!hostPorts) {
    throw new Error(
      "Collaboration host is not configured. Call configureCollaborationHost() first.",
    );
  }
  return hostPorts;
}

/** Delegating LAN transport: components import these instead of the native adapter. */
export const getLANPeers: CollaborationHostPorts["lan"]["getLANPeers"] = (...args) =>
  host().lan.getLANPeers(...args);
export const getLANStatus: CollaborationHostPorts["lan"]["getLANStatus"] = (...args) =>
  host().lan.getLANStatus(...args);
export const getActiveLANSettings: CollaborationHostPorts["lan"]["getActiveLANSettings"] = (
  ...args
) => host().lan.getActiveLANSettings(...args);
export const readLANSettings: CollaborationHostPorts["lan"]["readLANSettings"] = (...args) =>
  host().lan.readLANSettings(...args);
export const saveLANSettings: CollaborationHostPorts["lan"]["saveLANSettings"] = (...args) =>
  host().lan.saveLANSettings(...args);
export const connectLAN: CollaborationHostPorts["lan"]["connectLAN"] = (...args) =>
  host().lan.connectLAN(...args);
export const startInAppHub: CollaborationHostPorts["lan"]["startInAppHub"] = (...args) =>
  host().lan.startInAppHub(...args);
export const makeJoinHttpUrl: CollaborationHostPorts["lan"]["makeJoinHttpUrl"] = (...args) =>
  host().lan.makeJoinHttpUrl(...args);
export const fetchPendingGuests: CollaborationHostPorts["lan"]["fetchPendingGuests"] = (...args) =>
  host().lan.fetchPendingGuests(...args);
export const resolvePendingGuest: CollaborationHostPorts["lan"]["resolvePendingGuest"] = (
  ...args
) => host().lan.resolvePendingGuest(...args);
export const canMutateLAN: CollaborationHostPorts["lan"]["canMutateLAN"] = (...args) =>
  host().lan.canMutateLAN(...args);
export const subscribeLAN: CollaborationHostPorts["lan"]["subscribeLAN"] = (...args) =>
  host().lan.subscribeLAN(...args);
export const subscribeLANRoom: CollaborationHostPorts["lan"]["subscribeLANRoom"] = (...args) =>
  host().lan.subscribeLANRoom(...args);
export const subscribeLANAudit: CollaborationHostPorts["lan"]["subscribeLANAudit"] = (...args) =>
  host().lan.subscribeLANAudit(...args);
export const readLANAudit: CollaborationHostPorts["lan"]["readLANAudit"] = (...args) =>
  host().lan.readLANAudit(...args);
export const publishPresence: CollaborationHostPorts["lan"]["publishPresence"] = (...args) =>
  host().lan.publishPresence(...args);
export const publishCursorChat: CollaborationHostPorts["lan"]["publishCursorChat"] = (...args) =>
  host().lan.publishCursorChat(...args);
export const clearCursorChat: CollaborationHostPorts["lan"]["clearCursorChat"] = (...args) =>
  host().lan.clearCursorChat(...args);
export const requestFollowMe: CollaborationHostPorts["lan"]["requestFollowMe"] = (...args) =>
  host().lan.requestFollowMe(...args);
export const broadcastFollowMe: CollaborationHostPorts["lan"]["broadcastFollowMe"] = (...args) =>
  host().lan.broadcastFollowMe(...args);
export const acceptFollowMe: CollaborationHostPorts["lan"]["acceptFollowMe"] = (...args) =>
  host().lan.acceptFollowMe(...args);
export const declineFollowMe: CollaborationHostPorts["lan"]["declineFollowMe"] = (...args) =>
  host().lan.declineFollowMe(...args);
export const readFollowRequest: CollaborationHostPorts["lan"]["readFollowRequest"] = (...args) =>
  host().lan.readFollowRequest(...args);

export const useDashboardAccess: CollaborationHostPorts["useAccess"] = () => host().useAccess();
export const useCollaborationEnabled: CollaborationHostPorts["useCollaborationEnabled"] = () =>
  host().useCollaborationEnabled();
export const useRouter: CollaborationHostPorts["useRouter"] = () => host().useRouter();
export const usePathname: CollaborationHostPorts["usePathname"] = () => host().usePathname();
export const useAppCommands: CollaborationHostPorts["useAppCommands"] = (app, commands) =>
  host().useAppCommands(app, commands);
export const useWorkspaceCounts: CollaborationHostPorts["useWorkspaceCounts"] = () =>
  host().useWorkspaceCounts();
export const loadTelecomWorkspaceStats: CollaborationHostPorts["loadTelecomWorkspaceStats"] = () =>
  host().loadTelecomWorkspaceStats();
export const runReadOnlyQuery: CollaborationHostPorts["runReadOnlyQuery"] = (sql) =>
  host().runReadOnlyQuery(sql);
export const exportRowsToCsv: CollaborationHostPorts["exportRowsToCsv"] = (rows, filename) =>
  host().exportRowsToCsv(rows, filename);
export const createId: CollaborationHostPorts["createId"] = (prefix) => host().createId(prefix);

/** Mirrors the host store's selector API (`use.<field>()`). */
export const useCollabHubStore: CollaborationHostPorts["hubPreferences"] = {
  use: {
    username: () => host().hubPreferences.use.username(),
    lastNoteColor: () => host().hubPreferences.use.lastNoteColor(),
    lastNotePriority: () => host().hubPreferences.use.lastNotePriority(),
    setLastNoteStyle: () => host().hubPreferences.use.setLastNoteStyle(),
    shareReport: () => host().hubPreferences.use.shareReport(),
  },
};

export type {
  LANAuditEntry,
  LANCursor,
  LANFollowRequest,
  LANPeer,
  LANRole,
  LANSettings,
  LANStatus,
} from "../model/lan.js";
