import { createNavSearch, CommandPalette as PackageCommandPalette } from "@dn/desktop/ui";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { useFeatureAvailability } from "@/composition/host-features";
import {
  ALL_ITEMS,
  type DashboardUser,
  filterNavItemsForGuestPermissions,
  guestNavAccessRole,
  type NavItem,
  navItemVisibleForRole,
} from "@/composition/shell/nav/nav-config";
import { useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { useAppTheme } from "@/hooks/use-app-theme";

/** One fuzzy index over the static nav metadata, built once at module load. */
const searchNav = createNavSearch(ALL_ITEMS);

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  user?: DashboardUser;
}

/**
 * `@dn/desktop` command palette bound to the app: router, stores, theme, guest/role filtering
 * and plugin-aware collaboration availability are supplied here.
 */
export function CommandPalette({ open, onClose, user }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { theme, setTheme } = useAppTheme();
  const { role } = useDashboardAccess();
  const online = useRuntimeMode((s) => s.mode === "online");
  const collabAvailable = useFeatureAvailability("collaboration");

  const datasets = useDataStore((s) => s.datasets);
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);
  const setAppContext = useAppContextStore((s) => s.setContext);
  const addEvent = useActivityStore((s) => s.addEvent);
  const folders = useFoldersStore((s) => s.folders);

  const isGuest = user?.isGuest === true;
  const permissions = user?.permissions;
  const canBrowseCatalog = !isGuest || permissions?.includes("uploadData") === true;
  const navRole = isGuest ? guestNavAccessRole(permissions) : role;

  const searchPages = useCallback(
    (query: string): NavItem[] => {
      const matches = searchNav(query);
      const scoped = isGuest ? filterNavItemsForGuestPermissions(matches, permissions) : matches;
      return scoped.filter(
        (item) =>
          navItemVisibleForRole(item, navRole) &&
          (item.href !== "/dashboard/collaborative" || (online && collabAvailable)),
      );
    },
    [navRole, online, collabAvailable, isGuest, permissions],
  );

  const selectDataset = (id: string) => {
    const ds = datasets.find((d) => d.id === id);
    if (!ds) {
      return;
    }
    setActiveDataset(ds.id);
    setAppContext({
      activeDomain: "general",
      activeDatasetId: ds.id,
      activeTableName: ds.tableName,
    });
    addEvent({
      type: "dataset_selected",
      message: `Selected dataset ${ds.name}`,
      datasetId: ds.id,
      tableName: ds.tableName,
    });
    void navigate({ to: "/dashboard" });
    onClose();
  };

  return (
    <PackageCommandPalette
      open={open}
      onClose={onClose}
      searchPages={searchPages}
      datasets={datasets}
      folders={folders}
      canBrowseCatalog={canBrowseCatalog}
      onNavigate={(item) => {
        void navigate({ href: item.href });
        onClose();
      }}
      onSelectDataset={selectDataset}
      onOpenFolder={(id) => {
        void navigate({ to: "/dashboard/folders", search: { folder: id } });
        onClose();
      }}
      onCycleTheme={() => {
        setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark");
        onClose();
      }}
    />
  );
}
