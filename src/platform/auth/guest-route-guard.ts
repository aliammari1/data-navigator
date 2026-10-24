import {
  ALL_ITEMS,
  filterNavItemsForGuestPermissions,
  guestNavAccessRole,
  isNavItemActive,
  navItemVisibleForRole,
} from "@/features/dashboard-shell/nav/nav-config";
import type { GuestPermission } from "@/platform/lan/lan-common";

/** First dashboard path this guest may open (for redirects). */
export function defaultGuestDashboardPath(permissions: readonly string[]): string {
  const role = guestNavAccessRole(permissions);
  const visible = filterNavItemsForGuestPermissions(ALL_ITEMS, permissions).filter((item) =>
    navItemVisibleForRole(item, role),
  );
  return visible[0]?.href ?? "/dashboard/telecom-report/overview";
}

export function guestMayAccessPath(
  pathname: string,
  permissions: readonly string[] | undefined,
): boolean {
  if (!permissions) return true;
  const match = ALL_ITEMS.find((item) => isNavItemActive(pathname, item.href));
  if (!match) return false;
  if (!match.requiredPermission) return true;
  return permissions.includes(match.requiredPermission as GuestPermission);
}
