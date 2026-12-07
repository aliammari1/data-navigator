import "@/composition/install-hosts";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { installTauriDesktopBridge, isTauriRuntime } from "@/adapters/desktop/tauri-bridge";
import { DashboardClientShell } from "@/composition/shell/components/dashboard-client-shell";
import { DashboardNotFound } from "./-components/dashboard-not-found";

export const Route = createFileRoute("/dashboard")({
  loader: loadSessionUser,
  // Verify on entry only; lock and expiry events navigate away while inside the dashboard.
  shouldReload: false,
  gcTime: 0,
  component: DashboardLayout,
  notFoundComponent: DashboardNotFound,
});

interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  isGuest?: boolean;
  role?: string;
  permissions?: readonly string[];
}

/**
 * Browser guests (no desktop shell): the host that served this page verifies the guest session
 * cookie and reports role and permissions; nothing the page itself claims is trusted.
 */
async function resolveBrowserGuest(): Promise<SessionUser | null> {
  const res = await fetch("/api/guest/session", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return null;
  const body = (await res.json()) as { sub: string; role: string; permissions: string[] };
  return {
    id: body.sub,
    name: "Invité",
    email: "",
    emailVerified: true,
    image: null,
    isGuest: true,
    role: body.role,
    permissions: body.permissions,
  };
}

/** Resolves the signed-in desktop user or approved browser guest, or redirects to the login screen. */
async function loadSessionUser(): Promise<SessionUser> {
  installTauriDesktopBridge();
  const expired = redirect({ to: "/login", search: { reason: "expired" }, replace: true });
  try {
    if (isTauriRuntime() || typeof window.electronAuth !== "undefined") {
      const res = await window.electronAuth.getSession();
      if (!res?.user || res.isLocked) {
        throw expired;
      }
      return res.user;
    }
    // No desktop shell: only an approved browser guest may continue.
    const guest = await resolveBrowserGuest();
    if (!guest) {
      throw expired;
    }
    return guest;
  } catch {
    throw expired;
  }
}

function DashboardLayout() {
  const user = Route.useLoaderData();
  return (
    <DashboardClientShell user={user}>
      <Outlet />
    </DashboardClientShell>
  );
}
