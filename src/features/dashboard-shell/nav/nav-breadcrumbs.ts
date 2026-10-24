import { FileText, LayoutGrid, Settings2 } from "lucide-react";
import type { ElementType } from "react";
import { FOOTER_ITEMS, NAV_SECTIONS, type NavBadgeTone } from "./nav-config";

export interface NavBreadcrumb {
  label: string;
  href?: string;
  icon?: ElementType;
  badge?: string;
  badgeTone?: NavBadgeTone;
}

/**
 * Derives French-first breadcrumbs that mirror the sidebar navigation IA v3:
 * Section (Rapport, Intelligence, Données, Sorties) -> Page Item (e.g. Historique, Moudir).
 */
export function getNavBreadcrumbs(pathname: string): NavBreadcrumb[] {
  // Normalize pathname (remove trailing slash except for root)
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  // 1. Root / Desktop mode: /dashboard
  if (cleanPath === "/dashboard" || cleanPath === "") {
    return [
      {
        label: "Mode bureau",
        href: "/dashboard",
        icon: LayoutGrid,
      },
    ];
  }

  // Bare /dashboard/telecom-report redirects to /dashboard/telecom-report/overview
  const effectivePath =
    cleanPath === "/dashboard/telecom-report" ? "/dashboard/telecom-report/overview" : cleanPath;

  if (effectivePath === "/dashboard/dashboard-shell") {
    return [{ label: "Diagnostics", href: effectivePath, icon: Settings2 }];
  }

  // 2. Search in NAV_SECTIONS
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      // Direct match
      if (item.href === effectivePath) {
        return [
          {
            label: section.label,
            href: section.items[0]?.href,
          },
          {
            label: item.title,
            href: item.href,
            icon: item.icon,
            badge: item.badge,
            badgeTone: item.badgeTone,
          },
        ];
      }

      // Check sub-routes under this item (e.g., /dashboard/folders/:id)
      if (effectivePath.startsWith(item.href + "/")) {
        const subPath = effectivePath.slice(item.href.length + 1);
        const subSegments = subPath.split("/").filter(Boolean);
        const subLabel = subSegments
          .map((s) => decodeURIComponent(s).replace(/-/g, " "))
          .join(" / ");

        return [
          {
            label: section.label,
            href: section.items[0]?.href,
          },
          {
            label: item.title,
            href: item.href,
            icon: item.icon,
          },
          {
            label: subLabel || "Détail",
            href: effectivePath,
          },
        ];
      }
    }
  }

  // 3. Search in FOOTER_ITEMS (e.g. Paramètres)
  for (const item of FOOTER_ITEMS) {
    if (item.href === effectivePath) {
      return [
        {
          label: item.title,
          href: item.href,
          icon: item.icon,
          badge: item.badge,
          badgeTone: item.badgeTone,
        },
      ];
    }
    if (effectivePath.startsWith(item.href + "/")) {
      const subPath = effectivePath.slice(item.href.length + 1);
      return [
        {
          label: item.title,
          href: item.href,
          icon: item.icon,
        },
        {
          label: decodeURIComponent(subPath).replace(/-/g, " "),
          href: effectivePath,
        },
      ];
    }
  }

  // 4. Special cases (document / pdf / file preview viewers)
  if (effectivePath.startsWith("/dashboard/document/")) {
    return [
      { label: "Données", href: "/dashboard/folders" },
      { label: "Catalogue", href: "/dashboard/folders" },
      { label: "Document", href: effectivePath, icon: FileText },
    ];
  }

  if (effectivePath.startsWith("/dashboard/pdf/")) {
    return [
      { label: "Données", href: "/dashboard/folders" },
      { label: "Catalogue", href: "/dashboard/folders" },
      { label: "PDF", href: effectivePath, icon: FileText },
    ];
  }

  if (effectivePath.startsWith("/dashboard/file/")) {
    return [
      { label: "Données", href: "/dashboard/folders" },
      { label: "Catalogue", href: "/dashboard/folders" },
      { label: "Fichier", href: effectivePath, icon: FileText },
    ];
  }

  // 5. Fallback for unexpected routes: clean capitalized segments
  const segments = effectivePath.split("/").filter((s) => s && s !== "dashboard");
  return segments.map((seg, i) => ({
    label: seg.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    href: `/dashboard/${segments.slice(0, i + 1).join("/")}`,
  }));
}
