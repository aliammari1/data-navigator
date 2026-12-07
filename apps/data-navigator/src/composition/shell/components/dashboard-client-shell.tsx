import {
  CollabGlobalOverlay,
  JoinRequestDialog,
  LocalCursorChat,
  TabCollabSearchDialog,
} from "@dn/collaboration/ui";
import { useEffect } from "react";
import { DashboardUserProvider } from "@/adapters/auth/dashboard-access";
import { LanAccessGate } from "@/adapters/collab/lan-chrome";
import { MoudirMascot } from "@/adapters/desktop/mascot";
import { loadRuntimeMode, setRuntimeMode, useRuntimeMode } from "@/adapters/runtime-mode";
import { SettingsEffects } from "@/adapters/settings/settings-effects";
import { useFeatureAvailability } from "@/composition/host-features";
import { CollabShellBar } from "@/composition/shell/components/collab-shell-bar";
import { LiveCursors } from "@/composition/shell/components/live-cursors";
import type { DashboardUser } from "@/composition/shell/nav/nav-config";
import { DashboardBoot } from "@/composition/shell/shell/dashboard-boot";
import { DashboardLayout } from "@/composition/shell/shell/dashboard-layout";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useDataStore } from "@/core/stores/data-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useEnsureDataCatalogBootstrap } from "@/core/stores/use-data-catalog-bootstrap";

export function DashboardClientShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: DashboardUser;
}) {
  useEnsureDataCatalogBootstrap();
  const activeDatasetId = useDataStore((state) => state.activeDatasetId);
  const datasets = useDataStore((state) => state.datasets);
  const setAppContext = useAppContextStore((state) => state.setContext);
  // Guest devices (Settings > Account > Role = Viewer) must join a LAN session
  // before the dashboard shows: they exist to view someone else's shared data.
  const deviceRole = useSettingsStore((s) => s.role);
  const online = useRuntimeMode((s) => s.mode === "online");
  const collaborationAvailable = useFeatureAvailability("collaboration");
  const showCollaboration = online && collaborationAvailable;

  useEffect(() => {
    if (user?.isGuest) {
      void setRuntimeMode("online").catch(() => undefined);
    } else {
      void loadRuntimeMode();
    }
  }, [user?.isGuest]);

  useEffect(() => {
    const activeDataset = datasets.find((dataset) => dataset.id === activeDatasetId) ?? null;
    setAppContext({
      activeDatasetId,
      activeTableName: activeDataset?.tableName ?? null,
    });
  }, [activeDatasetId, datasets, setAppContext]);

  return (
    <DashboardUserProvider
      isGuest={user?.isGuest === true}
      role={user?.role}
      permissions={user?.permissions}
    >
      <DashboardLayout user={user}>
        {/* Global appearance/density/animations applier — mounted once so the
            accent picker and "Réduire les animations" work app-wide, not just on
            the Settings screen (blueprint §4). */}
        <SettingsEffects />
        <DashboardBoot />
        {/* Floating Moudir mascot: reacts to Moudir, opens navigation and questions. */}
        <MoudirMascot user={user ?? undefined} />
        {online && collaborationAvailable ? (
          <LanAccessGate isAdmin={Boolean(user) && !user?.isGuest && deviceRole !== "viewer"}>
            {children}
          </LanAccessGate>
        ) : (
          children
        )}

        {showCollaboration && <CollabShellBar />}
        {/* Multiplayer cursors + presence page sync (renders only while connected). */}
        {showCollaboration && <LiveCursors />}
        {/* Global follow requests and follow mode banner. */}
        {showCollaboration && <CollabGlobalOverlay />}
        {/* Show join-request approval dialog globally so the Admin sees it from
            any dashboard screen, not only from the Collaboration page. */}
        {showCollaboration && !user?.isGuest && <JoinRequestDialog />}
        {showCollaboration && <TabCollabSearchDialog />}
        {showCollaboration && <LocalCursorChat />}
      </DashboardLayout>
    </DashboardUserProvider>
  );
}
