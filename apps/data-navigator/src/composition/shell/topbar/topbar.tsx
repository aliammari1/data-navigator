import { TopbarPresence } from "@dn/collaboration/ui";
import { Topbar as PackageTopbar, ShellNavProvider } from "@dn/desktop/ui";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { lockApp, logout } from "@/adapters/auth/auth-ipc-client";
import { DatasetPicker, NotificationsBell, shellNavHost } from "@/adapters/desktop";
import { useCollaborationEnabled } from "@/adapters/runtime-mode";
import { useFeatureAvailability } from "@/composition/host-features";
import { getNavBreadcrumbs } from "@/composition/shell/nav/nav-breadcrumbs";
import type { DashboardUser } from "@/composition/shell/nav/nav-config";
import { ModelStatusPill } from "@/composition/shell/topbar/model-status-pill";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useShellActions } from "@/core/stores/shell-store";
import { useAppTheme } from "@/hooks/use-app-theme";

/**
 * Dashboard topbar.
 *
 * Decomposed from the 1566-line monolith. Breadcrumbs are memoized on
 * `pathname` (not rebuilt every render), the static mock `NOTIFS` array is gone
 * (the bell now reads the durable activity-store), `showBreadcrumbs` uses a
 * narrow selector, and the avatar is initials-only — no `<AvatarImage src>` that
 * would trigger a network fetch of a remote URL in a no-internet Electron build.
 * Keyboard shortcuts (Cmd+K) are owned centrally by `useShellShortcuts`.
 */
export function Topbar({ onCmdPalette, user }: { onCmdPalette: () => void; user?: DashboardUser }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const showBreadcrumbs = useSettingsStore((s) => s.showBreadcrumbs);
  const { theme, setTheme } = useAppTheme();
  const { setDesktopMode } = useShellActions();
  const [signingOut, setSigningOut] = useState(false);
  const collaborationEnabled = useCollaborationEnabled();
  const collaborationAvailable = useFeatureAvailability("collaboration");

  const enterDesktop = () => {
    setDesktopMode(true);
    if (pathname !== "/dashboard") {
      void navigate({ to: "/dashboard" });
    }
  };

  const crumbs = useMemo(() => {
    return getNavBreadcrumbs(pathname);
  }, [pathname]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      if (crumbs.length > 0) {
        const pageTitle = crumbs
          .map((c) => c.label)
          .reverse()
          .join(" · ");
        document.title = `${pageTitle} · Data Navigator`;
      } else {
        document.title = "Data Navigator — Offline-first data analytics";
      }
    }
  }, [crumbs]);

  const cycleTheme = () => {
    setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark");
  };

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout();
      await navigate({ to: "/login", replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <ShellNavProvider host={shellNavHost}>
      <PackageTopbar
        pathname={pathname}
        crumbs={crumbs}
        showBreadcrumbs={showBreadcrumbs}
        user={user}
        theme={theme}
        signingOut={signingOut}
        onCmdPalette={onCmdPalette}
        onEnterDesktop={enterDesktop}
        onCycleTheme={cycleTheme}
        onLock={async () => {
          await lockApp();
          await navigate({ to: "/login", search: { reason: "locked" }, replace: true });
        }}
        onSignOut={handleSignOut}
        onSignIn={() => void navigate({ to: "/login" })}
        datasetPicker={<DatasetPicker />}
        modelStatusSlot={
          <ModelStatusPill
            canAccessSettings={
              !user?.isGuest || user.permissions?.includes("accessSettings") === true
            }
          />
        }
        presenceSlot={
          collaborationEnabled && collaborationAvailable ? (
            <TopbarPresence Link={shellNavHost.Link} />
          ) : null
        }
        notificationsBell={<NotificationsBell />}
      />
    </ShellNavProvider>
  );
}
