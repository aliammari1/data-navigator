/**
 * Collaboration host adapter — installs native LAN transport, auth enforcement,
 * runtime mode, navigation and workspace data into the portable
 * `@dn/collaboration` UI. Importing this module configures the host once.
 */
import "@/adapters/viz";
import { type CollaborationHostPorts, configureCollaborationHost } from "@dn/collaboration/host";
import { useAppCommands } from "@dn/desktop/app-commands";
import {
  getCachedAnalyticsEntries,
  getCachedTelecomSourceFiles,
} from "@dn/telecom/domain/analytics-cache";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { exportRowsToCsv } from "@/adapters/documents/data-exporter";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import * as lanCollab from "@/adapters/lan/lan-collab";
import { useHostPathname, useHostRouter } from "@/adapters/routing/host-navigation";
import { useCollaborationEnabled } from "@/adapters/runtime-mode";
import { useCollabHubStore } from "@/core/stores/collab-hub-store";
import { useDataStore } from "@/core/stores/data-store";
import { createId } from "@/shared/id";

function useWorkspaceCounts() {
  const datasets = useDataStore((state) => state.datasets.length);
  const transforms = useDataStore((state) => state.transforms.length);
  const charts = useDataStore((state) => state.savedCharts.length);
  return { datasets, transforms, charts };
}

async function loadTelecomWorkspaceStats() {
  const [analytics, sources] = await Promise.all([
    getCachedAnalyticsEntries(),
    getCachedTelecomSourceFiles(),
  ]);
  return { analytics: analytics.length, sources: sources.length };
}

/** Arrow wrappers defer property access to call time so tests can stub capabilities; the transport module itself is statically imported and evaluated at load. */
const lan: CollaborationHostPorts["lan"] = {
  getLANPeers: (...args) => lanCollab.getLANPeers(...args),
  getLANStatus: (...args) => lanCollab.getLANStatus(...args),
  getActiveLANSettings: (...args) => lanCollab.getActiveLANSettings(...args),
  readLANSettings: (...args) => lanCollab.readLANSettings(...args),
  saveLANSettings: (...args) => lanCollab.saveLANSettings(...args),
  connectLAN: (...args) => lanCollab.connectLAN(...args),
  startInAppHub: (...args) => lanCollab.startInAppHub(...args),
  makeJoinHttpUrl: (...args) => lanCollab.makeJoinHttpUrl(...args),
  canMutateLAN: (...args) => lanCollab.canMutateLAN(...args),
  fetchPendingGuests: (...args) => lanCollab.fetchPendingGuests(...args),
  resolvePendingGuest: (...args) => lanCollab.resolvePendingGuest(...args),
  subscribeLAN: (...args) => lanCollab.subscribeLAN(...args),
  subscribeLANRoom: (...args) => lanCollab.subscribeLANRoom(...args),
  subscribeLANAudit: (...args) => lanCollab.subscribeLANAudit(...args),
  readLANAudit: (...args) => lanCollab.readLANAudit(...args),
  publishPresence: (...args) => lanCollab.publishPresence(...args),
  publishCursorChat: (...args) => lanCollab.publishCursorChat(...args),
  clearCursorChat: (...args) => lanCollab.clearCursorChat(...args),
  requestFollowMe: (...args) => lanCollab.requestFollowMe(...args),
  broadcastFollowMe: (...args) => lanCollab.broadcastFollowMe(...args),
  acceptFollowMe: (...args) => lanCollab.acceptFollowMe(...args),
  declineFollowMe: (...args) => lanCollab.declineFollowMe(...args),
  readFollowRequest: (...args) => lanCollab.readFollowRequest(...args),
};

configureCollaborationHost({
  lan,
  useAccess: () => useDashboardAccess(),
  useCollaborationEnabled: () => useCollaborationEnabled(),
  useRouter: () => useHostRouter(),
  usePathname: () => useHostPathname(),
  useAppCommands: (app, commands) => useAppCommands(app, commands),
  hubPreferences: {
    use: {
      username: () => useCollabHubStore.use.username(),
      lastNoteColor: () => useCollabHubStore.use.lastNoteColor(),
      lastNotePriority: () => useCollabHubStore.use.lastNotePriority(),
      setLastNoteStyle: () => useCollabHubStore.use.setLastNoteStyle(),
      shareReport: () => useCollabHubStore.use.shareReport(),
    },
  },
  useWorkspaceCounts,
  loadTelecomWorkspaceStats,
  runReadOnlyQuery: (sql) => runReadOnlyQuery(sql),
  exportRowsToCsv: (rows, filename) => exportRowsToCsv(rows, filename),
  createId: (prefix) => createId(prefix),
});
