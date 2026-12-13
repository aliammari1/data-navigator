import "@/adapters/collab";
import {
  PeerPresenceOnSection,
  RemoteCursor,
  useCurrentPage,
  useRemoteCursors,
} from "@dn/collaboration/ui";
import { StorageInfoPanel } from "@dn/telecom/ui/components/storage-info-panel";
import { TelecomReportRuntimeProvider } from "@dn/telecom/ui/components/telecom-report-runtime";
import {
  telecomCollabHost,
  telecomSessionStoreHost,
  telecomShellHost,
} from "@dn/telecom/ui/host-shell-ports";
import type { ComponentProps } from "react";
import { askMoudirInDesktop } from "@/adapters/desktop/ask-moudir";
import * as lanCollab from "@/adapters/lan/lan-collab";
import { useCollaborationEnabled } from "@/adapters/runtime-mode";
import { useActivityStore } from "@/core/stores/activity-store";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useTelecomStore } from "./session-store";

function RemoteCursorOverlay({
  sectionId,
  containerRef,
}: {
  sectionId: string;
  containerRef: ComponentProps<typeof RemoteCursor>["containerRef"];
}) {
  const remote = useRemoteCursors(sectionId);
  if (remote.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {remote.map(({ peer, cursor }) => (
        <RemoteCursor key={peer.id} peer={peer} cursor={cursor} containerRef={containerRef} />
      ))}
    </div>
  );
}

telecomSessionStoreHost.bind(useTelecomStore);

telecomCollabHost.bind({
  PeerPresenceOnSection,
  RemoteCursorOverlay,
  useCurrentPage: (tab, sectionId) => useCurrentPage(tab, sectionId),
  useCollaborationEnabled: () => useCollaborationEnabled(),
  readLocalPeer: () => {
    const { id, name } = lanCollab.readLANSettings().peer;
    return { id, name };
  },
  publishPresence: (patch) => lanCollab.publishPresence(patch),
  publishSectionCursor: (patch) => lanCollab.publishSectionCursor(patch),
  clearSectionCursor: () => lanCollab.clearSectionCursor(),
  loadCollabSync: async () => {
    const { sharedOverview, sharedMapping, startCollabSync, ydoc } = await import(
      "@dn/collaboration/crdt"
    );
    return {
      sharedOverview,
      sharedMapping,
      startCollabSync,
      transact: (run) => ydoc.transact(run),
    };
  },
});

telecomShellHost.bind({
  StorageInfoPanel,
  ReportRuntimeProvider: TelecomReportRuntimeProvider,
  openApp: (appId, options) => {
    useDesktopStore.getState().openApp(appId, options);
  },
  askMoudir: askMoudirInDesktop,
  setActiveDataset: (datasetId) => useDataStore.getState().setActiveDataset(datasetId),
  useRecordAnalysisSaved: () => {
    const addActivity = useActivityStore((state) => state.addEvent);
    return ({ fileName, tableName, totalTransactions, successRate }) =>
      addActivity({
        type: "telecom_analysis_saved",
        message: `Saved telecom analytics for ${fileName}`,
        tableName,
        metadata: { totalTransactions, successRate },
      });
  },
});
