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

import type { NavAccessRole, NavItem as ShellNavItem } from "@dn/desktop/nav";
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
import type { GuestPermission } from "@/adapters/lan/lan-common";

export {
  isNavGroupActive,
  isNavItemActive,
  NAV_BADGE_TONE_CLASSES,
  type NavAccessRole,
  type NavBadgeTone,
} from "@dn/desktop/nav";

const NAV_ROLE_RANK: Record<NavAccessRole, number> = { viewer: 0, editor: 1, owner: 2 };

/** App nav entry: the shared shell model narrowed to the host's guest capabilities. */
export interface NavItem extends Omit<ShellNavItem, "children" | "requiredPermission"> {
  /** Group children — when present this item is a collapsible hub header. */
  children?: NavItem[];
  /**
   * Guest capability required to access this item. When the current guest lacks it, the
   * sidebar shows the entry locked with a tooltip instead of hiding it.
   */
  requiredPermission?: GuestPermission;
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
