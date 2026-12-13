/**
 * Route-agnostic navigation model shared by shell chrome. No `"use client"` so server
 * components can import it through `@dn/desktop/nav`; the route data itself is product-owned.
 */
import type { ElementType } from "react";

/** Tokenized badge tones — no raw colors. Only real/meaningful states. */
export type NavBadgeTone = "live" | "ai" | "info" | "collab";

/** Shared badge color classes — one definition for every surface that renders a nav badge. */
export const NAV_BADGE_TONE_CLASSES: Record<NavBadgeTone, string> = {
  live: "bg-[color-mix(in_oklab,var(--negative)_18%,transparent)] text-negative",
  ai: "bg-[color-mix(in_oklab,var(--ai)_18%,transparent)] text-ai",
  info: "bg-muted text-muted-foreground",
  collab: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
};

/** Access tier for nav filtering. */
export type NavAccessRole = "viewer" | "editor" | "owner";

/** One navigation entry; `children` makes it a collapsible hub header. */
export interface NavItem {
  title: string;
  href: string;
  icon: ElementType;
  description: string;
  badge?: string;
  /** Tokenized tone for the badge (defaults to neutral). */
  badgeTone?: NavBadgeTone;
  /** @deprecated retained for older consumers; styling reads `badgeTone`. */
  badgeColor?: string;
  keywords?: string[];
  children?: NavItem[];
  /** Minimum role that sees this item (default "editor"). */
  minRole?: NavAccessRole;
  /** Host-defined capability required to access this item; the host decides how it is checked. */
  requiredPermission?: string;
  /** Computed during filtering: true when a required permission is missing. */
  locked?: boolean;
}

/**
 * Active-state predicate. Computed once in the parent and passed down so nav
 * buttons no longer each subscribe to the router via `usePathname()`.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (
    (pathname === "/dashboard/telecom-report" || pathname === "/dashboard/telecom-report/") &&
    href === "/dashboard/telecom-report/overview"
  ) {
    return true;
  }
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}

/** A group is active when its hub or any of its children matches the route. */
export function isNavGroupActive(pathname: string, item: NavItem): boolean {
  if (isNavItemActive(pathname, item.href)) {
    return true;
  }
  return (item.children ?? []).some((child) => isNavItemActive(pathname, child.href));
}
