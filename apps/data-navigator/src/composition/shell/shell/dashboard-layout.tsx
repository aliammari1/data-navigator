import {
  computeChromeHiddenForFirstImport,
  DASHBOARD_UPLOAD_PATH,
  isDashboardUploadPath,
  JOURNEY_EASE,
} from "@dn/desktop";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  lockApp,
  onLockChanged,
  onSessionExpired,
  onSessionExpiringSoon,
} from "@/adapters/auth/auth-ipc-client";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { CommandPalette } from "@/adapters/desktop";
import { Desktop } from "@/adapters/desktop/desktop-surfaces";
import { WorkspaceRevealController } from "@/composition/shell/components/workspace-reveal-controller";
import { AppSidebar } from "@/composition/shell/nav/app-sidebar";
import {
  defaultGuestDashboardPath,
  guestMayAccessPath,
} from "@/composition/shell/nav/guest-route-guard";
import type { DashboardUser } from "@/composition/shell/nav/nav-config";
import { useShellShortcuts } from "@/composition/shell/shell/use-shell-shortcuts";
import { Topbar } from "@/composition/shell/topbar/topbar";
import { useDataStore } from "@/core/stores/data-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useShellActions, useShellStore } from "@/core/stores/shell-store";
import { useDataCatalogBootstrap } from "@/core/stores/use-data-catalog-bootstrap";
import { cn } from "@/shared/utils";

/**
 * Dashboard composition root.
 *
 * Three surfaces share this root:
 *   1. **Framed** (loaded inside a desktop window iframe) → render bare children,
 *      no chrome, so multi-route apps (e.g. the telecom report) appear window-native.
 *   2. **Desktop mode** on the `/dashboard` home → the Puter-style windowed
 *      workspace replaces the sidebar shell. Other route children stay mounted
 *      (hidden) so global effects like SettingsEffects/DashboardBoot keep running.
 *   3. **Classic mode** → the original sidebar + topbar + main layout.
 */
