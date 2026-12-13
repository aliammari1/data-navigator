import { SidebarCollabTracker } from "@dn/collaboration/ui";
import { AppSidebar as PackageAppSidebar, ShellNavProvider } from "@dn/desktop/ui";
import { useLocation } from "@tanstack/react-router";
import { useMemo, useSyncExternalStore } from "react";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { shellNavHost } from "@/adapters/desktop";
import { getLANPeers, type LANPeer, subscribeLAN } from "@/adapters/lan/lan-collab";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { useFeatureAvailability } from "@/composition/host-features";
import {
  ALL_ITEMS,
  type DashboardUser,
  FOOTER_ITEMS,
  filterNavItemsForGuestPermissions,
  filterNavItemsForRole,
  filterNavSectionsForGuestPermissions,
  filterNavSectionsForRole,
  guestNavAccessRole,
  NAV_SECTIONS,
  navItemVisibleForRole,
} from "@/composition/shell/nav/nav-config";
import { useEngineInfo } from "@/composition/shell/shell/use-engine-info";
import { usePinnedItems } from "@/core/stores/settings-store";

const EMPTY_PEERS: LANPeer[] = [];
const getEmptyPeers = () => EMPTY_PEERS;

/**
 * Application sidebar (IA v2).
 *
 * `<nav>` landmark, grouped/collapsible sections, fully tokenized (the teal
 * hardcodes are gone), 12px section labels (the 9px floor is lifted), and a
 * 56px icon rail when collapsed with keyboard-accessible Radix tooltips.
 * Active state is computed once here and passed down to memoized buttons.
 *
 * Guest sessions: entries without a granted capability are omitted entirely
 * (security-first). Hosts and signed-in owners see the full nav.
 */
export function AppSidebar({
  collapsed,
  onToggle,
  user,
}: {
  collapsed: boolean;
  onToggle: () => void;
  user?: DashboardUser;
}) {
  const pinnedItems = usePinnedItems();
  const pathname = useLocation({ select: (location) => location.pathname });
  const engine = useEngineInfo();
  // Effective role: the device role capped by the live LAN session grant, so
  // a guest joining a shared session sees only the viewer-safe entries.
  const { role } = useDashboardAccess();
  const guestPermissions = user?.permissions;
  const isGuest = user?.isGuest === true;
  const navRole = isGuest ? guestNavAccessRole(guestPermissions) : role;
  const online = useRuntimeMode((s) => s.mode === "online");
  const collaborationAvailable = useFeatureAvailability("collaboration");
  const isCollabVisible = online && collaborationAvailable;
  const peers = useSyncExternalStore(subscribeLAN, getLANPeers, getEmptyPeers);

  const visibleAllItems = useMemo(() => {
    const base = ALL_ITEMS.filter(
      (item) => isCollabVisible || item.href !== "/dashboard/collaborative",
    );
    return isGuest ? filterNavItemsForGuestPermissions(base, guestPermissions) : base;
  }, [guestPermissions, isGuest, isCollabVisible]);

  const pinnedNavItems = useMemo(
    () =>
      visibleAllItems.filter(
        (item) => pinnedItems.includes(item.href) && navItemVisibleForRole(item, navRole),
      ),
    [visibleAllItems, pinnedItems, navRole],
  );

  const roleFilteredSections = useMemo(() => {
    const filtered = filterNavSectionsForRole(NAV_SECTIONS, navRole).map((section) => ({
      ...section,
      items: section.items
        .filter((item) => isCollabVisible || item.href !== "/dashboard/collaborative")
        .map((item) => {
          if (item.href === "/dashboard/collaborative" && peers.length > 0) {
            return {
              ...item,
              badge: `${peers.length}`,
              badgeTone: "collab" as const,
            };
          }
          return item;
        }),
    }));
    return isGuest
      ? filterNavSectionsForGuestPermissions(filtered, guestPermissions)
      : filtered.filter((section) => section.items.length > 0);
  }, [navRole, isGuest, guestPermissions, isCollabVisible, peers.length]);

  const sections = roleFilteredSections;
  const footerItems = useMemo(() => {
    const base = filterNavItemsForRole(FOOTER_ITEMS, navRole);
    return isGuest ? filterNavItemsForGuestPermissions(base, guestPermissions) : base;
  }, [navRole, isGuest, guestPermissions]);

  return (
    <ShellNavProvider host={shellNavHost}>
      <PackageAppSidebar
        collapsed={collapsed}
        onToggle={onToggle}
        pathname={pathname}
        engineLabel={engine.label}
        pinnedItems={pinnedNavItems}
        sections={sections}
        footerItems={footerItems}
        trackerSlot={
          <SidebarCollabTracker
            collapsed={collapsed}
            visible={isCollabVisible}
            Link={shellNavHost.Link}
          />
        }
      />
    </ShellNavProvider>
  );
}
