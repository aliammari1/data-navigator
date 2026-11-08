/**
 * Navigation metadata for the dashboard shell.
 *
 * This module intentionally has NO `"use client"` directive so the static nav
 * metadata can be imported by server components and tree-shaken cleanly, and so
 * desktop / mobile / command-palette surfaces never drift from a single source.
 *
 * IA v3: French-first, 4 groups
 *   Rapport · Intelligence · Données · Sorties + footer (Aide/Paramètres).
 * The telecom report sections are top-level items under "Rapport" — "Vue d'ensemble"
 * doubles as the app's landing page (bare /dashboard redirects there; there is no
 * separate Accueil screen).
 */

import {
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Folders,
  History,
  Layers,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Settings2,
  Table2,
  Upload,
  Users,
} from "lucide-react";
import type { GuestPermission } from "@/platform/lan/lan-common";

/** Tokenized badge tones — no raw colors. Only real/meaningful states. */
export type NavBadgeTone = "live" | "ai" | "info" | "collab";

/** Shared badge color classes — one definition for every surface that renders a NavItem badge. */
export const NAV_BADGE_TONE_CLASSES: Record<NavBadgeTone, string> = {
  live: "bg-[color-mix(in_oklab,var(--negative)_18%,transparent)] text-negative",
  ai: "bg-[color-mix(in_oklab,var(--ai)_18%,transparent)] text-ai",
  info: "bg-muted text-muted-foreground",
  collab: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
};

/**
 * Access tier for nav filtering. Mirrors `DashboardRole` (settings store)
 * without importing it, so this module stays server-safe data.
 */
export type NavAccessRole = "viewer" | "editor" | "owner";

const NAV_ROLE_RANK: Record<NavAccessRole, number> = { viewer: 0, editor: 1, owner: 2 };

export interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  description: string;
  badge?: string;
  /** Tokenized tone for the badge (defaults to neutral). */
  badgeTone?: NavBadgeTone;
  /** @deprecated retained for older consumers; styling reads `badgeTone`. */
  badgeColor?: string;
  keywords?: string[];
  /** Group children — when present this item is a collapsible hub header. */
  children?: NavItem[];
  /**
   * Minimum role that sees this item (default "editor"). Guests joining a
   * shared session as read-only viewers keep only the `minRole: "viewer"`
   * entries — shared report views, live monitoring, collaboration, help and
   * settings. This is UX shaping; real write protection is enforced by the
   * collab hub (server-side read-only) and per-screen permission checks.
   */
  minRole?: NavAccessRole;
  /**
   * Guest capability required to access this item. Items without this field
   * are always visible. When the current guest lacks the capability, the
   * sidebar shows the entry locked with a tooltip instead of hiding it
   * (Mews "Availability States" — users should know why something is blocked).
   */
  requiredPermission?: GuestPermission;
  /** Computed during filtering: true when a required permission is missing. */
  locked?: boolean;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export interface DashboardUser {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string;
  isGuest?: boolean;
  permissions?: readonly string[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Rapport",
    items: [
      {
        title: "Vue d'ensemble",
        href: "/dashboard/telecom-report/overview",
        icon: LayoutDashboard,
        description: "KPIs, statut global et synthèse",
        keywords: [
          "telecom",
          "rapport",
          "report",
          "accueil",
          "home",
          "overview",
          "mission control",
          "kpi",
          "daily",
        ],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Canaux",
        href: "/dashboard/telecom-report/canals",
        icon: Layers,
        description: "Analyse par canal transactionnel",
        keywords: ["canaux", "canal", "transactions"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Revenu",
        href: "/dashboard/telecom-report/revenue",
        icon: CircleDollarSign,
        description: "KPI Revenu et Type Recharge (Revenu / Non Revenu)",
        keywords: ["revenu", "revenue", "sabba", "non-revenu", "chiffre"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Analyse",
        href: "/dashboard/telecom-report/analysis",
        icon: BarChart3,
        description: "Erreurs, opérateurs, régions et tendances",
        keywords: ["analyse", "erreurs", "opérateurs", "régions", "tendances"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Données brutes",
        href: "/dashboard/telecom-report/grid",
        icon: Table2,
        description: "Exploration filtrée des transactions",
        keywords: ["données brutes", "table", "grid", "transactions"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Période",
        href: "/dashboard/telecom-report/period",
        icon: CalendarDays,
        description: "Studio de période et comparaisons",
        keywords: ["période", "date", "comparaison"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Historique",
        href: "/dashboard/telecom-report/history",
        icon: History,
        description: "Analyses et fichiers en cache",
        keywords: ["historique", "cache", "fichiers"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
      {
        title: "Configuration",
        href: "/dashboard/telecom-report/config",
        icon: Settings2,
        description: "Mapping, statuts et paramètres",
        keywords: ["configuration", "mapping", "statuts", "paramètres"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
    ],
  },
  {
    label: "Intelligence",
    items: [
      {
        title: "Moudir",
        href: "/dashboard/moudir",
        icon: MessageCircle,
        description: "Assistant IA — posez vos questions en langage naturel",
        badge: "IA",
        badgeTone: "ai",
        keywords: ["moudir", "assistant", "ia", "ai", "chat", "question", "voix"],
        minRole: "viewer",
        requiredPermission: "useAI",
      },
    ],
  },
  {
    label: "Données",
    items: [
      {
        title: "Importer",
        href: "/dashboard/upload",
        icon: Upload,
        description: "Importer un fichier DailyTransactions ou CSV",
        keywords: ["import", "importer", "upload", "csv", "fichier", "json"],
        requiredPermission: "uploadData",
      },
      {
        title: "Catalogue",
        href: "/dashboard/folders",
        icon: Folders,
        description: "Organisation des jeux de données",
        requiredPermission: "uploadData",
        keywords: [
          "catalogue",
          "dossier",
          "folder",
          "tag",
          "organiser",
          "données",
          "data",
          "dataset",
        ],
      },
    ],
  },
  {
    label: "Sorties",
    items: [
      {
        title: "Collaboration",
        // collab-hub (annotations / approval / audit) is now folded into the
        // collaboration workspace, served at /dashboard/collaborative.
        href: "/dashboard/collaborative",
        icon: Users,
        description: "Espace d'équipe, commentaires et approbations",
        keywords: ["collaboration", "équipe", "team", "commentaire", "partage"],
        minRole: "viewer",
        requiredPermission: "viewReports",
      },
    ],
  },
];

export const FOOTER_ITEMS: NavItem[] = [
  {
    title: "Paramètres",
    href: "/dashboard/settings",
    icon: Settings,
    description: "Préférences et diagnostics",
    keywords: ["paramètres", "settings", "préférences", "thème", "langue"],
    minRole: "viewer",
    requiredPermission: "accessSettings",
  },
];

/** Flattened list (groups + children) for the command palette and pins. */
export const ALL_ITEMS: NavItem[] = [
  ...NAV_SECTIONS.flatMap((s) =>
    s.items.flatMap((item) => (item.children ? [item, ...item.children] : [item])),
  ),
  ...FOOTER_ITEMS,
];

// ─── Role-based visibility ────────────────────────────────────────────────────

/** True when `role` may see an item with the given `minRole` (default editor). */
export function navItemVisibleForRole(item: NavItem, role: NavAccessRole): boolean {
  return NAV_ROLE_RANK[role] >= NAV_ROLE_RANK[item.minRole ?? "editor"];
}

/** Sidebar minRole for guests: derived from grants, not the session role label. */
export function guestNavAccessRole(permissions: readonly string[] | undefined): NavAccessRole {
  if (permissions === undefined) return "viewer";
  const hasEditorSurface =
    permissions.includes("uploadData") ||
    permissions.includes("exportData") ||
    permissions.includes("manageUsers");
  return hasEditorSurface ? "editor" : "viewer";
}

/** Filter a flat item list (children pruned recursively, childless hubs dropped). */
export function filterNavItemsForRole(items: NavItem[], role: NavAccessRole): NavItem[] {
  return items
    .filter((item) => navItemVisibleForRole(item, role))
    .map((item) =>
      item.children ? { ...item, children: filterNavItemsForRole(item.children, role) } : item,
    )
    .filter((item) => !item.children || item.children.length > 0);
}

/** Filter grouped sections, dropping sections left empty for the role. */
export function filterNavSectionsForRole(
  sections: NavSection[],
  role: NavAccessRole,
): NavSection[] {
  return sections
    .map((section) => ({ ...section, items: filterNavItemsForRole(section.items, role) }))
    .filter((section) => section.items.length > 0);
}

/**
 * Mark items whose `requiredPermission` the guest lacks as locked, rather than
 * removing them. Locked items render with a lock icon and tooltip so guests
 * understand *why* access is blocked (Mews "Availability States" pattern).
 * Items without a `requiredPermission` are untouched.
 *
 * When `permissions` is undefined (non-guest user), no items are locked.
 */
/** Hide nav entries the guest was not granted (security-first; no locked teasers). */
export function filterNavItemsForGuestPermissions(
  items: NavItem[],
  permissions: readonly string[] | undefined,
): NavItem[] {
  if (permissions === undefined) return items;
  return items
    .filter(
      (item) =>
        item.requiredPermission === undefined || permissions.includes(item.requiredPermission),
    )
    .map((item) =>
      item.children
        ? { ...item, children: filterNavItemsForGuestPermissions(item.children, permissions) }
        : item,
    )
    .filter((item) => !item.children || item.children.length > 0);
}

export function filterNavSectionsForGuestPermissions(
  sections: NavSection[],
  permissions: readonly string[] | undefined,
): NavSection[] {
  if (permissions === undefined) return sections;
  return sections
    .map((section) => ({
      ...section,
      items: filterNavItemsForGuestPermissions(section.items, permissions),
    }))
    .filter((section) => section.items.length > 0);
}

export function lockNavItemsByPermission(
  items: NavItem[],
  permissions: readonly string[] | undefined,
): NavItem[] {
  return items.map((item) => {
    const locked =
      item.requiredPermission !== undefined &&
      permissions !== undefined &&
      !permissions.includes(item.requiredPermission);
    const children = item.children
      ? lockNavItemsByPermission(item.children, permissions)
      : item.children;
    return { ...item, locked, children };
  });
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
  if (isNavItemActive(pathname, item.href)) return true;
  return (item.children ?? []).some((child) => isNavItemActive(pathname, child.href));
}
