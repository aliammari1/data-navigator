"use client";

import { Avatar, AvatarFallback } from "@dn/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@dn/ui/dropdown-menu";
import { cn } from "@dn/ui/utils";
import {
  ChevronRight,
  Command,
  LayoutGrid,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { type ElementType, type ReactNode, useEffect, useState } from "react";
import { useShellNavHost } from "../nav/nav-host.js";
import { NAV_BADGE_TONE_CLASSES, type NavBadgeTone } from "../nav/nav-model.js";

/** One breadcrumb segment; the last one is the current page. */
export interface TopbarCrumb {
  label: string;
  href?: string;
  icon?: ElementType<{ className?: string }>;
  badge?: string;
  badgeTone?: NavBadgeTone;
}

/** Signed-in identity the topbar renders; authentication itself stays with the host. */
export interface TopbarUser {
  name?: string | null;
  email?: string | null;
  role?: string;
  isGuest?: boolean;
  permissions?: readonly string[];
}

export interface TopbarProps {
  pathname: string;
  crumbs: TopbarCrumb[];
  showBreadcrumbs: boolean;
  user?: TopbarUser;
  theme: string | undefined;
  signingOut: boolean;
  onCmdPalette: () => void;
  onEnterDesktop: () => void;
  onCycleTheme: () => void;
  onLock: () => void;
  onSignOut: () => void;
  onSignIn: () => void;
  /** Host-bound widgets: dataset picker, model status pill, collaboration presence and bell. */
  datasetPicker: ReactNode;
  modelStatusSlot: ReactNode;
  presenceSlot: ReactNode;
  notificationsBell: ReactNode;
}

function userInitialsFrom(displayName: string): string {
  return displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Dashboard topbar chrome: breadcrumbs, command-palette trigger, desktop-mode and theme toggles,
 * settings link and the account menu. The avatar is initials-only so no remote image is fetched.
 * Routing, auth calls and product widgets are supplied by the host through props and `ShellNavHost`.
 */
export function Topbar({
  pathname,
  crumbs,
  showBreadcrumbs,
  user,
  theme,
  signingOut,
  onCmdPalette,
  onEnterDesktop,
  onCycleTheme,
  onLock,
  onSignOut,
  onSignIn,
  datasetPicker,
  modelStatusSlot,
  presenceSlot,
  notificationsBell,
}: TopbarProps) {
  const { Link } = useShellNavHost();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const ThemeIcon = !mounted
    ? Monitor
    : theme === "dark"
      ? Moon
      : theme === "light"
        ? Sun
        : Monitor;
  const displayName = user?.name || user?.email || "Local user";
  const userInitials = userInitialsFrom(displayName);

  return (
    <header className="relative z-[var(--z-topbar)] flex h-14 flex-none items-center gap-2 border-b border-border bg-background/80 px-2 backdrop-blur sm:gap-3 sm:px-4">
      {showBreadcrumbs && crumbs.length > 0 && (
        <nav
          aria-label="Fil d'Ariane"
          className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-x-hidden text-xs text-muted-foreground sm:flex"
        >
          {crumbs.map((crumb, i) => {
            const isLast = i === crumbs.length - 1;
            const Icon = crumb.icon;
            return (
              <span
                key={`${crumb.label}-${crumb.href ?? i}`}
                className="flex items-center gap-1.5 min-w-0"
              >
                {i > 0 && <ChevronRight className="w-3 h-3 flex-none text-muted-foreground/50" />}
                {crumb.href && !isLast ? (
                  <Link
                    href={crumb.href}
                    className="flex items-center gap-1 truncate text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {Icon && <Icon className="size-3.5 flex-none" />}
                    <span className="truncate">{crumb.label}</span>
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 min-w-0 truncate font-medium",
                      isLast ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {Icon && (
                      <Icon
                        className={cn(
                          "size-3.5 flex-none",
                          isLast ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                    )}
                    <span className="truncate">{crumb.label}</span>
                    {crumb.badge && (
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.2 text-[9px] font-semibold tracking-wide uppercase leading-tight shadow-xs",
                          NAV_BADGE_TONE_CLASSES[crumb.badgeTone ?? "info"],
                        )}
                      >
                        {crumb.badge}
                      </span>
                    )}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      )}

      <div className="flex-1" />

      {!user?.isGuest && !pathname.startsWith("/dashboard/telecom-report") && datasetPicker}

      {/* Search trigger → universal cmdk palette (folds in old GlobalDataSearch) */}
      <button
        type="button"
        onClick={onCmdPalette}
        aria-label="Rechercher une page, un fichier ou une action"
        className="flex items-center gap-2 rounded-xl border border-border bg-accent px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3"
      >
        <Search className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Rechercher…</span>
        <kbd className="hidden md:flex items-center gap-0.5 px-1.5 py-0.5 bg-accent rounded text-[10px] border border-border">
          <Command className="w-2.5 h-2.5" />K
        </kbd>
      </button>

      {/* Local model status affordance */}
      {(!user?.isGuest || user.permissions?.includes("useAI")) && modelStatusSlot}

      {presenceSlot}

      {user?.isGuest && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="hidden sm:inline">Session LAN:</span> {user.name} ({user.role})
        </span>
      )}

      {/* Enter the windowed desktop workspace (host only) */}
      {!user?.isGuest && (
        <button
          type="button"
          onClick={onEnterDesktop}
          aria-label="Mode bureau"
          title="Mode bureau"
          className="hidden h-8 items-center gap-1.5 rounded-xl bg-accent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground sm:flex"
        >
          <LayoutGrid className="w-4 h-4" />
          Bureau
        </button>
      )}

      {/* Theme toggle */}
      <button
        type="button"
        onClick={onCycleTheme}
        aria-label="Changer de thème"
        className="hidden h-8 w-8 items-center justify-center rounded-xl bg-accent text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground sm:flex"
      >
        <ThemeIcon className="w-4 h-4" />
      </button>

      {notificationsBell}

      {(!user?.isGuest || user.permissions?.includes("accessSettings")) && (
        <Link
          href="/dashboard/settings"
          aria-label="Paramètres"
          className="hidden h-8 w-8 items-center justify-center rounded-xl bg-accent text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground sm:flex"
        >
          <Settings className="w-4 h-4" />
        </Link>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Avatar className="size-8 rounded-xl">
            <AvatarFallback className="rounded-xl bg-primary text-primary-foreground text-xs font-semibold">
              {userInitials || "DN"}
            </AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-64">
          <DropdownMenuLabel>
            <div className="flex items-center gap-3">
              <Avatar className="size-9 rounded-xl">
                <AvatarFallback className="rounded-xl text-xs font-semibold">
                  {userInitials || "DN"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-foreground">{displayName}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary border border-primary/20">
                    {user?.isGuest ? user.role || "Guest" : "Administrator"}
                  </span>
                  {user?.email && (
                    <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                  )}
                </div>
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {user ? (
            <>
              {!user.isGuest && (
                <DropdownMenuItem onClick={onLock}>
                  <Lock className="size-4" />
                  <span>Lock Workspace</span>
                  <kbd className="ml-auto text-[10px] text-muted-foreground border border-border px-1.5 py-0.5 rounded font-mono">
                    ⌘L
                  </kbd>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onSignOut} disabled={signingOut}>
                <LogOut className="size-4" />
                {signingOut ? "Signing out..." : "Sign out"}
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onClick={onSignIn}>
              <LogOut className="size-4 rotate-180" />
              Sign in
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