export function DashboardLayout({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: DashboardUser;
}) {
  const collapsed = useShellStore((s) => s.sidebarCollapsed);
  const desktopMode = useShellStore((s) => s.desktopMode);
  const workspaceReveal = useShellStore((s) => s.workspaceReveal);
  const { toggleSidebar, setDesktopMode } = useShellActions();
  const datasetCount = useDataStore((s) => s.datasets.length);
  const catalogBootstrapped = useDataCatalogBootstrap();
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const { permissions } = useDashboardAccess();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [framed, setFramed] = useState(false);
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();

  useEffect(() => {
    try {
      setFramed(window.self !== window.top);
    } catch {
      // Cross-origin access throws → we are framed.
      setFramed(true);
    }
  }, []);

  const handleLock = useCallback(async () => {
    await lockApp();
    void navigate({ to: "/login", search: { reason: "locked" }, replace: true });
  }, [navigate]);

  useEffect(() => {
    const unsubExpired = onSessionExpired(() => {
      void navigate({ to: "/login", search: { reason: "expired" }, replace: true });
    });

    const unsubLocked = onLockChanged((isLocked) => {
      if (isLocked) {
        void navigate({ to: "/login", search: { reason: "locked" }, replace: true });
      }
    });

    const unsubWarning = onSessionExpiringSoon(({ minutesRemaining }) => {
      toast.warning("Session expires at midnight (00:00)", {
        description: `Your daily session will lock in ${minutesRemaining} minutes. Please save your active work.`,
        duration: 12000,
      });
    });

    return () => {
      unsubExpired();
      unsubLocked();
      unsubWarning();
    };
  }, [navigate]);

  const togglePalette = useCallback(() => setCmdOpen((v) => !v), []);
  const closePalette = useCallback(() => setCmdOpen(false), []);

  const shortcutActions = useMemo(
    () => ({
      togglePalette,
      toggleSidebar,
      lockApp: handleLock,
    }),
    [togglePalette, toggleSidebar, handleLock],
  );

  useShellShortcuts(shortcutActions);

  useEffect(() => {
    if (!user?.isGuest || !user.permissions?.length) return;
    if (guestMayAccessPath(pathname, user.permissions)) return;
    void navigate({ href: defaultGuestDashboardPath(user.permissions), replace: true });
  }, [navigate, pathname, user?.isGuest, user?.permissions]);

  const desktopActive = desktopMode && pathname === "/dashboard";
  const canRunFirstImportJourney = permissions.canUpload;

  const chromeHiddenForFirstImport =
    isDashboardUploadPath(pathname) &&
    computeChromeHiddenForFirstImport({
      canUpload: canRunFirstImportJourney,
      framed,
      desktopActive,
      catalogBootstrapped,
      datasetCount,
      workspaceRevealPhase: workspaceReveal?.phase,
    });

  const chromeRevealing =
    workspaceReveal?.phase === "revealing" || workspaceReveal?.phase === "settled";

  useEffect(() => {
    if (!canRunFirstImportJourney || framed || desktopActive || !catalogBootstrapped) return;
    if (workspaceReveal) return;
    if (datasetCount > 0) return;
    if (pathname !== "/dashboard" && pathname !== "/dashboard/") return;
    void navigate({ href: DASHBOARD_UPLOAD_PATH, replace: true });
  }, [
    canRunFirstImportJourney,
    catalogBootstrapped,
    datasetCount,
    desktopActive,
    framed,
    navigate,
    pathname,
    workspaceReveal,
  ]);

  // 1. Framed: bare content only.
  if (framed) {
    return (
      <main
        id="main-content"
        className="relative min-h-screen w-full overflow-auto bg-background text-foreground"
      >
        {children}
      </main>
    );
  }

  // 2. Desktop mode on home.
  if (desktopActive) {
    return (
      <>
        <Desktop user={user} onExitDesktop={() => setDesktopMode(false)} />
        {/* Keep route children mounted but hidden so global boot/effects run. */}
        <div className="hidden" aria-hidden>
          {children}
        </div>
      </>
    );
  }

  const sidebarMotion =
    chromeRevealing && animationsEnabled
      ? {
          initial: { x: -300, opacity: 0 },
          animate: { x: 0, opacity: 1 },
          exit: { x: -300, opacity: 0 },
          transition: { duration: 1.15, ease: JOURNEY_EASE },
        }
      : {
          initial: false,
          animate: { x: 0, opacity: 1 },
          exit: animationsEnabled ? { x: -300, opacity: 0 } : undefined,
          transition: { duration: 0.8, ease: JOURNEY_EASE },
        };

  const topbarMotion =
    chromeRevealing && animationsEnabled
      ? {
          initial: { y: -64, opacity: 0 },
          animate: { y: 0, opacity: 1 },
          exit: { y: -64, opacity: 0 },
          transition: { duration: 1.05, ease: JOURNEY_EASE, delay: 0.12 },
        }
      : {
          initial: false,
          animate: { y: 0, opacity: 1 },
          exit: animationsEnabled ? { y: -64, opacity: 0 } : undefined,
          transition: { duration: 0.6, ease: JOURNEY_EASE },
        };

  const contentMotion =
    chromeRevealing && animationsEnabled
      ? {
          initial: { opacity: 0.72, scale: 0.992, filter: "blur(6px)" },
          animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
          transition: { duration: 1.2, ease: JOURNEY_EASE, delay: 0.06 },
        }
      : { initial: false, animate: { opacity: 1, scale: 1, filter: "blur(0px)" } };

  // 3. Classic shell.
  return (
    <div className="flex h-screen w-full overflow-hidden text-foreground">
      <WorkspaceRevealController />
      <a
        href="#main-content"
        className="sr-only z-[var(--z-toast)] focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-[var(--shadow-2)] focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Aller au contenu principal
      </a>
      <AnimatePresence initial={false}>
        {!chromeHiddenForFirstImport ? (
          <motion.div key="shell-sidebar" className="flex h-full flex-none" {...sidebarMotion}>
            <AppSidebar collapsed={collapsed} onToggle={toggleSidebar} user={user} />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <motion.div className="flex min-w-0 flex-1 flex-col overflow-hidden" {...contentMotion}>
        <AnimatePresence initial={false}>
          {!chromeHiddenForFirstImport ? (
            <motion.div key="shell-topbar" className="flex-none" {...topbarMotion}>
              <Topbar onCmdPalette={() => setCmdOpen(true)} user={user} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <main
          id="main-content"
          className={cn(
            "relative min-w-0 flex-1 overflow-auto",
            chromeHiddenForFirstImport && "flex flex-col",
          )}
        >
          {children}
        </main>
      </motion.div>
      {!chromeHiddenForFirstImport ? (
        <CommandPalette open={cmdOpen} onClose={closePalette} user={user} />
      ) : null}
    </div>
  );
}
